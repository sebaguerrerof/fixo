import { describe, expect, it } from "vitest";

import { customerPendingActions, technicianPendingActions } from "./pending-actions";

describe("customerPendingActions", () => {
  it("shows nothing when there is nothing to do", () => {
    expect(customerPendingActions({ requests: [{ status: "receiving_quotes", quoteCount: 0 }], jobs: [{ status: "completed", paymentState: "paid" }], paymentsSandboxOpen: true })).toEqual([]);
  });
  it("counts requests with quotes, unpaid jobs, proposed dates and completions to confirm", () => {
    const actions = customerPendingActions({
      requests: [{ status: "receiving_quotes", quoteCount: 2 }, { status: "receiving_quotes", quoteCount: 1 }, { status: "awarded" as never, quoteCount: 3 }],
      jobs: [{ status: "awarded", paymentState: "not_enabled" }, { status: "scheduled", paymentState: "paid" }, { status: "date_proposed", paymentState: "payment_failed" }, { status: "completion_reported", paymentState: "paid" }],
      paymentsSandboxOpen: true,
    });
    expect(actions.map((a) => [a.key, a.count])).toEqual([["quotes", 2], ["pay", 2], ["dates", 1], ["confirm", 1]]);
    expect(actions[1].label).toContain("modo prueba");
    expect(actions[3]).toMatchObject({ label: "trabajo terminado por confirmar y calificar", href: "/cliente/trabajos?state=completion_reported" });
  });
  it("does not ask to pay while Sandbox payments are closed", () => {
    expect(customerPendingActions({ requests: [], jobs: [{ status: "awarded", paymentState: "not_enabled" }], paymentsSandboxOpen: false })).toEqual([]);
  });
});

describe("technicianPendingActions", () => {
  it("counts invitations and jobs waiting for the technician", () => {
    const actions = technicianPendingActions({ invitations: 1, jobs: [{ status: "coordination_pending" }, { status: "awarded" }, { status: "in_progress" }, { status: "completed" }] });
    expect(actions.map((a) => [a.key, a.count, a.href])).toEqual([["invitations", 1, "/tecnico/oportunidades"], ["schedule", 2, "/tecnico/trabajos"], ["active", 1, "/tecnico/trabajos"]]);
    expect(actions[0].label).toBe("cliente te pidió cotización directamente");
  });
});

describe("pending job links", () => {
  const one = "a937df81-eb87-4ab8-b4fd-3e12a4c3be94", two = "b937df81-eb87-4ab8-b4fd-3e12a4c3be94";
  it("opens the job directly when only one matches", () => {
    const [confirm] = customerPendingActions({ requests: [], jobs: [{ id: one, status: "completion_reported" }], paymentsSandboxOpen: true });
    expect(confirm.href).toBe(`/cliente/trabajos/${one}`);
    const [active] = technicianPendingActions({ invitations: 0, jobs: [{ id: one, status: "ready" }] });
    expect(active.href).toBe(`/tecnico/trabajos/${one}`);
  });
  it("keeps the filtered list when several match", () => {
    const [confirm] = customerPendingActions({ requests: [], jobs: [{ id: one, status: "completion_reported" }, { id: two, status: "completion_reported" }], paymentsSandboxOpen: true });
    expect(confirm.href).toBe("/cliente/trabajos?state=completion_reported");
  });
});
