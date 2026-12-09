import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/integrations/supabase/server-client", () => ({ getSupabaseServerClient: vi.fn() }));

import type { AgentPolicy } from "@/domain/agent/agent-policy";
import { BUILDER_SYSTEM_PROMPT } from "@/domain/agent/builder-prompt";
import { loadAgentBuilderConfig } from "@/integrations/ai/anthropic-config";
import { AgentRepositoryError, type AgentRepository } from "./agent-repository";
import { BUILDER_TOOLS, MAX_MODEL_CALLS_PER_TURN, MAX_PROPOSALS_PER_TURN, PolicyBuilderAgent, replayableHistory, type BuilderEvent, type BuilderModel } from "./builder-agent";

const usage = { input_tokens: 10, output_tokens: 5 } as Anthropic.Usage;
const reply = (content: Anthropic.ContentBlock[], stop: Anthropic.Message["stop_reason"]): Anthropic.Message => ({ id: "msg", type: "message", role: "assistant", model: "claude-haiku-5-5", content, stop_reason: stop, stop_sequence: null, usage } as Anthropic.Message);
const text = (value: string) => ({ type: "text", text: value, citations: null }) as Anthropic.TextBlock;
const toolUse = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input }) as Anthropic.ToolUseBlock;

/** Replays scripted replies; records each request so tests can inspect what was sent. */
function scriptedModel(replies: (Anthropic.Message | Error)[]) {
  const requests: Anthropic.MessageStreamParams[] = [];
  const model: BuilderModel = {
    stream(params) {
      requests.push(structuredClone(params));
      const next = replies.shift() ?? new Error("no more replies");
      const listeners: ((delta: string) => void)[] = [];
      return {
        on(_event, listener) { listeners.push(listener); return this; },
        async finalMessage() {
          await Promise.resolve();
          if (next instanceof Error) throw next;
          for (const block of next.content) if (block.type === "text") for (const piece of block.text.match(/.{1,4}/gs) ?? []) listeners.forEach((l) => l(piece));
          return next;
        },
      };
    },
  };
  return { model, requests };
}

