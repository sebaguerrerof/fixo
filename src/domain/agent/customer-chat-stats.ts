import { z } from "zod";

export const STATS_PERIODS = [7, 14, 30] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];
export const statsPeriodSchema = z.union([z.literal(7), z.literal(14), z.literal(30)]);

export const UNRESOLVED_REASON_LABELS: Record<string, string> = {
  sin_politica: "Sin política aprobada",
  fuera_de_alcance: "Fuera del alcance",
  dato_no_disponible: "Dato no disponible",
  otro: "Otro motivo",
};

const count = z.coerce.number().int().min(0).catch(0);

export const customerChatStatsSchema = z.object({
  periodDays: count,
  conversations: count,
  loggedInConversations: count,
  visitorMessages: count,
  assistantReplies: count,
  inputTokens: count,
  outputTokens: count,
  catalogLookups: count,
  unresolvedCount: count,
  daily: z.array(z.object({ day: z.string(), conversations: count, messages: count })).catch([]),
  rubros: z.array(z.object({ rubro: z.string(), count })).catch([]),
  comunas: z.array(z.object({ comuna: z.string(), count })).catch([]),
  unresolved: z.array(z.object({ at: z.string(), sessionId: z.string().uuid(), question: z.string().nullable().transform((v) => v ?? ""), reason: z.string().nullable().transform((v) => v ?? "otro") })).catch([]),
  questions: z.array(z.object({ text: z.string(), at: z.string(), sessionId: z.string().uuid() })).catch([]),
});

export type CustomerChatStats = z.infer<typeof customerChatStatsSchema>;

export function parseCustomerChatStats(data: unknown): CustomerChatStats | null {
  const parsed = customerChatStatsSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export interface QuestionGroup { readonly text: string; readonly count: number; readonly sessionId: string }
export interface TopicCount { readonly word: string; readonly count: number }

/** Lowercase, no accents or punctuation, single spaces: "¿Cuánto  cobran?" and "cuanto cobran" are the same question. */
export function normalizeQuestion(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim();
}

const STOPWORDS = new Set(("hola buenas buenos dias tardes noches gracias favor quiero quisiera necesito puedo puedes pueden pueden tengo tiene tienen hacer hacen como cual cuales cuando donde porque para esto esta este estos estas esos esas unos unas algun alguna alguno hay son ser muy mas menos pero sobre desde hasta entre ustedes usted ellos ellas nosotros soyfixo fixo").split(" "));

/** Same question asked several times (after normalizing) first; ties go to the most recent. Shows the original wording of the latest one. */
export function groupQuestions(questions: readonly { readonly text: string; readonly at: string; readonly sessionId: string }[], limit = 8): QuestionGroup[] {
  const groups = new Map<string, { text: string; count: number; sessionId: string; at: string }>();
  for (const q of questions) {
    const key = normalizeQuestion(q.text);
    if (key.length < 3) continue;
    const current = groups.get(key);
    if (!current) groups.set(key, { text: q.text, count: 1, sessionId: q.sessionId, at: q.at });
    else { current.count += 1; if (q.at > current.at) { current.text = q.text; current.sessionId = q.sessionId; current.at = q.at; } }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || b.at.localeCompare(a.at)).slice(0, limit).map(({ text, count: n, sessionId }) => ({ text, count: n, sessionId }));
}

/** Words that appear in the most visitor messages (once per message), a rough view of the topics people ask about. */
export function topTopics(questions: readonly { readonly text: string }[], limit = 12): TopicCount[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    for (const word of new Set(normalizeQuestion(q.text).split(" "))) {
      if (word.length < 4 || STOPWORDS.has(word) || /^\d+$/.test(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts.entries()].map(([word, n]) => ({ word, count: n })).filter((t) => t.count >= 2).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)).slice(0, limit);
}

/** Share of the visitors' questions the agent logged as unresolved (0–100), or null with no data. */
export function unresolvedRate(stats: Pick<CustomerChatStats, "unresolvedCount" | "visitorMessages">): number | null {
  return stats.visitorMessages === 0 ? null : Math.min(100, Math.round((stats.unresolvedCount / stats.visitorMessages) * 100));
}
