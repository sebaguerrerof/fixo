import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { AGENT_POLICY_CATEGORIES, policyDraftSchema, type AgentPolicy, type AgentPolicyStatus } from "@/domain/agent/agent-policy";
import { BUILDER_SYSTEM_PROMPT } from "@/domain/agent/builder-prompt";
import { brand } from "@/design-system/brand";
import type { Category } from "@/domain/entities/category";
import type { Technician } from "@/domain/entities/technician";
import { agentErrorMessage, AgentRepositoryError, type AgentRepository } from "./agent-repository";

/** Events streamed to the admin chat (one JSON object per line). */
export type BuilderEvent =
  | { readonly type: "conversation"; readonly id: string; readonly title: string }
  | { readonly type: "text"; readonly delta: string }
  | { readonly type: "tool"; readonly name: string }
  | { readonly type: "policy"; readonly policy: AgentPolicy }
  | { readonly type: "error"; readonly message: string }
  | { readonly type: "done" };

/** The part of the SDK client the loop uses; tests replace it with a fake. */
export interface BuilderModel {
  stream(params: Anthropic.MessageStreamParams): { on(event: "text", listener: (delta: string) => void): unknown; finalMessage(): Promise<Anthropic.Message> };
}

export interface CatalogSource {
  listCategories(): Promise<readonly Category[]>;
  search(filters: { readonly categoryId?: string; readonly verifiedOnly?: boolean; readonly sort?: "recommended" }): Promise<readonly Technician[]>;
}

export interface BuilderDeps {
  readonly model: BuilderModel;
  readonly modelId: string;
  readonly repository: AgentRepository;
  readonly catalog: CatalogSource;
}

/** Bounds per admin turn: model calls (tool loop) and proposals, so one message can never run away with cost. */
export const MAX_MODEL_CALLS_PER_TURN = 6;
export const MAX_PROPOSALS_PER_TURN = 5;
const MAX_OUTPUT_TOKENS = 8000;

export const BUILDER_TOOLS: Anthropic.Tool[] = [
  {
    name: "proponer_politica",
    description: "Propone una política para el agente de atención a clientes. Crea una tarjeta en estado «propuesta» que el administrador aprueba, rechaza o edita. Nunca queda aprobada sola.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        titulo: { type: "string", description: "Título corto y único, de 5 a 120 caracteres." },
        categoria: { type: "string", enum: [...AGENT_POLICY_CATEGORIES], description: "Categoría de la política." },
        cuerpo: { type: "string", description: "Texto de la política dirigido al agente de atención, de 20 a 4000 caracteres." },
        justificacion: { type: "string", description: "Por qué se propone y de dónde sale (conversación, hecho de la plataforma o decisión pendiente). Máximo 1000 caracteres." },
      },
      required: ["titulo", "categoria", "cuerpo", "justificacion"],
      additionalProperties: false,
    },
  },
  {
    name: "listar_politicas",
    description: "Lista las políticas existentes para no duplicarlas ni contradecirlas. Devuelve título, categoría, estado y texto.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { estado: { type: "string", enum: ["todas", "aprobadas", "propuestas", "rechazadas"], description: "Qué políticas listar." } },
      required: ["estado"],
      additionalProperties: false,
    },
  },
  {
    name: "consultar_catalogo",
    description: `Consulta el catálogo público de ${brand.name}: rubros disponibles y técnicos con perfil aprobado (nombre visible, rubros, comuna, experiencia, valor referencial y calificación).`,
    strict: true,
    input_schema: {
      type: "object",
      properties: { rubro: { type: "string", description: "Slug del rubro (por ejemplo «cerrajeria»), o vacío para ver todos los rubros y los primeros técnicos." } },
      required: ["rubro"],
      additionalProperties: false,
    },
  },
];

const proposeInput = z.object({ titulo: z.string(), categoria: z.string(), cuerpo: z.string(), justificacion: z.string() });
const listInput = z.object({ estado: z.enum(["todas", "aprobadas", "propuestas", "rechazadas"]) });
const catalogInput = z.object({ rubro: z.string().max(80) });
const statusByFilter: Record<z.infer<typeof listInput>["estado"], AgentPolicyStatus | undefined> = { todas: undefined, aprobadas: "approved", propuestas: "proposed", rechazadas: "rejected" };

/**
 * A crash between a stored tool call and its stored results would leave the history unreplayable. Drop a trailing assistant
 * turn whose tool calls never got results; the admin simply sees that the previous answer did not finish.
 */
