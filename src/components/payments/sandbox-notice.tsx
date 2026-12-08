import { Alert } from "@/components/ui/alert";
import { brand } from "@/design-system/brand";

const texts = {
  customer: `Los pagos de ${brand.name} están en modo prueba (Flow Sandbox): no se cobra dinero real. En el pago usa los datos de prueba que indica Flow; no ingreses tu tarjeta real.`,
  technician: "Los pagos están en modo prueba (Flow Sandbox): el cliente no paga dinero real y no recibirás transferencias por estos trabajos. Tenlo en cuenta antes de ejecutar un trabajo.",
  admin: "Flow Sandbox: ningún pago mueve dinero real. Las cifras son de prueba y no se suman a cifras reales.",
} as const;

/** Visible notice wherever a Sandbox payment is shown, so nobody mistakes a test payment for a real one. */
export function SandboxNotice({ audience }: { readonly audience: keyof typeof texts }) {
  return <Alert title="Modo prueba" tone="warning">{texts[audience]}</Alert>;
}
