import { describe, expect, it } from "vitest";

import { hiringStatusText } from "./hiring-status";

describe("hiringStatusText", () => {
  it("keeps the previous copy while Sandbox payments are closed", () => {
    expect(hiringStatusText(false, "short")).toBe("La contratación y los pagos todavía no están habilitados.");
  });

  it.each(["short", "long"] as const)("says payments are a test, with no real money, when open (%s)", (variant) => {
    const text = hiringStatusText(true, variant);
    expect(text).toContain("modo prueba");
    expect(text).toContain("no se cobra dinero real");
    expect(text).not.toContain("no están habilitados");
  });
});
