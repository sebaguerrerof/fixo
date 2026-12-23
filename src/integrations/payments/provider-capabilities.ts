/**
 * Capacidades de un proveedor de pagos (Pagos V2.2, Sprint 3). Cada capacidad es tri-estado: lo que no está
 * confirmado por escrito por el proveedor es "unknown" y se trata como NO disponible. Nunca se asume soporte universal de
 * split, reembolsos parciales, liberación rápida, métodos de pago, 3DS ni preautorizaciones.
 */
export type Capability = "supported" | "unsupported" | "unknown";

export interface ProviderCapabilities {
  readonly provider: "flow" | "mercadopago";
  /** Reparto del cobro entre el técnico y SoyFixo dentro del mismo pago. */
  readonly splitPayment: Capability;
  /** Cobrar por cuenta de técnicos independientes (requiere autorización contractual escrita cuando corresponda). */
  readonly collectOnBehalfOfThirdParties: Capability;
  readonly partialRefund: Capability;
  /** Fondos efectivamente utilizables por el técnico poco después del pago (necesario para el anticipo de materiales). */
  readonly earlyFundsAvailability: Capability;
  readonly chargebackTooling: Capability;
  /** Todos los medios de pago de Chile (tarjetas, transferencia, etc.) disponibles para el cobro con reparto. */
  readonly allPaymentMethods: Capability;
}

/** Sólo lo que la documentación pública leída confirma; el resto queda "unknown". Fuente: docs/product/PAGOS_V2_2_SPRINT_3_PROVEEDORES.md. */
export const FLOW_CAPABILITIES: ProviderCapabilities = Object.freeze({
  provider: "flow", splitPayment: "unknown", collectOnBehalfOfThirdParties: "unknown", partialRefund: "unknown",
  earlyFundsAvailability: "unknown", chargebackTooling: "unknown", allPaymentMethods: "supported",
});

/** Documentación leída sólo en resultados de búsqueda (no se pudo abrir la fuente oficial): nada de esto es evidencia suficiente para operar. */
export const MERCADOPAGO_CAPABILITIES: ProviderCapabilities = Object.freeze({
  provider: "mercadopago", splitPayment: "supported", collectOnBehalfOfThirdParties: "unknown", partialRefund: "unknown",
  earlyFundsAvailability: "unknown", chargebackTooling: "unknown", allPaymentMethods: "unsupported",
});

export interface GateResult { readonly allowed: boolean; readonly missing: readonly string[] }

/** Gate de producto (V2.2 §6): el anticipo de materiales sólo se lanza si el proveedor confirma fondos disponibles antes de comprar y puede cobrar por terceros. */
export function materialsAdvanceGate(c: ProviderCapabilities): GateResult {
  const missing: string[] = [];
  if (c.earlyFundsAvailability !== "supported") missing.push("disponibilidad anticipada de fondos para el técnico");
  if (c.collectOnBehalfOfThirdParties !== "supported") missing.push("autorización para cobrar por cuenta de técnicos");
  if (c.partialRefund !== "supported") missing.push("reembolso parcial confirmado");
  return Object.freeze({ allowed: missing.length === 0, missing: Object.freeze(missing) });
}
