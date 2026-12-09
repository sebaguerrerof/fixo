import { describe, expect, it } from "vitest";

import { parseAgentPolicies } from "./agent-policy";
import { splitEvents, toChatTranscript } from "./chat-transcript";

describe("toChatTranscript", () => {
  it("merges the tool loop into one assistant bubble and hides tool results", () => {
    const bubbles = toChatTranscript([
      { role: "user", content: [{ type: "text", text: "Propón algo" }] },
      { role: "assistant", content: [{ type: "text", text: "Va." }, { type: "tool_use", id: "t1", name: "proponer_politica", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] },
      { role: "assistant", content: [{ type: "text", text: "Listo." }] },
    ]);
    expect(bubbles).toEqual([{ role: "user", text: "Propón algo", proposals: 0 }, { role: "assistant", text: "Va.\n\nListo.", proposals: 1 }]);
  });
});

describe("splitEvents", () => {
  it("keeps an incomplete trailing line for the next chunk and skips bad lines", () => {
    expect(splitEvents('{"type":"text","delta":"a"}\nnot json\n{"type":"do')).toEqual({ events: [{ type: "text", delta: "a" }], rest: '{"type":"do' });
  });
});

describe("parseAgentPolicies", () => {
  it("drops malformed rows", () => {
    const row = { id: "00000000-0000-4000-8000-000000000001", title: "T", category: "pagos", body: "B", rationale: null, status: "proposed", source: "seed", conversationId: null, decidedAt: null, decisionNote: null, revision: 1, createdAt: "x", updatedAt: "x" };
    expect(parseAgentPolicies([row, { ...row, status: "auto-approved" }, null])).toHaveLength(1);
    expect(parseAgentPolicies("nope")).toEqual([]);
  });
});
