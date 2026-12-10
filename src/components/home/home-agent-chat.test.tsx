import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ChatMarkdown } from "@/components/agent/chat-markdown";
import { HomeAgentChat, readStored } from "./home-agent-chat";

describe("HomeAgentChat", () => {
  it("opens as an empty chat with the heading, composer, suggestions and the retention notice", () => {
    const html = renderToStaticMarkup(<HomeAgentChat brandName="Marca" suggestions={["¿Cómo pido una cotización?"]} />);
    expect(html).toContain("<h1");
    expect(html).toContain("¿En qué te ayudamos hoy?");
    expect(html).toContain('for="home-chat-message"');
    expect(html).toContain("¿Cómo pido una cotización?");
    expect(html).toContain("30 días");
    expect(html).toContain("asociadas a tu cuenta");
    expect(html).toContain('href="/privacidad"');
    expect(html).not.toContain("Volver al inicio");
  });

  it("offers a way back to the hero only when it is opened from one", () => {
    const html = renderToStaticMarkup(<HomeAgentChat brandName="Marca" onBack={() => undefined} suggestions={[]} />);
    expect(html).toContain("Volver al inicio");
  });
});

describe("readStored", () => {
  it("restores a valid conversation and ignores anything malformed", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(readStored(JSON.stringify({ sessionId: id, bubbles: [{ role: "user", text: "Hola" }, { role: "x", text: "no" }, { role: "assistant", text: 5 }] }))).toEqual({ sessionId: id, bubbles: [{ role: "user", text: "Hola" }] });
    expect(readStored(JSON.stringify({ sessionId: "'; drop", bubbles: [{ role: "user", text: "Hola" }] }))?.sessionId).toBeNull();
    expect(readStored("{broken")).toBeNull();
    expect(readStored(null)).toBeNull();
    expect(readStored(JSON.stringify({ sessionId: null, bubbles: [] }))).toBeNull();
  });
});

describe("ChatMarkdown links", () => {
  it("renders internal links only", () => {
    const html = renderToStaticMarkup(<ChatMarkdown text={"[Ana](/tecnicos/ana) y [mala](//evil.com) y [otra](https://evil.com) y [js](javascript:alert(1))"} />);
    expect(html).toContain('href="/tecnicos/ana"');
    expect(html.match(/href="/g)).toHaveLength(1);
    expect(html).toContain("[mala](//evil.com)");
  });
});
