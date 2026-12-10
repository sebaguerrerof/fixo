import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/app/actions/customer-chats", () => ({ loadAdminCustomerChatStats: vi.fn() }));

import { parseCustomerChatStats } from "@/domain/agent/customer-chat-stats";
import { CustomerChatStatsPanel } from "./customer-chat-stats-panel";

const id = "00000000-0000-4000-8000-000000000001";
const stats = parseCustomerChatStats({
  periodDays: 7, conversations: 4, loggedInConversations: 1, visitorMessages: 8, assistantReplies: 8, inputTokens: 12000, outputTokens: 900, catalogLookups: 3, unresolvedCount: 1,
  daily: [{ day: "2026-12-08", conversations: 1, messages: 2 }, { day: "2026-12-09", conversations: 3, messages: 6 }],
  rubros: [{ rubro: "gasfiteria", count: 3 }], comunas: [{ comuna: "Ñuñoa", count: 2 }],
  unresolved: [{ at: "2026-12-09T15:00:00Z", sessionId: id, question: "¿Hacen descuentos por volumen?", reason: "sin_politica" }],
  questions: [{ text: "¿Cuánto cobran?", at: "2026-12-09T14:00:00Z", sessionId: id }, { text: "cuanto cobran", at: "2026-12-09T15:00:00Z", sessionId: id }],
});

describe("CustomerChatStatsPanel", () => {
  it("shows the metrics, the unresolved questions with their reason, and the searched rubros and comunas", () => {
    const html = renderToStaticMarkup(<CustomerChatStatsPanel initialStats={stats} onOpenChat={() => undefined} />);
    for (const text of ["Conversaciones", "1 con sesión iniciada", "2,0 por conversación", "Consultas al catálogo", "13% de los mensajes", "¿Hacen descuentos por volumen?", "Sin política aprobada", "gasfiteria", "Ñuñoa", "2×", "12.000 tokens de entrada"]) expect(html).toContain(text);
    expect(html).toContain("7 días");
    expect(html).toContain("30 días");
  });

  it("explains each empty section instead of showing blanks", () => {
    const empty = parseCustomerChatStats({ periodDays: 7 });
    const html = renderToStaticMarkup(<CustomerChatStatsPanel initialStats={empty} onOpenChat={() => undefined} />);
    for (const text of ["Aún no hay preguntas en este período.", "Ninguna en este período.", "Nadie ha buscado técnicos todavía.", "Aún no hay comunas buscadas."]) expect(html).toContain(text);
  });

  it("reports a failed load", () => {
    expect(renderToStaticMarkup(<CustomerChatStatsPanel initialStats={null} onOpenChat={() => undefined} />)).toContain("No pudimos cargar las estadísticas.");
  });
});
