"use client";
import { useId, useState } from "react";

import { decideAgentPolicy, editAgentPolicy } from "@/app/actions/agent-policies";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { AGENT_POLICY_CATEGORIES, agentPolicyCategoryLabels, agentPolicyStatusLabels, type AgentPolicy } from "@/domain/agent/agent-policy";
import { cn } from "@/lib/utils";

const statusVariant = { proposed: "warning", approved: "success", rejected: "danger" } as const;
const sourceLabel = { seed: "Base inicial", agent: "Propuesta del agente", admin: "Administración" } as const;

/** One policy as a card: the superadmin approves, rejects or edits it. The builder agent can never do this. */
export function PolicyCard({ policy, fresh, onChange }: { readonly policy: AgentPolicy; readonly fresh?: boolean; readonly onChange: (policy: AgentPolicy) => void }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<"approved" | "rejected" | "edit" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ title: policy.title, category: policy.category, body: policy.body });

  async function decide(decision: "approved" | "rejected") {
    if (pending) return;
    setPending(decision); setError(null);
    try {
      const result = await decideAgentPolicy({ id: policy.id, decision, revision: policy.revision });
      if (result.ok) onChange(result.policy); else setError(result.message);
    } catch { setError("No se confirmó la respuesta. Actualiza la página antes de reintentar."); }
    finally { setPending(null); }
  }

  async function save() {
    if (pending) return;
    setPending("edit"); setError(null);
    try {
      const result = await editAgentPolicy({ id: policy.id, revision: policy.revision, ...draft });
      if (result.ok) { onChange(result.policy); setEditing(false); } else setError(result.message);
    } catch { setError("No se confirmó la respuesta. Actualiza la página antes de reintentar."); }
    finally { setPending(null); }
  }

  return (
    <article aria-labelledby={`${id}-title`} className={cn("space-y-3 rounded-xl border border-border bg-card p-4 shadow-sm transition-shadow", fresh && "ring-2 ring-primary/40")}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={statusVariant[policy.status]}>{agentPolicyStatusLabels[policy.status]}</Badge>
        <Badge variant="outline">{agentPolicyCategoryLabels[policy.category]}</Badge>
        <span className="text-xs text-muted-foreground">{sourceLabel[policy.source]}</span>
      </div>
      {editing ? (
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <fieldset className="min-w-0 space-y-3" disabled={pending !== null}>
            <Field htmlFor={`${id}-t`} label="Título"><Input id={`${id}-t`} maxLength={120} minLength={5} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required value={draft.title} /></Field>
            <Field htmlFor={`${id}-c`} label="Categoría">
              <Select id={`${id}-c`} onChange={(e) => setDraft({ ...draft, category: e.target.value as AgentPolicy["category"] })} value={draft.category}>
                {AGENT_POLICY_CATEGORIES.map((category) => <option key={category} value={category}>{agentPolicyCategoryLabels[category]}</option>)}
              </Select>
            </Field>
            <Field hint="Al guardar, vuelve a quedar como propuesta." htmlFor={`${id}-b`} label="Texto de la política"><Textarea className="min-h-40" id={`${id}-b`} maxLength={4000} minLength={20} onChange={(e) => setDraft({ ...draft, body: e.target.value })} required value={draft.body} /></Field>
            <div className="flex flex-wrap gap-2">
              <Button loading={pending === "edit"} size="sm" type="submit">Guardar</Button>
              <Button onClick={() => { setEditing(false); setDraft({ title: policy.title, category: policy.category, body: policy.body }); setError(null); }} size="sm" type="button" variant="ghost">Cancelar</Button>
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          <h3 className="text-base font-semibold leading-snug" id={`${id}-title`}>{policy.title}</h3>
          <p className="whitespace-pre-line break-words text-sm leading-relaxed">{policy.body}</p>
          {policy.rationale ? <p className="break-words text-xs leading-relaxed text-muted-foreground"><span className="font-semibold">Justificación:</span> {policy.rationale}</p> : null}
          <div className="flex flex-wrap gap-2 pt-1">
            {policy.status !== "approved" ? <Button disabled={pending !== null} loading={pending === "approved"} onClick={() => void decide("approved")} size="sm" type="button">Aprobar</Button> : null}
            {policy.status !== "rejected" ? <Button disabled={pending !== null} loading={pending === "rejected"} onClick={() => void decide("rejected")} size="sm" type="button" variant="outline">Rechazar</Button> : null}
            <Button disabled={pending !== null} onClick={() => { setDraft({ title: policy.title, category: policy.category, body: policy.body }); setEditing(true); }} size="sm" type="button" variant="ghost">Editar</Button>
          </div>
        </>
      )}
      {error ? <div aria-live="polite"><Alert tone="danger">{error}</Alert></div> : null}
    </article>
  );
}
