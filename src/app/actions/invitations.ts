"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";

export interface InvitationResult { readonly ok: boolean; readonly message: string }

const requestId = z.string().uuid();

/** Customer: open a directed request to the rest of the trade (after a decline or 24 hours without an answer; the database checks it). */
export async function openDirectedRequest(raw: unknown): Promise<InvitationResult> {
  const user = await getServerAuthenticatedUser();
  if (!user || user.role !== "customer") return { ok: false, message: "Esta acción requiere tu cuenta de cliente." };
  const parsed = requestId.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Solicitud inválida." };
  const client = await getSupabaseServerClient();
  const { error } = await client.rpc("marketplace_open_request", { target_request: parsed.data });
  if (error) return { ok: false, message: error.code === "PT409" ? "Todavía no puedes abrirla: el técnico aún tiene tiempo para responder." : "No pudimos abrir la solicitud. Inténtalo nuevamente." };
  revalidatePath(`/cliente/solicitudes/${parsed.data}`);
  return { ok: true, message: "Listo: ahora los demás técnicos del rubro en tu comuna pueden enviarte propuestas." };
}

const declineInput = z.object({ requestId, reason: z.string().trim().min(3).max(500) });

/** Technician: decline a request that was asked to them first. */
export async function declineInvitation(raw: unknown): Promise<InvitationResult> {
  const user = await getServerAuthenticatedUser();
  if (!user || user.role !== "technician") return { ok: false, message: "Esta acción requiere tu cuenta de técnico." };
  const parsed = declineInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Cuéntale al cliente brevemente por qué (mínimo 3 caracteres)." };
  const client = await getSupabaseServerClient();
  const { error } = await client.rpc("marketplace_decline_invitation", { target_request: parsed.data.requestId, reason: parsed.data.reason });
  if (error) return { ok: false, message: "No pudimos registrar tu respuesta. Puede que ya hayas respondido." };
  revalidatePath("/tecnico/oportunidades");
  revalidatePath("/tecnico");
  return { ok: true, message: "Le avisamos al cliente. Podrá pedir propuestas a otros técnicos." };
}
