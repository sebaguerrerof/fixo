/** Public sentences about what is enabled. With Sandbox payments open, hiring works and payments are explicitly "modo prueba". */
export function hiringStatusText(paymentsSandboxOpen: boolean, variant: "short" | "long"): string {
  if (!paymentsSandboxOpen) {
    return variant === "short"
      ? "La contratación y los pagos todavía no están habilitados."
      : "La contratación, los pagos y la atención de urgencias aún no están habilitados. Estamos incorporando profesionales para comenzar a operar.";
  }
  return variant === "short"
    ? "Ya puedes pedir cotizaciones. Los pagos están en modo prueba: no se cobra dinero real."
    : "Ya puedes pedir cotizaciones y contratar. Los pagos están en modo prueba (no se cobra dinero real) y la atención de urgencias aún no está habilitada.";
}
