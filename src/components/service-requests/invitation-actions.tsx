"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { declineInvitation, openDirectedRequest } from "@/app/actions/invitations";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";

/** Customer: open a directed request to the rest of the trade. */
export function OpenRequestButton({ requestId }: { readonly requestId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="space-y-3">
      <Button loading={pending} onClick={() => start(async () => { const r = await openDirectedRequest(requestId); setResult(r); if (r.ok) router.refresh(); })} type="button">Abrir a otros técnicos del rubro</Button>
      {result ? <Alert tone={result.ok ? "success" : "danger"}>{result.message}</Alert> : null}
    </div>
  );
}

/** Technician: decline a request asked to them first, telling the customer why. */
export function DeclineInvitationForm({ requestId }: { readonly requestId: string }) {
  const id = useId();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  if (result?.ok) return <Alert tone="success">{result.message}</Alert>;
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); start(async () => { const r = await declineInvitation({ requestId, reason }); setResult(r); if (r.ok) router.refresh(); }); }}>
      <Field htmlFor={`${id}-reason`} label="¿No puedes atenderla? Cuéntale al cliente por qué">
        <Textarea id={`${id}-reason`} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="Ej. Sin disponibilidad esta semana" value={reason} />
      </Field>
      {result ? <Alert tone="danger">{result.message}</Alert> : null}
      <Button loading={pending} size="sm" type="submit" variant="outline">No puedo atenderla</Button>
    </form>
  );
}
