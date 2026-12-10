import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/app/actions/customer-chats", () => ({ listAdminCustomerChats: vi.fn(), loadAdminCustomerChat: vi.fn() }));

import type { CustomerChatSummary } from "@/domain/agent/customer-chat-transcript";
import { CustomerChatsViewer, mergeChats } from "./customer-chats-viewer";

const chat = (id: string, lastSeenAt: string, firstMessage = "Hola", visitor: CustomerChatSummary["visitor"] = null): CustomerChatSummary => ({ id, createdAt: lastSeenAt, lastSeenAt, turns: 2, firstMessage, visitor });

describe("CustomerChatsViewer", () => {
  it("explains the empty state", () => {
    const html = renderToStaticMarkup(<CustomerChatsViewer initialChats={[]} pageSize={40} />);
    expect(html).toContain("Aún no hay conversaciones");
    expect(html).toContain("30 días");
  });

  it("lists conversations with Chile time, whatever the server's time zone", () => {
    const html = renderToStaticMarkup(<CustomerChatsViewer initialChats={[chat("00000000-0000-4000-8000-000000000001", "2026-12-09T13:00:00Z", "¿Cuánto cuesta un gasfíter?")]} pageSize={40} />);
    expect(html).toContain("¿Cuánto cuesta un gasfíter?");
    expect(html).toContain("2 mensajes");
    expect(html).toMatch(/10:00/); // 13:00Z is 10:00 in Chile (summer time)
  });
});

describe("who is asking", () => {
  it("shows the account of a signed-in visitor and marks the others as anonymous", () => {
    const html = renderToStaticMarkup(<CustomerChatsViewer initialChats={[
      chat("00000000-0000-4000-8000-000000000001", "2026-12-09T13:00:00Z", "Quiero un gasfíter", { id: "00000000-0000-4000-8000-0000000000aa", name: "Ana Pérez", email: "ana@example.com", role: "customer" }),
      chat("00000000-0000-4000-8000-000000000002", "2026-12-09T12:00:00Z", "Hola"),
    ]} pageSize={40} />);
    expect(html).toContain("Ana Pérez");
    expect(html).toContain("Cliente");
    expect(html).toContain("Visitante anónimo");
  });
});

describe("mergeChats", () => {
  it("keeps the newest first and drops repeats", () => {
    const a = chat("a", "2026-12-09T10:00:00Z"), b = chat("b", "2026-12-09T11:00:00Z"), c = chat("c", "2026-12-08T09:00:00Z");
    expect(mergeChats([b, a], [a, c]).map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
});
