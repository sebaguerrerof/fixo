import Link from "next/link";

import { AdminDashboardShell } from "@/components/admin/admin-dashboard-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, CheckboxRow, Field, Select } from "@/components/ui/field";
import { formatClp } from "@/lib/utils";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { loadMarketplaceMetrics, METRIC_PERIODS, parsePeriod, share, type DurationStat } from "@/services/metrics/marketplace-metrics";
import { TechnicianDirectoryService } from "@/services/technicians/technician-directory-service";

export const metadata = { title: "Métricas del marketplace" };

type Params = Promise<{ readonly periodo?: string; readonly rubro?: string; readonly prueba?: string }>;

const hours = (value: number | null) => (value === null ? "—" : value < 48 ? `${value.toLocaleString("es-CL")} h` : `${(value / 24).toLocaleString("es-CL", { maximumFractionDigits: 1 })} días`);
const percent = (value: number | null) => (value === null ? "—" : `${value}%`);

function TimeRow({ label, stat }: { readonly label: string; readonly stat: DurationStat }) {
  return (
    <tr className="border-t border-border">
      <th className="py-2 pr-4 text-left font-medium" scope="row">{label}</th>
      <td className="tabular py-2 pr-4">{hours(stat.median)}</td>
      <td className="tabular py-2 pr-4">{hours(stat.p90)}</td>
      <td className="tabular py-2">{stat.n}</td>
    </tr>
  );
}

