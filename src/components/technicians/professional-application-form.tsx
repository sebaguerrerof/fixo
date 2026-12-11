"use client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import { saveProfessionalDraft, submitProfessionalApplication, uploadProfessionalDocument, uploadProfilePhoto } from "@/app/tecnico/postulacion/actions";
import { CoverageFields } from "@/components/technicians/coverage-fields";
import { PlainImage } from "@/components/shared/plain-image";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxRow, Field, Input, Select, Textarea } from "@/components/ui/field";
import { TextLink } from "@/components/ui/text-link";
import { brand } from "@/design-system/brand";
import { shrinkImage } from "@/lib/shrink-image";
import type { ProfessionalApplication, ProfessionalRequirement } from "@/domain/technicians/application";
import { professionalDraftSchema } from "@/domain/technicians/application";
import { draftBlockers, submissionBlockers } from "@/domain/technicians/review-blockers";
import { applicationStateLabel, documentReviewLabel, inspectionStateLabel, professionalEventLabel } from "@/domain/technicians/application-labels";

const csv = (value: FormDataEntryValue | null) => String(value ?? "").split(",").map((v) => v.trim()).filter(Boolean);
const fileInput = "h-auto min-h-11 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-secondary-foreground";
const panel = "space-y-5 rounded-lg border border-border bg-card p-5";
/** The platform limits one upload request to about 4.5 MB. */
const MAX_UPLOAD = 4_000_000;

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
  const photo = a.documents.find((d) => d.document_type === "profile_photo" && d.current_document);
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
    // La presentación es opcional: si no escribe una, se arma con el rubro principal y la comuna para que el perfil no quede vacío.
    const primaryName = categories.find((c) => c.id === data.get("primaryCategory"))?.name;
    const headline = String(data.get("headline") ?? "").trim() || (primaryName && data.get("city") ? `${primaryName} en ${data.get("city")}` : "");
    const raw = { city: data.get("city"), headline, bio: data.get("bio"), coverage: data.getAll("coverageAreas").map(String), categories: data.getAll("categories"), primaryCategory: data.get("primaryCategory"), specialties: other, years: data.get("years"), price: data.get("price"), availability: data.get("availability"), portfolio: String(data.get("portfolio") ?? "").split(/\r?\n/).map((v) => v.trim()).filter(Boolean) };
    const parsed = professionalDraftSchema.safeParse(raw);
    if (!parsed.success) { setFeedback({ at, text: parsed.error.issues[0]?.message ?? "Revisa los datos." }); return null; }
    return parsed.data;
  }
  /** A file is uploaded as soon as it is chosen, so there is no separate upload button. Large photos are reduced first. */
  async function pick(at: string, input: HTMLInputElement, send: (file: File) => Promise<{ ok: boolean; message: string }>, options: { maxSide: number; above: number }) {
    const chosen = input.files?.[0];
    if (!chosen) return;
    const file = await shrinkImage(chosen, options.maxSide, { above: options.above });
    input.value = "";
    if (file.size > MAX_UPLOAD) { setFeedback({ at, text: "El archivo pesa más de 4 MB. Usa una foto más liviana o un PDF más pequeño." }); return; }
    await execute(at, () => send(file));
  }
  const note = (at: string) => feedback?.at === at ? <div aria-live="polite" role="status"><Alert tone="info">{feedback.text}</Alert></div> : null;

  return (
    <div className="space-y-8">
      <section className={panel}>
        <h2 className="text-2xl">{a.name}</h2>
        <p>Postulación: <strong>{applicationStateLabel(a.state)}</strong> · {a.published ? "Publicada en el directorio" : "Pendiente de publicación"}</p>
        {a.review_reason ? <Alert tone="warning" title="Observación del equipo">{a.review_reason}</Alert> : null}
        {a.state === "submitted" ? <Alert tone="success" title="Recibimos tu postulación">El equipo está revisando tu cédula. Cuando termine, el estado de tu perfil cambiará aquí. Mientras tanto puedes completar tu perfil más abajo.</Alert> : null}
        {a.state === "approved" ? <Alert tone="success" title="Tu perfil está aprobado">Puedes completar o corregir tu presentación, tu experiencia y tu disponibilidad cuando quieras; no necesitas una nueva revisión. Solo si cambias tus rubros el equipo vuelve a revisar tu perfil.</Alert> : null}
        <div><TextLink className="underline" href="/perfil">Editar nombre y contacto privado</TextLink></div>
      </section>

      <form className="space-y-8" onChange={(event) => {
        const control = event.target as unknown as HTMLInputElement;
        if (control.name in typed) setTyped((current) => ({ ...current, [control.name]: control.value }));
      }} onSubmit={(event) => {
        event.preventDefault();
        const declarations = new FormData(event.currentTarget);
        const consent = declarations.get("consent") === "on", publication = declarations.get("publication") === "on";
        const draft = readDraft("submit");
        if (draft) void execute("submit", () => submitProfessionalApplication(draft, a.revision, consent, publication, crypto.randomUUID(), crypto.randomUUID()));
      }} ref={draftRef}>
        <section className={panel}>
          <h2 className="text-2xl">1. Verifica tu identidad</h2>
          <p className="max-w-prose text-sm leading-6 text-muted-foreground">Es lo único obligatorio para postular. Elige el archivo y se sube solo (desde el celular puedes sacar la foto en el momento). PDF, PNG o JPEG de hasta 4 MB; las fotos grandes se reducen automáticamente.</p>
          {requirements.length ? requirements.map((r) => {
            const current = a.documents.find((d) => d.requirement_id === r.id && d.current_document);
            return (
              <div className="space-y-2 rounded-lg border border-border p-4" key={r.id}>
                <p className="font-semibold">{r.description}</p>
                <p className="text-sm">{r.kind === "legal" ? "Requisito legal confirmado" : r.kind === "internal" ? `Criterio interno ${brand.name}` : "Información opcional"} · {r.required ? "Obligatorio" : "Opcional"}</p>
                {r.source_url ? <a className="inline-flex min-h-11 items-center text-sm text-primary underline" href={r.source_url} rel="noopener noreferrer" target="_blank">Consultar fuente</a> : null}
                {current ? <p className="text-sm font-medium">Recibido · Inspección: {inspectionStateLabel(current.inspection_status)} · Revisión: {documentReviewLabel(current.status)}{current.review_reason ? ` · ${current.review_reason}` : ""}</p> : null}
                <Field htmlFor={f(`file-${r.id}`)} label={current ? "Reemplazar archivo" : "Subir archivo"}>
                  <Input accept="application/pdf,image/png,image/jpeg" className={fileInput} disabled={pending || locked} id={f(`file-${r.id}`)} onChange={(event) => { void pick(r.id, event.currentTarget, (file) => { const body = new FormData(); body.set("requirement", r.id); body.set("file", file); return uploadProfessionalDocument(body); }, { maxSide: 2400, above: 2_500_000 }); }} type="file" />
                </Field>
                {note(r.id)}
              </div>
            );
          }) : <Alert tone="info">Todavía no hay documentos configurados para tu rubro principal. Puedes completar el resto y enviar.</Alert>}
        </section>

        <section className={panel}>
          <h2 className="text-2xl">2. Tu foto <span className="text-base font-normal text-muted-foreground">(recomendada, no obligatoria)</span></h2>
          <p className="max-w-prose text-sm leading-6 text-muted-foreground">Con una foto clara de tu rostro, de frente, los clientes confían más. El equipo la revisa antes de que pueda mostrarse en tu perfil público.</p>
          <div className="flex items-center gap-4">
            {photo && photo.inspection_status === "clean" ? <PlainImage alt="Tu foto de perfil" className="size-24 rounded-full border border-border object-cover" height={96} src={`/api/technician-documents/${photo.id}?vista=1`} width={96} /> : null}
            {photo ? <p className="text-sm font-medium">Foto recibida · Inspección: {inspectionStateLabel(photo.inspection_status)} · Revisión: {documentReviewLabel(photo.status)}</p> : null}
          </div>
          <Field htmlFor={f("photo")} label={photo ? "Cambiar foto" : "Subir foto"}>
            <Input accept="image/png,image/jpeg" className={fileInput} disabled={pending || locked} id={f("photo")} onChange={(event) => { void pick("photo", event.currentTarget, (file) => { const body = new FormData(); body.set("file", file); return uploadProfilePhoto(body); }, { maxSide: 1200, above: 0 }); }} type="file" />
          </Field>
          {note("photo")}
        </section>

        {canSend ? <section className="space-y-4 rounded-lg border border-border bg-card p-5">
          <h2 className="text-2xl">3. Enviar a revisión</h2>
          {missing.length ? (
            <Alert title="Antes de enviar" tone="warning">
              <ul className="list-disc space-y-1 pl-4">{missing.map((item) => <li key={item}>{item}</li>)}</ul>
            </Alert>
          ) : null}
          <CheckboxRow className="items-start"><Checkbox disabled={pending || locked} name="consent" required /><span className="text-sm">Confirmo que los antecedentes declarados son veraces y autorizo a {brand.name} a revisar esta postulación y sus documentos.</span></CheckboxRow>
          <CheckboxRow className="items-start"><Checkbox disabled={pending || locked} name="publication" required /><span className="text-sm">Autorizo que {brand.name} publique, si mi postulación es aprobada, los campos profesionales indicados en la <TextLink className="underline" href="/privacidad">Política de privacidad</TextLink>.</span></CheckboxRow>
          <div className="flex flex-wrap gap-3">
            <Button disabled={pending || locked || missing.length > 0} loading={pending} type="submit">Enviar a revisión</Button>
          </div>
          <p className="text-sm text-muted-foreground">Puedes completar tu presentación, experiencia y disponibilidad después; no son necesarias para enviar.</p>
          {note("submit")}
        </section> : null}

        <details className={panel} open={!canSend}>
        <summary className="flex min-h-11 cursor-pointer items-center text-2xl font-bold">{canSend ? "Completa tu perfil (opcional)" : "Tu perfil profesional"}</summary>
        <p className="mt-2 max-w-prose text-sm leading-6 text-muted-foreground">Un perfil completo se ve mejor en el directorio. Si lo dejas en blanco, mostramos tu rubro y tu comuna.</p>
        <fieldset className="mt-5 space-y-5" disabled={pending || locked}>
          <legend className="sr-only">Datos de tu perfil profesional</legend>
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
            <Select defaultValue={a.primary_category ?? a.categories[0] ?? ""} id={f("primaryCategory")} name="primaryCategory">
              <option value="">Selecciona un rubro</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field htmlFor={f("years")} label="Años de experiencia declarada"><Input defaultValue={a.profile.years_of_experience} id={f("years")} inputMode="numeric" max={80} min={0} name="years" type="number" /></Field>
            <Field htmlFor={f("price")} label="Precio referencial en CLP"><Input defaultValue={a.profile.starting_price_clp} id={f("price")} inputMode="numeric" max={10000000} min={0} name="price" type="number" /></Field>
          </div>
          <Field htmlFor={f("availability")} label="Disponibilidad"><Textarea defaultValue={a.availability} id={f("availability")} maxLength={500} name="availability" placeholder="Días y horarios habituales" /></Field>
          <Field htmlFor={f("portfolio")} label="Portafolio: un enlace HTTPS por línea"><Textarea defaultValue={a.portfolio.join("\n")} id={f("portfolio")} maxLength={5010} name="portfolio" /></Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={pending || locked} onClick={() => { const draft = readDraft("profile"); if (draft) void execute("profile", () => saveProfessionalDraft(draft, a.revision, crypto.randomUUID())); }} type="button" variant="outline">{canSend ? "Guardar y seguir después" : "Guardar cambios"}</Button>
            {note("profile")}
          </div>
        </fieldset>
        </details>
      </form>

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="text-2xl">Historial de la postulación</h2>
        <ul className="mt-4 divide-y divide-border">
          {a.history.slice(0, 30).map((e) => (
            <li className="py-3 text-sm first:pt-0" key={e.id}>
              <p>{e.reason}</p>
              <p className="text-muted-foreground">{new Date(e.created_at).toLocaleString("es-CL", { timeZone: "America/Santiago" })} · {e.next_state ? applicationStateLabel(e.next_state) : professionalEventLabel(e.action)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
