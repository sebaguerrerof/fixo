import { describe, expect, it } from "vitest";
import { calculatePaymentTerms, calculatePlatformMargin, calculateQuotePricing, splitCommissionVat } from "./pricing";

describe("calculatePaymentTerms", () => {
  it("ejemplo aprobado: Q=100.000, 5% => F=5.000, T=105.000", () => {
    expect(calculatePaymentTerms(100_000, 500)).toMatchObject({ professionalAmountClp: 100_000, platformFeeClp: 5_000, customerTotalClp: 105_000, feeBasisPoints: 500 });
  });
  it("redondea mitades hacia arriba", () => {
    expect(calculatePaymentTerms(10, 500).platformFeeClp).toBe(1); // 0,5
    expect(calculatePaymentTerms(9, 500).platformFeeClp).toBe(0); // 0,45
    expect(calculatePaymentTerms(1_010, 500).platformFeeClp).toBe(51); // 50,5
  });
  it("0 puntos base no cobra comisión", () => {
    expect(calculatePaymentTerms(50_000, 0).customerTotalClp).toBe(50_000);
  });
  it("rechaza importes y porcentajes fuera de rango", () => {
    for (const q of [0, -1, 1.5, NaN, Infinity, 1_000_000_001]) expect(() => calculatePaymentTerms(q, 500)).toThrow(RangeError);
    for (const bp of [-1, 0.5, 10_001, NaN]) expect(() => calculatePaymentTerms(1_000, bp)).toThrow(RangeError);
  });
});

describe("calculatePlatformMargin", () => {
  it("G ausente queda pendiente, no cero", () => {
    expect(calculatePlatformMargin(5_000, null)).toEqual({ status: "pending_reconciliation", marginClp: null });
  });
  it("G mayor que F da margen negativo sin tocar Q", () => {
    expect(calculatePlatformMargin(5_000, 6_000)).toEqual({ status: "confirmed", marginClp: -1_000 });
  });
  it("comisión cero válida: margen = -G", () => {
    expect(calculatePlatformMargin(0, 500)).toEqual({ status: "confirmed", marginClp: -500 });
    expect(calculatePlatformMargin(0, null).status).toBe("pending_reconciliation");
  });
  it("rechaza comisión inválida, con o sin coste Flow", () => {
    for (const f of [NaN, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1, 1_000_000_001]) {
      expect(() => calculatePlatformMargin(f, 1_000)).toThrow(RangeError);
      expect(() => calculatePlatformMargin(f, null)).toThrow(RangeError);
    }
  });
  it("rechaza coste inválido", () => {
    expect(() => calculatePlatformMargin(5_000, -1)).toThrow(RangeError);
  });
});

import { calculateFeeWithRule, calculatePaymentTermsWithRule, NEUTRAL_FEE_RULE } from "./pricing";

describe("calculateFeeWithRule (same cases as supabase/tests/17_category_fee_rules.test.sql)", () => {
  const rule = (o: Partial<{ basisPoints: number; minFeeClp: number; maxFeeClp: number | null; shareCapBp: number; discountBp: number }> = {}) =>
    ({ basisPoints: 1200, minFeeClp: 2990, maxFeeClp: 25000, shareCapBp: 2500, discountBp: 0, ...o });
  it("keeps the old rule when nothing else is set", () => { expect(calculateFeeWithRule(25000, { ...NEUTRAL_FEE_RULE, basisPoints: 500 })).toBe(1250); });
  it("charges the rubro percentage", () => { expect(calculateFeeWithRule(28000, rule())).toBe(3360); });
  it("lets the minimum win over the launch discount", () => { expect(calculateFeeWithRule(28000, rule({ discountBp: 5000 }))).toBe(2990); });
  it("applies a real launch discount above the minimum", () => { expect(calculateFeeWithRule(45000, rule({ basisPoints: 1500, discountBp: 5000 }))).toBe(3375); });
  it("never charges more than the share ceiling of a tiny job", () => { expect(calculateFeeWithRule(1000, rule())).toBe(250); });
  it("caps big jobs at the maximum fee", () => { expect(calculateFeeWithRule(400000, rule({ basisPoints: 1000 }))).toBe(25000); });
  it("rounds half up", () => { expect(calculateFeeWithRule(50, { ...NEUTRAL_FEE_RULE, basisPoints: 1500 })).toBe(8); });
  it("builds the customer total on top of the technician amount", () => {
    expect(calculatePaymentTermsWithRule(28000, rule({ discountBp: 5000 }))).toMatchObject({ professionalAmountClp: 28000, platformFeeClp: 2990, customerTotalClp: 30990 });
  });
  it("rejects an invalid rule", () => { expect(() => calculateFeeWithRule(28000, rule({ shareCapBp: 0 }))).toThrow(RangeError); });
});

