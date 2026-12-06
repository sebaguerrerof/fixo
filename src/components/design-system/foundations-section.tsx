import { Code, Section, SubTitle, ThemePair } from "@/components/design-system/parts";
import { readFileSync } from "node:fs";

const read = (name: string, css: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]?.trim() ?? "—";

export function TypographySection() {
  return (
    <Section description="Una sola familia, Barlow, en dos anchos: Barlow Semi Condensed para títulos y Barlow para el texto. Se cargan desde el propio sitio." id="tipografia" title="Tipografía">
      <ThemePair>{() => (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">Título 1 · <Code>text-4xl</Code></p>
          <p className="font-display text-4xl font-bold">Técnicos de confianza para tu hogar</p>
          <p className="text-xs text-muted-foreground">Título 2 · <Code>text-3xl</Code></p>
          <p className="font-display text-3xl font-bold">Cotizaciones claras</p>
          <p className="text-xs text-muted-foreground">Título 3 · <Code>text-2xl</Code></p>
          <p className="font-display text-2xl font-bold">Perfil verificado</p>
          <p className="text-xs text-muted-foreground">Título 4 · <Code>text-xl</Code></p>
          <p className="font-display text-xl font-bold">Historial de la postulación</p>
          <p className="text-xs text-muted-foreground">Texto · <Code>text-base</Code></p>
          <p className="max-w-prose leading-7">Encuentra técnicos verificados, pide cotizaciones y resuelve urgencias del hogar con claridad. Servicios a domicilio en Chile.</p>
          <p className="text-xs text-muted-foreground">Texto de apoyo · <Code>text-sm text-muted-foreground</Code></p>
          <p className="text-sm text-muted-foreground">Las cotizaciones se comparan sin costo y sin compromiso.</p>
          <p className="text-xs text-muted-foreground">Cifras · <Code>tabular</Code></p>
          <p className="tabular text-2xl font-bold">$ 25.000 · 4,8 ★ · 12 trabajos</p>
        </div>
      )}</ThemePair>
    </Section>
  );
}

export function ShapeSection() {
  const css = readFileSync("src/app/globals.css", "utf8");
  return (
    <Section description="Bordes redondeados, sombras y tiempos de animación. Se cambian en src/app/globals.css y en tailwind.config.ts." id="forma" title="Forma, profundidad y movimiento">
      <ThemePair>{() => (
        <div className="space-y-6">
          <div>
            <SubTitle>Bordes redondeados</SubTitle>
            <div className="mt-3 flex flex-wrap gap-4">
              {[["rounded-md", "rounded-md"], ["rounded-lg", "rounded-lg"], ["rounded-xl", "rounded-xl"], ["rounded-full", "rounded-full"]].map(([label, className]) => (
                <div className="space-y-1 text-center text-xs text-muted-foreground" key={label}><div className={`size-16 border border-border bg-secondary ${className}`} /><Code>{label}</Code></div>
              ))}
            </div>
          </div>
          <div>
            <SubTitle>Sombras</SubTitle>
            <div className="mt-3 flex flex-wrap gap-6">
              <div className="space-y-1 text-center text-xs text-muted-foreground"><div className="size-20 rounded-xl bg-card shadow-soft" /><Code>shadow-soft</Code></div>
              <div className="space-y-1 text-center text-xs text-muted-foreground"><div className="size-20 rounded-xl bg-card shadow-lift" /><Code>shadow-lift</Code></div>
            </div>
          </div>
        </div>
      )}</ThemePair>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="bg-muted text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="px-3 py-2 font-semibold" scope="col">Token</th><th className="px-3 py-2 font-semibold" scope="col">Valor</th><th className="px-3 py-2 font-semibold" scope="col">Uso</th></tr></thead>
          <tbody className="divide-y divide-border">
            {[["radius", "Radio base de los bordes (rounded-xl); lg y md se derivan de él."], ["duration-fast", "Respuesta inmediata: botones, colores al pasar el cursor."], ["duration-base", "Transiciones de tarjetas y paneles."], ["duration-slow", "Entradas de sección y aparición al desplazarse."], ["ease-out", "Curva de todas las animaciones."], ["header-height", "Alto de la barra superior."]].map(([name, use]) => (
              <tr key={name}><td className="px-3 py-2"><Code>{name}</Code></td><td className="tabular px-3 py-2 text-muted-foreground">{read(name, css)}</td><td className="px-3 py-2">{use}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">Quien prefiere menos movimiento (ajuste del sistema) ve las animaciones reducidas a casi nada: está garantizado por una prueba.</p>
    </Section>
  );
}
