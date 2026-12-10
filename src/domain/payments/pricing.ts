/** Cálculo de comisión Fixo en CLP entero y puntos base (plan Sprint 05 §3). Sin punto flotante. */
export const MAX_AMOUNT_CLP = 1_000_000_000;
export const MAX_FEE_BASIS_POINTS = 10_000;

export interface PaymentTerms {
  /** Q: importe del profesional. */
  readonly professionalAmountClp: number;
  /** F: comisión Fixo. */
  readonly platformFeeClp: number;
  /** T = Q + F: total cobrado al cliente. */
  readonly customerTotalClp: number;
  readonly feeBasisPoints: number;
}

export interface PlatformMargin {
  readonly status: "pending_reconciliation" | "confirmed";
  /** F - G; puede ser negativo. Null mientras G no esté confirmado (nunca se asume 0). */
  readonly marginClp: number | null;
}

function assertAmount(value: number): void {
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_AMOUNT_CLP) throw new RangeError("Importe CLP inválido");
}

export function calculatePaymentTerms(professionalAmountClp: number, feeBasisPoints: number): PaymentTerms {
  assertAmount(professionalAmountClp);
  if (!Number.isSafeInteger(feeBasisPoints) || feeBasisPoints < 0 || feeBasisPoints > MAX_FEE_BASIS_POINTS) throw new RangeError("Porcentaje inválido");
  // Redondeo al peso más cercano, mitades hacia arriba, con aritmética entera.
  const platformFeeClp = Math.floor((professionalAmountClp * feeBasisPoints + 5_000) / 10_000);
  return Object.freeze({ professionalAmountClp, platformFeeClp, customerTotalClp: professionalAmountClp + platformFeeClp, feeBasisPoints });
}

/** G a cargo de Fixo: no reduce Q ni se suma al cliente. */
export function calculatePlatformMargin(platformFeeClp: number, flowCostClp: number | null): PlatformMargin {
  if (!Number.isSafeInteger(platformFeeClp) || platformFeeClp < 0 || platformFeeClp > MAX_AMOUNT_CLP) throw new RangeError("Comisión inválida");
  if (flowCostClp === null) return { status: "pending_reconciliation", marginClp: null };
  if (!Number.isSafeInteger(flowCostClp) || flowCostClp < 0) throw new RangeError("Coste Flow inválido");
  return { status: "confirmed", marginClp: platformFeeClp - flowCostClp };
}

/**
 * Regla de tarifa de servicio de una orden (misma aritmética que `private.payment_fee_rule_clp`).
 * F = mín(tope sobre Q, tarifa máxima, máx(tarifa mínima, % con descuento de lanzamiento)). El cliente la paga encima de Q; el técnico recibe Q completo.
 */
export interface FeeRule {
  readonly basisPoints: number;
  readonly minFeeClp: number;
  readonly maxFeeClp: number | null;
  /** Tope de la tarifa como parte de Q, en puntos base (2.500 = 25 %). */
  readonly shareCapBp: number;
  /** Descuento de lanzamiento vigente, en puntos base (5.000 = 50 %). 0 cuando no hay o ya terminó. */
  readonly discountBp: number;
}

export const NEUTRAL_FEE_RULE: Omit<FeeRule, "basisPoints"> = Object.freeze({ minFeeClp: 0, maxFeeClp: null, shareCapBp: 10_000, discountBp: 0 });

export function calculateFeeWithRule(professionalAmountClp: number, rule: FeeRule): number {
  assertAmount(professionalAmountClp);
  const ints = [rule.basisPoints, rule.minFeeClp, rule.shareCapBp, rule.discountBp];
  if (!ints.every(Number.isSafeInteger) || (rule.maxFeeClp !== null && !Number.isSafeInteger(rule.maxFeeClp))) throw new RangeError("Regla de tarifa inválida");
  if (rule.basisPoints < 0 || rule.basisPoints > 2_000 || rule.minFeeClp < 0 || rule.shareCapBp < 100 || rule.shareCapBp > 10_000 || rule.discountBp < 0 || rule.discountBp > 10_000) throw new RangeError("Regla de tarifa inválida");
  const base = Math.floor((professionalAmountClp * rule.basisPoints + 5_000) / 10_000);
  const discounted = Math.floor((base * (10_000 - rule.discountBp) + 5_000) / 10_000);
  const shareCap = Math.floor((professionalAmountClp * rule.shareCapBp + 5_000) / 10_000);
  return Math.min(shareCap, rule.maxFeeClp ?? Number.MAX_SAFE_INTEGER, Math.max(rule.minFeeClp, discounted));
}

export function calculatePaymentTermsWithRule(professionalAmountClp: number, rule: FeeRule): PaymentTerms {
  const platformFeeClp = calculateFeeWithRule(professionalAmountClp, rule);
  return Object.freeze({ professionalAmountClp, platformFeeClp, customerTotalClp: professionalAmountClp + platformFeeClp, feeBasisPoints: rule.basisPoints });
}
