import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { loadAgentBuilderConfig } from "@/integrations/ai/anthropic-config";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { SupabaseAgentRepository } from "@/services/agent/agent-repository";
import { PolicyBuilderAgent, type BuilderEvent } from "@/services/agent/builder-agent";
import { TechnicianDirectoryService } from "@/services/technicians/technician-directory-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** A turn is at most a few short Haiku calls; this bounds a stuck stream. */
export const maxDuration = 120;

const body = z.object({ conversationId: z.string().uuid().nullable(), message: z.string().trim().min(1).max(4000) });
const noStore = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

/**
 * Admin chat with the policy builder. Superadmin only (the database checks it again on every RPC).
 * Same-origin JSON only: browsers send the session cookie (SameSite=Lax) only on same-site requests, and a cross-site
 * page cannot send application/json without a CORS preflight, which this route never approves.
 */
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin") return new Response("No disponible.", { status: 403, headers: noStore });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response("Formato inválido.", { status: 415, headers: noStore });
  const user = await getServerAuthenticatedUser();
  if (user?.role !== "superadmin") return new Response("No disponible.", { status: 404, headers: noStore });
  const config = loadAgentBuilderConfig();
  if (!config.enabled) return new Response("El agente no está configurado.", { status: 503, headers: noStore });

  let parsed;
  try { parsed = body.safeParse(await request.json()); } catch { parsed = null; }
  if (!parsed?.success) return new Response("Mensaje inválido.", { status: 400, headers: noStore });

  const agent = new PolicyBuilderAgent({
    model: new Anthropic({ apiKey: config.apiKey, ...(config.workspaceId ? { defaultHeaders: { "anthropic-workspace-id": config.workspaceId } } : {}) }).messages,
    modelId: config.model,
    repository: new SupabaseAgentRepository(),
    catalog: new TechnicianDirectoryService(),
  });
  const encoder = new TextEncoder();
  const events = agent.run(parsed.data);
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await events.next();
        if (next.done) { controller.close(); return; }
        controller.enqueue(encoder.encode(JSON.stringify(next.value satisfies BuilderEvent) + "\n"));
      } catch {
        controller.enqueue(encoder.encode(JSON.stringify({ type: "error", message: "El agente falló inesperadamente. Intenta de nuevo." } satisfies BuilderEvent) + "\n"));
        controller.close();
      }
    },
    async cancel() { await events.return(undefined); },
  });
  return new Response(stream, { headers: { ...noStore, "Content-Type": "application/x-ndjson; charset=utf-8" } });
}
