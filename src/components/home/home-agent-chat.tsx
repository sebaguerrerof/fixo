"use client";
import { ArrowLeft, ArrowUp, Sparkles, SquarePen } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { ChatMarkdown } from "@/components/agent/chat-markdown";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { splitEvents } from "@/domain/agent/chat-transcript";
import { cn } from "@/lib/utils";

interface Bubble { readonly role: "user" | "assistant"; readonly text: string }
interface Stored { readonly sessionId: string | null; readonly bubbles: Bubble[] }

export const STORAGE_KEY = "soyfixo-home-chat";
const MAX_LENGTH = 1000;

/** Restores a conversation from the tab's session storage; anything malformed is ignored. */
export function readStored(raw: string | null): Stored | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { sessionId?: unknown; bubbles?: unknown };
    const sessionId = typeof value.sessionId === "string" && /^[0-9a-f-]{36}$/i.test(value.sessionId) ? value.sessionId : null;
    const bubbles = Array.isArray(value.bubbles) ? value.bubbles.flatMap((b: unknown): Bubble[] => {
      const item = b as { role?: unknown; text?: unknown };
      return (item.role === "user" || item.role === "assistant") && typeof item.text === "string" ? [{ role: item.role, text: item.text.slice(0, 8000) }] : [];
    }).slice(-60) : [];
    return bubbles.length ? { sessionId, bubbles } : null;
  } catch { return null; }
}

const toolActivity: Record<string, string> = { consultar_catalogo: "Buscando técnicos…", registrar_pregunta_sin_respuesta: "Pensando…" };

