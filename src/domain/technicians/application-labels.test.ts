import { describe, expect, it } from "vitest";

import { documentStatusSummary } from "./application-labels";

describe("documentStatusSummary", () => {
  it.each([
    ["quarantined", "pending", "Archivo recibido, en revisión"],
    ["error", "pending", "Archivo recibido, en revisión"],
    ["clean", "pending", "Archivo recibido, en revisión"],
    ["clean", "approved", "Archivo aprobado"],
    ["clean", "rejected", "Archivo rechazado: sube otro"],
    ["unsafe", "pending", "Archivo rechazado: sube otro"],
  ])("inspection %s and review %s reads «%s»", (inspection_status, status, text) => {
    expect(documentStatusSummary("file", { inspection_status, status })).toBe(text);
  });

  it("uses the feminine wording for the photo", () => {
    expect(documentStatusSummary("photo", { inspection_status: "clean", status: "approved" })).toBe("Foto aprobada");
  });
});
