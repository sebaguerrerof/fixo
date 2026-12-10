import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HomeHero } from "./home-hero";

describe("HomeHero", () => {
  const html = renderToStaticMarkup(<HomeHero brandName="Marca" suggestions={["¿Cómo pido una cotización?"]} />);

  it("has one heading and the two paths: chat with the assistant, or apply as a technician", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.replace(/<[^>]+>/g, "")).toContain("Un técnico de confianza para cada arreglo del hogar.");
    expect(html).toContain("Chatea con nosotros");
    expect(html).toContain("Quiero ser técnico");
    expect(html).toContain('href="/registro/tecnico"');
  });

  it("is honest about who answers and does not open the chat until asked", () => {
    expect(html).toContain("asistente virtual");
    expect(html).not.toContain("home-chat-message");
  });

  it("uses the brand name it is given and no invented figures", () => {
    expect(html).toContain("Marca publica solo perfiles revisados");
    expect(html).not.toMatch(/\d+\s*(\+|técnicos|clientes|reseñas)/i);
  });

  it("has a decorative 3D scene that assistive tech and the pointer ignore, with no images to download", () => {
    expect(html).toContain('class="hero-scene pointer-events-none');
    expect(html).toContain('aria-hidden="true" class="hero-scene');
    expect(html.match(/class="hero-tilt/g)).toHaveLength(5);
    expect(html).not.toContain("<img");
  });
});
