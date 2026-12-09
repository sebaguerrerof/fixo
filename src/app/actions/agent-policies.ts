"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { AGENT_POLICY_CATEGORIES, type AgentPolicy } from "@/domain/agent/agent-policy";
import { toChatTranscript, type ChatBubble } from "@/domain/agent/chat-transcript";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { agentErrorMessage, SupabaseAgentRepository } from "@/services/agent/agent-repository";

export type PolicyActionResult = { readonly ok: true; readonly policy: AgentPolicy; readonly message: string } | { readonly ok: false; readonly message: string };

const decideInput = z.object({ id: z.string().uuid(), decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(1000).optional(), revision: z.number().int().positive() });
const editInput = z.object({ id: z.string().uuid(), title: z.string().trim().min(5).max(120), category: z.enum(AGENT_POLICY_CATEGORIES), body: z.string().trim().min(20).max(4000), revision: z.number().int().positive() });

async function isSuperadmin() {
  return (await getServerAuthenticatedUser())?.role === "superadmin";
}
const denied = { ok: false, message: "Solo un superadministrador puede usar el agente." } as const;

/** Superadmin only; the database checks it again, records the decision and rejects stale revisions. */
export async function decideAgentPolicy(raw: unknown): Promise<PolicyActionResult> {
  if (!(await isSuperadmin())) return denied;
  const parsed = decideInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "La decisión no es válida." };
  try {
    const policy = await new SupabaseAgentRepository().decidePolicy(parsed.data.id, parsed.data.decision, parsed.data.note || null, parsed.data.revision);
    revalidatePath("/admin/agente");
    return { ok: true, policy, message: policy.status === "approved" ? "Política aprobada." : "Política rechazada." };
  } catch (error) {
    return { ok: false, message: agentErrorMessage(error) };
  }
}

/** Editing always sends the policy back to «propuesta»: a changed text needs a new decision. */
export async function editAgentPolicy(raw: unknown): Promise<PolicyActionResult> {
  if (!(await isSuperadmin())) return denied;
  const parsed = editInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Revisa el título (5 a 120 caracteres) y el texto (20 a 4000 caracteres)." };
  try {
    const { id, revision, ...draft } = parsed.data;
    const policy = await new SupabaseAgentRepository().editPolicy(id, draft, revision);
    revalidatePath("/admin/agente");
    return { ok: true, policy, message: "Cambios guardados. La política vuelve a quedar como propuesta." };
  } catch (error) {
    return { ok: false, message: agentErrorMessage(error) };
  }
}

export async function loadAgentConversation(raw: unknown): Promise<{ readonly ok: true; readonly bubbles: ChatBubble[] } | { readonly ok: false; readonly message: string }> {
  if (!(await isSuperadmin())) return denied;
  const id = z.string().uuid().safeParse(raw);
  if (!id.success) return { ok: false, message: "Conversación inválida." };
  try {
    return { ok: true, bubbles: toChatTranscript(await new SupabaseAgentRepository().listMessages(id.data)) };
  } catch (error) {
    return { ok: false, message: agentErrorMessage(error) };
  }
}
