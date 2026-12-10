"use client";
import { RefreshCw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { listAdminCustomerChats, loadAdminCustomerChat } from "@/app/actions/customer-chats";
import { ChatMarkdown } from "@/components/agent/chat-markdown";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { CustomerChatBubble, CustomerChatSummary } from "@/domain/agent/customer-chat-transcript";
import { cn } from "@/lib/utils";

/** Chile time, explicit: server and browser must render the same text. */
const dateTime = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Santiago" });
const clock = new Intl.DateTimeFormat("es-CL", { timeStyle: "medium", timeZone: "America/Santiago" });
const REFRESH_MS = 20_000;
const roleLabels: Record<string, string> = { customer: "Cliente", technician: "Técnico", moderator: "Moderador", superadmin: "Superadmin" };

/** Merges a fresh first page with the older pages already loaded, newest first and without repeats. */
export function mergeChats(fresh: readonly CustomerChatSummary[], older: readonly CustomerChatSummary[]): CustomerChatSummary[] {
  const seen = new Set(fresh.map((c) => c.id));
  return [...fresh, ...older.filter((c) => !seen.has(c.id))].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

export function CustomerChatsViewer({ initialChats, pageSize, focusId = null }: { readonly initialChats: readonly CustomerChatSummary[]; readonly pageSize: number; readonly focusId?: string | null }) {
  const [chats, setChats] = useState<CustomerChatSummary[]>([...initialChats]);
  const [hasMore, setHasMore] = useState(initialChats.length >= pageSize);
  const [selected, setSelected] = useState<string | null>(null);
  const [bubbles, setBubbles] = useState<CustomerChatBubble[]>([]);
  const [loading, setLoading] = useState<"chat" | "more" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const selectedRef = useRef<string | null>(null);
  const olderRef = useRef<CustomerChatSummary[]>([]);
  const transcript = useRef<HTMLDivElement>(null);
  const selectedChat = chats.find((c) => c.id === selected) ?? null;

  const refreshChat = useCallback(async (id: string, quiet: boolean) => {
    if (!quiet) setLoading("chat");
    try {
      const result = await loadAdminCustomerChat(id);
      if (selectedRef.current !== id) return;
      if (result.ok) { setBubbles(result.bubbles); setError(null); } else setError(result.message);
    } catch { if (!quiet) setError("No pudimos abrir la conversación."); }
    finally { if (!quiet) setLoading(null); }
  }, []);

  const refreshList = useCallback(async () => {
    try {
      const result = await listAdminCustomerChats();
      if (!result.ok) { setError(result.message); return; }
      setChats(mergeChats(result.chats, olderRef.current));
      setUpdatedAt(new Date());
      if (selectedRef.current) void refreshChat(selectedRef.current, true);
    } catch { /* the next tick retries */ }
  }, [refreshChat]);

  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refreshList(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refreshList]);

  useEffect(() => { transcript.current?.scrollTo({ top: transcript.current.scrollHeight }); }, [bubbles]);

  const open = useCallback((id: string) => {
    selectedRef.current = id; setSelected(id); setBubbles([]); setError(null);
    void refreshChat(id, false);
  }, [refreshChat]);

  // Opened from the statistics tab: jump straight to that conversation.
  useEffect(() => { if (focusId) open(focusId); }, [focusId, open]);

  async function loadMore() {
    const last = chats.at(-1);
    if (!last || loading) return;
    setLoading("more");
    try {
      const result = await listAdminCustomerChats(new Date(last.lastSeenAt).toISOString());
      if (result.ok) { olderRef.current = mergeChats(olderRef.current, result.chats); setChats((current) => mergeChats(current, result.chats)); setHasMore(result.chats.length >= pageSize); }
      else setError(result.message);
    } catch { setError("No pudimos cargar más conversaciones."); }
    finally { setLoading(null); }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p>Anónimas, se conservan 30 días. Se actualizan solas cada 20 segundos{updatedAt ? ` · última revisión ${clock.format(updatedAt)}` : ""}.</p>
        <Button onClick={() => void refreshList()} size="sm" type="button" variant="outline"><RefreshCw aria-hidden="true" className="size-4" />Actualizar</Button>
      </div>
      {error ? <div aria-live="polite"><Alert tone="danger">{error}</Alert></div> : null}
      <div className="grid gap-4 lg:h-[calc(100dvh-14rem)] lg:min-h-[32rem] lg:grid-cols-[340px_minmax(0,1fr)]">
        <nav aria-label="Conversaciones del asistente" className="flex max-h-80 min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card lg:max-h-none">
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
            {chats.length === 0 ? <p className="p-4 text-center text-sm text-muted-foreground">Aún no hay conversaciones. Aparecerán aquí cuando alguien escriba en el inicio.</p> : null}
            {chats.map((chat) => (
              <button aria-current={chat.id === selected ? "true" : undefined} className={cn("press block w-full rounded-xl px-3 py-2.5 text-left transition-colors duration-fast", chat.id === selected ? "bg-accent" : "hover:bg-muted")} key={chat.id} onClick={() => open(chat.id)} type="button">
                <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold">{chat.visitor ? <><span className="min-w-0 truncate">{chat.visitor.name}</span><Badge variant="secondary">{roleLabels[chat.visitor.role] ?? chat.visitor.role}</Badge></> : <span className="text-muted-foreground">Visitante anónimo</span>}</span>
                <span className="line-clamp-2 break-words text-sm font-medium">{chat.firstMessage || "(sin texto)"}</span>
                <span className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{dateTime.format(new Date(chat.lastSeenAt))}</span><span>{chat.turns} {chat.turns === 1 ? "mensaje" : "mensajes"}</span></span>
              </button>
            ))}
            {hasMore && chats.length > 0 ? <Button className="w-full" loading={loading === "more"} onClick={() => void loadMore()} size="sm" type="button" variant="ghost">Cargar más</Button> : null}
          </div>
        </nav>
        <section aria-label="Conversación seleccionada" className="flex min-h-[24rem] min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card">
          {selectedChat ? (
            <header className="border-b border-border px-4 py-3 sm:px-6">
              {selectedChat.visitor ? (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><strong className="break-words">{selectedChat.visitor.name}</strong>{selectedChat.visitor.email ? <span className="break-all text-muted-foreground">{selectedChat.visitor.email}</span> : null}<Badge variant="secondary">{roleLabels[selectedChat.visitor.role] ?? selectedChat.visitor.role}</Badge></p>
              ) : <p className="text-sm text-muted-foreground">Visitante anónimo (no había iniciado sesión)</p>}
            </header>
          ) : null}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6" ref={transcript}>
            {loading === "chat" ? <div className="flex h-full items-center justify-center"><Spinner label="Cargando conversación" /></div>
              : !selected ? <p className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">Elige una conversación de la lista para leerla.</p>
              : (
                <ol className="mx-auto flex max-w-3xl flex-col gap-5">
                  {bubbles.map((bubble, index) => (
                    <li className={cn("flex flex-col gap-1", bubble.role === "user" ? "items-end" : "items-start")} key={index}>
                      {bubble.role === "user" ? (
                        <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">{bubble.text}</div>
                      ) : (
                        <div className="flex max-w-full gap-3 text-sm">
                          <span aria-hidden="true" className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Sparkles className="size-3.5" /></span>
                          <div className="min-w-0 space-y-2">
                            {bubble.catalogLookups > 0 ? <Badge variant="info">Consultó el catálogo</Badge> : null}
                            {bubble.text ? <ChatMarkdown text={bubble.text} /> : <p className="text-muted-foreground">(sin respuesta)</p>}
                          </div>
                        </div>
                      )}
                      <span className="text-xs text-muted-foreground">{dateTime.format(new Date(bubble.at))}</span>
                    </li>
                  ))}
                </ol>
              )}
          </div>
        </section>
      </div>
    </div>
  );
}
