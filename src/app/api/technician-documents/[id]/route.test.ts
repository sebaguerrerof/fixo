import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ access: vi.fn(), row: vi.fn(), download: vi.fn() }));
vi.mock("@/services/technicians/technician-document-service", () => ({ getTechnicianDocumentUrl: mocks.access }));
vi.mock("@/integrations/supabase/server-client", () => ({
  getSupabaseServerClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ single: mocks.row }) }) }),
    storage: { from: () => ({ download: mocks.download }) },
  }),
}));

import { GET } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const call = (query = "") => GET(new Request(`https://www.soyfixo.cl/api/technician-documents/${ID}${query}`), { params: Promise.resolve({ id: ID }) });
const row = (patch: object = {}) => ({ data: { storage_path: "t/doc.png", detected_mime: "image/png", inspection_status: "clean", current_document: true, ...patch }, error: null });

beforeEach(() => {
  Object.values(mocks).forEach((mock) => mock.mockReset());
  mocks.access.mockResolvedValue("/ok");
  mocks.row.mockResolvedValue(row());
  mocks.download.mockResolvedValue({ data: new Blob(["bytes"]), error: null });
});

describe("technician document route", () => {
  it("downloads by default, inside a sandbox", async () => {
    const response = await call();
    expect(response.headers.get("Content-Disposition")).toBe(`attachment; filename="documento-${ID}.png"`);
    expect(response.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it.each([["image/png", "png"], ["image/jpeg", "jpg"], ["application/pdf", "pdf"]])("shows an inspected %s on screen with scripts and forms disabled and only this site able to frame it", async (mime, extension) => {
    mocks.row.mockResolvedValue(row({ detected_mime: mime }));
    const response = await call("?vista=1");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(mime);
    expect(response.headers.get("Content-Disposition")).toBe(`inline; filename="documento-${ID}.${extension}"`);
    const policy = response.headers.get("Content-Security-Policy")!;
    expect(policy).toContain("script-src 'none'");
    expect(policy).toContain("frame-ancestors 'self'");
    expect(policy).not.toContain("sandbox");
    expect(response.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });

  it("never shows a file without a known inspected type on screen", async () => {
    mocks.row.mockResolvedValue(row({ detected_mime: null }));
    const response = await call("?vista=1");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment/);
    expect(response.headers.get("Content-Security-Policy")).toContain("sandbox");
  });

  it.each([["quarantined file", { inspection_status: "pending" }], ["unsafe file", { inspection_status: "unsafe" }], ["replaced version", { current_document: false }]])("refuses a %s, also on screen", async (_name, patch) => {
    mocks.row.mockResolvedValue(row(patch));
    const response = await call("?vista=1");
    expect(response.status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("refuses when the caller has no access to the document", async () => {
    mocks.access.mockRejectedValue(new Error("Documento no disponible."));
    expect((await call("?vista=1")).status).toBe(404);
    expect(mocks.download).not.toHaveBeenCalled();
  });
});
