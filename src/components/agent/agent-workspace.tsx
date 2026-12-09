"use client";
import { ArrowUp, MessageSquarePlus, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { loadAgentConversation } from "@/app/actions/agent-policies";
import { ChatMarkdown } from "@/components/agent/chat-markdown";
import { PolicyCard } from "@/components/agent/policy-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { AgentPolicy, AgentPolicyStatus } from "@/domain/agent/agent-policy";
import { splitEvents, type ChatBubble } from "@/domain/agent/chat-transcript";
import { cn } from "@/lib/utils";

interface Conversation { readonly id: string; readonly title: string }
type Filter = AgentPolicyStatus | "all";

const filters: readonly (readonly [Filter, string])[] = [["proposed", "Propuestas"], ["approved", "Aprobadas"], ["rejected", "Rechazadas"], ["all", "Todas"]];
const suggestions = [
  "Revisa la base inicial y dime qué políticas faltan para atender bien a un cliente.",
  "Propón cómo debe responder el agente cuando un cliente pregunta por un técnico de un rubro.",
  "Propón una política para clientes molestos por un trabajo mal hecho.",
];

export function AgentWorkspace({ initialConversations, initialPolicies, chatEnabled }: { readonly initialConversations: readonly Conversation[]; readonly initialPolicies: readonly AgentPolicy[]; readonly chatEnabled: boolean }) {
  const [conversations, setConversations] = useState<Conversation[]>([...initialConversations]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [bubbles, setBubbles] = useState<ChatBubble[]>([]);
  const [policies, setPolicies] = useState<AgentPolicy[]>([...initialPolicies]);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState<Filter>("proposed");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"sending" | "loading" | null>(null);
  const [activity, setActivity] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [bubbles, activity]);
  useEffect(() => () => abort.current?.abort(), []);

  const counts = useMemo(() => ({ proposed: policies.filter((p) => p.status === "proposed").length, approved: policies.filter((p) => p.status === "approved").length, rejected: policies.filter((p) => p.status === "rejected").length, all: policies.length }), [policies]);
  const visible = useMemo(() => policies.filter((p) => filter === "all" || p.status === filter), [policies, filter]);

  function upsertPolicy(policy: AgentPolicy) {
    setPolicies((current) => [policy, ...current.filter((p) => p.id !== policy.id)]);
  }

  async function openConversation(id: string | null) {
    if (busy) return;
    setError(null); setActiveId(id);
    if (!id) { setBubbles([]); return; }
    setBusy("loading");
    try {
      const result = await loadAgentConversation(id);
      if (result.ok) setBubbles(result.bubbles); else setError(result.message);
    } catch { setError("No pudimos abrir la conversación."); }
    finally { setBusy(null); }
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy || !chatEnabled) return;
    setError(null); setInput(""); setBusy("sending"); setActivity("Pensando…");
    setBubbles((current) => [...current, { role: "user", text: message, proposals: 0 }, { role: "assistant", text: "", proposals: 0 }]);
    const appendAssistant = (change: (bubble: ChatBubble) => ChatBubble) => setBubbles((current) => { const last = current.at(-1); return last?.role === "assistant" ? [...current.slice(0, -1), change(last)] : current; });
    const controller = new AbortController();
    abort.current = controller;
    let conversationId = activeId;
    try {
      const response = await fetch("/api/admin/agent/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId, message }), signal: controller.signal });
      if (!response.ok || !response.body) throw new Error((await response.text().catch(() => "")) || "No pudimos contactar al agente.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const parsed = splitEvents(buffer + decoder.decode(value, { stream: true }));
        buffer = parsed.rest;
        for (const raw of parsed.events) {
          const event = raw as { type?: string; [key: string]: unknown };
          if (event.type === "conversation" && typeof event.id === "string") {
            const created = { id: event.id, title: typeof event.title === "string" ? event.title : "Nueva conversación" };
            conversationId = created.id; setActiveId(created.id); setConversations((current) => [created, ...current.filter((c) => c.id !== created.id)]);
          } else if (event.type === "text" && typeof event.delta === "string") {
            const delta = event.delta;
            setActivity(null);
            appendAssistant((bubble) => ({ ...bubble, text: bubble.text + delta }));
          } else if (event.type === "tool") {
            setActivity(event.name === "proponer_politica" ? "Creando una tarjeta…" : event.name === "consultar_catalogo" ? "Consultando el catálogo…" : "Revisando las políticas…");
          } else if (event.type === "policy" && event.policy) {
            const policy = event.policy as AgentPolicy;
            upsertPolicy(policy); setFresh((current) => new Set(current).add(policy.id)); setFilter("proposed");
            appendAssistant((bubble) => ({ ...bubble, proposals: bubble.proposals + 1 }));
          } else if (event.type === "error" && typeof event.message === "string") {
            setError(event.message);
          }
        }
      }
    } catch (caught) {
      if (!controller.signal.aborted) setError(caught instanceof Error && caught.message.length < 200 ? caught.message : "No pudimos contactar al agente.");
    } finally {
      abort.current = null;
      setBusy(null); setActivity(null);
      setBubbles((current) => { const last = current.at(-1); return last?.role === "assistant" && !last.text && last.proposals === 0 ? current.slice(0, -1) : current; });
      if (conversationId) setConversations((current) => { const found = current.find((c) => c.id === conversationId); return found ? [found, ...current.filter((c) => c.id !== conversationId)] : current; });
    }
  }

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_400px]">
      <section aria-label="Conversación con el agente creador" className="grid min-h-[36rem] overflow-hidden rounded-2xl border border-border bg-card shadow-sm md:h-[calc(100dvh-13rem)] md:grid-cols-[210px_minmax(0,1fr)]">
        <nav aria-label="Conversaciones" className="flex min-h-0 flex-col gap-1 border-b border-border bg-muted/40 p-3 md:border-b-0 md:border-r">
          <Button className="mb-2 justify-start" disabled={busy !== null} onClick={() => void openConversation(null)} size="sm" type="button" variant="outline"><MessageSquarePlus aria-hidden="true" className="size-4" />Nueva conversación</Button>
          <div className="flex max-h-40 min-h-0 flex-col gap-1 overflow-y-auto md:max-h-none md:flex-1">
            {conversations.length === 0 ? <p className="px-2 text-xs text-muted-foreground">Aún no hay conversaciones.</p> : null}
            {conversations.map((conversation) => (
              <button aria-current={conversation.id === activeId ? "true" : undefined} className={cn("press truncate rounded-lg px-3 py-2 text-left text-sm transition-colors duration-fast", conversation.id === activeId ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:bg-card/70 hover:text-foreground")} disabled={busy !== null} key={conversation.id} onClick={() => void openConversation(conversation.id)} title={conversation.title} type="button">{conversation.title}</button>
            ))}
          </div>
        </nav>
        <div className="flex min-h-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6" ref={scroller}>
            {busy === "loading" ? <div className="flex h-full items-center justify-center"><Spinner label="Cargando conversación" /></div> : bubbles.length === 0 ? (
              <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-4 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary"><Sparkles aria-hidden="true" className="size-6" /></span>
                <div className="space-y-1"><h2 className="text-xl font-semibold">Agente creador de políticas</h2><p className="text-sm text-muted-foreground">Conversa sobre cómo debe atender el futuro agente a los clientes. Cada política que proponga aparece como tarjeta a la derecha para que la apruebes o rechaces.</p></div>
                {chatEnabled ? <div className="grid w-full gap-2">{suggestions.map((s) => <button className="press rounded-xl border border-border bg-background px-4 py-3 text-left text-sm hover:bg-accent" key={s} onClick={() => void send(s)} type="button">{s}</button>)}</div> : null}
              </div>
            ) : (
              <ol className="mx-auto flex max-w-3xl flex-col gap-5">
                {bubbles.map((bubble, index) => (
                  <li className={cn("flex", bubble.role === "user" ? "justify-end" : "justify-start")} key={index}>
                    {bubble.role === "user" ? (
                      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">{bubble.text}</div>
                    ) : (
                      <div className="flex max-w-full gap-3 text-sm">
                        <span aria-hidden="true" className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Sparkles className="size-3.5" /></span>
                        <div className="min-w-0 space-y-2">
                          {bubble.text ? <ChatMarkdown text={bubble.text} /> : null}
                          {bubble.proposals > 0 ? <p className="text-xs font-medium text-muted-foreground">{bubble.proposals === 1 ? "Propuso 1 política: revísala en las tarjetas." : `Propuso ${bubble.proposals} políticas: revísalas en las tarjetas.`}</p> : null}
                        </div>
                      </div>
                    )}
                  </li>
                ))}
                {activity ? <li className="flex items-center gap-2 pl-10 text-sm text-muted-foreground" role="status"><Spinner className="size-4" />{activity}</li> : null}
              </ol>
            )}
          </div>
          <div className="border-t border-border p-3 sm:p-4">
            {error ? <div aria-live="polite" className="mx-auto mb-3 max-w-3xl"><Alert tone="danger">{error}</Alert></div> : null}
            {chatEnabled ? (
              <form className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-input bg-background p-2 focus-within:ring-2 focus-within:ring-ring" onSubmit={(event) => { event.preventDefault(); void send(input); }}>
                <label className="sr-only" htmlFor="agent-message">Mensaje para el agente</label>
                <textarea className="max-h-48 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-muted-foreground" disabled={busy !== null} id="agent-message" maxLength={4000} onChange={(e) => setInput(e.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(input); } }} placeholder="Escribe qué política quieres crear…" rows={1} value={input} />
                <Button aria-label="Enviar" className="rounded-xl" disabled={!input.trim() || busy !== null} loading={busy === "sending"} size="icon" type="submit">{busy === "sending" ? null : <ArrowUp aria-hidden="true" className="size-4" />}</Button>
              </form>
            ) : <Alert tone="warning" title="El agente no está configurado">Falta la clave de Anthropic en el servidor (ANTHROPIC_API_KEY) o el interruptor FIXO_AGENT_BUILDER_ENABLED. Puedes revisar y decidir las políticas igualmente.</Alert>}
            <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-muted-foreground">Claude Haiku propone; solo tú apruebas. No escribas datos personales de clientes.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="policies-heading" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2"><h2 className="text-xl font-semibold" id="policies-heading">Políticas</h2><span className="text-xs text-muted-foreground">{counts.approved} aprobadas</span></div>
        <div aria-label="Filtrar políticas" className="flex flex-wrap gap-1 rounded-xl bg-muted p-1" role="group">
          {filters.map(([value, label]) => (
            <button aria-pressed={filter === value} className={cn("press flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors duration-fast", filter === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")} key={value} onClick={() => setFilter(value)} type="button">{label} ({counts[value]})</button>
          ))}
        </div>
        <div className="space-y-3 2xl:max-h-[calc(100dvh-17rem)] 2xl:overflow-y-auto 2xl:pr-1">
          {visible.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No hay políticas en este estado.</p> : null}
          {visible.map((policy) => <PolicyCard fresh={fresh.has(policy.id)} key={`${policy.id}-${policy.revision}`} onChange={upsertPolicy} policy={policy} />)}
        </div>
      </section>
    </div>
  );
}