const policy = (overrides: Partial<AgentPolicy> = {}): AgentPolicy => ({ id: "00000000-0000-4000-8000-000000000001", title: "Horario", category: "limites", body: "El agente deriva a soporte en horario hábil.", rationale: "x", status: "proposed", source: "agent", conversationId: "c1", decidedAt: null, decisionNote: null, revision: 1, createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z", ...overrides });

function fakeRepository(overrides: Partial<AgentRepository> = {}) {
  const appended: { role: string; content: readonly unknown[] }[] = [];
  const repository: AgentRepository = {
    listConversations: vi.fn(async () => []),
    startConversation: vi.fn(async () => "11111111-1111-4111-8111-111111111111"),
    listMessages: vi.fn(async () => []),
    appendMessage: vi.fn(async (_id, role, content) => { appended.push({ role, content }); }),
    listPolicies: vi.fn(async () => [policy({ status: "approved" })]),
    proposePolicy: vi.fn(async (_c, draft) => policy({ title: draft.title, category: draft.category, body: draft.body })),
    decidePolicy: vi.fn(),
    editPolicy: vi.fn(),
    ...overrides,
  };
  return { repository, appended };
}

const catalog = { listCategories: vi.fn(async () => [{ id: "cat-1", slug: "cerrajeria", name: "Cerrajería", description: "", icon: "key", technicianCount: 2 }]), search: vi.fn(async () => []) } as never;

async function collect(agent: PolicyBuilderAgent, input = { conversationId: null as string | null, message: "Hola" }) {
  const events: BuilderEvent[] = [];
  for await (const event of agent.run(input)) events.push(event);
  return events;
}

const validProposal = { titulo: "Respuesta a clientes molestos", categoria: "reclamos", cuerpo: "El agente reconoce la molestia y explica cómo abrir un reclamo desde el trabajo.", justificacion: "Pedido del administrador" };

describe("PolicyBuilderAgent", () => {
  it("starts a conversation, streams the answer and stores both turns", async () => {
    const { model, requests } = scriptedModel([reply([text("Hola, ¿qué política creamos?")], "end_turn")]);
    const { repository, appended } = fakeRepository();
    const events = await collect(new PolicyBuilderAgent({ model, modelId: "claude-haiku-5-5", repository, catalog }));
    expect(events[0]).toMatchObject({ type: "conversation", title: "Hola" });
    expect(events.filter((e) => e.type === "text").map((e) => (e as { delta: string }).delta).join("")).toBe("Hola, ¿qué política creamos?");
    expect(events.at(-1)).toEqual({ type: "done" });
    expect(appended.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(requests[0]).toMatchObject({ model: "claude-haiku-5-5", output_config: { effort: "medium" }, cache_control: { type: "ephemeral" } });
    expect(requests[0]?.system).toEqual([{ type: "text", text: BUILDER_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }]);
  });

  it("runs the proposal tool, emits a card and sends the result back to the model", async () => {
    const { model, requests } = scriptedModel([
      reply([text("Te propongo una."), toolUse("toolu_1", "proponer_politica", validProposal)], "tool_use"),
      reply([text("Listo, revisa la tarjeta.")], "end_turn"),
    ]);
    const { repository, appended } = fakeRepository();
    const events = await collect(new PolicyBuilderAgent({ model, modelId: "m", repository, catalog }), { conversationId: "22222222-2222-4222-8222-222222222222", message: "Propón algo" });
    expect(repository.proposePolicy).toHaveBeenCalledWith("22222222-2222-4222-8222-222222222222", expect.objectContaining({ title: "Respuesta a clientes molestos", category: "reclamos" }));
    expect(events.find((e) => e.type === "policy")).toBeTruthy();
    expect(events.filter((e) => e.type === "text").map((e) => (e as { delta: string }).delta).join("")).toBe("Te propongo una.\n\nListo, revisa la tarjeta.");
    const second = requests[1]?.messages ?? [];
    expect(second.at(-1)).toMatchObject({ role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_1" }] });
    expect(appended.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
  });

  it("rejects invalid proposals as tool errors without touching the database", async () => {
    const { model, requests } = scriptedModel([
      reply([toolUse("toolu_1", "proponer_politica", { ...validProposal, categoria: "inventada", cuerpo: "corto" })], "tool_use"),
      reply([text("Corrijo.")], "end_turn"),
    ]);
    const { repository } = fakeRepository();
    await collect(new PolicyBuilderAgent({ model, modelId: "m", repository, catalog }));
    expect(repository.proposePolicy).not.toHaveBeenCalled();
    expect(requests[1]?.messages.at(-1)).toMatchObject({ content: [{ type: "tool_result", is_error: true }] });
  });

  it("caps proposals per admin turn", async () => {
    const calls = Array.from({ length: MAX_PROPOSALS_PER_TURN + 2 }, (_, i) => toolUse(`toolu_${i}`, "proponer_politica", { ...validProposal, titulo: `Política número ${i}` }));
    const { model, requests } = scriptedModel([reply(calls, "tool_use"), reply([text("ok")], "end_turn")]);
    const { repository } = fakeRepository();
    const events = await collect(new PolicyBuilderAgent({ model, modelId: "m", repository, catalog }));
    expect(repository.proposePolicy).toHaveBeenCalledTimes(MAX_PROPOSALS_PER_TURN);
    expect(events.filter((e) => e.type === "policy")).toHaveLength(MAX_PROPOSALS_PER_TURN);
    const results = requests[1]?.messages.at(-1)?.content as Anthropic.ToolResultBlockParam[];
    expect(results.filter((r) => r.is_error)).toHaveLength(2);
  });

  it("stops the tool loop after the maximum number of model calls", async () => {
    const loop = Array.from({ length: MAX_MODEL_CALLS_PER_TURN + 1 }, (_, i) => reply([toolUse(`toolu_${i}`, "listar_politicas", { estado: "todas" })], "tool_use"));
    const { model, requests } = scriptedModel(loop);
    const { repository } = fakeRepository();
    const events = await collect(new PolicyBuilderAgent({ model, modelId: "m", repository, catalog }));
    expect(requests).toHaveLength(MAX_MODEL_CALLS_PER_TURN);
    expect(events.at(-1)).toMatchObject({ type: "error" });
  });

  it("reports unknown rubros with the valid list and only searches verified technicians", async () => {
    const { model, requests } = scriptedModel([
      reply([toolUse("toolu_1", "consultar_catalogo", { rubro: "astronautas" }), toolUse("toolu_2", "consultar_catalogo", { rubro: "cerrajeria" })], "tool_use"),
      reply([text("ok")], "end_turn"),
    ]);
    const { repository } = fakeRepository();
    await collect(new PolicyBuilderAgent({ model, modelId: "m", repository, catalog }));
    const results = requests[1]?.messages.at(-1)?.content as Anthropic.ToolResultBlockParam[];
    expect(results[0]).toMatchObject({ is_error: true });
    expect(String(results[0]?.content)).toContain("cerrajeria");
    expect((catalog as { search: ReturnType<typeof vi.fn> }).search).toHaveBeenCalledWith({ categoryId: "cat-1", verifiedOnly: true, sort: "recommended" });
  });

  it("surfaces the usage limit before calling the model", async () => {
    const { model, requests } = scriptedModel([]);
    const { repository } = fakeRepository({ appendMessage: vi.fn(async () => { throw new AgentRepositoryError("P0429", "Límite de uso del agente alcanzado"); }) });
    const events = await collect(new PolicyBuilderAgent({ model, modelId: "m", repository, catalog }), { conversationId: "22222222-2222-4222-8222-222222222222", message: "Hola" });
    expect(requests).toHaveLength(0);
    expect(events).toEqual([{ type: "error", message: expect.stringContaining("límite de uso") }]);
  });

  it("turns model failures and refusals into errors", async () => {
    const failing = scriptedModel([new Error("network")]);
    expect((await collect(new PolicyBuilderAgent({ model: failing.model, modelId: "m", repository: fakeRepository().repository, catalog }))).at(-1)).toMatchObject({ type: "error" });
    const refusal = scriptedModel([reply([], "refusal")]);
    expect((await collect(new PolicyBuilderAgent({ model: refusal.model, modelId: "m", repository: fakeRepository().repository, catalog }))).at(-1)).toMatchObject({ type: "error", message: expect.stringContaining("Reformúlala") });
  });
});

describe("builder setup", () => {
  it("defines strict tools that cannot approve", () => {
    expect(BUILDER_TOOLS.map((t) => t.name)).toEqual(["proponer_politica", "listar_politicas", "consultar_catalogo"]);
    for (const tool of BUILDER_TOOLS) expect(tool).toMatchObject({ strict: true, input_schema: { additionalProperties: false } });
    expect(JSON.stringify(BUILDER_TOOLS)).not.toMatch(/aprobar_|approve/);
  });

  it("keeps the system prompt free of volatile data so it stays cacheable", () => {
    expect(BUILDER_SYSTEM_PROMPT).not.toMatch(/\d{4}-\d{2}-\d{2}|[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("drops a trailing tool call that never got results", () => {
    const history = replayableHistory([
      { role: "user", content: [{ type: "text", text: "Hola" }] },
      { role: "assistant", content: [{ type: "tool_use", id: "t", name: "listar_politicas", input: {} }] },
    ]);
    expect(history).toHaveLength(1);
  });

  it("is off unless explicitly enabled with a key", () => {
    expect(loadAgentBuilderConfig({})).toEqual({ enabled: false });
    expect(loadAgentBuilderConfig({ FIXO_AGENT_BUILDER_ENABLED: "true" })).toEqual({ enabled: false });
    expect(loadAgentBuilderConfig({ FIXO_AGENT_BUILDER_ENABLED: "1", ANTHROPIC_API_KEY: "k" })).toEqual({ enabled: false });
    expect(loadAgentBuilderConfig({ FIXO_AGENT_BUILDER_ENABLED: "true", ANTHROPIC_API_KEY: " k " })).toEqual({ enabled: true, apiKey: "k", workspaceId: null, model: "claude-haiku-5-5" });
    expect(loadAgentBuilderConfig({ FIXO_AGENT_BUILDER_ENABLED: "true", ANTHROPIC_API_KEY: "k", ANTHROPIC_WORKSPACE_ID: " wrkspc_1 " })).toMatchObject({ workspaceId: "wrkspc_1" });
  });
});
