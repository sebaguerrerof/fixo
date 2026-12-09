import { z } from "zod";

/** Policies for the future customer-service agent. Only a superadmin approves them; the builder agent can only propose. */
export const AGENT_POLICY_CATEGORIES = ["general", "servicios", "cotizaciones", "pagos", "agenda", "calificaciones", "reclamos", "privacidad", "catalogo", "tono", "limites"] as const;
export type AgentPolicyCategory = (typeof AGENT_POLICY_CATEGORIES)[number];

export const AGENT_POLICY_STATUSES = ["proposed", "approved", "rejected"] as const;
export type AgentPolicyStatus = (typeof AGENT_POLICY_STATUSES)[number];

export const agentPolicyCategoryLabels: Record<AgentPolicyCategory, string> = {
  general: "General", servicios: "Servicios", cotizaciones: "Cotizaciones", pagos: "Pagos", agenda: "Agenda y ejecución",
  calificaciones: "Calificaciones", reclamos: "Cancelaciones y reclamos", privacidad: "Privacidad", catalogo: "Catálogo de técnicos",
  tono: "Tono", limites: "Límites",
};

export const agentPolicyStatusLabels: Record<AgentPolicyStatus, string> = { proposed: "Propuesta", approved: "Aprobada", rejected: "Rechazada" };

export interface AgentPolicy {
  readonly id: string;
  readonly title: string;
  readonly category: AgentPolicyCategory;
  readonly body: string;
  readonly rationale: string | null;
  readonly status: AgentPolicyStatus;
  readonly source: "seed" | "agent" | "admin";
  readonly conversationId: string | null;
  readonly decidedAt: string | null;
  readonly decisionNote: string | null;
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Same limits as the database checks, so a bad proposal is rejected before the RPC. */
export const policyDraftSchema = z.object({
  title: z.string().trim().min(5).max(120),
  category: z.enum(AGENT_POLICY_CATEGORIES),
  body: z.string().trim().min(20).max(4000),
  rationale: z.string().trim().max(1000).optional(),
});
export type PolicyDraft = z.infer<typeof policyDraftSchema>;

const policyRowSchema = z.object({
  id: z.string().uuid(), title: z.string(), category: z.enum(AGENT_POLICY_CATEGORIES), body: z.string(), rationale: z.string().nullable(),
  status: z.enum(AGENT_POLICY_STATUSES), source: z.enum(["seed", "agent", "admin"]), conversationId: z.string().uuid().nullable(),
  decidedAt: z.string().nullable(), decisionNote: z.string().nullable(), revision: z.number().int().positive(), createdAt: z.string(), updatedAt: z.string(),
});

/** Parses the RPC payload; malformed rows are dropped instead of breaking the page. */
export function parseAgentPolicies(value: unknown): readonly AgentPolicy[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => { const parsed = policyRowSchema.safeParse(row); return parsed.success ? [parsed.data] : []; });
}

export function parseAgentPolicy(value: unknown): AgentPolicy | null {
  const parsed = policyRowSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
