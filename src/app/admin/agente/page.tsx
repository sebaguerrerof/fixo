import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";
import { Alert } from "@/components/ui/alert";
import type { AgentPolicy } from "@/domain/agent/agent-policy";
import { loadAgentBuilderConfig } from "@/integrations/ai/anthropic-config";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { SupabaseAgentRepository, type AgentConversation } from "@/services/agent/agent-repository";

export const metadata = { title: "Agente creador de políticas" };
export const dynamic = "force-dynamic";

export default async function AdminAgentPage() {
  const user = await requireServerRole(["moderator", "superadmin"]);
  if (user.role !== "superadmin") {
    return <AdminDashboardShell activeHref="/admin/agente"><h1 className="mb-3 text-3xl font-bold">Agente</h1><Alert tone="info">Solo un superadministrador puede crear y aprobar las políticas del agente.</Alert></AdminDashboardShell>;
  }
  const repository = new SupabaseAgentRepository();
  const [conversations, policies] = await Promise.all([
    repository.listConversations().catch((): readonly AgentConversation[] => []),
    repository.listPolicies().catch((): readonly AgentPolicy[] | null => null),
  ]);
  return (
    <AdminDashboardShell activeHref="/admin/agente">
      <h1 className="mb-2 text-3xl font-bold">Agente creador de políticas</h1>
      <p className="mb-6 max-w-3xl text-muted-foreground">Conversa con el agente para definir cómo responderá el futuro agente de atención a clientes. Cada propuesta queda como tarjeta: solo las aprobadas se usarán.</p>
      {policies === null ? <Alert className="mb-4" tone="danger">No pudimos cargar las políticas. Actualiza la página.</Alert> : null}
      <AgentWorkspace chatEnabled={loadAgentBuilderConfig().enabled} initialConversations={conversations.map(({ id, title }) => ({ id, title }))} initialPolicies={policies ?? []} />
    </AdminDashboardShell>
  );
}
