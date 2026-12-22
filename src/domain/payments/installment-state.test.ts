import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canTransition, describeInstallment, INSTALLMENT_STATES, INSTALLMENT_TRANSITIONS } from "./installment-state";

describe("estados de pago de una cuota", () => {
  it("coincide exactamente con la tabla de transiciones de la base de datos", () => {
    const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261222120000_payment_ledger_engine.sql"), "utf8");
    const body = /\(old_state,new_state\) in\(([\s\S]*?)\);/.exec(sql)![1];
    const db = [...body.matchAll(/\('(\w+)','(\w+)'\)/g)].map((m) => `${m[1]}>${m[2]}`).sort();
    expect(INSTALLMENT_TRANSITIONS.map(([a, b]) => `${a}>${b}`).sort()).toEqual(db);
    for (const s of INSTALLMENT_STATES) expect(sql).toContain(`'${s}'`);
  });
  it("aprobado no equivale a acreditado ni a disponible", () => {
    expect(canTransition("approved", "available")).toBe(false);
    expect(canTransition("approved", "settled")).toBe(false);
    expect(canTransition("approved", "credited")).toBe(true);
    expect(canTransition("credited", "available")).toBe(true);
  });
  it("los estados finales no avanzan y no se vuelve a 'created'", () => {
    for (const final of ["refunded", "charged_back"] as const) for (const to of INSTALLMENT_STATES) if (to !== final) expect(canTransition(final, to)).toBe(false);
    for (const from of INSTALLMENT_STATES) if (from !== "created") expect(canTransition(from, "created")).toBe(false);
  });
  it("sólo 'available' y 'settled' permiten al técnico disponer de los fondos", () => {
    expect(INSTALLMENT_STATES.filter((s) => describeInstallment(s).technicianCanUseFunds)).toEqual(["available", "settled"]);
  });
});
