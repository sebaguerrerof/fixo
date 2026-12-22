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
  /** Base sobre la que se calculó F: Q completo (política "total") o sólo los servicios del técnico: mano de obra + visita de diagnóstico (política "services"). */
  readonly commissionBaseClp: number;
  /** F separada en base imponible e IVA (F ya incluye el IVA; nunca se suma otra vez). */
  readonly commissionNetClp: number;
  readonly commissionVatClp: number;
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
  return Object.freeze({ professionalAmountClp, platformFeeClp, customerTotalClp: professionalAmountClp + platformFeeClp, feeBasisPoints, commissionBaseClp: professionalAmountClp, ...splitCommissionVat(platformFeeClp, DEFAULT_VAT_BASIS_POINTS) });
}

/** IVA por defecto de Chile (19 %). Es sólo el valor inicial: cada versión de política guarda el suyo y el contador puede cambiarlo. */
export const DEFAULT_VAT_BASIS_POINTS = 1_900;
export type CommissionBase = "total" | "services";

/** F ya incluye el IVA. Neto = F / (1 + IVA), redondeo al peso más cercano (mitades hacia arriba); IVA = F - neto. Misma aritmética que la base de datos. */
export function splitCommissionVat(platformFeeClp: number, vatBasisPoints: number): { readonly commissionNetClp: number; readonly commissionVatClp: number } {
  if (!Number.isSafeInteger(platformFeeClp) || platformFeeClp < 0) throw new RangeError("Comisión inválida");
  if (!Number.isSafeInteger(vatBasisPoints) || vatBasisPoints < 0 || vatBasisPoints > 5_000) throw new RangeError("IVA inválido");
  const divisor = 10_000 + vatBasisPoints, commissionNetClp = Math.floor((platformFeeClp * 10_000 + Math.floor(divisor / 2)) / divisor);
  return { commissionNetClp, commissionVatClp: platformFeeClp - commissionNetClp };
}

export interface QuoteComponents { readonly laborClp: number; readonly materialsClp: number; readonly diagnosticClp: number }

/**
 * Cotización V2: la comisión se calcula SÓLO sobre los servicios del técnico (mano de obra + visita de diagnóstico) cuando la política es "services"; los materiales quedan fuera.
 * Con la política "total" conserva el comportamiento anterior. El cliente paga Q + F y el técnico recibe Q completo; la pasarela no reduce Q.
 */
export function calculateQuotePricing(components: QuoteComponents, rule: FeeRule, base: CommissionBase, vatBasisPoints: number = DEFAULT_VAT_BASIS_POINTS): PaymentTerms {
  const parts = [components.laborClp, components.materialsClp, components.diagnosticClp];
  if (!parts.every((n) => Number.isSafeInteger(n) && n >= 0)) throw new RangeError("Desglose inválido");
  const professionalAmountClp = parts[0] + parts[1] + parts[2];
  assertAmount(professionalAmountClp);
  const commissionBaseClp = base === "services" ? components.laborClp + components.diagnosticClp : professionalAmountClp;
  const platformFeeClp = commissionBaseClp === 0 ? 0 : calculateFeeWithRule(commissionBaseClp, rule);
  return Object.freeze({ professionalAmountClp, platformFeeClp, customerTotalClp: professionalAmountClp + platformFeeClp, feeBasisPoints: rule.basisPoints, commissionBaseClp, ...splitCommissionVat(platformFeeClp, vatBasisPoints) });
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

export function calculatePaymentTermsWithRule(professionalAmountClp: number, rule: FeeRule, vatBasisPoints: number = DEFAULT_VAT_BASIS_POINTS): PaymentTerms {
  const platformFeeClp = calculateFeeWithRule(professionalAmountClp, rule);
  return Object.freeze({ professionalAmountClp, platformFeeClp, customerTotalClp: professionalAmountClp + platformFeeClp, feeBasisPoints: rule.basisPoints, commissionBaseClp: professionalAmountClp, ...splitCommissionVat(platformFeeClp, vatBasisPoints) });
}