export function replayableHistory(messages: readonly { readonly role: "user" | "assistant"; readonly content: Anthropic.ContentBlockParam[] }[]): Anthropic.MessageParam[] {
  const history = messages.map((m) => ({ role: m.role, content: m.content }));
  const last = history.at(-1);
  if (last?.role === "assistant" && last.content.some((b) => b.type === "tool_use")) history.pop();
  return history;
}

export class PolicyBuilderAgent {
  constructor(private readonly deps: BuilderDeps) {}

  /** Runs one admin turn: stores the message, loops over tool calls and streams text and new policy cards. */
  async *run(input: { readonly conversationId: string | null; readonly message: string }): AsyncGenerator<BuilderEvent> {
    const { repository } = this.deps;
    let conversationId = input.conversationId;
    let history: Anthropic.MessageParam[];
    try {
      if (!conversationId) {
        const title = input.message.replace(/\s+/g, " ").trim().slice(0, 60);
        conversationId = await repository.startConversation(title);
        yield { type: "conversation", id: conversationId, title };
        history = [];
      } else {
        history = replayableHistory(await repository.listMessages(conversationId));
      }
      const userContent: Anthropic.ContentBlockParam[] = [{ type: "text", text: input.message }];
      await repository.appendMessage(conversationId, "user", userContent);
      history.push({ role: "user", content: userContent });
    } catch (error) {
      yield { type: "error", message: agentErrorMessage(error) };
      return;
    }

    let proposals = 0;
    let wroteText = false;
    for (let call = 0; call < MAX_MODEL_CALLS_PER_TURN; call++) {
      // Holder object: values are set from SDK callbacks, which control-flow narrowing cannot see.
      const settledWith: { message: Anthropic.Message | null; failure: unknown } = { message: null, failure: null };
      try {
        const stream = this.deps.model.stream({
          model: this.deps.modelId,
          max_tokens: MAX_OUTPUT_TOKENS,
          // Stable prefix (tools + system) is cached; the top-level breakpoint also caches the growing conversation.
          system: [{ type: "text", text: BUILDER_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
          cache_control: { type: "ephemeral" },
          tools: BUILDER_TOOLS,
          output_config: { effort: "medium" },
          messages: history,
        });
        // Push-based SDK events are bridged to this generator so the chat shows the answer while it is written.
        const pending: string[] = [];
        let wake: (() => void) | null = null;
        let settled = false;
        let startedCall = false;
        stream.on("text", (delta) => { pending.push(delta); wake?.(); });
        void stream.finalMessage().then((m) => { settledWith.message = m; }, (e: unknown) => { settledWith.failure = e ?? new Error("stream failed"); }).finally(() => { settled = true; wake?.(); });
        while (!settled || pending.length) {
          if (pending.length) {
            // Answers of successive calls in the tool loop are separate paragraphs of the same chat bubble.
            const text = pending.splice(0).join("");
            yield { type: "text", delta: wroteText && !startedCall ? `\n\n${text}` : text };
            wroteText = true; startedCall = true;
            continue;
          }
          await new Promise<void>((resolve) => { wake = resolve; });
          wake = null;
        }
      } catch (error) {
        settledWith.failure = error;
      }
      const message = settledWith.message;
      if (settledWith.failure || !message) { yield { type: "error", message: modelErrorMessage(settledWith.failure) }; return; }

      try {
        await repository.appendMessage(conversationId, "assistant", message.content, { input: message.usage.input_tokens, output: message.usage.output_tokens });
      } catch (error) {
        yield { type: "error", message: agentErrorMessage(error) };
        return;
      }
      history.push({ role: "assistant", content: message.content });

      if (message.stop_reason === "refusal") { yield { type: "error", message: "El modelo no pudo responder a esa solicitud. Reformúlala." }; return; }
      if (message.stop_reason === "max_tokens") { yield { type: "error", message: "La respuesta quedó incompleta por largo. Pide algo más acotado." }; return; }
      const toolCalls = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (message.stop_reason !== "tool_use" || toolCalls.length === 0) { yield { type: "done" }; return; }

      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const call of toolCalls) {
        yield { type: "tool", name: call.name };
        if (call.name === "proponer_politica" && proposals >= MAX_PROPOSALS_PER_TURN) {
          results.push({ type: "tool_result", tool_use_id: call.id, is_error: true, content: `Límite de ${MAX_PROPOSALS_PER_TURN} propuestas por mensaje alcanzado. Pide al administrador que revise las tarjetas antes de proponer más.` });
          continue;
        }
        const outcome = await this.execute(call, conversationId);
        if (outcome.policy) { proposals++; yield { type: "policy", policy: outcome.policy }; }
        results.push({ type: "tool_result", tool_use_id: call.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
      }
      try {
        await repository.appendMessage(conversationId, "user", results);
      } catch (error) {
        yield { type: "error", message: agentErrorMessage(error) };
        return;
      }
      history.push({ role: "user", content: results });
    }
    yield { type: "error", message: "El agente usó demasiados pasos en este mensaje. Revisa las tarjetas y continúa." };
  }

  private async execute(call: Anthropic.ToolUseBlock, conversationId: string): Promise<{ content: string; isError?: boolean; policy?: AgentPolicy }> {
    try {
      if (call.name === "proponer_politica") {
        const raw = proposeInput.safeParse(call.input);
        const draft = raw.success ? policyDraftSchema.safeParse({ title: raw.data.titulo, category: raw.data.categoria, body: raw.data.cuerpo, rationale: raw.data.justificacion || undefined }) : null;
        if (!draft?.success) return { isError: true, content: "Datos inválidos: el título debe tener 5 a 120 caracteres, el cuerpo 20 a 4000 y la categoría debe ser una de la lista." };
        const policy = await this.deps.repository.proposePolicy(conversationId, draft.data);
        return { policy, content: JSON.stringify({ id: policy.id, estado: "propuesta", mensaje: "Tarjeta creada; espera la decisión del administrador." }) };
      }
      if (call.name === "listar_politicas") {
        const parsed = listInput.safeParse(call.input);
        if (!parsed.success) return { isError: true, content: "Estado inválido." };
        const policies = await this.deps.repository.listPolicies(statusByFilter[parsed.data.estado]);
        return { content: JSON.stringify(policies.slice(0, 80).map((p) => ({ titulo: p.title, categoria: p.category, estado: p.status, cuerpo: p.body.slice(0, 600) }))) };
      }
      if (call.name === "consultar_catalogo") {
        const parsed = catalogInput.safeParse(call.input);
        if (!parsed.success) return { isError: true, content: "Rubro inválido." };
        const categories = await this.deps.catalog.listCategories();
        const category = parsed.data.rubro ? categories.find((c) => c.slug === parsed.data.rubro.trim().toLowerCase()) : undefined;
        if (parsed.data.rubro && !category) return { isError: true, content: `No existe el rubro «${parsed.data.rubro}». Rubros: ${categories.map((c) => c.slug).join(", ")}.` };
        const technicians = await this.deps.catalog.search({ categoryId: category?.id, verifiedOnly: true, sort: "recommended" });
        return { content: JSON.stringify({
          rubros: categories.map((c) => ({ slug: c.slug, nombre: c.name, tecnicos: c.technicianCount })),
          tecnicos: technicians.slice(0, 20).map((t) => ({ nombre: t.displayName, perfil: `${brand.domain}/tecnicos/${t.slug}`, rubros: t.categoryNames ?? [], comuna: t.city, experienciaAnios: t.yearsOfExperience, valorReferencialClp: t.startingPriceClp, calificacion: t.metrics.reviewCount ? t.metrics.rating : null, calificaciones: t.metrics.reviewCount })),
        }) };
      }
      return { isError: true, content: `Herramienta desconocida: ${call.name}.` };
    } catch (error) {
      return { isError: true, content: error instanceof AgentRepositoryError ? agentErrorMessage(error) : "La herramienta falló. Intenta de nuevo." };
    }
  }
}

function modelErrorMessage(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return "La clave de Anthropic no es válida o no tiene permisos. Revisa ANTHROPIC_API_KEY en Vercel.";
  if (error instanceof Anthropic.RateLimitError) return "Anthropic está limitando las solicitudes. Espera un momento e intenta de nuevo.";
  if (error instanceof Anthropic.BadRequestError || error instanceof Anthropic.NotFoundError) {
    // Request-shape errors are configuration problems for the admin to fix; the API message contains no secrets.
    const detail = (error.error as { error?: { message?: unknown } } | undefined)?.error?.message;
    return `Claude rechazó la solicitud (${error.status}): ${typeof detail === "string" ? detail.slice(0, 240) : "revisa la configuración de la clave y el modelo"}`;
  }
  if (error instanceof Anthropic.APIError) return `El servicio de Claude respondió con un error (${error.status ?? "sin código"}). Intenta de nuevo.`;
  return "No pudimos contactar al servicio de Claude. Intenta de nuevo.";
}
