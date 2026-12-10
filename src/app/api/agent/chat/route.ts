import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { loadCustomerAgentConfig } from "@/integrations/ai/anthropic-config";
import { rateLimitSubjectForRequest } from "@/integrations/payments/trusted-client-ip";
import { CustomerAgent, MAX_CUSTOMER_MESSAGE_LENGTH, type CustomerEvent } from "@/services/agent/customer-agent";
import { CHAT_LIMITS } from "@/services/agent/customer-chat-limits";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { SupabaseCustomerChatRepository } from "@/services/agent/customer-chat-repository";
import { TechnicianDirectoryService } from "@/services/technicians/technician-directory-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const body = z.object({ sessionId: z.string().uuid().nullable(), message: z.string().trim().min(1).max(MAX_CUSTOMER_MESSAGE_LENGTH) });
const noStore = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

const tooMany = (text: string) => new Response(text, { status: 429, headers: { ...noStore, "Retry-After": "60" } });

/**
 * Public chat of the home page. Anonymous by design: nothing links a conversation to an account, and the browser only holds a
 * random session id. The model sees the approved policies and the public catalog, never user data.
 */
export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response("No disponible.", { status: 403, headers: noStore });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response("Formato inválido.", { status: 415, headers: noStore });
  const config = loadCustomerAgentConfig();
  if (!config.enabled) return new Response("El asistente no está disponible por ahora.", { status: 503, headers: noStore });

  let parsed;
  try { parsed = body.safeParse(await request.json()); } catch { parsed = null; }
  if (!parsed?.success) return new Response("Mensaje inválido.", { status: 400, headers: noStore });
  // U+FFFD means the bytes were not valid UTF-8 (a client in another encoding); storing it would show broken accents in the admin.
  if (parsed.data.message.includes("\uFFFD")) return new Response("El mensaje tiene caracteres no válidos. Escríbelo de nuevo.", { status: 400, headers: noStore });

  const repository = new SupabaseCustomerChatRepository();
  try {
    const ip = rateLimitSubjectForRequest(request.headers);
    if (ip !== "ip:unknown" && !(await repository.withinLimit("ip", ip, CHAT_LIMITS.ip.max, CHAT_LIMITS.ip.windowSeconds))) return tooMany("Enviaste muchos mensajes. Intenta de nuevo más tarde.");
    if (parsed.data.sessionId && !(await repository.withinLimit("session", parsed.data.sessionId, CHAT_LIMITS.session.max, CHAT_LIMITS.session.windowSeconds))) return tooMany("Vas muy rápido. Espera unos minutos para seguir.");
    if (!(await repository.withinLimit("global", "all", CHAT_LIMITS.global.max, CHAT_LIMITS.global.windowSeconds))) return tooMany("El asistente alcanzó su límite de hoy. Vuelve a intentar mañana.");
  } catch {
    return new Response("El asistente no está disponible por ahora.", { status: 503, headers: noStore });
  }

  // A signed-in visitor is linked to the conversation for the admin; any failure just leaves it anonymous.
  const visitor = await getServerAuthenticatedUser().catch(() => null);
  const agent = new CustomerAgent({
    model: new Anthropic({ apiKey: config.apiKey, ...(config.workspaceId ? { defaultHeaders: { "anthropic-workspace-id": config.workspaceId } } : {}) }).messages,
    modelId: config.model,
    repository,
    catalog: new TechnicianDirectoryService(),
  });
  const encoder = new TextEncoder();
  const events = agent.run({ ...parsed.data, visitorId: visitor?.id ?? null });
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();
        if (next.done) { controller.close(); return; }
        controller.enqueue(encoder.encode(JSON.stringify(next.value satisfies CustomerEvent) + "\n"));
      } catch {
        controller.enqueue(encoder.encode(JSON.stringify({ type: "error", message: "No pudimos responder ahora. Intenta de nuevo en un momento." } satisfies CustomerEvent) + "\n"));
        controller.close();
      }
    },
    async cancel() { await events.return(undefined); },
  });
  return new Response(stream, { headers: { ...noStore, "Content-Type": "application/x-ndjson; charset=utf-8" } });
}
