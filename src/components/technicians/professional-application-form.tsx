"use client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { saveProfessionalDraft, submitProfessionalApplication, uploadProfessionalDocument } from "@/app/tecnico/postulacion/actions";
import { CoverageFields } from "@/components/technicians/coverage-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxRow, Field, Input, Select, Textarea } from "@/components/ui/field";
import { TextLink } from "@/components/ui/text-link";
import { brand } from "@/design-system/brand";
import type { ProfessionalApplication, ProfessionalRequirement } from "@/domain/technicians/application";
import { professionalDraftSchema } from "@/domain/technicians/application";
import { draftBlockers, submissionBlockers } from "@/domain/technicians/review-blockers";
import { applicationStateLabel, documentReviewLabel, documentTypeLabel, inspectionStateLabel, professionalEventLabel } from "@/domain/technicians/application-labels";

const csv = (value: FormDataEntryValue | null) => String(value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
const fileInput = "h-auto min-h-11 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-secondary-foreground";
const panel = "space-y-5 rounded-lg border border-border bg-card p-5";

export function ProfessionalApplicationForm({ application: a, categories, requirements }: { application: ProfessionalApplication; categories: { id: string; name: string }[]; requirements: ProfessionalRequirement[] }) {
  const uid = useId();
  const f = (name: string) => `${uid}-${name}`;
  const [saving, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ at: string; text: string } | null>(null);
  const draftRef = useRef<HTMLFormElement>(null);
  const [otherTrade, setOtherTrade] = useState(a.specialties.length > 0);
  const [typed, setTyped] = useState({ headline: a.profile.headline, bio: a.profile.bio, availability: a.availability, primaryCategory: a.primary_category ?? a.categories[0] ?? "" });
  const [refreshing, startTransition] = useTransition();
  const pending = saving || refreshing;
  const router = useRouter();
  const locked = ["suspended", "temporarily_suspended", "banned"].includes(a.profile.status);
  const canSend = ["draft", "needs_information", "rejected"].includes(a.state);
  const missing = canSend ? [...draftBlockers(typed).map((item) => `Completa: ${item}`), ...submissionBlockers(a, requirements)] : [];
  async function execute(at: string, run: () => Promise<{ ok: boolean; message: string; saved?: boolean }>) {
    setPending(true); setFeedback(null);
    try { const result = await run(); setFeedback({ at, text: result.message }); if (result.ok || result.saved) startTransition(() => router.refresh()); }
    catch { setFeedback({ at, text: "No pudimos completar la operación. Intenta nuevamente." }); }
    finally { setPending(false); }
  }
  /** Lee el formulario de antecedentes; si algo no es válido lo explica junto al botón que se usó. */
  function readDraft(at: string) {
    const data = new FormData(draftRef.current!);
    const other = data.get("otherTrade") === "on" ? csv(data.get("otherText")) : [];
    if (data.get("otherTrade") === "on" && !other.length) { setFeedback({ at, text: "Escribe cuál es el otro trabajo que haces o desmarca Otro." }); return null; }
    const raw = { city: data.get("city"), headline: data.get("headline"), bio: data.get("bio"), coverage: data.getAll("coverageAreas").map(String), categories: data.getAll("categories"), primaryCategory: data.get("primaryCategory"), specialties: other, years: data.get("years"), price: data.get("price"), availability: data.get("availability"), portfolio: String(data.get("portfolio") ?? "").split(/\r?\n/).map((v) => v.trim()).filter(Boolean) };
    const parsed = professionalDraftSchema.safeParse(raw);
    if (!parsed.success) { setFeedback({ at, text: parsed.error.issues[0]?.message ?? "Revisa los datos." }); return null; }
    return parsed.data;
  }
  const note = (at: string) => feedback?.at === at ? <div aria-live="polite" role="status"><Alert tone="info">{feedback.text}</Alert></div> : null;

  return (
    <div className="space-y-8">
      <section className={panel}>
        <h2 className="text-2xl">{a.name}</h2>
        <p>Postulación: <strong>{applicationStateLabel(a.state)}</strong> · {a.published ? "Publicada en el directorio" : "Pendiente de publicación"}</p>
        {a.review_reason ? <Alert tone="warning" title="Observación del equipo">{a.review_reason}</Alert> : null}
        <div><TextLink className="underline" href="/perfil">Editar nombre y contacto privado</TextLink></div>
        <p className="text-sm text-muted-foreground">Los cambios de antecedentes retiran la publicación y requieren revisión.</p>
      </section>

      <form className={panel} onChange={(event) => {
        const control = event.target as unknown as HTMLInputElement;
        if (control.name in typed) setTyped((current) => ({ ...current, [control.name]: control.value }));
      }} onSubmit={(event) => {
        event.preventDefault();
        const draft = readDraft("draft");
        if (draft) void execute("draft", () => saveProfessionalDraft(draft, a.revision, crypto.randomUUID()));
      }} ref={draftRef}>
        <fieldset className="space-y-5" disabled={pending || locked}>
          <legend className="mb-4 text-2xl font-bold">Antecedentes profesionales</legend>
          <Field htmlFor={f("headline")} label="Presentación profesional"><Input defaultValue={a.profile.headline} id={f("headline")} maxLength={180} name="headline" /></Field>
          <CoverageFields defaultCity={a.profile.city} defaultCoverage={a.profile.coverage_areas} idPrefix={f("coverage")} />
          <Field htmlFor={f("bio")} label="Experiencia y servicios"><Textarea className="min-h-32" defaultValue={a.profile.bio} id={f("bio")} maxLength={2000} name="bio" /></Field>
          <fieldset>
            <legend className="mb-1 font-semibold">Rubros de trabajo</legend>
            <div className="grid gap-x-4 sm:grid-cols-2">
              {categories.map((c) => <CheckboxRow key={c.id}><Checkbox defaultChecked={a.categories.includes(c.id)} name="categories" value={c.id} />{c.name}</CheckboxRow>)}
              <CheckboxRow><Checkbox checked={otherTrade} name="otherTrade" onChange={(event) => setOtherTrade(event.target.checked)} />Otro</CheckboxRow>
            </div>
            {otherTrade ? (
              <div className="mt-3">
                <Field htmlFor={f("otherText")} label="¿Qué otro trabajo haces?"><Input defaultValue={a.specialties.join(", ")} id={f("otherText")} maxLength={500} name="otherText" placeholder="Por ejemplo: tapicería, soldadura" /></Field>
                <p className="mt-1 text-sm text-muted-foreground">Se muestra en tu perfil. Las solicitudes y los requisitos dependen de los rubros de la lista.</p>
              </div>
            ) : null}
          </fieldset>
          <Field htmlFor={f("primaryCategory")} label="Rubro principal">
            <Select defaultValue={a.primary_category ?? a.categories[0] ?? ""} id={f("primaryCategory")} name="primaryCategory" required>
              <option value="">Selecciona un rubro</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field htmlFor={f("years")} label="Años de experiencia declarada"><Input defaultValue={a.profile.years_of_experience} id={f("years")} inputMode="numeric" max={80} min={0} name="years" required type="number" /></Field>
            <Field htmlFor={f("price")} label="Precio referencial en CLP"><Input defaultValue={a.profile.starting_price_clp} id={f("price")} inputMode="numeric" max={10000000} min={0} name="price" required type="number" /></Field>
          </div>
          <Field htmlFor={f("availability")} label="Disponibilidad"><Textarea defaultValue={a.availability} id={f("availability")} maxLength={500} name="availability" placeholder="Días y horarios habituales" /></Field>
          <Field htmlFor={f("portfolio")} label="Portafolio: un enlace HTTPS por línea"><Textarea defaultValue={a.portfolio.join("\n")} id={f("portfolio")} maxLength={5010} name="portfolio" /></Field>
          <Button disabled={pending || locked} loading={pending} type="submit">Guardar borrador</Button>
          {note("draft")}
        </fieldset>
      </form>

      <section className={panel}>
        <h2 className="text-2xl">Documentación del rubro</h2>
        <p className="max-w-prose text-sm leading-6 text-muted-foreground">Guarda primero el rubro principal para ver sus requisitos. Archivos PDF sin contenido activo, PNG o JPEG, hasta 10 MiB. La cuarentena termina después de una inspección automática real.</p>
        {requirements.length ? requirements.map((r) => (
          <div className="space-y-2 rounded-lg border border-border p-4" key={r.id}>
            <p className="font-semibold">{r.description}</p>
            <p className="text-sm">{r.kind === "legal" ? "Requisito legal confirmado" : r.kind === "internal" ? `Criterio interno ${brand.name}` : "Información opcional"} · versión {r.version} · {r.required ? "Obligatorio" : "Opcional"}</p>
            {r.source_url ? <a className="inline-flex min-h-11 items-center text-sm text-primary underline" href={r.source_url} rel="noopener noreferrer" target="_blank">Consultar fuente</a> : null}
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); void execute(r.id, () => uploadProfessionalDocument(data)); }}>
              <input name="requirement" type="hidden" value={r.id} />
              <Field htmlFor={`file-${r.id}`} label={`Archivo para ${r.requirement_key}`}>
                <Input accept="application/pdf,image/png,image/jpeg" className={fileInput} disabled={pending || locked} id={`file-${r.id}`} name="file" required type="file" />
              </Field>
              <Button disabled={pending || locked} size="sm" type="submit" variant="outline">Cargar o reemplazar antecedente</Button>
              {note(r.id)}
            </form>
          </div>
        )) : <Alert tone="info">Administración aún no ha configurado criterios para este rubro. Puedes guardar el borrador.</Alert>}
        {a.documents.length ? (
          <ul className="space-y-3">
            {a.documents.map((d) => (
              <li className="rounded-lg border border-border p-4 text-sm" key={d.id}>
                <p>{documentTypeLabel(d.document_type)} · {d.current_document ? "Vigente" : "Reemplazado"}</p>
                <p>Inspección: {inspectionStateLabel(d.inspection_status)} · Revisión: {documentReviewLabel(d.status)}</p>
                {d.review_reason ? <p>{d.review_reason}</p> : null}
                {d.inspection_status === "clean" && d.current_document ? <a className="inline-flex min-h-11 items-center text-primary underline" href={`/api/technician-documents/${d.id}`}>Descargar documento</a> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <form className="space-y-4 rounded-lg border border-border bg-card p-5" onSubmit={(e) => {
        e.preventDefault();
        const declarations = new FormData(e.currentTarget);
        const consent = declarations.get("consent") === "on", publication = declarations.get("publication") === "on";
        if (!draftRef.current!.reportValidity()) return;
        const draft = readDraft("submit");
        if (draft) void execute("submit", () => submitProfessionalApplication(draft, a.revision, consent, publication, crypto.randomUUID(), crypto.randomUUID()));
      }}>
        <h2 className="text-2xl">Enviar a revisión</h2>
        {missing.length ? (
          <Alert title="Antes de enviar" tone="warning">
            <ul className="list-disc space-y-1 pl-4">{missing.map((item) => <li key={item}>{item}</li>)}</ul>
          </Alert>
        ) : null}
        <CheckboxRow className="items-start"><Checkbox disabled={pending || locked} name="consent" required /><span className="text-sm">Confirmo que los antecedentes declarados son veraces y autorizo a {brand.name} a revisar esta postulación y sus documentos.</span></CheckboxRow>
        <CheckboxRow className="items-start"><Checkbox disabled={pending || locked} name="publication" required /><span className="text-sm">Autorizo que {brand.name} publique, si mi postulación es aprobada, los campos profesionales indicados en la <TextLink className="underline" href="/privacidad">Política de privacidad</TextLink>.</span></CheckboxRow>
        <Button disabled={pending || locked || !canSend || missing.length > 0} loading={pending} type="submit">Enviar postulación</Button>
        <p className="text-sm text-muted-foreground">Al enviar también se guardan los cambios del formulario.</p>
        {note("submit")}
      </form>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-2xl">Historial de la postulación</h2>
        <ul className="mt-4 divide-y divide-border">
          {a.history.slice(0, 30).map((e) => (
            <li className="py-3 text-sm first:pt-0" key={e.id}>
              <p>{e.reason}</p>
              <p className="text-muted-foreground">{new Date(e.created_at).toLocaleString("es-CL")} · {e.next_state ? applicationStateLabel(e.next_state) : professionalEventLabel(e.action)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
