import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

const withinLimit = vi.fn();
const run = vi.fn();
const enabled = { enabled: true, apiKey: "k", workspaceId: null, model: "claude-haiku-5-5" };
let config: typeof enabled | { enabled: false } = enabled;

vi.mock("@/integrations/ai/anthropic-config", () => ({ loadCustomerAgentConfig: () => config }));
vi.mock("@/services/agent/customer-chat-repository", () => ({ SupabaseCustomerChatRepository: class { withinLimit = withinLimit; } }));
vi.mock("@/services/agent/customer-agent", () => ({ MAX_CUSTOMER_MESSAGE_LENGTH: 1000, CustomerAgent: class { run = run; } }));
const currentUser = vi.fn();
vi.mock("@/services/auth/server-authentication-service", () => ({ getServerAuthenticatedUser: () => currentUser() }));
vi.mock("@/services/technicians/technician-directory-service", () => ({ TechnicianDirectoryService: class {} }));
vi.mock("@anthropic-ai/sdk", () => ({ default: class { messages = {}; } }));

import { CHAT_LIMITS } from "@/services/agent/customer-chat-limits";
import { POST } from "./route";

const sessionId = "11111111-1111-4111-8111-111111111111";
const call = (body: unknown, headers: Record<string, string> = {}) => POST(new Request("https://www.soyfixo.cl/api/agent/chat", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));

beforeEach(() => {
  config = enabled;
  withinLimit.mockReset().mockResolvedValue(true);
  currentUser.mockReset().mockResolvedValue(null);
  run.mockReset().mockImplementation(async function* () { yield { type: "text", delta: "Hola" }; yield { type: "done" }; });
  delete process.env.FIXO_TRUSTED_IP_HEADER;
});

describe("POST /api/agent/chat", () => {
  it("streams the agent's events as NDJSON", async () => {
    const response = await call({ sessionId: null, message: "Hola" });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    expect((await response.text()).trim().split("\n").map((l) => JSON.parse(l))).toEqual([{ type: "text", delta: "Hola" }, { type: "done" }]);
    expect(run).toHaveBeenCalledWith({ sessionId: null, message: "Hola", visitorId: null });
  });

  it("passes the signed-in account to the agent, and stays anonymous if the lookup fails", async () => {
    currentUser.mockResolvedValue({ id: "99999999-9999-4999-8999-999999999999" });
    await (await call({ sessionId: null, message: "Hola" })).text();
    expect(run).toHaveBeenLastCalledWith({ sessionId: null, message: "Hola", visitorId: "99999999-9999-4999-8999-999999999999" });
    currentUser.mockRejectedValue(new Error("auth down"));
    expect((await call({ sessionId: null, message: "Hola" })).status).toBe(200);
    expect(run).toHaveBeenLastCalledWith({ sessionId: null, message: "Hola", visitorId: null });
  });

  it("rejects text that is not valid UTF-8 instead of storing broken accents", async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('{"sessionId":null,"message":"Hola, \u00bfqu'), 0xe9, ...new TextEncoder().encode(' puedes hacer?\"}')]);
    const response = await POST(new Request("https://www.soyfixo.cl/api/agent/chat", { method: "POST", headers: { "content-type": "application/json" }, body: bytes }));
    expect(response.status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("is unavailable when the assistant is switched off", async () => {
    config = { enabled: false };
    expect((await call({ sessionId: null, message: "Hola" })).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses cross-site requests, wrong content types and malformed bodies", async () => {
    expect((await call({ sessionId: null, message: "Hola" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await POST(new Request("https://www.soyfixo.cl/api/agent/chat", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" }))).status).toBe(415);
    expect((await call("not json")).status).toBe(400);
    expect((await call({ sessionId: "nope", message: "Hola" })).status).toBe(400);
    expect((await call({ sessionId: null, message: "   " })).status).toBe(400);
    expect((await call({ sessionId: null, message: "x".repeat(1001) })).status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("applies the global cap and the session cap, and only the IP cap when a trusted IP header exists", async () => {
    await call({ sessionId, message: "Hola" });
    expect(withinLimit.mock.calls.map((c) => c[0])).toEqual(["session", "global"]);
    expect(withinLimit).toHaveBeenCalledWith("global", "all", CHAT_LIMITS.global.max, CHAT_LIMITS.global.windowSeconds);

    process.env.FIXO_TRUSTED_IP_HEADER = "x-vercel-forwarded-for";
    withinLimit.mockClear();
    await call({ sessionId: null, message: "Hola" }, { "x-vercel-forwarded-for": "203.0.113.7" });
    expect(withinLimit.mock.calls.map((c) => c[0])).toEqual(["ip", "global"]);
    expect(String(withinLimit.mock.calls[0]?.[1])).toMatch(/^ip:[0-9a-f]{32}$/);
    expect(String(withinLimit.mock.calls[0]?.[1])).not.toContain("203.0.113.7");
  });

  it.each(["ip", "session", "global"])("answers 429 when the %s cap is exceeded, before any model call", async (scope) => {
    process.env.FIXO_TRUSTED_IP_HEADER = "x-vercel-forwarded-for";
    withinLimit.mockImplementation(async (s: string) => s !== scope);
    const response = await call({ sessionId, message: "Hola" }, { "x-vercel-forwarded-for": "203.0.113.7" });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBeTruthy();
    expect(run).not.toHaveBeenCalled();
  });

  it("fails closed when the limiter is unavailable", async () => {
    withinLimit.mockRejectedValue(new Error("db down"));
    expect((await call({ sessionId, message: "Hola" })).status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });
});
