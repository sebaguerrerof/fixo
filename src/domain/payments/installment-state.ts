/**
 * Estados de pago de una cuota (Pagos V2.2 §5.3). Son independientes del estado del servicio y del de materiales.
 * Reflejan `private.installment_transition_allowed`; un test de contrato compara ambas listas para evitar divergencias.
 * "approved" (aprobado por el proveedor) no equivale a "credited" (acreditado) ni a "available" (disponible para el técnico).
 */
export const INSTALLMENT_STATES = ["created", "pending", "approved", "credited", "available", "settled", "failed", "refund_pending", "partially_refunded", "refunded", "charged_back"] as const;
export type InstallmentState = (typeof INSTALLMENT_STATES)[number];

export const INSTALLMENT_TRANSITIONS: ReadonlyArray<readonly [InstallmentState, InstallmentState]> = [
  ["created", "pending"], ["created", "failed"], ["pending", "approved"], ["pending", "failed"], ["failed", "pending"],
  ["approved", "credited"], ["approved", "refund_pending"], ["approved", "charged_back"],
  ["credited", "available"], ["credited", "refund_pending"], ["credited", "charged_back"],
  ["available", "settled"], ["available", "refund_pending"], ["available", "charged_back"],
  ["settled", "refund_pending"], ["settled", "charged_back"],
  ["refund_pending", "partially_refunded"], ["refund_pending", "refunded"], ["refund_pending", "charged_back"],
  ["partially_refunded", "refund_pending"], ["partially_refunded", "refunded"], ["partially_refunded", "charged_back"],
];

export function canTransition(from: InstallmentState, to: InstallmentState): boolean {
  return from === to || INSTALLMENT_TRANSITIONS.some(([a, b]) => a === from && b === to);
}

export interface InstallmentDisplay { readonly label: string; readonly technicianCanUseFunds: boolean }

/** Etiquetas honestas para el usuario: sólo "available" y "settled" permiten al técnico disponer de los fondos. */
export function describeInstallment(state: InstallmentState): InstallmentDisplay {
  switch (state) {
    case "created": return { label: "Pago pendiente", technicianCanUseFunds: false };
    case "pending": return { label: "Pago en verificación", technicianCanUseFunds: false };
    case "approved": return { label: "Cliente pagó · fondos en proceso", technicianCanUseFunds: false };
    case "credited": return { label: "Fondos acreditados · aún no disponibles para el técnico", technicianCanUseFunds: false };
    case "available": return { label: "Disponibles para el técnico", technicianCanUseFunds: true };
    case "settled": return { label: "Liquidado al técnico", technicianCanUseFunds: true };
    case "failed": return { label: "Pago rechazado o anulado", technicianCanUseFunds: false };
    case "refund_pending": return { label: "Devolución en proceso", technicianCanUseFunds: false };
    case "partially_refunded": return { label: "Devuelto parcialmente", technicianCanUseFunds: false };
    case "refunded": return { label: "Devuelto", technicianCanUseFunds: false };
    case "charged_back": return { label: "En disputa o contracargo", technicianCanUseFunds: false };
  }
}
