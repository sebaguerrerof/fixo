import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";
import { PaymentsAdminOverview } from "@/components/payments/payments-admin-overview";
import { SandboxNotice } from "@/components/payments/sandbox-notice";
import { SandboxSwitchForm } from "@/components/payments/sandbox-switch-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { loadMarketplaceSettings } from "@/services/marketplace/marketplace-settings";

export default async function AdminSettingsPage() {
  const user = await requireServerRole(["moderator", "superadmin"]);
  const settings = await loadMarketplaceSettings();
  return <AdminDashboardShell activeHref="/admin/configuracion"><h1 className="mb-3 text-3xl font-bold">Configuración operativa</h1>
    <p className="mb-7 text-muted-foreground">Entorno de prueba (Sandbox): no se realizan cobros reales. {user.role === "superadmin" ? "Puedes editar la comisión y solicitar verificaciones." : "Vista de sólo lectura."}</p>
    <Card className="mb-5"><CardHeader><CardTitle>Pagos en modo prueba para todos los clientes</CardTitle></CardHeader><CardContent className="space-y-4 break-words">
      <p className="text-lg font-semibold">{settings.paymentsSandboxOpen ? "Abiertos" : "Cerrados"}</p>
      {settings.paymentsSandboxOpen ? <SandboxNotice audience="admin" /> : <p className="text-sm text-muted-foreground">Sólo las cuentas autorizadas de abajo pueden pagar en Sandbox.</p>}
      {user.role === "superadmin" ? <SandboxSwitchForm open={settings.paymentsSandboxOpen} /> : <p className="text-sm text-muted-foreground">Sólo un superadministrador puede cambiarlo.</p>}
    </CardContent></Card>
    <PaymentsAdminOverview superadmin={user.role === "superadmin"} /></AdminDashboardShell>;
}