describe("cotización V2: comisión sobre servicios (mano de obra + diagnóstico)", () => {
  const rule = { basisPoints: 1000, minFeeClp: 0, maxFeeClp: null, shareCapBp: 10_000, discountBp: 0 } as const;
  it("no cobra comisión sobre materiales ni diagnóstico (ejemplo del plan: 40.000 + 60.000, 10 % → 6.000)", () => {
    const t = calculateQuotePricing({ laborClp: 60_000, materialsClp: 40_000, diagnosticClp: 0 }, rule, "services");
    expect(t).toMatchObject({ professionalAmountClp: 100_000, commissionBaseClp: 60_000, platformFeeClp: 6_000, customerTotalClp: 106_000 });
  });
  it("el técnico siempre recibe Q completo: la comisión nunca se descuenta de Q", () => {
    const t = calculateQuotePricing({ laborClp: 60_000, materialsClp: 40_000, diagnosticClp: 0 }, rule, "services");
    expect(t.customerTotalClp - t.platformFeeClp).toBe(t.professionalAmountClp);
  });
  it("con la política anterior ('total') se mantiene la base completa", () => {
    expect(calculateQuotePricing({ laborClp: 60_000, materialsClp: 40_000, diagnosticClp: 0 }, rule, "total").platformFeeClp).toBe(10_000);
  });
  it("la visita de diagnóstico SÍ entra a la base; los materiales no (50.000 + 10.000 de diagnóstico, 40.000 de materiales)", () => {
    const t = calculateQuotePricing({ laborClp: 50_000, materialsClp: 40_000, diagnosticClp: 10_000 }, rule, "services");
    expect(t).toMatchObject({ professionalAmountClp: 100_000, commissionBaseClp: 60_000, platformFeeClp: 6_000, customerTotalClp: 106_000 });
  });
  it("sin servicios del técnico (sólo materiales) no hay comisión aunque exista una tarifa mínima", () => {
    const t = calculateQuotePricing({ laborClp: 0, materialsClp: 40_000, diagnosticClp: 0 }, { ...rule, minFeeClp: 2_000 }, "services");
    expect(t.platformFeeClp).toBe(0);
  });
  it("separa base imponible e IVA sin duplicarlo: neto + IVA = comisión final", () => {
    const t = calculateQuotePricing({ laborClp: 60_000, materialsClp: 40_000, diagnosticClp: 0 }, rule, "services");
    expect(t.commissionNetClp).toBe(5_042);
    expect(t.commissionVatClp).toBe(958);
    expect(t.commissionNetClp + t.commissionVatClp).toBe(t.platformFeeClp);
  });
  it("el IVA es configurable (0 % deja todo como base imponible)", () => {
    expect(splitCommissionVat(6_000, 0)).toEqual({ commissionNetClp: 6_000, commissionVatClp: 0 });
  });
  it("rechaza desgloses o IVA inválidos", () => {
    expect(() => calculateQuotePricing({ laborClp: -1, materialsClp: 10_000, diagnosticClp: 0 }, rule, "services")).toThrow(RangeError);
    expect(() => splitCommissionVat(1_000, 9_999)).toThrow(RangeError);
  });
});
