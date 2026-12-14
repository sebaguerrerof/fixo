import "server-only";

import { brand } from "@/design-system/brand";

const ENDPOINT = "https://api.resend.com/emails";

/**
 * Tells the owner that a technician application is waiting for review. Best effort: it never throws, so a mail problem cannot
 * block the technician. Without RESEND_API_KEY and FIXO_ADMIN_ALERT_EMAIL nothing is sent. The message carries no personal data:
 * the reviewer reads it inside the admin area.
 */
export async function sendNewApplicationAlert(input: { readonly technicianId: string; readonly categoryId: string; readonly city: string; readonly operationId: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const to = process.env.FIXO_ADMIN_ALERT_EMAIL?.trim();
  const appUrl = process.env.FIXO_APP_URL?.trim().replace(/\/+$/, "");
  if (!key || !to || !appUrl) return;
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      // The same submission retried carries the same key, so it is delivered once.
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `application-${input.operationId}` },
      body: JSON.stringify({
        from: `${brand.name} <no-reply@soyfixo.cl>`,
        to: [to],
        subject: `Nueva postulación de técnico: ${input.categoryId} en ${input.city}`,
        text: `Llegó una postulación para revisar.\n\nRubro principal: ${input.categoryId}\nComuna: ${input.city}\n\nRevísala aquí: ${appUrl}/admin/postulaciones/${input.technicianId}`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    // Only the status is logged: the response and the request may quote the recipient.
    if (!response.ok) console.error(`Admin alert email rejected with status ${response.status}`);
  } catch {
    console.error("Admin alert email could not be sent");
  }
}
