// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { DocumentPreview } from "@/components/admin/document-preview";
import { byText, mount } from "@/test/form-helpers";
import { act } from "react";

let view: ReturnType<typeof mount> | null = null;
afterEach(() => { view?.unmount(); view = null; });
const toggle = (label: string) => act(() => byText<HTMLButtonElement>(view!.container, "button", label).click());

describe("DocumentPreview", () => {
  it("loads nothing until the reviewer asks, then shows an image and can hide it", () => {
    view = mount(<DocumentPreview id="doc-1" mime="image/png" />);
    expect(view.container.querySelector("img")).toBeNull();
    toggle("Ver documento");
    expect(view.container.querySelector("img")!.getAttribute("src")).toBe("/api/technician-documents/doc-1?vista=1");
    toggle("Ocultar documento");
    expect(view.container.querySelector("img")).toBeNull();
  });

  it("shows a PDF in a titled frame and always offers a new tab as a fallback", () => {
    view = mount(<DocumentPreview id="doc-2" mime="application/pdf" />);
    toggle("Ver documento");
    expect(view.container.querySelector("iframe")!.getAttribute("title")).toBe("Documento del técnico");
    const link = byText<HTMLAnchorElement>(view.container, "a", "Abrir en una pestaña nueva");
    expect(link.getAttribute("href")).toBe("/api/technician-documents/doc-2?vista=1");
    expect(link.rel).toContain("noopener");
  });

  it("offers no preview when the type is unknown", () => {
    view = mount(<DocumentPreview id="doc-3" mime={null} />);
    expect(view.container.textContent).toBe("");
  });
});
