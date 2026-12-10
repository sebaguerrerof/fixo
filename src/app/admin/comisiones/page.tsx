import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";
import { FeeScheduleEditor } from "@/components/payments/fee-schedule-editor";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBasisPoints } from "@/domain/payments/presentation";
import { TECHNICIAN_FEE_STATEMENT } from "@/domain/payments/fee-schedule";
import { getPaymentRepository } from "@/repositories/repository-factory";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { formatClp } from "@/lib/utils";

export const metadata = { title: "Comisiones" };
export const dynamic = "force-dynamic";

export default async function AdminFeesPage() {
  const user = await requireServerRole(["moderator", "superadmin"]);
  if (user.role !== "superadmin") {
    return <AdminDashboardShell activeHref="/admin/comisiones"><h1 className="mb-3 text-3xl font-bold">Comisiones</h1><Alert tone="info">Sólo un superadministrador puede ver y cambiar las tarifas.</Alert></AdminDashboardShell>;
  }
  const schedule = await getPaymentRepository().getFeeSchedule().catch(() => null);
  return (
    <AdminDashboardShell activeHref="/admin/comisiones">
      <h1 className="mb-2 text-3xl font-bold">Comisiones</h1>
      <p className="mb-5 max-w-3xl text-muted-foreground">Tarifa de servicio por rubro. Entorno de prueba (Sandbox): no se realizan cobros reales.</p>
      <Alert className="mb-5" tone="info">Mensaje al técnico: «{TECHNICIAN_FEE_STATEMENT}» El técnico nunca ve porcentajes ni el total del cliente.</Alert>
      {schedule === null ? <Alert tone="danger">No pudimos cargar las tarifas. Actualiza la página.</Alert> : <div className="space-y-5">
        <FeeScheduleEditor schedule={schedule} />
        <Card><CardHeader><CardTitle>Historial de versiones</CardTitle></CardHeader><CardContent><ol className="space-y-2 text-sm">{schedule.history.map((h) => <li className="rounded-lg border p-2" key={h.version}>
          <p className="font-semibold">Versión {h.version} · {formatBasisPoints(h.feeBasisPoints)} por defecto{h.categoryFeeCount > 0 ? ` · ${h.categoryFeeCount} rubros con tarifa propia` : ""}</p>
          <p className="text-muted-foreground">Mínima {formatClp(h.minFeeClp)}{h.maxFeeClp !== null ? ` · máxima ${formatClp(h.maxFeeClp)}` : ""}{h.launchDiscountBp > 0 && h.launchUntil ? ` · ${h.launchDiscountBp / 100} % de descuento hasta ${h.launchUntil.slice(0, 10)}` : ""} · {h.createdAt.slice(0, 10)}</p>
          <p className="break-words">{h.reason}</p></li>)}</ol></CardContent></Card></div>}
    </AdminDashboardShell>
  );
}
