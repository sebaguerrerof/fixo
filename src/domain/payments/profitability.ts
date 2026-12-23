/**
 * Protección de rentabilidad (Pagos V2.2, Sprint 3.1). Misma aritmética que `private.payment_profitability_check`:
 * enteros CLP, redondeo mitad hacia arriba, sin punto flotante. Es sólo presentación/simulación; la base de datos decide.
 * El margen se calcula sobre la comisión NETA (sin IVA). Una diferencia de caja NO es utilidad: el tratamiento tributario sigue pendiente del contador.
 */
export interface ProviderCostRule { readonly percentBp: number; readonly fixedClp: number; readonly vatBp: number }
export interface ProfitabilityInput { readonly totalClp: number; readonly commissionNetClp: number; readonly rule: ProviderCostRule | null; readonly minMarginClp: number; readonly refundReserveBp: number }
export type ProfitabilityResult =
  | { readonly status: "ok"; readonly reason: "not_evaluated" | null; readonly estimatedCostClp: number | null; readonly marginClp: number | null }
  | { readonly status: "insufficient"; readonly reason: "margin_below_minimum" | "costs_not_configured"; readonly estimatedCostClp: number | null; readonly marginClp: number | null };

const half = (n: number, d: number): number => Math.floor((n + Math.floor(d / 2)) / d);
const int = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;

export function estimateProviderCostClp(totalClp: number, rule: ProviderCostRule): number {
  if (![totalClp, rule.percentBp, rule.fixedClp, rule.vatBp].every(int)) throw new RangeError("Regla de costo inválida");
  return half((half(totalClp * rule.percentBp, 10_000) + rule.fixedClp) * (10_000 + rule.vatBp), 10_000);
}

export function evaluateProfitability(i: ProfitabilityInput): ProfitabilityResult {
  if (![i.totalClp, i.commissionNetClp, i.minMarginClp, i.refundReserveBp].every(int)) throw new RangeError("Datos de rentabilidad inválidos");
  if (!i.rule) return i.minMarginClp > 0 ? { status: "insufficient", reason: "costs_not_configured", estimatedCostClp: null, marginClp: null } : { status: "ok", reason: "not_evaluated", estimatedCostClp: null, marginClp: null };
  const estimatedCostClp = estimateProviderCostClp(i.totalClp, i.rule), reserve = half(i.totalClp * i.refundReserveBp, 10_000), marginClp = i.commissionNetClp - estimatedCostClp - reserve;
  return marginClp < i.minMarginClp ? { status: "insufficient", reason: "margin_below_minimum", estimatedCostClp, marginClp } : { status: "ok", reason: null, estimatedCostClp, marginClp };
}

/**
 * Reparte la comisión total entre varios pagos de una misma cotización en proporción a cada importe. La suma es EXACTA: el último pago absorbe el residuo del redondeo.
 */
export function splitCommissionAcrossPayments(totalCommissionClp: number, paymentBasesClp: readonly number[]): number[] {
  if (!int(totalCommissionClp) || paymentBasesClp.length === 0 || !paymentBasesClp.every((b) => int(b) && b > 0)) throw new RangeError("Reparto inválido");
  const sum = paymentBasesClp.reduce((a, b) => a + b, 0), out: number[] = [];
  let assigned = 0;
  paymentBasesClp.forEach((b, idx) => {
    const part = idx === paymentBasesClp.length - 1 ? totalCommissionClp - assigned : Math.min(totalCommissionClp - assigned, half(totalCommissionClp * b, sum));
    out.push(part); assigned += part;
  });
  return out;
}
