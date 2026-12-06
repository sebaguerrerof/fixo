import { ArrowRight, Inbox, Plus, Search } from "lucide-react";

import { Code, Section, SubTitle, ThemePair } from "@/components/design-system/parts";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Rating } from "@/components/shared/rating";
import { SectionHeading } from "@/components/shared/section-heading";
import { StatusBadge } from "@/components/shared/status-badge";
import { CredentialCard } from "@/components/technicians/credential-card";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, CheckboxRow, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { TextLink } from "@/components/ui/text-link";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { DEMO_TECHNICIANS } from "@/repositories/mock/fixtures/technicians";

const BUTTON_VARIANTS = ["default", "secondary", "outline", "ghost", "destructive", "emergency", "link"] as const;
const BUTTON_LABELS: Record<(typeof BUTTON_VARIANTS)[number], string> = { default: "Principal", secondary: "Secundario", outline: "Contorno", ghost: "Fantasma", destructive: "Destructivo", emergency: "Urgencia", link: "Enlace" };

export function ComponentsSection() {
  const technician = DEMO_TECHNICIANS[0];
  return (
    <Section description="Los componentes reales del sitio, en tema claro y oscuro. Si cambias un token o un componente, aquí ves el efecto en todos a la vez." id="componentes" title="Componentes">
      <div className="space-y-4">
        <SubTitle>Botones</SubTitle>
        <ThemePair>{() => (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">{BUTTON_VARIANTS.map((variant) => <Button key={variant} variant={variant}>{BUTTON_LABELS[variant]}</Button>)}</div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">Pequeño</Button><Button>Normal</Button><Button size="lg">Grande <ArrowRight aria-hidden="true" className="size-4" /></Button>
              <Button aria-label="Agregar" size="icon"><Plus aria-hidden="true" className="size-4" /></Button>
            </div>
            <div className="flex flex-wrap items-center gap-3"><Button disabled>Desactivado</Button><Button loading>Guardando</Button><TextLink className="underline" href="#componentes">Enlace en el texto</TextLink></div>
          </div>
        )}</ThemePair>
      </div>

      <div className="space-y-4">
        <SubTitle>Campos de formulario</SubTitle>
        <ThemePair>{(theme) => (
          <div className="space-y-4">
            <Field hint="Como aparece en tu cédula." htmlFor={`${theme}-name`} label="Nombre"><Input id={`${theme}-name`} placeholder="Camila" /></Field>
            <Field error="Ingresa un correo válido." htmlFor={`${theme}-mail`} label="Correo electrónico"><Input aria-invalid defaultValue="camila@" id={`${theme}-mail`} /></Field>
            <Field htmlFor={`${theme}-city`} label="Comuna"><Select defaultValue="" id={`${theme}-city`}><option value="">Selecciona una comuna</option><option>Providencia</option><option>Ñuñoa</option></Select></Field>
            <Field htmlFor={`${theme}-bio`} label="Experiencia y servicios"><Textarea id={`${theme}-bio`} placeholder="Cuéntanos qué haces" /></Field>
            <Field htmlFor={`${theme}-off`} label="Campo desactivado"><Input disabled id={`${theme}-off`} value="No editable" /></Field>
            <CheckboxRow><Checkbox defaultChecked />Opción marcada</CheckboxRow>
            <CheckboxRow><Checkbox />Opción sin marcar</CheckboxRow>
            <CheckboxRow><Checkbox disabled />Opción desactivada</CheckboxRow>
          </div>
        )}</ThemePair>
      </div>

      <div className="space-y-4">
        <SubTitle>Avisos y etiquetas</SubTitle>
        <ThemePair>{() => (
          <div className="space-y-4">
            <Alert title="Información" tone="info">Tu postulación está en revisión.</Alert>
            <Alert title="Listo" tone="success">Documento recibido.</Alert>
            <Alert title="Atención" tone="warning">Falta cargar tu documento de identidad.</Alert>
            <Alert title="Error" tone="danger">No pudimos guardar los cambios.</Alert>
            <div className="flex flex-wrap gap-2">
              <Badge>Principal</Badge><Badge variant="secondary">Secundaria</Badge><Badge variant="outline">Contorno</Badge>
              <Badge variant="success">Éxito</Badge><Badge variant="warning">Advertencia</Badge><Badge variant="danger">Error</Badge><Badge variant="info">Info</Badge>
            </div>
            <div className="flex flex-wrap gap-2"><StatusBadge status="active" /><StatusBadge status="pending_verification" /><StatusBadge status="suspended" /><StatusBadge status="awaiting_payment" /></div>
          </div>
        )}</ThemePair>
      </div>

      <div className="space-y-4">
        <SubTitle>Tarjetas, estados vacíos y carga</SubTitle>
        <ThemePair>{() => (
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle as="h3">Instalación de enchufes</CardTitle><CardDescription>Providencia · Electricidad</CardDescription></CardHeader>
              <CardContent className="space-y-3"><p className="text-sm">Necesito instalar tres enchufes en el living.</p><div className="flex items-center gap-3"><Avatar name="Camila Rojas" /><Rating rating={4.8} reviewCount={12} /></div></CardContent>
              <CardFooter><Button size="sm">Ver cotizaciones</Button></CardFooter>
            </Card>
            <EmptyState action={<Button size="sm" variant="outline"><Search aria-hidden="true" className="size-4" />Buscar técnicos</Button>} description="Cuando publiques una solicitud, la verás aquí." icon={Inbox} title="Aún no tienes solicitudes" />
            <div className="space-y-3 rounded-xl border border-border p-4"><div className="flex items-center gap-3"><Spinner label="Cargando" /><span className="text-sm text-muted-foreground">Cargando…</span></div><Skeleton className="h-6 w-1/2" /><SkeletonText lines={2} /></div>
          </div>
        )}</ThemePair>
      </div>

      <div className="space-y-4">
        <SubTitle>Encabezados, paginación y tema</SubTitle>
        <ThemePair>{() => (
          <div className="space-y-6">
            <PageHeader as="h3" description="Tus datos profesionales y el estado de la revisión." title="Mi perfil profesional" />
            <SectionHeading description="Perfiles revisados por el equipo." title="Técnicos destacados" />
            <Pagination hrefFor={() => "#componentes"} noun="solicitudes" page={2} pageSize={10} total={31} />
            <div className="flex items-center gap-3"><ThemeToggle /><span className="text-sm text-muted-foreground">Cambia entre tema claro y oscuro</span></div>
          </div>
        )}</ThemePair>
      </div>

      <div className="space-y-4">
        <SubTitle>Credencial del técnico</SubTitle>
        <p className="max-w-prose text-sm leading-6 text-muted-foreground">La credencial usa el panel oscuro (<Code>inverse</Code>) y muestra la foto solo cuando el perfil tiene una pública; si no, las iniciales.</p>
        <ThemePair>{() => <CredentialCard headingLevel={3} technician={technician} />}</ThemePair>
      </div>
    </Section>
  );
}
