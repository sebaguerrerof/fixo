"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { approveTechnician, decideProfessionalApplication, reviewProfessionalDocument } from "@/app/admin/postulaciones/actions";
import { applyRequirements } from "@/app/admin/requisitos/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxRow, Field, Input, Select, Textarea } from "@/components/ui/field";
import { brand } from "@/design-system/brand";
import type { Category } from "@/domain/technicians/requirement-import";

export function ProfessionalDecisionForm({ target, revision, documentId, state, blockers = [], inspection }: { target?: string; revision?: number; documentId?: string; state?: string; blockers?: readonly string[]; inspection?: string }) {
  const uninspected = Boolean(documentId && inspection && inspection !== "clean");
  const id = useId();
  const [saving, setPending] = useState(false), [message, setMessage] = useState("");
  const [refreshing, startTransition] = useTransition();
  const pending = saving || refreshing;
  const router = useRouter();
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); const data = new FormData(e.currentTarget); setPending(true);
      try {
        const result = documentId
          ? await reviewProfessionalDocument({ document_id: documentId, decision: data.get("decision"), reason: data.get("reason") })
          : await decideProfessionalApplication({ target, expected_revision: revision, decision: data.get("decision"), reason: data.get("reason"), operation_id: crypto.randomUUID() });
        setMessage(result.message); if (result.ok) startTransition(() => router.refresh());
      } catch { setMessage("No pudimos completar la revisión."); } finally { setPending(false); }
    }}>
      {!documentId && state !== "approved" && blockers.length ? (
        <Alert title="Aún no se puede aprobar" tone="warning">
          <ul className="list-disc space-y-1 pl-4">{blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
        </Alert>
      ) : null}
      {uninspected ? (
        <Alert tone="warning">{inspection === "unsafe" ? "La inspección rechazó este archivo; no se puede aprobar." : "La inspección aún no termina (puede tardar unos 10 minutos). Recarga la página para ver el resultado."}</Alert>
      ) : null}
      <Field htmlFor={`${id}-decision`} label="Decisión">
        <Select disabled={pending} id={`${id}-decision`} name="decision" required>
          <option value="">Selecciona una decisión</option>
          {documentId ? <><option disabled={uninspected} value="approved">Aprobar documento</option><option value="rejected">Rechazar documento</option></>
            : state === "approved" ? <option value="suspended">Suspender profesionalmente</option>
            : <><option value="needs_information">Solicitar antecedentes</option><option disabled={blockers.length > 0} value="approved">Aprobar y publicar</option><option value="rejected">Rechazar postulación</option></>}
        </Select>
      </Field>
      <Field htmlFor={`${id}-reason`} label="Motivo de la decisión"><Textarea disabled={pending} id={`${id}-reason`} maxLength={1000} minLength={3} name="reason" required /></Field>
      <Button disabled={pending} loading={pending} type="submit">Registrar revisión</Button>
      {message ? <div aria-live="polite"><Alert tone="info">{message}</Alert></div> : null}
    </form>
  );
}

