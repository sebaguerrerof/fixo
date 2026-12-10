import { brand } from "@/design-system/brand";
import { calculateFeeWithRule, type FeeRule } from "./pricing";

/**
 * Tabla de tarifas de servicio por rubro (la paga el cliente encima del importe del técnico).
 * Los tickets son ejemplos de la hoja «Comisiones» y sólo sirven para simular; no se guardan ni se cobran.
 */
export const EXAMPLE_TICKET_CLP: Readonly<Record<string, number>> = Object.freeze({
  gasfiteria: 28_000, electricidad: 30_000, cerrajeria: 45_000, electrodomesticos: 75_000, climatizacion: 150_000, jardineria: 45_000,
});
export const DEFAULT_EXAMPLE_TICKET_CLP = 60_000;

/** Supuestos de la hoja para estimar el ingreso neto; el dueño debe confirmarlos. No afectan ningún cobro. */
export const ESTIMATE_ASSUMPTIONS = Object.freeze({ gatewayBasisPoints: 300, ivaBasisPoints: 1_900 });

export interface FeeScheduleCurrent {
  readonly version: number; readonly feeBasisPoints: number; readonly minFeeClp: number; readonly maxFeeClp: number | null; readonly shareCapBp: number;
  readonly launchDiscountBp: number; readonly launchUntil: string | null; readonly launchActive: boolean; readonly reason: string; readonly createdAt: string;
}
export interface FeeScheduleHistoryItem {
  readonly version: number; readonly feeBasisPoints: number; readonly minFeeClp: number; readonly maxFeeClp: number | null; readonly launchDiscountBp: number;
  readonly launchUntil: string | null; readonly reason: string; readonly createdAt: string; readonly categoryFeeCount: number;
}
export interface FeeSchedule {
  readonly current: FeeScheduleCurrent;
  readonly categoryFees: readonly { readonly categoryId: string; readonly feeBasisPoints: number }[];
  readonly categories: readonly { readonly id: string; readonly name: string }[];
  readonly history: readonly FeeScheduleHistoryItem[];
}
export interface PublishFeePolicyInput {
  readonly expectedVersion: number; readonly defaultBasisPoints: number; readonly categoryFees: readonly { readonly categoryId: string; readonly basisPoints: number }[];
  readonly minFeeClp: number; readonly maxFeeClp: number | null; readonly shareCapBp: number; readonly launchDiscountBp: number; readonly launchUntil: string | null; readonly reason: string;
}

export interface JobEconomics {
  readonly professionalAmountClp: number; readonly feeClp: number; readonly customerTotalClp: number;
  /** Tarifa al lanzamiento (con el descuento vigente). */
  readonly launchFeeClp: number;
  /** Ingreso neto estimado de SoyFixo: tarifa sin IVA menos el costo de la pasarela sobre el total. Estimación, no un dato contable. */
  readonly estimatedNetClp: number;
}

export function economicsFor(ticketClp: number, rule: FeeRule, launchDiscountBp: number): JobEconomics {
  const feeClp = calculateFeeWithRule(ticketClp, { ...rule, discountBp: 0 });
  const launchFeeClp = calculateFeeWithRule(ticketClp, { ...rule, discountBp: launchDiscountBp });
  const total = ticketClp + feeClp;
  const netOfIva = Math.round((feeClp * 10_000) / (10_000 + ESTIMATE_ASSUMPTIONS.ivaBasisPoints));
  const gatewayCost = Math.round((total * ESTIMATE_ASSUMPTIONS.gatewayBasisPoints) / 10_000);
  return { professionalAmountClp: ticketClp, feeClp, customerTotalClp: total, launchFeeClp, estimatedNetClp: netOfIva - gatewayCost };
}

/** Mensaje único para el técnico (panel del trabajo, postulación y página para técnicos). Sin montos ni porcentajes. */
export const TECHNICIAN_FEE_STATEMENT = `En ${brand.name} el técnico no paga comisión: la tarifa de servicio la paga el cliente y tú recibes el 100 % del importe acordado.`;
