import type { Metadata } from "next";
import Link from "next/link";

import { BrandSection } from "@/components/design-system/brand-section";
import { ColorSection } from "@/components/design-system/color-section";
import { ComponentsSection } from "@/components/design-system/components-section";
import { ShapeSection, TypographySection } from "@/components/design-system/foundations-section";
import { Logo } from "@/components/shared/logo";
import { brand } from "@/design-system/brand";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Sistema de diseño", description: `Marca, colores, tipografía y componentes de ${brand.name}.`, robots: { index: false, follow: false } };

const sections = [["marca", "Marca"], ["colores", "Colores"], ["tipografia", "Tipografía"], ["forma", "Forma y movimiento"], ["componentes", "Componentes"]] as const;

/** Living reference of the design system: it renders the real tokens and components, so it can never drift from the site. */
export default function DesignSystemPage() {
  return (
    <main className="container max-w-6xl space-y-10 pb-20 pt-8">
      <header className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4"><Logo /><Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" href="/">Volver al sitio</Link></div>
        <h1 className="text-4xl">Sistema de diseño</h1>
        <p className="max-w-prose leading-7 text-muted-foreground">Todo lo visual de {brand.name} en un solo lugar: la marca, los colores institucionales, la tipografía y los componentes. Esta página se arma con los mismos valores y componentes que usa el sitio, por lo que siempre está al día.</p>
        <nav aria-label="Secciones">
          <ul className="flex flex-wrap gap-x-5">{sections.map(([id, label]) => <li key={id}><a className="inline-flex min-h-11 min-w-11 items-center justify-center text-sm font-semibold text-primary underline" href={`#${id}`}>{label}</a></li>)}</ul>
        </nav>
      </header>
      <BrandSection />
      <ColorSection />
      <TypographySection />
      <ShapeSection />
      <ComponentsSection />
    </main>
  );
}
