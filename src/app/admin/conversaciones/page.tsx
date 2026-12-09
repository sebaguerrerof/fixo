import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";
import { CustomerChatsViewer } from "@/components/agent/customer-chats-viewer";
import { Alert } from "@/components/ui/alert";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { CHAT_PAGE_SIZE, listCustomerChats } from "@/services/agent/customer-chat-admin";

export const metadata = { title: "Chat de clientes" };
export const dynamic = "force-dynamic";

export default async function AdminCustomerChatsPage() {
  const user = await requireServerRole(["moderator", "superadmin"]);
  if (user.role !== "superadmin") {
    return <AdminDashboardShell activeHref="/admin/conversaciones"><h1 className="mb-3 text-3xl font-bold">Chat de clientes</h1><Alert tone="info">Solo un superadministrador puede leer las conversaciones del asistente.</Alert></AdminDashboardShell>;
  }
  const chats = await listCustomerChats().catch(() => null);
  return (
    <AdminDashboardShell activeHref="/admin/conversaciones">
      <h1 className="mb-2 text-3xl font-bold">Chat de clientes</h1>
      <p className="mb-5 max-w-3xl text-muted-foreground">Lo que los visitantes conversan con el asistente del inicio. Úsalo para ver qué preguntan y qué políticas faltan en el agente.</p>
      {chats === null ? <Alert className="mb-4" tone="danger">No pudimos cargar las conversaciones. Actualiza la página.</Alert> : null}
      <CustomerChatsViewer initialChats={chats ?? []} pageSize={CHAT_PAGE_SIZE} />
    </AdminDashboardShell>
  );
}
