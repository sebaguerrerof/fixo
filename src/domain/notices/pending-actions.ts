import type { JobPaymentState } from "@/domain/entities/job-payment";
import type { JobStatus } from "@/domain/enums/job-status";
import type { ServiceRequestStatus } from "@/domain/enums/service-request-status";

/** One in-app notice: something waiting for the signed-in user, with where to act. */
export interface PendingAction { readonly key: string; readonly count: number; readonly label: string; readonly href: string }

interface RequestSummary { readonly status: ServiceRequestStatus; readonly quoteCount?: number }
interface JobSummary { readonly status: JobStatus; readonly paymentState?: JobPaymentState }

const UNPAID_STATES: readonly JobStatus[] = ["awarded", "coordination_pending", "date_proposed", "scheduled"];

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** Customer notices. Only counts with something to do; derived from their latest requests and jobs. */
export function customerPendingActions(input: { readonly requests: readonly RequestSummary[]; readonly jobs: readonly JobSummary[]; readonly paymentsSandboxOpen: boolean }): readonly PendingAction[] {
  const withQuotes = input.requests.filter((r) => r.status === "receiving_quotes" && (r.quoteCount ?? 0) > 0).length;
  const toPay = input.paymentsSandboxOpen ? input.jobs.filter((j) => UNPAID_STATES.includes(j.status) && (j.paymentState === undefined || j.paymentState === "not_enabled" || j.paymentState === "payment_failed")).length : 0;
  const dates = input.jobs.filter((j) => j.status === "date_proposed").length;
  const toConfirm = input.jobs.filter((j) => j.status === "completion_reported").length;
  return [
    { key: "quotes", count: withQuotes, label: plural(withQuotes, "solicitud con propuestas por revisar", "solicitudes con propuestas por revisar"), href: "/cliente#solicitudes" },
    { key: "pay", count: toPay, label: plural(toPay, "trabajo por pagar (modo prueba)", "trabajos por pagar (modo prueba)"), href: "/cliente/trabajos" },
    { key: "dates", count: dates, label: plural(dates, "fecha propuesta por revisar", "fechas propuestas por revisar"), href: "/cliente/trabajos?state=date_proposed" },
    { key: "confirm", count: toConfirm, label: plural(toConfirm, "trabajo terminado por confirmar y calificar", "trabajos terminados por confirmar y calificar"), href: "/cliente/trabajos?state=completion_reported" },
  ].filter((action) => action.count > 0);
}

/** Technician notices: direct invitations and jobs that wait for them. */
export function technicianPendingActions(input: { readonly invitations: number; readonly jobs: readonly JobSummary[] }): readonly PendingAction[] {
  const toSchedule = input.jobs.filter((j) => j.status === "awarded" || j.status === "coordination_pending").length;
  const dates = input.jobs.filter((j) => j.status === "date_proposed").length;
  const active = input.jobs.filter((j) => j.status === "scheduled" || j.status === "ready" || j.status === "in_progress").length;
  return [
    { key: "invitations", count: input.invitations, label: plural(input.invitations, "cliente te pidió cotización directamente", "clientes te pidieron cotización directamente"), href: "/tecnico/oportunidades" },
    { key: "schedule", count: toSchedule, label: plural(toSchedule, "trabajo adjudicado por coordinar", "trabajos adjudicados por coordinar"), href: "/tecnico/trabajos" },
    { key: "dates", count: dates, label: plural(dates, "fecha propuesta por revisar", "fechas propuestas por revisar"), href: "/tecnico/trabajos?state=date_proposed" },
    { key: "active", count: active, label: plural(active, "trabajo agendado o en curso", "trabajos agendados o en curso"), href: "/tecnico/trabajos" },
  ].filter((action) => action.count > 0);
}
