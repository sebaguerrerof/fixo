"use server";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { TECHNICIAN_REVIEWS_TAG } from "@/services/reviews/review-service";

export interface ReviewResult { readonly ok: boolean; readonly message: string }

const reviewInput = z.object({
  jobId: z.string().uuid(),
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).refine((value) => value.length === 0 || value.length >= 10, "El comentario debe tener al menos 10 caracteres."),
});

/** Customer: rate a completed job once. */
export async function submitJobReview(raw: unknown): Promise<ReviewResult> {
  const user = await getServerAuthenticatedUser();
  if (!user || user.role !== "customer") return { ok: false, message: "Esta acción requiere tu cuenta de cliente." };
  const parsed = reviewInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message.startsWith("El comentario") ? parsed.error.issues[0].message : "Elige de 1 a 5 estrellas." };
  const client = await getSupabaseServerClient();
  const { error } = await client.rpc("job_submit_review", { target_job: parsed.data.jobId, stars: parsed.data.stars, review_comment: parsed.data.comment || null });
  if (error) return { ok: false, message: error.code === "PT409" ? "Este trabajo ya fue calificado o aún no está terminado." : "No pudimos guardar tu calificación. Inténtalo nuevamente." };
  revalidateTag(TECHNICIAN_REVIEWS_TAG);
  revalidatePath(`/cliente/trabajos/${parsed.data.jobId}`);
  return { ok: true, message: "¡Gracias! Tu calificación ya aparece en el perfil del técnico." };
}

const hideInput = z.object({ jobId: z.string().uuid(), reason: z.string().trim().min(10).max(500) });

/** Moderator or superadmin: hide a review (it stops counting). */
export async function hideJobReview(raw: unknown): Promise<ReviewResult> {
  const user = await getServerAuthenticatedUser();
  if (!user || (user.role !== "moderator" && user.role !== "superadmin")) return { ok: false, message: "Acción reservada a administración." };
  const parsed = hideInput.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Explica el motivo (10 a 500 caracteres)." };
  const client = await getSupabaseServerClient();
  const { error } = await client.rpc("admin_hide_review", { target_job: parsed.data.jobId, reason: parsed.data.reason });
  if (error) return { ok: false, message: "No pudimos ocultar la calificación." };
  revalidateTag(TECHNICIAN_REVIEWS_TAG);
  revalidatePath(`/admin/trabajos/${parsed.data.jobId}`);
  return { ok: true, message: "Calificación oculta. Ya no cuenta en el promedio público." };
}
