"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { applyRequirements, previewRequirementFile, type RequirementPreview } from "@/app/admin/requisitos/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { criterionKindLabel, documentTypeLabel } from "@/domain/technicians/application-labels";
import { MAX_IMPORT_BYTES, type Category, type RequirementAction } from "@/domain/technicians/requirement-import";

const actionLabel: Record<RequirementAction, string> = { create: "Nuevo", update: "Cambia", unchanged: "Sin cambios" };

export function RequirementImportPanel({ categories }: { categories: readonly Category[] }) {
  const id = useId();
  const [working, setWorking] = useState(false), [message, setMessage] = useState("");
  const [preview, setPreview] = useState<RequirementPreview | null>(null);
  const [refreshing, startTransition] = useTransition();
  const pending = working || refreshing;
  const router = useRouter();
  const changes = preview?.items.filter((item) => item.action !== "unchanged") ?? [];
  const name = (category: string) => categories.find((item) => item.id === category)?.name ?? category;

  return (
    <section className="my-6 space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="text-2xl">Cargar requisitos desde Excel</h2>
      <p className="max-w-prose text-sm leading-6 text-muted-foreground">Descarga el ejemplo, complétalo en Excel o Google Sheets (Archivo, Descargar, .xlsx) y súbelo. Verás los cambios antes de guardarlos. La carga no elimina requisitos.</p>
      <a className="inline-flex min-h-11 items-center text-primary underline" download href="/api/admin/requirements-template">Descargar ejemplo</a>

      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); const data = new FormData(e.currentTarget); const file = data.get("file");
        setPreview(null); setMessage("");
        if (file instanceof File && file.size > MAX_IMPORT_BYTES) { setMessage("El archivo supera los 512 KB."); return; }
        setWorking(true);
        try { setPreview(await previewRequirementFile(data)); } catch { setMessage("No pudimos revisar el archivo."); } finally { setWorking(false); }
      }}>
        <Field htmlFor={`${id}-file`} label="Archivo de requisitos (.xlsx)">
          <Input accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={pending} id={`${id}-file`} name="file" onChange={() => { setPreview(null); setMessage(""); }} required type="file" />
        </Field>
        <Button disabled={pending} type="submit" variant="outline">Revisar archivo</Button>
      </form>

      {preview && !preview.ok ? (
        <div aria-live="polite"><Alert tone="danger"><p className="font-semibold">No se guardó nada. Corrige el archivo y vuelve a revisarlo.</p><ul className="mt-2 list-disc pl-5">{preview.errors.map((error) => <li key={error}>{error}</li>)}</ul></Alert></div>
      ) : null}

      {preview?.ok ? (
        <div className="space-y-4">
          <p className="font-semibold">Vista previa: {preview.items.filter((i) => i.action === "create").length} nuevos, {preview.items.filter((i) => i.action === "update").length} con cambios, {preview.items.length - changes.length} sin cambios.</p>
          {changes.length ? (
            <>
              <ul className="max-h-96 space-y-2 overflow-y-auto">
                {changes.map((item) => (
                  <li className="rounded-lg border border-border p-3 text-sm" key={`${item.category}/${item.key}`}>
                    <p className="font-semibold">{actionLabel[item.action]} · {name(item.category)} · {item.key}</p>
                    <p>{criterionKindLabel(item.requirement_kind)} · {item.is_required ? "Obligatorio" : "Opcional"} · {documentTypeLabel(item.document_kind)}</p>
                    <p className="break-words text-muted-foreground">{item.description}</p>
                    {item.source_url ? <p className="break-all text-muted-foreground">{item.source_url}</p> : null}
                  </li>
                ))}
              </ul>
              <Alert tone="warning">Al guardar, los perfiles aprobados de los rubros afectados dejan de publicarse hasta que se reenvíen y revisen.</Alert>
              <form className="space-y-3" onSubmit={async (e) => {
                e.preventDefault(); const reason = new FormData(e.currentTarget).get("reason");
                if (!window.confirm(`Se guardarán ${changes.length} requisitos. ¿Continuar?`)) return;
                setWorking(true); setMessage("");
                try {
                  const result = await applyRequirements({ reason, requirements: changes.map((item) => ({ category: item.category, key: item.key, requirement_kind: item.requirement_kind, is_required: item.is_required, document_kind: item.document_kind, description: item.description, source_url: item.source_url })) });
                  setMessage(result.message);
                  if (result.ok) { setPreview(null); startTransition(() => router.refresh()); }
                } catch { setMessage("No pudimos confirmar el guardado. Revisa el archivo de nuevo."); } finally { setWorking(false); }
              }}>
                <Field htmlFor={`${id}-reason`} label="Motivo de la carga"><Textarea disabled={pending} id={`${id}-reason`} maxLength={1000} minLength={3} name="reason" required /></Field>
                <Button disabled={pending} loading={pending} type="submit">Guardar {changes.length} requisitos</Button>
              </form>
            </>
          ) : <Alert tone="info">El archivo coincide con los requisitos vigentes. No hay nada que guardar.</Alert>}
        </div>
      ) : null}
      {message ? <div aria-live="polite"><Alert tone="info">{message}</Alert></div> : null}
    </section>
  );
}
