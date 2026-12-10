import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HeroScene, pointerToUnit } from "./hero-scene";

const box = { left: 100, top: 50, width: 800, height: 400 };

describe("pointerToUnit", () => {
  it("is 0 at the center, -1 and 1 at the edges", () => {
    expect(pointerToUnit(500, 250, box)).toEqual({ x: 0, y: 0 });
    expect(pointerToUnit(100, 50, box)).toEqual({ x: -1, y: -1 });
    expect(pointerToUnit(900, 450, box)).toEqual({ x: 1, y: 1 });
  });

  it("never overshoots when the pointer is outside the box", () => {
    expect(pointerToUnit(-5000, 9000, box)).toEqual({ x: -1, y: 1 });
  });

  it("is 0 for an empty box instead of dividing by zero", () => {
    expect(pointerToUnit(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe("HeroScene", () => {
  const html = renderToStaticMarkup(<HeroScene />);

  it("renders five tiles, each with its own depth for the cursor response", () => {
    expect(html.match(/hero-parallax/g)).toHaveLength(5);
    expect(html.match(/--depth:\d+px/g)).toHaveLength(5);
  });

  it("is decorative and downloads no images", () => {
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("pointer-events-none");
    expect(html).not.toContain("<img");
  });
});
