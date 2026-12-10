import { describe, expect, it } from "vitest";

import { parseCustomerChatSummaries, toCustomerTranscript } from "./customer-chat-transcript";

describe("toCustomerTranscript", () => {
  it("merges the tool loop into one assistant bubble, hides tool results and counts catalog lookups", () => {
    const bubbles = toCustomerTranscript([
      { role: "user", content: [{ type: "text", text: "Muéstrame técnicos" }], createdAt: "2026-12-09T10:00:00Z" },
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "consultar_catalogo", input: {} }], createdAt: "2026-12-09T10:00:01Z" },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "{}" }], createdAt: "2026-12-09T10:00:02Z" },
      { role: "assistant", content: [{ type: "text", text: "Hay 1 técnico." }], createdAt: "2026-12-09T10:00:03Z" },
    ]);
    expect(bubbles).toEqual([
      { role: "user", text: "Muéstrame técnicos", catalogLookups: 0, at: "2026-12-09T10:00:00Z" },
      { role: "assistant", text: "Hay 1 técnico.", catalogLookups: 1, at: "2026-12-09T10:00:01Z" },
    ]);
  });
});

describe("parseCustomerChatSummaries", () => {
  it("keeps valid rows, tolerates a missing preview and drops malformed ones", () => {
    const row = { id: "00000000-0000-4000-8000-000000000001", createdAt: "x", lastSeenAt: "y", turns: 2, firstMessage: null };
    expect(parseCustomerChatSummaries([row, { ...row, id: "nope" }, null])).toEqual([{ ...row, firstMessage: "", visitor: null }]);
    expect(parseCustomerChatSummaries([{ ...row, visitor: { id: "00000000-0000-4000-8000-0000000000aa", name: null, email: "a@b.cl", role: "customer" } }])[0]?.visitor).toEqual({ id: "00000000-0000-4000-8000-0000000000aa", name: "Sin nombre", email: "a@b.cl", role: "customer" });
    expect(parseCustomerChatSummaries("nope")).toEqual([]);
  });
});