/** Home page assistant: ChatGPT/Claude-like. Empty state centered with suggestions; once started, messages scroll and the composer sits at the bottom. */
export function HomeAgentChat({ brandName, suggestions, onBack, focusOnMount = false }: { readonly brandName: string; readonly suggestions: readonly string[]; readonly onBack?: () => void; readonly focusOnMount?: boolean }) {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const stored = readStored(window.sessionStorage.getItem(STORAGE_KEY));
    if (stored) { setBubbles([...stored.bubbles]); setSessionId(stored.sessionId); }
    setRestored(true);
    return () => abort.current?.abort();
  }, []);

  useEffect(() => {
    if (!restored || busy) return;
    if (bubbles.length) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionId, bubbles } satisfies Stored));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  }, [bubbles, sessionId, busy, restored]);

  // Opened by the visitor from the hero: the cursor is ready to type.
  useEffect(() => { if (focusOnMount) field.current?.focus(); }, [focusOnMount]);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [bubbles, activity]);

  function reset() {
    if (busy) return;
    setBubbles([]); setSessionId(null); setError(null); setInput("");
  }

  async function send(text: string) {
    const message = text.trim().slice(0, MAX_LENGTH);
    if (!message || busy) return;
    setError(null); setInput(""); setBusy(true); setActivity("Pensando…");
    setBubbles((current) => [...current, { role: "user", text: message }, { role: "assistant", text: "" }]);
    const controller = new AbortController();
    abort.current = controller;
    let current = sessionId;
    try {
      const response = await fetch("/api/agent/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: current, message }), signal: controller.signal });
      if (!response.ok || !response.body) throw new Error((await response.text().catch(() => "")).slice(0, 200) || "No pudimos responder ahora. Intenta de nuevo.");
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
          if (event.type === "session" && typeof event.id === "string") { current = event.id; setSessionId(event.id); }
          else if (event.type === "text" && typeof event.delta === "string") {
            const delta = event.delta;
            setActivity(null);
            setBubbles((all) => { const last = all.at(-1); return last?.role === "assistant" ? [...all.slice(0, -1), { role: "assistant", text: last.text + delta }] : all; });
          } else if (event.type === "tool" && typeof event.name === "string") setActivity(toolActivity[event.name] ?? "Buscando…");
          else if (event.type === "error" && typeof event.message === "string") setError(event.message);
        }
      }
    } catch (caught) {
      if (!controller.signal.aborted) setError(caught instanceof Error && caught.message ? caught.message : "No pudimos responder ahora. Intenta de nuevo.");
    } finally {
      abort.current = null;
      setBusy(false); setActivity(null);
      setBubbles((all) => { const last = all.at(-1); return last?.role === "assistant" && !last.text ? all.slice(0, -1) : all; });
    }
  }

  const empty = bubbles.length === 0;
  const composer = (
    <form className="flex items-end gap-2 rounded-3xl border border-input bg-card p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring" onSubmit={(event) => { event.preventDefault(); void send(input); }}>
      <label className="sr-only" htmlFor="home-chat-message">Escribe tu consulta</label>
      <textarea className="max-h-48 min-h-12 flex-1 resize-none bg-transparent px-3 py-3 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0" disabled={busy} id="home-chat-message" maxLength={MAX_LENGTH} ref={field} onChange={(e) => setInput(e.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(input); } }} placeholder="Pregunta por técnicos, cotizaciones o pagos…" rows={1} value={input} />
      <Button aria-label="Enviar" className="rounded-full" disabled={!input.trim() || busy} loading={busy} size="icon" type="submit">{busy ? null : <ArrowUp aria-hidden="true" className="size-5" />}</Button>
    </form>
  );
  const notice = <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">Las conversaciones se guardan 30 días para mejorar el servicio; si iniciaste sesión, quedan asociadas a tu cuenta. No escribas datos personales (dirección, teléfono, tarjetas). <Link className="underline underline-offset-4" href="/privacidad">Privacidad</Link></p>;
  const backButton = onBack ? <Button disabled={busy} onClick={onBack} size="sm" type="button" variant="ghost"><ArrowLeft aria-hidden="true" className="size-4" />Volver al inicio</Button> : null;
  const errorBox = error ? <div aria-live="polite" className="mb-3"><Alert tone="danger">{error}</Alert></div> : null;

  return (
    <section aria-label={`Asistente de ${brandName}`} className="border-b border-border">
      <div className={cn("container flex flex-col py-6", empty ? "min-h-[calc(100dvh-5rem)] justify-center sm:py-12" : "h-[calc(100dvh-5rem)] min-h-[32rem]")}>
        {empty ? (
          <div className="mx-auto w-full max-w-2xl animate-enter">
            {backButton ? <div className="mb-4 -ml-3">{backButton}</div> : null}
            <div className="mb-8 space-y-3 text-center">
              <span aria-hidden="true" className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10 text-primary"><Sparkles className="size-6" /></span>
              <h1 className="text-balance text-4xl leading-tight sm:text-5xl">¿En qué te ayudamos hoy?</h1>
              <p className="mx-auto max-w-lg text-muted-foreground">Cuéntame qué necesitas arreglar o pregúntame cómo funciona {brandName}. Puedo mostrarte técnicos verificados y orientarte paso a paso.</p>
            </div>
            {errorBox}
            {composer}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {suggestions.map((suggestion) => <button className="press rounded-full border border-border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-50" disabled={busy || !restored} key={suggestion} onClick={() => void send(suggestion)} type="button">{suggestion}</button>)}
            </div>
            {notice}
          </div>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between gap-2"><div className="-ml-3">{backButton}</div><Button disabled={busy} onClick={reset} size="sm" type="button" variant="ghost"><SquarePen aria-hidden="true" className="size-4" />Nueva conversación</Button></div>
            <div aria-busy={busy} aria-live="polite" className="min-h-0 flex-1 overflow-y-auto" ref={scroller} role="log">
              <ol className="mx-auto flex max-w-3xl flex-col gap-6 pb-4">
                {bubbles.map((bubble, index) => (
                  <li className={cn("flex", bubble.role === "user" ? "justify-end" : "justify-start")} key={index}>
                    {bubble.role === "user" ? (
                      <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-primary px-5 py-3 text-primary-foreground">{bubble.text}</div>
                    ) : (
                      <div className="flex max-w-full gap-3">
                        <span aria-hidden="true" className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Sparkles className="size-4" /></span>
                        <div className="min-w-0 pt-1"><ChatMarkdown text={bubble.text} /></div>
                      </div>
                    )}
                  </li>
                ))}
                {activity ? <li className="flex items-center gap-2 pl-11 text-sm text-muted-foreground" role="status"><Spinner className="size-4" />{activity}</li> : null}
              </ol>
            </div>
            <div className="mx-auto w-full max-w-3xl pt-2">{errorBox}{composer}{notice}</div>
          </>
        )}
      </div>
    </section>
  );
}
