import Link from "next/link";
import { TechnicianDashboardShell } from "@/components/technicians/technician-dashboard-shell";
import { CredentialCard } from "@/components/technicians/credential-card";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerAuthenticatedUser } from "@/services/auth/server-authentication-service";
import { TechnicianDashboardService } from "@/services/technicians/technician-dashboard-service";
import { PendingActionsCard } from "@/components/shared/pending-actions-card";
import { isDemoModeEnabled } from "@/config/demo-mode";
import { technicianPendingActions } from "@/domain/notices/pending-actions";
import { technicianNextStep } from "@/domain/technicians/next-step";
import { buttonVariants } from "@/components/ui/button";
import { JobOperationsService } from "@/services/jobs/job-operations-service";
import { loadMyInvitations } from "@/services/marketplace/invitation-service";

export default async function TechnicianDashboardPage() {
  const user = await getServerAuthenticatedUser();
  if (!user) return null;
  const demo = isDemoModeEnabled();
  const [overview, invitations, jobs] = await Promise.all([
    new TechnicianDashboardService().getOverview(user.id),
    demo ? Promise.resolve([]) : loadMyInvitations().catch(() => []),
    demo ? Promise.resolve({ items: [] as const, total: 0 }) : new JobOperationsService().list(1).catch(() => ({ items: [] as const, total: 0 })),
  ]);
  const nextStep = overview ? technicianNextStep(overview.technician.status) : null;
  const pending = technicianPendingActions({ invitations: invitations.length, jobs: jobs.items.map((item) => item.job) });
  return <TechnicianDashboardShell activeHref="/tecnico"><h1 className="text-3xl font-bold">Hola, {user.name.split(" ").at(0)}</h1><p className="mb-7 mt-3 text-muted-foreground">Consulta el estado de tu postulación y tus datos profesionales.</p>{nextStep ? <Card className="mb-5 max-w-xl"><CardHeader><CardTitle>{nextStep.title}</CardTitle></CardHeader><CardContent className="space-y-4"><p className="text-sm text-muted-foreground">{nextStep.description}</p><Link className={buttonVariants({ size: "lg" })} href={nextStep.href}>{nextStep.action}</Link></CardContent></Card> : null}<PendingActionsCard actions={pending} /><div className="mb-7" />{overview ? <div className="mb-5 max-w-xl"><CredentialCard headingLevel={2} technician={overview.technician} variant="own" /></div> : null}{overview ? <Card><CardHeader><CardTitle>Estado de tu perfil</CardTitle></CardHeader><CardContent className="space-y-4"><StatusBadge status={overview.technician.status} /><p className="text-sm text-muted-foreground">{overview.technician.coverageAreas.length ? `Cobertura declarada: ${overview.technician.coverageAreas.join(", ")}.` : "Aún no has informado zonas de cobertura."}</p><Link className="font-semibold text-primary" href="/tecnico/perfil">Revisar mi perfil</Link></CardContent></Card> : <EmptyState title="No encontramos tu perfil técnico" description="Tu cuenta no tiene una postulación técnica disponible. Contacta a administración para revisar el registro." />}<div className="mt-5"><EmptyState title="Contratación y pagos en preparación" description="Las oportunidades, los trabajos y los ingresos se mostrarán cuando su gestión esté habilitada. No hay indicadores comerciales disponibles por ahora." /></div></TechnicianDashboardShell>;
}