export default async function AdminMetricsPage({ searchParams }: { readonly searchParams: Params }) {
  await requireServerRole(["moderator", "superadmin"]);
  const params = await searchParams;
  const periodDays = parsePeriod(params.periodo);
  const includeSynthetic = params.prueba === "1";
  const categories = await new TechnicianDirectoryService().listCategories();
  const categoryId = categories.find((category) => category.id === params.rubro)?.id ?? null;
  const metrics = await loadMarketplaceMetrics({ periodDays, categoryId, includeSynthetic }).catch(() => null);
  const f = metrics?.funnel;
  const steps: readonly (readonly [string, number])[] = f ? [
    ["Solicitudes publicadas", f.published], ["Con al menos una propuesta", f.withQuote], ["Con propuesta aceptada", f.accepted],
    ["Pagadas (modo prueba)", f.paid], ["Agendadas", f.scheduled], ["Completadas", f.completed], ["Calificadas", f.rated],
  ] : [];
  return (
    <AdminDashboardShell activeHref="/admin/metricas">
      <h1 className="text-3xl font-bold">Métricas del marketplace</h1>
      <p className="mb-6 mt-3 max-w-3xl text-muted-foreground">Solicitudes normales publicadas en los últimos {periodDays} días y lo que pasó con ellas. Cada paso se cuenta sobre esas mismas solicitudes.</p>
      <form className="mb-6 flex flex-wrap items-end gap-4">
        <Field className="min-w-40" htmlFor="periodo" label="Período">
          <Select defaultValue={String(periodDays)} id="periodo" name="periodo">{METRIC_PERIODS.map((p) => <option key={p} value={p}>Últimos {p} días</option>)}</Select>
        </Field>
        <Field className="min-w-52" htmlFor="rubro" label="Rubro">
          <Select defaultValue={categoryId ?? ""} id="rubro" name="rubro"><option value="">Todos</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        </Field>
        <CheckboxRow className="min-h-11"><Checkbox defaultChecked={includeSynthetic} id="prueba" name="prueba" value="1" /><label htmlFor="prueba">Incluir cuentas de prueba</label></CheckboxRow>
        <Button type="submit" variant="outline">Ver</Button>
        {params.periodo || params.rubro || params.prueba ? <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary" href="/admin/metricas">Limpiar filtros</Link> : null}
      </form>
      {!metrics || !f ? <Alert title="No pudimos calcular las métricas" tone="danger">Inténtalo nuevamente en unos minutos.</Alert> : (
        <div className="grid min-w-0 gap-5 xl:grid-cols-2">
          <Card className="xl:col-span-2">
            <CardHeader><CardTitle>Embudo</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-sm">
                <caption className="sr-only">Embudo de las solicitudes del período</caption>
                <thead><tr className="text-left text-muted-foreground"><th className="pb-2 pr-4 font-medium" scope="col">Paso</th><th className="pb-2 pr-4 font-medium" scope="col">Solicitudes</th><th className="pb-2 pr-4 font-medium" scope="col">Sobre el paso anterior</th><th className="pb-2 font-medium" scope="col">Sobre publicadas</th></tr></thead>
                <tbody>
                  {steps.map(([label, value], index) => {
                    const ofPublished = share(value, f.published);
                    return (
                      <tr className="border-t border-border" key={label}>
                        <th className="py-2 pr-4 text-left font-medium" scope="row">{label}</th>
                        <td className="tabular py-2 pr-4">{value}</td>
                        <td className="tabular py-2 pr-4">{index === 0 ? "—" : percent(share(value, steps[index - 1][1]))}</td>
                        <td className="py-2"><div className="flex items-center gap-2"><span className="tabular w-12">{percent(ofPublished)}</span><span aria-hidden="true" className="h-2 rounded-full bg-primary" style={{ width: `${(ofPublished ?? 0) * 1.2}px` }} /></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="mt-3 text-sm text-muted-foreground">De las publicadas, {f.directed} se pidieron primero a un técnico ({percent(share(f.directed, f.published))}).</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Tiempos</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Mediana y percentil 90 de cada tramo</caption>
                <thead><tr className="text-left text-muted-foreground"><th className="pb-2 pr-4 font-medium" scope="col">Tramo</th><th className="pb-2 pr-4 font-medium" scope="col">Mediana</th><th className="pb-2 pr-4 font-medium" scope="col">P90</th><th className="pb-2 font-medium" scope="col">Casos</th></tr></thead>
                <tbody>
                  <TimeRow label="Publicación → primera propuesta" stat={metrics.timesHours.publishToFirstQuote} />
                  <TimeRow label="Publicación → aceptación" stat={metrics.timesHours.publishToAcceptance} />
                  <TimeRow label="Aceptación → pago" stat={metrics.timesHours.acceptanceToPayment} />
                  <TimeRow label="Pago → término confirmado" stat={metrics.timesHours.paymentToCompletion} />
                </tbody>
              </table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Calidad y salud</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                <dt>Solicitudes canceladas</dt><dd className="tabular">{metrics.health.cancelledRequests} ({percent(share(metrics.health.cancelledRequests, f.published))})</dd>
                <dt>Trabajos cancelados</dt><dd className="tabular">{metrics.health.cancelledJobs} ({percent(share(metrics.health.cancelledJobs, f.accepted))})</dd>
                <dt>Trabajos con reclamos</dt><dd className="tabular">{metrics.health.jobsWithIncidents} ({percent(share(metrics.health.jobsWithIncidents, f.accepted))})</dd>
                <dt>Dirigidas respondidas en plazo</dt><dd className="tabular">{percent(share(metrics.health.directedAnsweredInTime, f.directed))}</dd>
                <dt>Dirigidas rechazadas</dt><dd className="tabular">{percent(share(metrics.health.directedDeclined, f.directed))}</dd>
                <dt>Dirigidas abiertas a otros</dt><dd className="tabular">{percent(share(metrics.health.directedOpened, f.directed))}</dd>
                <dt>Calificación promedio</dt><dd className="tabular">{metrics.health.ratingAverage === null ? "—" : metrics.health.ratingAverage.toLocaleString("es-CL")}</dd>
                <dt>Completados con calificación</dt><dd className="tabular">{percent(share(f.rated, f.completed))}</dd>
                <dt>Clientes con 2 o más solicitudes (90 días)</dt><dd className="tabular">{metrics.health.returningCustomers90d}</dd>
              </dl>
            </CardContent>
          </Card>
          <Card className="xl:col-span-2">
            <CardHeader><CardTitle>Montos en modo prueba (Sandbox)</CardTitle></CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-muted-foreground">Pagos de prueba verificados: no es dinero real y no se suma a cifras reales.</p>
              <dl className="grid gap-4 sm:grid-cols-3">
                <div><dt className="text-sm text-muted-foreground">Técnicos (Q)</dt><dd className="tabular text-xl font-semibold">{formatClp(metrics.sandboxAmountsClp.professional)}</dd></div>
                <div><dt className="text-sm text-muted-foreground">Comisión de la plataforma (F)</dt><dd className="tabular text-xl font-semibold">{formatClp(metrics.sandboxAmountsClp.platformFee)}</dd></div>
                <div><dt className="text-sm text-muted-foreground">Total (T)</dt><dd className="tabular text-xl font-semibold">{formatClp(metrics.sandboxAmountsClp.total)}</dd></div>
              </dl>
            </CardContent>
          </Card>
        </div>
      )}
      <p className="mt-6 text-sm text-muted-foreground">{includeSynthetic ? "Incluye cuentas de prueba." : "Excluye cuentas de prueba (correos .invalid)."} Visitas y vistas de perfil todavía no se miden.</p>
    </AdminDashboardShell>
  );
}
