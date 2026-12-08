"use client";
import { useId, useState } from "react";

import { setPaymentsSandboxOpen } from "@/app/actions/marketplace-settings";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxRow, Field, Textarea } from "@/components/ui/field";

/** Superadmin only. Opens or closes Flow Sandbox payments ("modo prueba") for every customer. */
export function SandboxSwitchForm({ open }: { readonly open: boolean }) {
  const id = useId();
  const [reason, setReason] = useState(""), [pending, setPending] = useState(false), [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  return <form className="space-y-4 rounded-lg border border-border bg-card p-4" onSubmit={async (event) => {
    event.preventDefault(); if (pending) return; setPending(true);
    try { const r = await setPaymentsSandboxOpen({ enabled: !open, reason }); setResult({ ok: r.ok, text: r.message }); if (r.ok) window.location.reload(); }
    catch { setResult({ ok: false, text: "No se confirmó la respuesta. Actualiza la página antes de reintentar." }); } finally { setPending(false); }
  }}>
    <h3 className="text-xl">{open ? "Cerrar los pagos en modo prueba" : "Abrir los pagos en modo prueba"}</h3>
    <p className="text-sm leading-6 text-muted-foreground">{open
      ? "Los clientes dejarán de poder iniciar pagos. Los trabajos ya creados con pago requerido conservan su regla y los ya pagados siguen su curso."
      : "Cualquier cliente podrá pagar con Flow Sandbox (sin dinero real) y los trabajos nuevos exigirán ese pago antes de ejecutarse. Se mostrará el aviso «Modo prueba» a clientes y técnicos."}</p>
    <fieldset className="min-w-0 space-y-3" disabled={pending}>
      <Field htmlFor={`${id}-reason`} label="Motivo (obligatorio, queda en el historial)"><Textarea id={`${id}-reason`} maxLength={1000} minLength={10} name="reason" onChange={(e) => setReason(e.target.value)} required value={reason} /></Field>
      <CheckboxRow className="items-start"><Checkbox name="confirm" required />{open ? "Confirmo que quiero cerrar los pagos en modo prueba." : "Confirmo que los pagos serán de prueba y que clientes y técnicos verán el aviso."}</CheckboxRow>
      <Button loading={pending} type="submit" variant={open ? "outline" : "default"}>{open ? "Cerrar pagos de prueba" : "Abrir pagos de prueba"}</Button>
    </fieldset>
    {result ? <div aria-live="polite" className="break-words"><Alert tone={result.ok ? "success" : "danger"}>{result.text}</Alert></div> : null}
  </form>;
}
