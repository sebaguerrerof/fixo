import { ClipboardList } from "lucide-react";
import Link from "next/link";

import { DashboardShell } from "@/components/layout/dashboard-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { PendingActionsCard } from "@/components/shared/pending-actions-card";
import { isDemoModeEnabled } from "@/config/demo-mode";
import { customerPendingActions } from "@/domain/notices/pending-actions";
import { loadMarketplaceSettings } from "@/services/marketplace/marketplace-settings";
import { JobOperationsService } from "@/services/jobs/job-operations-service";
import { ResumeRequestBanner } from "@/components/service-requests/resume-request-banner";
import { ServiceRequestCard } from "@/components/service-requests/service-request-card";
import { buttonVariants } from "@/components/ui/button";
import { customerNavigation } from "@/features/customer/customer-navigation";
import { getServiceRequestRepository } from "@/repositories/repository-factory";
import { requireServerRole } from "@/services/auth/server-authentication-service";

const PAGE_SIZE = 20;

export default async function CustomerDashboardPage({ searchParams }: { readonly searchParams: Promise<{ page?: string }> }) {
  const user = await requireServerRole(["customer"]);
  const query = await searchParams;
  const page = Math.min(10000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const repository = getServiceRequestRepository();
  const [result, jobs, settings] = await Promise.all([
    repository.listPageForCustomer ? repository.listPageForCustomer(page) : repository.listForCustomer(user.id).then((items) => ({ items, total: 0 })),
    isDemoModeEnabled() ? Promise.resolve({ items: [] as const, total: 0 }) : new JobOperationsService().list(1).catch(() => ({ items: [] as const, total: 0 })),
    loadMarketplaceSettings(),
  ]);
  // Notices come from the latest requests and jobs (first page of each).
  const pending = customerPendingActions({ requests: page === 1 ? result.items : [], jobs: jobs.items.map((item) => item.job), paymentsSandboxOpen: settings.paymentsSandboxOpen });
  return (
    <DashboardShell activeHref="/cliente" navigation={customerNavigation} requiredRole="customer" roleLabel="Espacio cliente" userName={user.name}>
      <PageHeader
        actions={<Link className={buttonVariants()} href="/solicitar">Solicitar servicio</Link>}
        description={`Hola, ${user.name.split(" ")[0]}. Compara propuestas y consulta tus adjudicaciones.${settings.paymentsSandboxOpen ? " Los pagos están en modo prueba: no se cobra dinero real." : " Pagos y ejecución pendientes de habilitación."}`}
        title="Mis solicitudes"
      />
      <PendingActionsCard actions={pending} />
      <ResumeRequestBanner />
      <section className="mt-8" id="solicitudes">
        <h2 className="text-lg font-semibold">Solicitudes e historial</h2>
        {result.items.length ? (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">{result.items.map((request) => <ServiceRequestCard key={request.id} request={request} />)}</div>
        ) : (
          <div className="mt-4"><EmptyState action={<Link className={buttonVariants({ variant: "outline" })} href="/solicitar">Crear una solicitud</Link>} description="Cuando crees una solicitud, aquí verás las propuestas y su avance." icon={ClipboardList} title="No hay solicitudes en esta página" /></div>
        )}
        <Pagination hrefFor={(target) => `/cliente?page=${target}`} label="Páginas de solicitudes" noun="solicitudes" page={page} pageSize={PAGE_SIZE} total={result.total} />
      </section>
    </DashboardShell>
  );
}
