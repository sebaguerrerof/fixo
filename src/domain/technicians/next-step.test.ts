import { describe, expect, it } from "vitest";

import { TECHNICIAN_STATUSES } from "@/domain/enums/technician-status";
import { technicianNextStep } from "@/domain/technicians/next-step";

describe("technicianNextStep", () => {
  it("a new technician is asked only for the identity document and to send the application", () => {
    const step = technicianNextStep("draft")!;
    expect(step.href).toBe("/tecnico/perfil");
    expect(step.title).toContain("cédula");
    expect(step.description).toContain("después");
  });

  it("proposes something that leads somewhere for every state that can act, and nothing for blocked accounts", () => {
    for (const status of TECHNICIAN_STATUSES) {
      const step = technicianNextStep(status);
      if (["temporarily_suspended", "suspended", "banned"].includes(status)) expect(step, status).toBeNull();
      else expect(step?.href, status).toMatch(/^\/tecnico\//);
    }
  });

  it("a published technician is sent to the opportunities", () => {
    expect(technicianNextStep("active")!.href).toBe("/tecnico/oportunidades");
    expect(technicianNextStep("verified")!.href).toBe("/tecnico/oportunidades");
  });
});
