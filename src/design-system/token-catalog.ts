/**
 * What each colour token is for, grouped for the /design-system page. The VALUES live only in src/app/globals.css;
 * this file documents them. A test fails when a token exists in the CSS but is missing here, so nothing goes undocumented.
 */
export interface TokenSpec {
  readonly name: string;
  readonly role: string;
}

export interface TokenGroup {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly tokens: readonly TokenSpec[];
}

export const TOKEN_GROUPS: readonly TokenGroup[] = [
  {
    id: "marca",
    title: "Marca",
    description: "Los colores institucionales, tomados del logo: azul marino como color principal y verde como acento.",
    tokens: [
      { name: "primary", role: "Color principal: botones principales, enlaces, foco y selección." },
      { name: "primary-foreground", role: "Texto o ícono sobre el color principal." },
      { name: "secondary", role: "Superficie suave del color principal: botones secundarios, fichas." },
      { name: "secondary-foreground", role: "Texto sobre la superficie secundaria." },
      { name: "accent", role: "Acento verde suave: el fondo al pasar el cursor sobre opciones y botones de contorno." },
      { name: "accent-foreground", role: "Texto sobre el acento." },
    ],
  },
  {
    id: "superficies",
    title: "Superficies y bordes",
    description: "Fondos de página, tarjetas y los contornos de campos y separadores.",
    tokens: [
      { name: "background", role: "Fondo de la página." },
      { name: "card", role: "Fondo de tarjetas, paneles y campos." },
      { name: "muted", role: "Fondo tenue para zonas de apoyo y carga." },
      { name: "border", role: "Separadores y bordes de tarjetas." },
      { name: "input", role: "Borde de campos de formulario." },
      { name: "ring", role: "Anillo de foco del teclado." },
    ],
  },
  {
    id: "texto",
    title: "Texto",
    description: "Los tres niveles de texto sobre las superficies.",
    tokens: [
      { name: "foreground", role: "Texto principal." },
      { name: "card-foreground", role: "Texto dentro de tarjetas." },
      { name: "muted-foreground", role: "Texto de apoyo, ayudas y metadatos." },
    ],
  },
  {
    id: "estados",
    title: "Estados",
    description: "Éxito, advertencia, error e información. Cada uno tiene color pleno, versión suave y borde.",
    tokens: [
      { name: "success", role: "Éxito pleno (verde)." },
      { name: "success-foreground", role: "Texto sobre el éxito pleno." },
      { name: "success-soft", role: "Fondo suave de avisos y etiquetas de éxito." },
      { name: "success-soft-foreground", role: "Texto sobre el fondo suave de éxito." },
      { name: "success-border", role: "Borde de éxito." },
      { name: "warning", role: "Advertencia plena." },
      { name: "warning-foreground", role: "Texto sobre la advertencia plena." },
      { name: "warning-soft", role: "Fondo suave de advertencia." },
      { name: "warning-soft-foreground", role: "Texto sobre el fondo suave de advertencia." },
      { name: "warning-border", role: "Borde de advertencia." },
      { name: "destructive", role: "Error o acción destructiva." },
      { name: "destructive-foreground", role: "Texto sobre el error pleno." },
      { name: "destructive-soft", role: "Fondo suave de error." },
      { name: "destructive-soft-foreground", role: "Texto sobre el fondo suave de error." },
      { name: "destructive-border", role: "Borde de error." },
      { name: "info", role: "Información plena." },
      { name: "info-foreground", role: "Texto sobre la información plena." },
      { name: "info-soft", role: "Fondo suave informativo." },
      { name: "info-soft-foreground", role: "Texto sobre el fondo suave informativo." },
      { name: "info-border", role: "Borde informativo." },
    ],
  },
  {
    id: "panel-oscuro",
    title: "Panel oscuro",
    description: "Superficies que se mantienen oscuras en los dos temas: credencial del técnico, barra inferior, portada.",
    tokens: [
      { name: "inverse", role: "Fondo del panel oscuro." },
      { name: "inverse-foreground", role: "Texto sobre el panel oscuro." },
      { name: "inverse-muted", role: "Texto de apoyo sobre el panel oscuro." },
      { name: "inverse-accent", role: "Acento verde brillante sobre el panel oscuro." },
      { name: "inverse-border", role: "Bordes sobre el panel oscuro." },
    ],
  },
];

/** Tokens in the CSS that are not colours (shown in "Forma y movimiento"). */
export const NON_COLOR_TOKENS: readonly string[] = ["radius", "shadow-color", "shadow-soft", "shadow-lift", "ease-out", "duration-fast", "duration-base", "duration-slow", "header-height"];

/** Every text-on-surface pairing the components use. Each must reach WCAG AA (4.5:1) in both themes; the tests enforce it. */
export const CONTRAST_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["foreground", "background"], ["card-foreground", "card"], ["muted-foreground", "background"], ["muted-foreground", "card"], ["muted-foreground", "muted"],
  ["primary-foreground", "primary"], ["primary", "background"], ["primary", "card"], ["secondary-foreground", "secondary"], ["accent-foreground", "accent"],
  ["destructive-foreground", "destructive"], ["destructive-soft-foreground", "destructive-soft"], ["success-soft-foreground", "success-soft"],
  ["warning-soft-foreground", "warning-soft"], ["info-soft-foreground", "info-soft"], ["success-foreground", "success"], ["info-foreground", "info"],
  ["inverse-foreground", "inverse"], ["inverse-muted", "inverse"], ["inverse-accent", "inverse"],
  // Brand colours used as text on the surfaces they appear on.
  ["primary", "secondary"], ["primary", "muted"], ["accent-foreground", "background"], ["inverse-foreground", "inverse-border"],
];
