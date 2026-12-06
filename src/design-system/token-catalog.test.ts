import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { readTokenValues } from "@/design-system/read-tokens";
import { CONTRAST_PAIRS, NON_COLOR_TOKENS, TOKEN_GROUPS } from "@/design-system/token-catalog";

const css = readFileSync("src/app/globals.css", "utf8");
const documented = TOKEN_GROUPS.flatMap((group) => group.tokens.map((token) => token.name));

describe("design system catalog", () => {
  it("documents every colour token of the CSS, so a new token cannot go unexplained", () => {
    const { light } = readTokenValues(css);
    expect(Object.keys(light).filter((name) => !documented.includes(name) && !NON_COLOR_TOKENS.includes(name))).toEqual([]);
  });

  it("documents only tokens that exist, once each, in both themes", () => {
    const { light, dark } = readTokenValues(css);
    expect(new Set(documented).size).toBe(documented.length);
    for (const name of documented) { expect(light[name], name).toBeDefined(); expect(dark[name], name).toBeDefined(); }
  });

  it("every pair checked for contrast uses documented tokens", () => {
    for (const [text, background] of CONTRAST_PAIRS) { expect(documented, text).toContain(text); expect(documented, background).toContain(background); }
  });

  it("the non-colour tokens it lists are defined in the CSS", () => {
    for (const name of NON_COLOR_TOKENS) expect(css, name).toContain(`--${name}:`);
  });

  it("the brand theme colour of the browser matches the primary colour (light) so the address bar follows the palette", async () => {
    const { brand } = await import("@/design-system/brand");
    const { hslToHex, readTokenValues: read } = await import("@/design-system/read-tokens");
    expect(brand.themeColor.light.toUpperCase()).toBe(hslToHex(read(css).light.primary));
  });
});
