// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import DesignSystemPage, { metadata } from "./page";

const html = () => { const container = document.createElement("div"); container.innerHTML = renderToStaticMarkup(<DesignSystemPage />); return container; };

describe("/design-system", () => {
  it("is not indexed by search engines", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("has one h1 and the five sections that the index links to", () => {
    const page = html();
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    for (const id of ["marca", "colores", "tipografia", "forma", "componentes"]) {
      expect(page.querySelector(`section#${id}`), id).not.toBeNull();
      expect(page.querySelector(`a[href='#${id}']`), id).not.toBeNull();
    }
  });

  it("shows both themes of every swatch and every contrast pair from the real tokens", () => {
    const page = html();
    expect(page.querySelectorAll("tbody tr").length).toBeGreaterThan(60);
    expect(page.textContent).not.toContain("No cumple");
    expect(page.textContent).toContain("#012357");
  });

  it("shows the real logo files for light and dark surfaces", () => {
    const sources = [...html().querySelectorAll("img")].map((image) => image.getAttribute("src"));
    for (const file of ["logo", "logo-on-dark", "mark", "mark-on-dark"]) expect(sources).toContain(`/brand/${file}.png`);
  });

  it("has no repeated ids (every component is shown twice, once per theme) and every label points to a control", () => {
    const page = html();
    const seen = new Map<string, number>();
    for (const node of page.querySelectorAll("[id]")) seen.set(node.id, (seen.get(node.id) ?? 0) + 1);
    expect([...seen].filter(([, count]) => count > 1).map(([id]) => id)).toEqual([]);
    for (const label of page.querySelectorAll("label[for]")) expect(page.querySelector(`#${CSS.escape(label.getAttribute("for")!)}`), label.textContent ?? "").not.toBeNull();
  });
});
