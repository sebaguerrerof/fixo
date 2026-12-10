import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { CUSTOMER_SYSTEM_PROMPT, policiesBlock } from "@/domain/agent/customer-prompt";
import { brand } from "@/design-system/brand";
import type { CatalogSource } from "./builder-agent";
import { replayableHistory } from "./builder-agent";
import { CustomerChatError, type CustomerChatRepository } from "./customer-chat-repository";
import { streamModelCall, type StreamingModel } from "./stream-model-call";

/** Events streamed to the home chat (one JSON object per line). */
export type CustomerEvent =
  | { readonly type: "session"; readonly id: string }
  | { readonly type: "text"; readonly delta: string }
  | { readonly type: "tool"; readonly name: string }
  | { readonly type: "error"; readonly message: string }
  | { readonly type: "done" };

export interface CustomerAgentDeps { readonly model: StreamingModel; readonly modelId: string; readonly repository: CustomerChatRepository; readonly catalog: CatalogSource }

/** Bounds per visitor message: a few short calls, so one message can never run away with cost. */
export const MAX_CUSTOMER_MODEL_CALLS = 4;
export const MAX_CUSTOMER_MESSAGE_LENGTH = 1000;
const MAX_OUTPUT_TOKENS = 1500;

/** The call itself is the record: its input is stored with the conversation and counted in the admin statistics. */
export const UNRESOLVED_TOOL = "registrar_pregunta_sin_respuesta";
export const UNRESOLVED_REASONS = ["sin_politica", "fuera_de_alcance", "dato_no_disponible", "otro"] as const;

export const CUSTOMER_TOOLS: Anthropic.Tool[] = [
  {
    name: "consultar_catalogo",
    description: `Consulta el catálogo público de ${brand.name}: rubros disponibles y técnicos con perfil aprobado (nombre, enlace al perfil, rubros, comuna, experiencia, valor referencial y calificación). Úsala cuando el visitante pida ver técnicos o rubros.`,
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        rubro: { type: "string", description: "Slug del rubro (por ejemplo «gasfiteria»), o vacío para ver todos los rubros." },
        comuna: { type: "string", description: "Comuna donde se necesita el servicio, o vacío para no filtrar." },
      },
      required: ["rubro", "comuna"],
      additionalProperties: false,
    },
  },
  {
    name: UNRESOLVED_TOOL,
    description: "Registra una pregunta del visitante que NO pudiste resolver bien (no hay política aprobada, está fuera de alcance o falta un dato) para que el equipo la revise y cree una política. Úsala siempre que ocurra, y después responde al visitante con honestidad.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        pregunta: { type: "string", description: "La pregunta del visitante resumida en una frase, sin datos personales. Máximo 200 caracteres." },
        motivo: { type: "string", enum: [...UNRESOLVED_REASONS], description: "sin_politica: no hay política aprobada para eso. fuera_de_alcance: no corresponde al asistente. dato_no_disponible: falta información en el catálogo. otro." },
      },
      required: ["pregunta", "motivo"],
      additionalProperties: false,
    },
  },
];

const catalogInput = z.object({ rubro: z.string().max(80), comuna: z.string().max(80) });
const unresolvedInput = z.object({ pregunta: z.string().trim().min(3).max(200), motivo: z.enum(UNRESOLVED_REASONS) });

export function customerErrorMessage(error: unknown): string {
  if (error instanceof CustomerChatError) {
    if (error.code === "P0429") return "Esta conversación alcanzó el máximo de mensajes. Empieza una nueva para seguir.";
    if (error.code === "P0002") return "Esta conversación expiró. Empieza una nueva.";
  }
  return "No pudimos responder ahora. Intenta de nuevo en un momento.";
}

function modelErrorMessage(error: unknown): string {
  if (error instanceof Anthropic.RateLimitError) return "Estamos con mucha demanda. Intenta de nuevo en unos segundos.";
  return "No pudimos responder ahora. Intenta de nuevo en un momento.";
}

export class CustomerAgent {
  constructor(private readonly deps: CustomerAgentDeps) {}

