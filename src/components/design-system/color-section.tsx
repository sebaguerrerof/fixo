import { Code, Section, SubTitle, Swatch } from "@/components/design-system/parts";
import { contrastRatio, hslToHex, readTokenValues } from "@/design-system/read-tokens";
import { CONTRAST_PAIRS, TOKEN_GROUPS } from "@/design-system/token-catalog";
import { cn } from "@/lib/utils";

export function ColorSection() {
  const { light, dark } = readTokenValues();
  return (
    <Section description="Todos los colores salen de variables en src/app/globals.css. En los componentes se usan solo estos nombres (por ejemplo bg-primary o text-muted-foreground), nunca colores escritos a mano. Cambiar un valor allí cambia todo el sitio." id="colores" title="Colores">
      {TOKEN_GROUPS.map((group) => (
        <div className="space-y-4" key={group.id}>
          <div>
            <SubTitle>{group.title}</SubTitle>
            <p className="max-w-prose text-sm leading-6 text-muted-foreground">{group.description}</p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-muted text-xs uppercase tracking-wider text-muted-foreground">
                <tr><th className="px-3 py-2 font-semibold" scope="col">Claro</th><th className="px-3 py-2 font-semibold" scope="col">Oscuro</th><th className="px-3 py-2 font-semibold" scope="col">Token</th><th className="px-3 py-2 font-semibold" scope="col">Valores</th><th className="px-3 py-2 font-semibold" scope="col">Para qué sirve</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {group.tokens.map((token) => (
                  <tr key={token.name}>
                    <td className="w-20 px-3 py-2"><Swatch token={token.name} /></td>
                    <td className="dark w-20 bg-background px-3 py-2"><Swatch token={token.name} /></td>
                    <td className="px-3 py-2"><Code>{token.name}</Code></td>
                    <td className="tabular px-3 py-2 text-muted-foreground"><span className="block">{hslToHex(light[token.name])}</span><span className="block">{hslToHex(dark[token.name])}</span></td>
                    <td className="px-3 py-2">{token.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <div className="space-y-4">
        <div>
          <SubTitle>Contraste del texto</SubTitle>
          <p className="max-w-prose text-sm leading-6 text-muted-foreground">Cada combinación de texto y fondo que usan los componentes debe llegar a 4.5:1 (nivel AA de accesibilidad) en los dos temas. Una prueba automática lo exige.</p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="bg-muted text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="px-3 py-2 font-semibold" scope="col">Texto</th><th className="px-3 py-2 font-semibold" scope="col">Fondo</th><th className="px-3 py-2 font-semibold" scope="col">Claro</th><th className="px-3 py-2 font-semibold" scope="col">Oscuro</th></tr></thead>
            <tbody className="divide-y divide-border">
              {CONTRAST_PAIRS.map(([text, background]) => {
                const ratios = [contrastRatio(light[text], light[background]), contrastRatio(dark[text], dark[background])];
                return (
                  <tr key={`${text}/${background}`}>
                    <td className="px-3 py-2"><Code>{text}</Code></td>
                    <td className="px-3 py-2"><Code>{background}</Code></td>
                    {ratios.map((ratio, index) => <td className={cn("tabular px-3 py-2 font-medium", ratio >= 4.5 ? "text-success-soft-foreground" : "text-destructive-soft-foreground")} key={index}>{ratio.toFixed(1)}:1 {ratio >= 4.5 ? "Cumple" : "No cumple"}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Section>
  );
}
