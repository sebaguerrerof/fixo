import "server-only";

import { brand } from "@/design-system/brand";

const ENDPOINT = "https://api.resend.com/emails";
const ATTEMPTS = 3;

/**
 * Tells the owner that a technician application is waiting for review. Best effort: it never throws, so a mail problem cannot
 * block the technician. Without RESEND_API_KEY, FIXO_ADMIN_ALERT_EMAIL and FIXO_APP_URL nothing is sent. The message carries the
 * applicant's name at the owner's request; it goes only to the owner's own address.
 * A temporary failure (network, timeout, 429 or 5xx) is retried with the same idempotency key, so it is still delivered once.
 */
export async function sendNewApplicationAlert(input: { readonly technicianId: string; readonly technicianName: string; readonly categoryId: string; readonly city: string; readonly operationId: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = process.env.FIXO_ADMIN_ALERT_EMAIL?.trim();
  const appUrl = process.env.FIXO_APP_URL?.trim().replace(/\/+$/, "");
  if (!key || !to || !appUrl) return;
  // The name is user-provided: one line only, so it can never add header lines or extra paragraphs.
  const name = input.technicianName.replace(/\s+/g, " ").trim().slice(0, 80) || "Técnico sin nombre";
  const body = JSON.stringify({
    from: `${brand.name} <no-reply@soyfixo.cl>`,
    to: [to],
    subject: `Nueva postulación: ${name} (${input.categoryId} en ${input.city})`,
    text: `Llegó una postulación para revisar.\n\nNombre: ${name}\nRubro principal: ${input.categoryId}\nComuna: ${input.city}\n\nRevísala aquí: ${appUrl}/admin/postulaciones/${input.technicianId}`,
  });
  let status = 0;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        // The same submission retried carries the same key, so it is delivered once.
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `application-${input.operationId}` },
        body,
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return;
      status = response.status;
      if (status !== 429 && status < 500) break;
    } catch {
      status = 0;
    }
  }
  // Only the status is logged: the response and the request may quote the recipient.
  console.error(status ? `Admin alert email rejected with status ${status}` : "Admin alert email could not be sent");
}
