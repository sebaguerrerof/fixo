import { readFileSync } from "node:fs";

export type Hsl = readonly [number, number, number];
export type TokenValues = Record<string, Hsl>;

/** Reads the colour tokens of one theme block of globals.css ("light" inherits nothing; "dark" is layered over the light values). */
export function readTokenValues(css = readFileSync("src/app/globals.css", "utf8")): { light: TokenValues; dark: TokenValues } {
  const block = (selector: string): TokenValues => {
    const start = css.indexOf(`${selector} {`);
    const body = css.slice(start, css.indexOf("\n  }", start));
    const tokens: Record<string, Hsl> = {};
    for (const match of body.matchAll(/--([a-z-]+):\s*(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%;/g)) tokens[match[1]] = [Number(match[2]), Number(match[3]), Number(match[4])];
    return tokens;
  };
  const light = block(":root");
  return { light, dark: { ...light, ...block(".dark") } };
}

function toRgb([h, s, l]: Hsl): [number, number, number] {
  const sat = s / 100, light = l / 100, a = sat * Math.min(light, 1 - light);
  const f = (n: number) => { const k = (n + h / 30) % 12; return light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}

export function hslToHex(color: Hsl): string {
  return `#${toRgb(color).map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function luminance(color: Hsl): number {
  const [r, g, b] = toRgb(color).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: Hsl, b: Hsl): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
