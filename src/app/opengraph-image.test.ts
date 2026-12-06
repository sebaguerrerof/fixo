import { describe, expect, it, vi } from "vitest";

// Regression: Next imports this module to build the metadata of every page. In the deployed functions the public folder is missing,
// so reading the logo when the module loads made every dynamic page fail in production.
vi.mock("node:fs", () => ({ readFileSync: () => { throw new Error("ENOENT: public folder is not deployed"); } }));

describe("opengraph-image module", () => {
  it("can be imported when the logo file is not available", async () => {
    const loaded = await import("./opengraph-image");
    expect(loaded.size).toEqual({ width: 1200, height: 630 });
    expect(typeof loaded.default).toBe("function");
  });
});
