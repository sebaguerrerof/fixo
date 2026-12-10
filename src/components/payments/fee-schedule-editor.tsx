"use client";
import { useId, useMemo, useState } from "react";
import { publishFeePolicy } from "@/app/actions/payments";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxRow, Field, Input, Textarea } from "@/components/ui/field";
import { DEFAULT_EXAMPLE_TICKET_CLP, economicsFor, EXAMPLE_TICKET_CLP, ESTIMATE_ASSUMPTIONS, type FeeSchedule } from "@/domain/payments/fee-schedule";
import { formatBasisPoints, percentToBasisPoints } from "@/domain/payments/presentation";
import { formatClp } from "@/lib/utils";

const wholePercentToBp = (v: string): number | null => (/^\d{1,3}$/.test(v.trim()) && Number(v) <= 100 ? Number(v) * 100 : null);
const clpOrNull = (v: string): number | null => (/^\d{1,8}$/.test(v.trim()) ? Number(v) : null);
const pct = (bp: number) => formatBasisPoints(bp).replace(" %", "");
const dateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

/** Superadmin only (the DB enforces it again). The customer pays the fee on top; the technician always receives the full agreed amount. */
export function FeeScheduleEditor({ schedule }: { readonly schedule: FeeSchedule }) {
  const id = useId(), c = schedule.current;
  const initial = useMemo(() => Object.fromEntries(schedule.categories.map((k) => [k.id, pct(schedule.categoryFees.find((f) => f.categoryId === k.id)?.feeBasisPoints ?? c.feeBasisPoints)])), [schedule, c.feeBasisPoints]);
  const [rates, setRates] = useState<Record<string, string>>(initial);
  const [def, setDef] = useState(pct(c.feeBasisPoints)), [min, setMin] = useState(String(c.minFeeClp)), [max, setMax] = useState(c.maxFeeClp === null ? "" : String(c.maxFeeClp));
  const [share, setShare] = useState(String(c.shareCapBp / 100)), [disc, setDisc] = useState(String(c.launchDiscountBp / 100)), [until, setUntil] = useState(dateInput(c.launchUntil));
  const [reason, setReason] = useState(""), [pending, setPending] = useState(false), [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const defBp = percentToBasisPoints(def), minClp = clpOrNull(min), maxClp = max.trim() === "" ? null : clpOrNull(max), shareBp = wholePercentToBp(share), discBp = wholePercentToBp(disc);
  const rateBps = schedule.categories.map((k) => ({ id: k.id, name: k.name, bp: percentToBasisPoints(rates[k.id] ?? "") }));
  const maxOk = maxClp === null ? max.trim() === "" : minClp !== null && maxClp >= Math.max(minClp, 1);
  const untilOk = discBp === 0 || (until !== "" && new Date(`${until}T23:59:59`).getTime() > Date.now());
  const valid = defBp !== null && minClp !== null && maxOk && shareBp !== null && shareBp >= 100 && discBp !== null && untilOk && rateBps.every((r) => r.bp !== null) && reason.trim().length >= 10;

  const rows = [...rateBps.map((r) => ({ key: r.id, label: r.name, bp: r.bp, ticket: EXAMPLE_TICKET_CLP[r.id] ?? DEFAULT_EXAMPLE_TICKET_CLP })), { key: "otros", label: "Otros rubros (sin tarifa propia)", bp: defBp, ticket: DEFAULT_EXAMPLE_TICKET_CLP }];
  const econ = (bp: number | null, ticket: number) => (bp === null || minClp === null || shareBp === null || discBp === null || !maxOk) ? null
    : economicsFor(ticket, { basisPoints: bp, minFeeClp: minClp, maxFeeClp: maxClp, shareCapBp: shareBp, discountBp: 0 }, discBp);

  return <form className="space-y-5 rounded-lg border border-border bg-card p-4" onSubmit={async (event) => {
    event.preventDefault(); if (pending || !valid) return; setPending(true);
    try {
      const r = await publishFeePolicy({ expectedVersion: c.version, defaultBasisPoints: defBp, categoryFees: rateBps.map((x) => ({ categoryId: x.id, basisPoints: x.bp })), minFeeClp: minClp, maxFeeClp: maxClp, shareCapBp: shareBp,
        launchDiscountBp: discBp, launchUntil: discBp === 0 ? null : new Date(`${until}T23:59:59`).toISOString(), reason });
      setResult({ ok: r.ok, text: r.message }); if (r.ok) window.location.reload();
    } catch { setResult({ ok: false, text: "No se confirmó la respuesta. Actualiza la página antes de reintentar." }); } finally { setPending(false); }
  }}>
    <div className="space-y-1">
      <h2 className="text-xl">Tarifa de servicio por rubro</h2>
      <p className="text-sm leading-6 text-muted-foreground">Versión vigente: {c.version}. La paga el cliente encima del importe del técnico; el técnico recibe el 100 % de lo acordado. El cambio sólo afecta órdenes nuevas.</p>
    </div>
    <fieldset className="min-w-0 space-y-5" disabled={pending}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-sm">
          <caption className="sr-only">Tarifa por rubro y simulación con un ticket de ejemplo</caption>
          <thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 pr-3 font-medium" scope="col">Rubro</th><th className="py-2 pr-3 font-medium" scope="col">% al cliente</th><th className="py-2 pr-3 text-right font-medium" scope="col">Ticket de ejemplo</th><th className="py-2 pr-3 text-right font-medium" scope="col">Tarifa</th><th className="py-2 pr-3 text-right font-medium" scope="col">Total cliente</th><th className="py-2 pr-3 text-right font-medium" scope="col">Tarifa en lanzamiento</th><th className="py-2 text-right font-medium" scope="col">Neto estimado</th></tr></thead>
          <tbody>{rows.map((row) => { const e = econ(row.bp, row.ticket), isOther = row.key === "otros"; return <tr className="border-b last:border-0" key={row.key}>
            <th className="py-2 pr-3 text-left font-medium" scope="row">{row.label}</th>
            <td className="py-2 pr-3">{isOther ? <span>{def || "—"} %</span> : <Input aria-label={`Porcentaje de ${row.label}`} className="w-24" inputMode="decimal" onChange={(ev) => setRates((p) => ({ ...p, [row.key]: ev.target.value }))} value={rates[row.key] ?? ""} />}</td>
            <td className="py-2 pr-3 text-right">{formatClp(row.ticket)}</td><td className="py-2 pr-3 text-right">{e ? formatClp(e.feeClp) : "—"}</td><td className="py-2 pr-3 text-right">{e ? formatClp(e.customerTotalClp) : "—"}</td>
            <td className="py-2 pr-3 text-right">{e ? formatClp(e.launchFeeClp) : "—"}</td><td className="py-2 text-right">{e ? formatClp(e.estimatedNetClp) : "—"}</td></tr>; })}</tbody>
        </table>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Los tickets son ejemplos de la hoja «Comisiones». El neto estimado descuenta IVA ({formatBasisPoints(ESTIMATE_ASSUMPTIONS.ivaBasisPoints)}) y costo de pasarela ({formatBasisPoints(ESTIMATE_ASSUMPTIONS.gatewayBasisPoints)} del total): son supuestos por confirmar, no datos contables ni cobros.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field error={defBp === null ? "Entre 0 y 20, hasta 2 decimales." : undefined} htmlFor={`${id}-def`} hint="Se usa en los rubros sin tarifa propia (por ejemplo «Otros»)." label="Porcentaje por defecto"><Input id={`${id}-def`} inputMode="decimal" onChange={(e) => setDef(e.target.value)} value={def} /></Field>
        <Field error={minClp === null ? "Ingresa pesos enteros." : undefined} htmlFor={`${id}-min`} hint="Si el porcentaje da menos, se cobra esto." label="Tarifa mínima (CLP)"><Input id={`${id}-min`} inputMode="numeric" onChange={(e) => setMin(e.target.value)} value={min} /></Field>
        <Field error={maxOk ? undefined : "Debe ser mayor o igual que la mínima, o quedar vacío."} htmlFor={`${id}-max`} hint="Vacío = sin tope." label="Tarifa máxima (CLP)"><Input id={`${id}-max`} inputMode="numeric" onChange={(e) => setMax(e.target.value)} value={max} /></Field>
        <Field error={shareBp === null || shareBp < 100 ? "Entre 1 y 100." : undefined} htmlFor={`${id}-share`} hint="Un trabajo chico nunca paga más que este porcentaje de su importe." label="Tarifa máxima sobre el importe (%)"><Input id={`${id}-share`} inputMode="numeric" onChange={(e) => setShare(e.target.value)} value={share} /></Field>
        <Field error={discBp === null ? "Entre 0 y 100." : undefined} htmlFor={`${id}-disc`} hint="0 = sin descuento. La tarifa mínima prevalece sobre el descuento." label="Descuento de lanzamiento (%)"><Input id={`${id}-disc`} inputMode="numeric" onChange={(e) => setDisc(e.target.value)} value={disc} /></Field>
        <Field error={untilOk ? undefined : "Indica una fecha futura."} htmlFor={`${id}-until`} hint="Se fija al habilitar pagos reales; después de esa fecha no se descuenta." label="El descuento termina el"><Input disabled={discBp === 0} id={`${id}-until`} onChange={(e) => setUntil(e.target.value)} type="date" value={until} /></Field>
      </div>
      <Field htmlFor={`${id}-reason`} label="Motivo (obligatorio, queda en el historial)"><Textarea id={`${id}-reason`} maxLength={1000} minLength={10} onChange={(e) => setReason(e.target.value)} required value={reason} /></Field>
      <CheckboxRow className="items-start"><Checkbox required />Confirmo que estas tarifas se aplicarán a las nuevas órdenes y que las ya creadas no cambian.</CheckboxRow>
      <Button disabled={!valid} loading={pending} type="submit">Publicar nueva versión</Button>
    </fieldset>
    {result ? <div aria-live="polite" className="break-words"><Alert tone={result.ok ? "success" : "danger"}>{result.text}</Alert></div> : null}
  </form>;
}
