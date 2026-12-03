"use client";
import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Muestra en pantalla un documento ya inspeccionado como limpio (PNG, JPEG o PDF). El navegador solo lo pide al pulsar el botón. */
export function DocumentPreview({ id, mime }: { id: string; mime: string | null }) {
  const [open, setOpen] = useState(false);
  const src = `/api/technician-documents/${id}?vista=1`;
  const isImage = mime === "image/png" || mime === "image/jpeg";
  if (!isImage && mime !== "application/pdf") return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button aria-expanded={open} onClick={() => setOpen((value) => !value)} size="sm" type="button" variant="outline">{open ? "Ocultar documento" : "Ver documento"}</Button>
        <a className="inline-flex min-h-11 items-center text-sm text-primary underline" href={src} rel="noopener noreferrer" target="_blank">Abrir en una pestaña nueva</a>
      </div>
      {open ? (isImage
        // eslint-disable-next-line @next/next/no-img-element -- documento privado servido por una ruta autenticada, sin optimizador de imágenes
        ? <img alt="Documento del técnico" className="max-h-[70vh] w-full rounded-lg border border-border bg-background object-contain" src={src} />
        : <iframe className="h-[70vh] w-full rounded-lg border border-border bg-background" src={src} title="Documento del técnico" />) : null}
    </div>
  );
}
