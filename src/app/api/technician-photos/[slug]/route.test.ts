import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), download: vi.fn() }));
vi.mock("@/integrations/supabase/server-client", () => ({ getSupabaseServerClient: async () => ({ rpc: mocks.rpc, storage: { from: () => ({ download: mocks.download }) } }) }));
afterEach(() => vi.resetAllMocks());
const call = (slug: string) => GET(new Request("https://app.example.invalid/api/technician-photos/" + slug), { params: Promise.resolve({ slug }) });

describe("public technician photo", () => {
  it("serves the photo only when the database says it is public, as an inert image", async () => {
    mocks.rpc.mockResolvedValue({ data: "u/p.jpg", error: null });
    mocks.download.mockResolvedValue({ data: new Blob(["jpeg"]), error: null });
    const response = await call("camila-rojas");
    expect(mocks.rpc).toHaveBeenCalledWith("technician_photo_path", { technician_slug: "camila-rojas" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  });

  it("is a plain 404 when the photo is not public, without touching storage", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    expect((await call("camila-rojas")).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("never asks the database about a malformed slug", async () => {
    expect((await call("../secreto")).status).toBe(404);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("ignores any path that is not an image the route knows", async () => {
    mocks.rpc.mockResolvedValue({ data: "u/p.pdf", error: null });
    expect((await call("camila-rojas")).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
  });
});
