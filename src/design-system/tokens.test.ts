import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { CONTRAST_PAIRS } from "@/design-system/token-catalog";
import { contrastRatio, readTokenValues } from "@/design-system/read-tokens";

const css = readFileSync("src/app/globals.css", "utf8");
const themes = readTokenValues(css);


describe.each([[":root"], [".dark"]])("design tokens %s", (selector) => {
  const tokens = selector === ".dark" ? themes.dark : themes.light;

  it.each(CONTRAST_PAIRS)("%s on %s reaches AA contrast (4.5:1)", (fg, bg) => {
    expect(tokens[fg], `missing token --${fg}`).toBeDefined();
    expect(tokens[bg], `missing token --${bg}`).toBeDefined();
    expect(contrastRatio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("motion safety net", () => {
  it("neutralises animation, transitions and the scroll-reveal hiding under prefers-reduced-motion", () => {
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain("animation-duration: 1ms !important");
    expect(reduced).toContain("transition-duration: 1ms !important");
    expect(reduced).toContain('.reveal[data-armed="true"] { opacity: 1; transform: none; }');
    expect(reduced).toContain(".skeleton::after { display: none; }");
  });

  it("only hides content once a component has armed it (server HTML is never hidden by CSS alone)", () => {
    expect(css).not.toMatch(/\.js\s+\.reveal/);
    expect(css).toMatch(/\.reveal\[data-armed="true"\]\s*\{\s*opacity: 0/);
  });
});

describe("surface/text pairing in components", () => {
  it("inverse (always-dark) surfaces never use theme text tokens, which flip with the theme (text-background/foreground/muted-foreground)", () => {
    const offenders: string[] = [];
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((entry) => { const path = join(dir, entry); return statSync(path).isDirectory() ? walk(path) : path.endsWith(".tsx") && !path.includes(".test.") ? [path] : []; });
    for (const file of walk("src")) {
      readFileSync(file, "utf8").split("\n").forEach((line, index) => {
        for (const match of line.matchAll(/className="([^"]*\bbg-inverse\b[^"]*)"/g)) {
          if (/\btext-(background|foreground|muted-foreground)\b/.test(match[1])) offenders.push(`${file}:${index + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
