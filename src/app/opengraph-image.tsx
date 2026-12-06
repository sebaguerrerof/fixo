import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { brand } from "@/design-system/brand";
import { LOGO_ASSETS } from "@/design-system/logo-assets";

export const alt = `${brand.name} — ${brand.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Static card drawn from the brand: institutional navy and green, with the logo file. It renders at build time, with no remote fonts or data.
// (An image response cannot read CSS variables, so the two brand colours are written here: keep them equal to the logo.)
const NAVY = "#011e43";
const GREEN = "#00d068";

// Read inside the handler, never when the module loads: Next imports this module to build the metadata of every page, and in the
// deployed functions the public folder does not exist, so a top-level read made every dynamic page fail.
function readLogo(): string | null {
  try { return `data:image/png;base64,${readFileSync(join(process.cwd(), "public/brand/logo-on-dark.png")).toString("base64")}`; } catch { return null; }
}

export default function OpengraphImage() {
  const logoHeight = 110;
  const logo = readLogo();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: NAVY, padding: 72, color: "#ffffff" }}>
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- rendered by next/og, which has no next/image
          <img alt={brand.name} height={logoHeight} src={logo} width={Math.round((logoHeight * LOGO_ASSETS["logo-on-dark"].width) / LOGO_ASSETS["logo-on-dark"].height)} />
        ) : (
          <div style={{ fontSize: 64, fontWeight: 700 }}>{brand.name}</div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, maxWidth: 940 }}>{brand.tagline}</div>
          <div style={{ fontSize: 32, color: "#a9bbd6", maxWidth: 900 }}>Técnicos verificados, cotizaciones claras y urgencias resueltas. Servicios a domicilio en Chile.</div>
        </div>
        <div style={{ display: "flex", height: 10, width: 220, background: GREEN, borderRadius: 5 }} />
      </div>
    ),
    size,
  );
}
