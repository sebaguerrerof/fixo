import { getSupabaseServerClient } from "@/integrations/supabase/server-client";

export const METRIC_PERIODS = [7, 30, 90] as const;
export type MetricPeriod = (typeof METRIC_PERIODS)[number];

export interface DurationStat { readonly n: number; readonly median: number | null; readonly p90: number | null }
export interface MarketplaceMetrics {
  readonly periodDays: MetricPeriod;
  readonly funnel: { readonly published: number; readonly directed: number; readonly withQuote: number; readonly accepted: number; readonly paid: number; readonly scheduled: number; readonly completed: number; readonly rated: number };
  readonly timesHours: { readonly publishToFirstQuote: DurationStat; readonly publishToAcceptance: DurationStat; readonly acceptanceToPayment: DurationStat; readonly paymentToCompletion: DurationStat };
  readonly health: { readonly cancelledRequests: number; readonly cancelledJobs: number; readonly jobsWithIncidents: number; readonly directedAnsweredInTime: number; readonly directedDeclined: number; readonly directedOpened: number; readonly ratingAverage: number | null; readonly returningCustomers90d: number };
  readonly sandboxAmountsClp: { readonly professional: number; readonly platformFee: number; readonly total: number };
}

const obj = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {});
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);
const maybe = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const duration = (value: unknown): DurationStat => { const v = obj(value); return { n: count(v.n), median: maybe(v.median), p90: maybe(v.p90) }; };
const counts = <K extends string>(value: unknown, keys: readonly K[]) => { const v = obj(value); return Object.fromEntries(keys.map((k) => [k, count(v[k])])) as Record<K, number>; };

export function parsePeriod(value: string | undefined): MetricPeriod {
  const n = Number(value);
  return METRIC_PERIODS.find((p) => p === n) ?? 30;
}

export function mapMetrics(value: unknown, periodDays: MetricPeriod): MarketplaceMetrics {
  const root = obj(value), times = obj(root.timesHours), health = obj(root.health);
  return {
    periodDays,
    funnel: counts(root.funnel, ["published", "directed", "withQuote", "accepted", "paid", "scheduled", "completed", "rated"] as const),
    timesHours: { publishToFirstQuote: duration(times.publishToFirstQuote), publishToAcceptance: duration(times.publishToAcceptance), acceptanceToPayment: duration(times.acceptanceToPayment), paymentToCompletion: duration(times.paymentToCompletion) },
    health: { ...counts(health, ["cancelledRequests", "cancelledJobs", "jobsWithIncidents", "directedAnsweredInTime", "directedDeclined", "directedOpened", "returningCustomers90d"] as const), ratingAverage: maybe(health.ratingAverage) },
    sandboxAmountsClp: counts(root.sandboxAmountsClp, ["professional", "platformFee", "total"] as const),
  };
}

/** Share of `part` over `whole`, as a whole percentage; null when there is nothing to compare. */
export function share(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

export async function loadMarketplaceMetrics(input: { readonly periodDays: MetricPeriod; readonly categoryId: string | null; readonly includeSynthetic: boolean }): Promise<MarketplaceMetrics> {
  const client = await getSupabaseServerClient();
  const { data, error } = await client.rpc("admin_marketplace_metrics", { period_days: input.periodDays, category: input.categoryId, exclude_synthetic: !input.includeSynthetic });
  if (error) throw new Error("No pudimos calcular las métricas");
  return mapMetrics(data, input.periodDays);
}
