import { describe, expect, it } from "vitest";
import { estimateProviderCostClp, evaluateProfitability, splitCommissionAcrossPayments } from "./profitability";

describe("rentabilidad de una operación", () => {
  const rule = { percentBp: 400, fixedClp: 0, vatBp: 0 };
  it("costo estimado: porcentaje + fijo, más IVA si aplica, redondeo mitad hacia arriba", () => {
    expect(estimateProviderCostClp(198_000, rule)).toBe(7_920);
    expect(estimateProviderCostClp(100_000, { percentBp: 289, fixedClp: 0, vatBp: 1900 })).toBe(3_439);
    expect(estimateProviderCostClp(1_000, { percentBp: 0, fixedClp: 59, vatBp: 1900 })).toBe(70);
  });
  it("la comisión neta debe cubrir costo y reserva de devolución", () => {
    const ok = evaluateProfitability({ totalClp: 198_000, commissionNetClp: 15_126, rule, minMarginClp: 1_000, refundReserveBp: 0 });
    expect(ok).toMatchObject({ status: "ok", estimatedCostClp: 7_920, marginClp: 7_206 });
    expect(evaluateProfitability({ totalClp: 198_000, commissionNetClp: 15_126, rule, minMarginClp: 8_000, refundReserveBp: 0 })).toMatchObject({ status: "insufficient", reason: "margin_below_minimum" });
    expect(evaluateProfitability({ totalClp: 198_000, commissionNetClp: 15_126, rule, minMarginClp: 0, refundReserveBp: 400 })).toMatchObject({ status: "insufficient", marginClp: -714 });
  });
  it("margen negativo siempre es insuficiente aunque el mínimo sea 0", () => {
    expect(evaluateProfitability({ totalClp: 100_000, commissionNetClp: 1_000, rule, minMarginClp: 0, refundReserveBp: 0 })).toMatchObject({ status: "insufficient", marginClp: -3_000 });
  });
  it("sin costos cargados sólo bloquea si hay margen mínimo (no se puede demostrar rentabilidad)", () => {
    expect(evaluateProfitability({ totalClp: 100_000, commissionNetClp: 4_000, rule: null, minMarginClp: 0, refundReserveBp: 0 }).status).toBe("ok");
    expect(evaluateProfitability({ totalClp: 100_000, commissionNetClp: 4_000, rule: null, minMarginClp: 500, refundReserveBp: 0 })).toMatchObject({ status: "insufficient", reason: "costs_not_configured" });
  });
  it("rechaza entradas inválidas", () => {
    expect(() => estimateProviderCostClp(-1, rule)).toThrow(RangeError);
  });
});

describe("reparto de la comisión entre pagos", () => {
  it("la suma de las comisiones de los pagos es exactamente la comisión total", () => {
    const parts = splitCommissionAcrossPayments(18_000, [40_000, 140_000]);
    expect(parts).toEqual([4_000, 14_000]);
    for (const [total, bases] of [[10_001, [3, 3, 3]], [7, [1, 1]], [999, [333_333, 666_667]], [18_000, [1, 179_999]]] as const) {
      const p = splitCommissionAcrossPayments(total, bases);
      expect(p.reduce((a, b) => a + b, 0)).toBe(total);
      expect(p.every((n) => n >= 0 && Number.isInteger(n))).toBe(true);
    }
  });
  it("rechaza repartos inválidos", () => {
    expect(() => splitCommissionAcrossPayments(100, [])).toThrow(RangeError);
    expect(() => splitCommissionAcrossPayments(100, [0, 5])).toThrow(RangeError);
  });
});
