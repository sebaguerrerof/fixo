import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A numbered, linkable section of the design system page. */
export function Section({ id, title, description, children }: { readonly id: string; readonly title: string; readonly description?: string; readonly children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-6 border-t border-border pt-10" id={id}>
      <div className="space-y-2">
        <h2 className="text-3xl" id={`${id}-title`}>{title}</h2>
        {description ? <p className="max-w-prose leading-7 text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function SubTitle({ children }: { readonly children: ReactNode }) {
  return <h3 className="text-xl">{children}</h3>;
}

/** Shows the same content on the light and on the dark theme, side by side. The dark panel re-declares the theme tokens with the `dark` class. */
export function ThemePair({ children }: { readonly children: (theme: "light" | "dark") => ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {(["light", "dark"] as const).map((theme) => (
        <div className={cn("space-y-4 rounded-xl border border-border bg-background p-5 text-foreground", theme === "dark" && "dark")} key={theme}>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{theme === "light" ? "Tema claro" : "Tema oscuro"}</p>
          {children(theme)}
        </div>
      ))}
    </div>
  );
}

export function Code({ children }: { readonly children: ReactNode }) {
  return <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">{children}</code>;
}

/** A coloured square that follows a token, so it is always the real colour of the current theme. */
export function Swatch({ token, className }: { readonly token: string; readonly className?: string }) {
  return <span aria-hidden="true" className={cn("block h-10 w-full rounded-md border border-border", className)} style={{ backgroundColor: `hsl(var(--${token}))` }} />;
}
