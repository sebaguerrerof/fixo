import type { PendingInvitation, RequestInvitation } from "@/domain/entities/request-invitation";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { asRecord, asRecords, asString } from "@/repositories/supabase/supabase-helpers";

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

export function mapInvitation(value: unknown): RequestInvitation | null {
  if (!value || typeof value !== "object") return null;
  const row = asRecord(value);
  return {
    technicianName: asString(row.technicianName, "Técnico"), technicianSlug: text(row.technicianSlug), invitedAt: asString(row.invitedAt),
    expiresAt: asString(row.expiresAt), quotedAt: text(row.quotedAt), declinedAt: text(row.declinedAt), declineReason: text(row.declineReason),
    openedAt: text(row.openedAt), canOpen: row.canOpen === true,
  };
}

/** Invitation of a request, visible only to its customer and the invited technician. Null when the request is not directed. */
export async function loadInvitation(requestId: string): Promise<RequestInvitation | null> {
  const client = await getSupabaseServerClient();
  const { data, error } = await client.rpc("marketplace_invitation", { target_request: requestId });
  if (error) throw new Error("No pudimos cargar la invitación");
  return mapInvitation(data);
}

/** Pending invitations of the signed-in technician. */
export async function loadMyInvitations(): Promise<readonly PendingInvitation[]> {
  const client = await getSupabaseServerClient();
  const { data, error } = await client.rpc("marketplace_my_invitations");
  if (error) throw new Error("No pudimos cargar tus invitaciones");
  return asRecords(data).map((row) => ({ requestId: asString(row.requestId), title: asString(row.title), invitedAt: asString(row.invitedAt), expiresAt: asString(row.expiresAt) }));
}
