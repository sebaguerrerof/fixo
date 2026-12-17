import { describe, expect, it } from "vitest";

import type { ProfessionalApplication, ProfessionalRequirement } from "@/domain/technicians/application";
import { approvalBlockers, draftBlockers, quickApprovalBlockers, quickApprovalDocuments, submissionBlockers } from "@/domain/technicians/review-blockers";

const requirement = (id: string, required = true): ProfessionalRequirement => ({ id, category_id: "c", requirement_key: id, version: 1, kind: "internal", required, document_type: "identity", description: `Doc ${id}`, source_url: null });
const document = (patch: Partial<ProfessionalApplication["documents"][number]> = {}): ProfessionalApplication["documents"][number] => ({ id: "d", requirement_id: "r1", document_type: "identity", status: "approved", inspection_status: "clean", inspection_engine: null, current_document: true, review_reason: null, created_at: "2026-12-03", ...patch });
const requirements = [requirement("r1"), requirement("r2", false)];
const app = (documents: ProfessionalApplication["documents"], state = "submitted") => ({ state, documents });

describe("approvalBlockers", () => {
  it("is empty when the application is submitted and every mandatory document is clean and approved", () => {
    expect(approvalBlockers(app([document()]), requirements)).toEqual([]);
  });

  it.each([
    ["no document", [], "Falta el documento"],
    ["a document of another requirement", [document({ requirement_id: "other" })], "Falta el documento"],
    ["a replaced version", [document({ current_document: false })], "Falta el documento"],
    ["quarantine", [document({ inspection_status: "quarantined", status: "pending" })], "termine la inspección"],
    ["an unsafe file", [document({ inspection_status: "unsafe" })], "rechazó"],
    ["a pending review", [document({ status: "pending" })], "Falta aprobar"],
  ])("explains %s", (_name, documents, text) => {
    expect(approvalBlockers(app(documents), requirements).join()).toContain(text);
  });

  it("also explains an application that was never sent and a category without requirements", () => {
    expect(approvalBlockers(app([document()], "draft"), requirements)).toEqual([expect.stringContaining("Borrador")]);
    expect(approvalBlockers(app([]), [])).toEqual([expect.stringContaining("No hay requisitos")]);
  });
});

describe("a draft that was already submitted", () => {
  it("can be approved when it kept the technician's consent, and not otherwise", () => {
    expect(approvalBlockers({ ...app([document()], "draft"), consent_at: "2026-12-16T10:26:48Z" }, requirements)).toEqual([]);
    expect(approvalBlockers({ ...app([document()], "draft"), consent_at: null }, requirements)).toEqual([expect.stringContaining("Enviar a revisión")]);
    expect(approvalBlockers({ ...app([document()], "needs_information"), consent_at: "2026-12-16T10:26:48Z" }, requirements)).toEqual([expect.stringContaining("no está enviada")]);
  });

  it("still needs its documents: the one-click approval accepts a pending clean one", () => {
    const draft = { ...app([document({ status: "pending" })], "draft"), consent_at: "2026-12-16T10:26:48Z" };
    expect(quickApprovalBlockers(draft, requirements)).toEqual([]);
    expect(quickApprovalBlockers({ ...draft, documents: [] }, requirements)).not.toEqual([]);
  });
});

describe("one-click approval", () => {
  it("a clean document that is only pending review does not block, and is approved together with the application", () => {
    const pending = app([document({ status: "pending" })]);
    expect(quickApprovalBlockers(pending, requirements)).toEqual([]);
    expect(quickApprovalDocuments(pending, requirements)).toEqual(["d"]);
  });

  it.each([
    ["no document", app([])],
    ["quarantine", app([document({ inspection_status: "quarantined", status: "pending" })])],
    ["an unsafe file", app([document({ inspection_status: "unsafe", status: "pending" })])],
    ["a rejected document", app([document({ status: "rejected" })])],
    ["an application that was not sent", app([document({ status: "pending" })], "draft")],
  ])("still blocks on %s", (_name, application) => {
    expect(quickApprovalBlockers(application, requirements)).not.toEqual([]);
  });

  it("includes a clean pending photo and leaves out optional, replaced and uninspected files", () => {
    const application = app([
      document({ status: "pending" }),
      document({ id: "photo", requirement_id: null, document_type: "profile_photo", status: "pending" }),
      document({ id: "old-photo", requirement_id: null, document_type: "profile_photo", status: "pending", current_document: false }),
      document({ id: "raw", requirement_id: null, document_type: "profile_photo", status: "pending", inspection_status: "quarantined" }),
      document({ id: "optional", requirement_id: "r2", status: "pending" }),
    ]);
    expect(quickApprovalDocuments(application, requirements)).toEqual(["d", "photo"]);
  });
});

describe("submissionBlockers", () => {
  it("accepts a mandatory document that is still being inspected, and ignores optional ones", () => {
    expect(submissionBlockers(app([document({ inspection_status: "quarantined", status: "pending" })]), requirements)).toEqual([]);
  });

  it.each([[[]], [[document({ status: "rejected" })]], [[document({ inspection_status: "unsafe" })]]])("blocks a missing or rejected mandatory document", (documents) => {
    expect(submissionBlockers(app(documents), requirements)).toHaveLength(1);
  });

  it("blocks a category without requirements", () => {
    expect(submissionBlockers(app([]), [])).toHaveLength(1);
  });
});

describe("draftBlockers", () => {
  it("only the main trade is needed: the presentation, experience and availability are optional", () => {
    expect(draftBlockers({ primaryCategory: "electricidad" })).toEqual([]);
    expect(draftBlockers({ primaryCategory: "" })).toEqual(["Rubro principal"]);
  });
});
