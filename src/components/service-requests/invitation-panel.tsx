import { OpenRequestButton } from "@/components/service-requests/invitation-actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RequestInvitation } from "@/domain/entities/request-invitation";

const dateFormatter = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" });

/** What the customer sees on a directed request: who was asked, their answer, and whether it can be opened to others. */
export function InvitationPanel({ requestId, invitation }: { readonly requestId: string; readonly invitation: RequestInvitation }) {
  const name = invitation.technicianName;
  let status: string;
  if (invitation.openedAt) status = `Abriste la solicitud a otros técnicos del rubro. ${name} ${invitation.declinedAt ? "no pudo atenderla" : "también puede responder"}.`;
  else if (invitation.quotedAt) status = `${name} te envió una propuesta. Revísala más abajo.`;
  else if (invitation.declinedAt) status = `${name} no puede atenderla${invitation.declineReason ? `: «${invitation.declineReason}»` : "."}`;
  else if (invitation.canOpen) status = `${name} no respondió dentro de 24 horas.`;
  else status = `Solo ${name} ve tu solicitud hasta el ${dateFormatter.format(new Date(invitation.expiresAt))}.`;
  return (
    <Card className="mt-6">
      <CardHeader><CardTitle>Cotización pedida a {name}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="leading-7">{status}</p>
        {invitation.canOpen ? <OpenRequestButton requestId={requestId} /> : null}
      </CardContent>
    </Card>
  );
}
