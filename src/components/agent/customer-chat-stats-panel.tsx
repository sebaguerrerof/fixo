"use client";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { loadAdminCustomerChatStats } from "@/app/actions/customer-chats";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { groupQuestions, STATS_PERIODS, topTopics, UNRESOLVED_REASON_LABELS, unresolvedRate, type CustomerChatStats, type StatsPeriod } from "@/domain/agent/customer-chat-stats";
import { cn } from "@/lib/utils";

const REFRESH_MS = 60_000;
const number = new Intl.NumberFormat("es-CL");
const dayLabel = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });
const dateTime = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" });

function Metric({ label, value, hint }: { readonly label: string; readonly value: string; readonly hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function BarList({ title, empty, items }: { readonly title: string; readonly empty: string; readonly items: readonly { readonly label: string; readonly count: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <section aria-label={title} className="rounded-2xl border border-border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : (
        <ol className="space-y-2">
          {items.map((item) => (
            <li key={item.label}>
              <div className="flex items-baseline justify-between gap-2 text-sm"><span className="min-w-0 truncate capitalize">{item.label}</span><span className="tabular-nums text-muted-foreground">{number.format(item.count)}</span></div>
              <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, (item.count / max) * 100)}%` }} /></div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function CustomerChatStatsPanel({ initialStats, onOpenChat }: { readonly initialStats: CustomerChatStats | null; readonly onOpenChat: (sessionId: string) => void }) {
  const [period, setPeriod] = useState<StatsPeriod>(7);
  const [stats, setStats] = useState<CustomerChatStats | null>(initialStats);
  const [error, setError] = useState<string | null>(initialStats ? null : "No pudimos cargar las estadísticas.");
  const [loading, setLoading] = useState(false);
  const periodRef = useRef<StatsPeriod>(7);

  const load = useCallback(async (days: StatsPeriod, quiet: boolean) => {
    if (!quiet) setLoading(true);
    try {
      const result = await loadAdminCustomerChatStats(days);
      if (periodRef.current !== days) return;
      if (result.ok) { setStats(result.stats); setError(null); } else if (!quiet) setError(result.message);
    } catch { if (!quiet) setError("No pudimos cargar las estadísticas."); }
    finally { if (!quiet) setLoading(false); }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(periodRef.current, true); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  function choose(days: StatsPeriod) { periodRef.current = days; setPeriod(days); void load(days, false); }

  const groups = useMemo(() => (stats ? groupQuestions(stats.questions) : []), [stats]);
  const topics = useMemo(() => (stats ? topTopics(stats.questions) : []), [stats]);
  const maxDaily = Math.max(1, ...(stats?.daily.map((d) => d.messages) ?? [1]));
  const rate = stats ? unresolvedRate(stats) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div aria-label="Período" className="inline-flex rounded-xl border border-border bg-card p-1" role="group">
          {STATS_PERIODS.map((days) => (
            <button aria-pressed={period === days} className={cn("press rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-fast", period === days ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")} key={days} onClick={() => choose(days)} type="button">{days} días</button>
          ))}
        </div>
        <Button loading={loading} onClick={() => void load(period, false)} size="sm" type="button" variant="outline"><RefreshCw aria-hidden="true" className="size-4" />Actualizar</Button>
      </div>
      {error ? <div aria-live="polite"><Alert tone="danger">{error}</Alert></div> : null}
      {stats ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Metric label="Conversaciones" value={number.format(stats.conversations)} hint={stats.conversations > 0 ? `${number.format(stats.loggedInConversations)} con sesión iniciada` : undefined} />
            <Metric label="Mensajes de visitantes" value={number.format(stats.visitorMessages)} hint={stats.conversations > 0 ? `${(stats.visitorMessages / stats.conversations).toFixed(1).replace(".", ",")} por conversación` : undefined} />
            <Metric label="Consultas al catálogo" value={number.format(stats.catalogLookups)} />
            <Metric label="Sin resolver" value={number.format(stats.unresolvedCount)} hint={rate === null ? undefined : `${rate}% de los mensajes`} />
          </div>
          <section aria-label="Actividad por día" className="rounded-2xl border border-border bg-card p-4">
            <h3 className="mb-3 text-sm font-semibold">Mensajes por día</h3>
            <ol className="flex h-28 items-end gap-1">
              {stats.daily.map((d) => (
                <li className="flex h-full min-w-0 flex-1 flex-col justify-end" key={d.day} title={`${dayLabel.format(new Date(`${d.day}T00:00:00Z`))}: ${d.messages} mensajes en ${d.conversations} conversaciones`}>
                  <div aria-hidden="true" className="w-full rounded-t bg-primary" style={{ height: `${d.messages === 0 ? 2 : Math.max(6, (d.messages / maxDaily) * 100)}%`, opacity: d.messages === 0 ? 0.2 : 1 }} />
                  <span className="sr-only">{dayLabel.format(new Date(`${d.day}T00:00:00Z`))}: {d.messages} mensajes</span>
                </li>
              ))}
            </ol>
            <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{stats.daily[0] ? dayLabel.format(new Date(`${stats.daily[0].day}T00:00:00Z`)) : ""}</span><span>{stats.daily.at(-1) ? dayLabel.format(new Date(`${stats.daily.at(-1)?.day}T00:00:00Z`)) : ""}</span></div>
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-label="Preguntas más frecuentes" className="rounded-2xl border border-border bg-card p-4">
              <h3 className="mb-3 text-sm font-semibold">Preguntas más frecuentes</h3>
              {groups.length === 0 ? <p className="text-sm text-muted-foreground">Aún no hay preguntas en este período.</p> : (
                <ol className="space-y-1">
                  {groups.map((g) => (
                    <li key={`${g.sessionId}-${g.text}`}><button className="press flex w-full items-start justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted" onClick={() => onOpenChat(g.sessionId)} type="button"><span className="min-w-0 break-words">{g.text}</span><Badge className="shrink-0" variant={g.count > 1 ? "info" : "outline"}>{g.count}×</Badge></button></li>
                  ))}
                </ol>
              )}
              {topics.length > 0 ? (
                <div className="mt-4 border-t border-border pt-3">
                  <h4 className="mb-2 text-xs font-semibold text-muted-foreground">Temas que más se mencionan</h4>
                  <ul className="flex flex-wrap gap-1.5">{topics.map((t) => <li key={t.word}><Badge variant="secondary">{t.word} · {t.count}</Badge></li>)}</ul>
                </div>
              ) : null}
            </section>
            <section aria-label="Preguntas sin resolver" className="rounded-2xl border border-border bg-card p-4">
              <h3 className="mb-1 text-sm font-semibold">Preguntas que el agente no pudo resolver</h3>
              <p className="mb-3 text-xs text-muted-foreground">Sirven para crear nuevas políticas en Agente. Solo aparecen las que el agente registró.</p>
              {stats.unresolved.length === 0 ? <p className="text-sm text-muted-foreground">Ninguna en este período.</p> : (
                <ol className="space-y-1">
                  {stats.unresolved.map((u, i) => (
                    <li key={`${u.sessionId}-${u.at}-${i}`}><button className="press block w-full rounded-lg px-2 py-1.5 text-left hover:bg-muted" onClick={() => onOpenChat(u.sessionId)} type="button"><span className="block break-words text-sm">{u.question || "(sin texto)"}</span><span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Badge variant="warning">{UNRESOLVED_REASON_LABELS[u.reason] ?? UNRESOLVED_REASON_LABELS.otro}</Badge>{dateTime.format(new Date(u.at))}</span></button></li>
                  ))}
                </ol>
              )}
            </section>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <BarList empty="Nadie ha buscado técnicos todavía." items={stats.rubros.map((r) => ({ label: r.rubro, count: r.count }))} title="Rubros más buscados" />
            <BarList empty="Aún no hay comunas buscadas." items={stats.comunas.map((c) => ({ label: c.comuna, count: c.count }))} title="Comunas más buscadas" />
          </div>
          <p className="text-xs text-muted-foreground">Uso del modelo en el período: {number.format(stats.inputTokens)} tokens de entrada y {number.format(stats.outputTokens)} de salida. Las conversaciones son anónimas y se conservan 30 días.</p>
        </>
      ) : null}
    </div>
  );
}
