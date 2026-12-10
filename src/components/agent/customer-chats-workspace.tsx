"use client";
import { useState } from "react";

import { CustomerChatsViewer } from "@/components/agent/customer-chats-viewer";
import { CustomerChatStatsPanel } from "@/components/agent/customer-chat-stats-panel";
import type { CustomerChatStats } from "@/domain/agent/customer-chat-stats";
import type { CustomerChatSummary } from "@/domain/agent/customer-chat-transcript";
import { cn } from "@/lib/utils";

type Tab = "conversaciones" | "estadisticas";
const tabs: readonly { readonly id: Tab; readonly label: string }[] = [{ id: "conversaciones", label: "Conversaciones" }, { id: "estadisticas", label: "Estadísticas" }];

export function CustomerChatsWorkspace({ initialChats, initialStats, pageSize }: { readonly initialChats: readonly CustomerChatSummary[]; readonly initialStats: CustomerChatStats | null; readonly pageSize: number }) {
  const [tab, setTab] = useState<Tab>("conversaciones");
  const [focus, setFocus] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div aria-label="Vista" className="inline-flex rounded-xl border border-border bg-card p-1" role="tablist">
        {tabs.map((t) => (
          <button aria-controls={`panel-${t.id}`} aria-selected={tab === t.id} className={cn("press rounded-lg px-4 py-1.5 text-sm font-medium transition-colors duration-fast", tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")} id={`tab-${t.id}`} key={t.id} onClick={() => setTab(t.id)} role="tab" type="button">{t.label}</button>
        ))}
      </div>
      {/* Both stay mounted so the open conversation and its polling survive a trip to the statistics. */}
      <div aria-labelledby="tab-conversaciones" hidden={tab !== "conversaciones"} id="panel-conversaciones" role="tabpanel"><CustomerChatsViewer focusId={focus} initialChats={initialChats} pageSize={pageSize} /></div>
      <div aria-labelledby="tab-estadisticas" hidden={tab !== "estadisticas"} id="panel-estadisticas" role="tabpanel"><CustomerChatStatsPanel initialStats={initialStats} onOpenChat={(id) => { setFocus(id); setTab("conversaciones"); }} /></div>
    </div>
  );
}
