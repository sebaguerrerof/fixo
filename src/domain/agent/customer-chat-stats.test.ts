import { describe, expect, it } from "vitest";

import { groupQuestions, normalizeQuestion, parseCustomerChatStats, topTopics, unresolvedRate } from "./customer-chat-stats";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const q = (text: string, at: string, n = 1) => ({ text, at, sessionId: id(n) });

describe("normalizeQuestion", () => {
  it("ignores case, accents, punctuation and spacing", () => {
    expect(normalizeQuestion("¿Cuánto  cobran?")).toBe("cuanto cobran");
    expect(normalizeQuestion("cuanto cobran")).toBe("cuanto cobran");
  });
});

describe("groupQuestions", () => {
  it("counts the same question asked in different words of writing and shows the latest wording", () => {
    const groups = groupQuestions([q("¿Cuánto cobran?", "2026-12-01T10:00:00Z", 1), q("cuanto cobran", "2026-12-02T10:00:00Z", 2), q("¿Hay gasfíter?", "2026-12-03T10:00:00Z", 3)]);
    expect(groups[0]).toEqual({ text: "cuanto cobran", count: 2, sessionId: id(2) });
    expect(groups[1]?.count).toBe(1);
  });

  it("puts the most recent first on ties, skips empty ones and respects the limit", () => {
    const groups = groupQuestions([q("uno", "2026-12-01T00:00:00Z"), q("dos", "2026-12-02T00:00:00Z"), q("??", "2026-12-03T00:00:00Z")], 1);
    expect(groups.map((g) => g.text)).toEqual(["dos"]);
  });
});

describe("topTopics", () => {
  it("counts words once per message, drops filler and one-off words", () => {
    const topics = topTopics([{ text: "Hola, necesito un gasfíter urgente" }, { text: "¿Tienen gasfíter en Ñuñoa? gasfíter gasfíter" }, { text: "Busco electricista" }]);
    expect(topics).toEqual([{ word: "gasfiter", count: 2 }]);
  });
});

describe("unresolvedRate", () => {
  it("is a percentage of visitor messages, null without data", () => {
    expect(unresolvedRate({ unresolvedCount: 1, visitorMessages: 4 })).toBe(25);
    expect(unresolvedRate({ unresolvedCount: 0, visitorMessages: 0 })).toBeNull();
  });
});

describe("parseCustomerChatStats", () => {
  it("accepts the database shape and tolerates missing lists and text values", () => {
    const stats = parseCustomerChatStats({ periodDays: 7, conversations: 3, unresolved: [{ at: "2026-12-01T00:00:00Z", sessionId: id(1), question: null, reason: null }], rubros: [{ rubro: "gasfiteria", count: 2 }] });
    expect(stats?.conversations).toBe(3);
    expect(stats?.visitorMessages).toBe(0);
    expect(stats?.unresolved[0]).toMatchObject({ question: "", reason: "otro" });
    expect(stats?.comunas).toEqual([]);
  });

  it("rejects anything that is not an object", () => {
    expect(parseCustomerChatStats(null)).toBeNull();
    expect(parseCustomerChatStats("x")).toBeNull();
  });
});