  /** One visitor turn: stores it, loops over tool calls and streams the answer. Anonymous: nothing links the session to a person. */
  async *run(input: { readonly sessionId: string | null; readonly message: string; readonly visitorId?: string | null }): AsyncGenerator<CustomerEvent> {
    const { repository } = this.deps;
    let sessionId = input.sessionId;
    let history: Anthropic.MessageParam[];
    let policies: Awaited<ReturnType<CustomerChatRepository["approvedPolicies"]>>;
    try {
      if (!sessionId) { sessionId = await repository.startSession(); history = []; yield { type: "session", id: sessionId }; }
      else history = replayableHistory(await repository.messages(sessionId));
      policies = await repository.approvedPolicies();
      // Best effort: who is asking is for the admin to see; it must never block the answer.
      if (input.visitorId) await repository.linkVisitor(sessionId, input.visitorId).catch(() => undefined);
      const content: Anthropic.ContentBlockParam[] = [{ type: "text", text: input.message }];
      await repository.append(sessionId, "user", content);
      history.push({ role: "user", content });
    } catch (error) {
      yield { type: "error", message: customerErrorMessage(error) };
      return;
    }

    let wroteText = false;
    for (let call = 0; call < MAX_CUSTOMER_MODEL_CALLS; call++) {
      const modelCall = streamModelCall(this.deps.model, {
        model: this.deps.modelId,
        max_tokens: MAX_OUTPUT_TOKENS,
        // Base prompt and policies are cached; the top-level breakpoint also caches the growing conversation.
        system: [{ type: "text", text: CUSTOMER_SYSTEM_PROMPT }, { type: "text", text: policiesBlock(policies), cache_control: { type: "ephemeral" } }],
        cache_control: { type: "ephemeral" },
        tools: CUSTOMER_TOOLS,
        output_config: { effort: "low" },
        messages: history,
      });
      let startedCall = false;
      let step = await modelCall.next();
      while (!step.done) {
        yield { type: "text", delta: wroteText && !startedCall ? `\n\n${step.value}` : step.value };
        wroteText = true; startedCall = true;
        step = await modelCall.next();
      }
      const { message, failure } = step.value;
      if (failure || !message) { yield { type: "error", message: modelErrorMessage(failure) }; return; }

      try {
        await repository.append(sessionId, "assistant", message.content, { input: message.usage.input_tokens, output: message.usage.output_tokens });
      } catch (error) { yield { type: "error", message: customerErrorMessage(error) }; return; }
      history.push({ role: "assistant", content: message.content });

      if (message.stop_reason === "refusal") { yield { type: "error", message: "No puedo ayudarte con eso. ¿Te ayudo con otra cosa sobre " + brand.name + "?" }; return; }
      const toolCalls = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (message.stop_reason !== "tool_use" || toolCalls.length === 0) { yield { type: "done" }; return; }

      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const toolCall of toolCalls) {
        yield { type: "tool", name: toolCall.name };
        const outcome = await this.execute(toolCall);
        results.push({ type: "tool_result", tool_use_id: toolCall.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
      }
      try { await repository.append(sessionId, "user", results); }
      catch (error) { yield { type: "error", message: customerErrorMessage(error) }; return; }
      history.push({ role: "user", content: results });
    }
    yield { type: "error", message: "No pude terminar la respuesta. ¿Puedes reformular tu pregunta?" };
  }

  private async execute(call: Anthropic.ToolUseBlock): Promise<{ content: string; isError?: boolean }> {
    if (call.name === UNRESOLVED_TOOL) {
      return unresolvedInput.safeParse(call.input).success
        ? { content: "Registrado para el equipo. Responde al visitante con honestidad que no tienes esa información y sugiere el camino dentro de la plataforma." }
        : { isError: true, content: "Pregunta o motivo inválidos." };
    }
    if (call.name !== "consultar_catalogo") return { isError: true, content: `Herramienta desconocida: ${call.name}.` };
    try {
      const parsed = catalogInput.safeParse(call.input);
      if (!parsed.success) return { isError: true, content: "Rubro o comuna inválidos." };
      const categories = await this.deps.catalog.listCategories();
      const slug = parsed.data.rubro.trim().toLowerCase();
      const category = slug ? categories.find((c) => c.slug === slug) : undefined;
      if (slug && !category) return { isError: true, content: `No existe el rubro «${parsed.data.rubro}». Rubros: ${categories.map((c) => c.slug).join(", ")}.` };
      const city = parsed.data.comuna.trim();
      const technicians = await this.deps.catalog.search({ categoryId: category?.id, city: city || undefined, verifiedOnly: true, sort: "recommended" });
      return { content: JSON.stringify({
        rubros: categories.map((c) => ({ slug: c.slug, nombre: c.name, tecnicos: c.technicianCount })),
        tecnicos: technicians.slice(0, 8).map((t) => ({ nombre: t.displayName, enlace: `/tecnicos/${t.slug}`, rubros: t.categoryNames ?? [], comuna: t.city, experienciaAnios: t.yearsOfExperience, valorReferencialClp: t.startingPriceClp, calificacion: t.metrics.reviewCount ? t.metrics.rating : null, calificaciones: t.metrics.reviewCount })),
      }) };
    } catch {
      return { isError: true, content: "El catálogo no está disponible ahora." };
    }
  }
}
