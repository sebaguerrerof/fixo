import { afterEach, describe, expect, it, vi } from "vitest";

import { loadMarketplaceSettings } from "./marketplace-settings";

const env = { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", NEXT_PUBLIC_DEMO_MODE: "false" };
afterEach(() => vi.unstubAllEnvs());
const withEnv = () => { for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value); };
const respond = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as unknown as Response);

describe("loadMarketplaceSettings", () => {
  it("reads the public switch without cookies and caches it under a tag", async () => {
    withEnv();
    const fetchImpl = respond({ paymentsSandboxOpen: true });
    await expect(loadMarketplaceSettings(fetchImpl)).resolves.toEqual({ paymentsSandboxOpen: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit & { next: { tags: string[] } }];
    expect(url.pathname).toBe("/rest/v1/rpc/marketplace_public_settings");
    expect(init.next.tags).toContain("marketplace-settings");
    expect(new Headers(init.headers).get("cookie")).toBeNull();
  });

  it.each([
    ["an error status", respond({ paymentsSandboxOpen: true }, false)],
    ["an unexpected body", respond({ paymentsSandboxOpen: "yes" })],
    ["a network failure", vi.fn(async () => { throw new Error("offline"); })],
  ])("fails closed on %s, so a page never breaks", async (_case, fetchImpl) => {
    withEnv();
    await expect(loadMarketplaceSettings(fetchImpl as never)).resolves.toEqual({ paymentsSandboxOpen: false });
  });

  it("fails closed without configuration", async () => {
    await expect(loadMarketplaceSettings(respond({ paymentsSandboxOpen: true }))).resolves.toEqual({ paymentsSandboxOpen: false });
  });
});