/** La aprobación normal: el administrador mira la cédula y aprueba documentos y postulación con un solo botón. */
export function QuickApproval({ target, revision, documents, blockers, includesPhoto }: { target: string; revision: number; documents: readonly string[]; blockers: readonly string[]; includesPhoto: boolean }) {
  const [saving, setPending] = useState(false), [message, setMessage] = useState("");
  const [refreshing, startTransition] = useTransition();
  const pending = saving || refreshing;
  const router = useRouter();
  async function approve() {
    setPending(true); setMessage("");
    try {
      const result = await approveTechnician({ target, expected_revision: revision, documents: [...documents], operation_id: crypto.randomUUID() });
      setMessage(result.message); startTransition(() => router.refresh());
    } catch { setMessage("No pudimos completar la aprobación."); } finally { setPending(false); }
  }
  return (
    <div className="space-y-3">
      {blockers.length ? (
        <Alert title="Aún no se puede aprobar" tone="warning">
          <ul className="list-disc space-y-1 pl-4">{blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
        </Alert>
      ) : (
        <p className="text-sm text-muted-foreground">Mira la cédula en esta página. Si está bien, aprueba: se aprueba{includesPhoto ? "n la cédula y la foto" : " la cédula"} y el perfil queda publicado.</p>
      )}
      <Button className="w-full" disabled={pending || blockers.length > 0} loading={pending} onClick={() => { void approve(); }} type="button">Aprobar y publicar</Button>
      {message ? <div aria-live="polite"><Alert tone="info">{message}</Alert></div> : null}
    </div>
  );
}

export function RequirementVersionForm({ category, categories = [] }: { category: string; categories?: readonly Category[] }) {
  const id = useId();
  const [saving, setPending] = useState(false), [message, setMessage] = useState("");
  const [refreshing, startTransition] = useTransition();
  const pending = saving || refreshing;
  const router = useRouter();
  const [targets, setTargets] = useState<readonly string[]>([category]);
  const all = categories.length > 0 && targets.length === categories.length;
  return (
    <form className="space-y-4 rounded-lg border border-border bg-card p-5" onSubmit={async (e) => {
      e.preventDefault(); const data = new FormData(e.currentTarget);
      if (!targets.length) { setMessage("Selecciona al menos un rubro."); return; }
      if (targets.length > 1 && !window.confirm(`Se guardará este requisito en ${targets.length} rubros. Los perfiles aprobados de esos rubros dejan de publicarse hasta una nueva revisión. ¿Continuar?`)) return;
      setPending(true);
      try {
        const requirement = { key: data.get("key"), requirement_kind: data.get("kind"), is_required: data.get("required") === "on", document_kind: data.get("documentType"), description: data.get("description"), source_url: data.get("source") || null };
        const result = await applyRequirements({ reason: data.get("reason"), requirements: targets.map((target) => ({ category: target, ...requirement })) });
        setMessage(result.message); if (result.ok) startTransition(() => router.refresh());
      } catch { setMessage("No pudimos guardar el requisito."); } finally { setPending(false); }
    }}>
      <h2 className="text-2xl">Crear requisito o nueva versión</h2>
      <p className="text-sm leading-6 text-muted-foreground">La misma clave crea la siguiente versión. Una fuente enlazada debe ser revisada por {brand.name} antes de declarar un requisito legal confirmado.</p>
      {categories.length ? (
        <fieldset className="space-y-1">
          <legend className="text-sm font-semibold">Aplicar a los rubros</legend>
          <CheckboxRow><Checkbox checked={all} onChange={(e) => setTargets(e.target.checked ? categories.map((item) => item.id) : [category])} />Todos los rubros</CheckboxRow>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {categories.map((item) => (
              <CheckboxRow key={item.id}><Checkbox checked={targets.includes(item.id)} onChange={(e) => setTargets((previous) => e.target.checked ? [...previous, item.id] : previous.filter((value) => value !== item.id))} />{item.name}</CheckboxRow>
            ))}
          </div>
        </fieldset>
      ) : null}
      <Field htmlFor={`${id}-key`} label="Clave del requisito"><Input id={`${id}-key`} maxLength={60} name="key" pattern="(?:[a-z0-9]|-){2,60}" placeholder="antecedente-identidad" required /></Field>
      <Field htmlFor={`${id}-kind`} label="Clasificación">
        <Select id={`${id}-kind`} name="kind"><option value="internal">Criterio interno {brand.name}</option><option value="optional">Información opcional</option><option value="legal">Requisito legal confirmado</option></Select>
      </Field>
      <CheckboxRow><Checkbox name="required" />Obligatorio para publicar</CheckboxRow>
      <Field htmlFor={`${id}-doc`} label="Tipo de documento">
        <Select id={`${id}-doc`} name="documentType"><option value="identity">Identidad</option><option value="certificate">Certificado</option><option value="license">Licencia</option><option value="other">Otro</option></Select>
      </Field>
      <Field htmlFor={`${id}-description`} label="Descripción del criterio"><Textarea id={`${id}-description`} maxLength={1000} minLength={3} name="description" required /></Field>
      <Field htmlFor={`${id}-source`} label="Fuente oficial HTTPS, obligatoria para requisitos legales"><Input id={`${id}-source`} maxLength={1000} name="source" type="url" /></Field>
      <Field htmlFor={`${id}-reason`} label="Motivo de la versión"><Textarea id={`${id}-reason`} maxLength={1000} minLength={3} name="reason" required /></Field>
      <Button disabled={pending} loading={pending} type="submit">Guardar nueva versión</Button>
      {message ? <div aria-live="polite"><Alert tone="info">{message}</Alert></div> : null}
    </form>
  );
}
