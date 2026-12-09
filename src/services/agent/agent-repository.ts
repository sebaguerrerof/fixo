import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { parseAgentPolicies, parseAgentPolicy, type AgentPolicy, type AgentPolicyStatus, type PolicyDraft } from "@/domain/agent/agent-policy";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";

/** A database refusal with a stable code, mapped to a Spanish message by the caller. */
export class AgentRepositoryError extends Error {
  constructor(readonly code: string | null, message: string) { super(message); this.name = "AgentRepositoryError"; }
}

export interface AgentConversation { readonly id: string; readonly title: string; readonly createdAt: string; readonly updatedAt: string }
export interface StoredAgentMessage { readonly id: number; readonly role: "user" | "assistant"; readonly content: Anthropic.ContentBlockParam[]; readonly createdAt: string }

export interface AgentRepository {
  listConversations(): Promise<readonly AgentConversation[]>;
  startConversation(title: string): Promise<string>;
  listMessages(conversationId: string): Promise<readonly StoredAgentMessage[]>;
  appendMessage(conversationId: string, role: "user" | "assistant", content: readonly unknown[], usage?: { readonly input: number; readonly output: number }): Promise<void>;
  listPolicies(status?: AgentPolicyStatus): Promise<readonly AgentPolicy[]>;
  proposePolicy(conversationId: string | null, draft: PolicyDraft): Promise<AgentPolicy>;
  decidePolicy(id: string, decision: "approved" | "rejected", note: string | null, expectedRevision: number): Promise<AgentPolicy>;
  editPolicy(id: string, draft: Omit<PolicyDraft, "rationale">, expectedRevision: number): Promise<AgentPolicy>;
}

const conversationSchema = z.object({ id: z.string().uuid(), title: z.string(), createdAt: z.string(), updatedAt: z.string() });
const messageSchema = z.object({ id: z.number().int(), role: z.enum(["user", "assistant"]), content: z.array(z.record(z.string(), z.unknown())).min(1), createdAt: z.string() });

/** Every call runs with the signed-in user's session; the database requires a superadmin on each RPC. */
export class SupabaseAgentRepository implements AgentRepository {
  private async rpc(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const client = await getSupabaseServerClient();
    const { data, error } = await client.rpc(name, args);
    if (error) throw new AgentRepositoryError(error.code ?? null, error.message);
    return data;
  }

  async listConversations() {
    const data = await this.rpc("admin_agent_conversations");
    return Array.isArray(data) ? data.flatMap((row) => { const p = conversationSchema.safeParse(row); return p.success ? [p.data] : []; }) : [];
  }

  async startConversation(title: string) {
    const data = await this.rpc("admin_agent_conversation_start", { conversation_title: title });
    return z.string().uuid().parse(data);
  }

  async listMessages(conversationId: string) {
    const data = await this.rpc("admin_agent_conversation_messages", { target: conversationId });
    if (!Array.isArray(data)) return [];
    // Content blocks are stored exactly as the API returned them and are replayed unchanged.
    return data.flatMap((row) => { const p = messageSchema.safeParse(row); return p.success ? [{ ...p.data, content: p.data.content as unknown as Anthropic.ContentBlockParam[] }] : []; });
  }

  async appendMessage(conversationId: string, role: "user" | "assistant", content: readonly unknown[], usage?: { readonly input: number; readonly output: number }) {
    await this.rpc("admin_agent_message_append", { target: conversationId, message_role: role, message_content: content, used_input_tokens: usage?.input ?? null, used_output_tokens: usage?.output ?? null });
  }

  async listPolicies(status?: AgentPolicyStatus) {
    return parseAgentPolicies(await this.rpc("admin_agent_policies", { status_filter: status ?? null }));
  }

  async proposePolicy(conversationId: string | null, draft: PolicyDraft) {
    const policy = parseAgentPolicy(await this.rpc("admin_agent_policy_propose", { source_conversation: conversationId, policy_title: draft.title, policy_category: draft.category, policy_body: draft.body, policy_rationale: draft.rationale ?? null }));
    if (!policy) throw new AgentRepositoryError(null, "Respuesta inválida al proponer la política.");
    return policy;
  }

  async decidePolicy(id: string, decision: "approved" | "rejected", note: string | null, expectedRevision: number) {
    const policy = parseAgentPolicy(await this.rpc("admin_agent_policy_decide", { target: id, decision, note, expected_revision: expectedRevision }));
    if (!policy) throw new AgentRepositoryError(null, "Respuesta inválida al decidir la política.");
    return policy;
  }

  async editPolicy(id: string, draft: Omit<PolicyDraft, "rationale">, expectedRevision: number) {
    const policy = parseAgentPolicy(await this.rpc("admin_agent_policy_edit", { target: id, policy_title: draft.title, policy_category: draft.category, policy_body: draft.body, expected_revision: expectedRevision }));
    if (!policy) throw new AgentRepositoryError(null, "Respuesta inválida al editar la política.");
    return policy;
  }
}

/** Spanish messages for the database refusals the builder can hit. */
export function agentErrorMessage(error: unknown): string {
  if (!(error instanceof AgentRepositoryError)) return "No pudimos completar la acción. Intenta de nuevo.";
  switch (error.code) {
    case "42501": return "Solo un superadministrador puede usar el agente.";
    case "P0429": return error.message.includes("propuestas") ? "Hay demasiadas propuestas pendientes. Aprueba o rechaza algunas antes de seguir." : "Llegaste al límite de uso del agente (40 mensajes por hora o 300 por día). Intenta más tarde.";
    case "23505": return "Ya existe una política con ese título.";
    case "PT409": return "La política cambió mientras la revisabas. Actualiza la página.";
    case "P0002": return "No encontramos esa conversación o política.";
    default: return "No pudimos completar la acción. Intenta de nuevo.";
  }
}
