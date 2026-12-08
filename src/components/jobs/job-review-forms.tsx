"use client";
import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { hideJobReview, submitJobReview, type ReviewResult } from "@/app/actions/job-reviews";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";

const STAR_LABELS = ["Malo", "Regular", "Bueno", "Muy bueno", "Excelente"] as const;

/** Customer: 1 to 5 stars (radio group) and an optional comment. Sent once. */
export function JobReviewForm({ jobId }: { readonly jobId: string }) {
  const id = useId();
  const router = useRouter();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ReviewResult | null>(null);
  if (result?.ok) return <Alert tone="success">{result.message}</Alert>;
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); start(async () => { const r = await submitJobReview({ jobId, stars, comment }); setResult(r); if (r.ok) router.refresh(); }); }}>
      <fieldset>
        <legend className="text-sm font-semibold">¿Cómo fue el trabajo?</legend>
        <div className="mt-2 flex flex-wrap gap-1">
          {STAR_LABELS.map((label, index) => {
            const value = index + 1;
            return (
              <label className="touch-area relative inline-flex size-11 cursor-pointer items-center justify-center rounded-md focus-within:ring-2 focus-within:ring-ring" key={value}>
                <input checked={stars === value} className="sr-only" name={`${id}-stars`} onChange={() => setStars(value)} type="radio" value={value} />
                <Star aria-hidden="true" className={cn("size-7", value <= stars ? "fill-warning text-warning" : "text-muted-foreground")} />
                <span className="sr-only">{value} de 5: {label}</span>
              </label>
            );
          })}
        </div>
        <p aria-live="polite" className="mt-1 text-sm text-muted-foreground">{stars ? `${stars} de 5: ${STAR_LABELS[stars - 1]}` : "Elige de 1 a 5 estrellas."}</p>
      </fieldset>
      <Field hint="Opcional. Se publica en el perfil del técnico junto a tu primer nombre." htmlFor={`${id}-comment`} label="Comentario">
        <Textarea aria-describedby={`${id}-comment-msg`} id={`${id}-comment`} maxLength={1000} onChange={(event) => setComment(event.target.value)} value={comment} />
      </Field>
      {result ? <Alert tone="danger">{result.message}</Alert> : null}
      <Button disabled={stars === 0} loading={pending} type="submit">Publicar calificación</Button>
    </form>
  );
}

/** Moderator or superadmin: hide a review with a reason. */
export function HideReviewForm({ jobId }: { readonly jobId: string }) {
  const id = useId();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ReviewResult | null>(null);
  if (result?.ok) return <Alert tone="success">{result.message}</Alert>;
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); start(async () => { const r = await hideJobReview({ jobId, reason }); setResult(r); if (r.ok) router.refresh(); }); }}>
      <Field htmlFor={`${id}-reason`} label="Motivo para ocultarla (queda registrado)">
        <Textarea id={`${id}-reason`} maxLength={500} onChange={(event) => setReason(event.target.value)} value={reason} />
      </Field>
      {result ? <Alert tone="danger">{result.message}</Alert> : null}
      <Button loading={pending} size="sm" type="submit" variant="outline">Ocultar calificación</Button>
    </form>
  );
}
