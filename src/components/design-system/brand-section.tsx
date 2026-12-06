import { PlainImage } from "@/components/shared/plain-image";
import { Code, Section, SubTitle } from "@/components/design-system/parts";
import { brand } from "@/design-system/brand";
import { LOGO_ASSETS } from "@/design-system/logo-assets";

function Tile({ title, children, dark = false }: { readonly title: string; readonly children: React.ReactNode; readonly dark?: boolean }) {
  return (
    <figure className="space-y-2">
      <div className={dark ? "flex min-h-32 items-center justify-center rounded-xl bg-inverse p-6" : "flex min-h-32 items-center justify-center rounded-xl border border-border bg-card p-6"}>{children}</div>
      <figcaption className="text-sm text-muted-foreground">{title}</figcaption>
    </figure>
  );
}

const image = (name: keyof typeof LOGO_ASSETS, height: number, alt: string) => {
  const size = LOGO_ASSETS[name];
  return <PlainImage alt={alt} height={height} src={`/brand/${name}.png`} style={{ height, width: "auto" }} width={Math.round((height * size.width) / size.height)} />;
};

export function BrandSection() {
  return (
    <Section description={`El logo de ${brand.name} y sus versiones. Los archivos se generan desde las dos imágenes originales de la carpeta logo.`} id="marca" title="Marca">
      <div className="grid gap-5 sm:grid-cols-2">
        <Tile title="Logo completo, sobre fondo claro">{image("logo", 64, `${brand.name}`)}</Tile>
        <Tile dark title="Logo completo, sobre fondo oscuro (versión con la casa en blanco)">{image("logo-on-dark", 64, `${brand.name}`)}</Tile>
        <Tile title="Ícono, sobre fondo claro">{image("mark", 64, `Ícono de ${brand.name}`)}</Tile>
        <Tile dark title="Ícono, sobre fondo oscuro">{image("mark-on-dark", 64, `Ícono de ${brand.name}`)}</Tile>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <SubTitle>Cómo usarlo</SubTitle>
          <ul className="list-disc space-y-2 pl-5 leading-7">
            <li>Sobre fondos claros, el logo completo. Sobre fondos oscuros, siempre la versión para fondo oscuro.</li>
            <li>Altura mínima del logo completo: 24 px. Del ícono solo: 16 px.</li>
            <li>Deja alrededor un espacio libre de al menos la mitad de la altura del logo.</li>
            <li>No lo estires, no cambies sus colores y no le pongas sombras ni contornos.</li>
          </ul>
        </div>
        <div className="space-y-3">
          <SubTitle>Cómo cambiarlo</SubTitle>
          <ol className="list-decimal space-y-2 pl-5 leading-7">
            <li>Reemplaza <Code>logo/logo-vertical.png</Code> (logo completo) y <Code>logo/favicon.png</Code> (ícono), ambos con fondo transparente.</li>
            <li>Ejecuta <Code>node scripts/brand/build-logo-assets.mjs</Code>: genera las versiones claras y oscuras, el ícono de la pestaña y el de iOS.</li>
            <li>Si cambian los colores de la marca, actualiza los valores de <Code>src/app/globals.css</Code>; esta página y los contrastes se actualizan solos.</li>
          </ol>
        </div>
      </div>
    </Section>
  );
}
