"use client";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";

import { ConsentFields } from "@/components/legal/consent-fields";
import { BaseCommuneField } from "@/components/technicians/coverage-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox, CheckboxRow, Field, Input } from "@/components/ui/field";
import { IconInput } from "@/components/ui/icon-input";
import { TextLink } from "@/components/ui/text-link";
import type { Category } from "@/domain/entities/category";
import { customerRegistrationInputSchema, technicianRegistrationInputSchema } from "@/integrations/auth/auth-provider";
import { AuthenticationService } from "@/services/auth/authentication-service";

const fields = [
  { name: "firstName", label: "Nombre", type: "text", auto: "given-name" },
  { name: "lastName", label: "Apellido", type: "text", auto: "family-name" },
  { name: "email", label: "Correo electrónico", type: "email", auto: "email" },
  { name: "phone", label: "Teléfono", type: "tel", auto: "tel" },
  { name: "password", label: "Contraseña", type: "password", auto: "new-password" },
  { name: "confirmPassword", label: "Repite la contraseña", type: "password", auto: "new-password" },
] as const;

/** One message per field: the first problem found (e.g. "Usa al menos 12 caracteres" before "Incluye un número"). */
const firstIssuePerField = (issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string> => {
  const errors: Record<string, string> = {};
  for (const issue of issues) { const key = String(issue.path[0]); if (!(key in errors)) errors[key] = issue.message; }
  return errors;
};

/** The technician sign-up asks for the password once, with a show/hide button, instead of typing it twice on a phone. */
const technicianFields = fields.filter((field) => field.name !== "confirmPassword");

const maxLengthFor = (name: string, type: string): number => (type === "password" ? 128 : name === "phone" ? 24 : name === "email" ? 254 : 60);

function RegistrationForm({ technician = false, categories = [] }: { technician?: boolean; categories?: readonly Category[] }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (sent) {
    return (
      <Alert tone="success" title="Revisa tu correo">
        Si podemos completar el registro, recibirás un enlace para confirmar tu cuenta. Si ya tienes una cuenta, puedes ingresar o recuperar tu contraseña.
        <div className="mt-2"><TextLink href="/login">Ir a ingresar</TextLink></div>
      </Alert>
    );
  }

  return (
    <form className="space-y-5" noValidate onSubmit={async (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const raw = { ...Object.fromEntries(data), acceptTerms: data.get("acceptTerms") === "on", acceptPrivacy: data.get("acceptPrivacy") === "on", categoryIds: data.getAll("categoryIds"), coverageAreas: String(data.get("city") ?? ""), ...(technician ? { confirmPassword: String(data.get("password") ?? "") } : {}) };
      const parsed = technician ? technicianRegistrationInputSchema.safeParse(raw) : customerRegistrationInputSchema.safeParse(raw);
      if (!parsed.success) { setErrors(firstIssuePerField(parsed.error.issues)); return; }
      setErrors({}); setMessage(""); setPending(true);
      try {
        const service = new AuthenticationService();
        if (technician) await service.registerTechnician(technicianRegistrationInputSchema.parse(raw)); else await service.registerCustomer(customerRegistrationInputSchema.parse(raw));
        setSent(true);
      } catch { setMessage("No pudimos completar la solicitud. Inténtalo más tarde."); }
      finally { setPending(false); }
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        {(technician ? technicianFields : fields).map((field) => (
          <Field error={errors[field.name]} htmlFor={field.name} key={field.name} label={field.label}>
            {technician && field.name === "password" ? (
              <IconInput aria-describedby={`${field.name}-msg`} aria-invalid={errors[field.name] ? true : undefined} autoComplete="new-password" icon={LockKeyhole} id="password" maxLength={128} name="password" required
                trailing={<Button aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={showPassword} onClick={() => setShowPassword((current) => !current)} size="icon" type="button" variant="ghost">{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button>}
                type={showPassword ? "text" : "password"} />
            ) : (
            <Input aria-describedby={`${field.name}-msg`} aria-invalid={errors[field.name] ? true : undefined} autoComplete={field.auto} id={field.name} inputMode={field.type === "tel" ? "tel" : field.type === "email" ? "email" : undefined} maxLength={maxLengthFor(field.name, field.type)} name={field.name} required type={field.type} />
            )}
          </Field>
        ))}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Contraseña: al menos 12 caracteres, mayúscula, minúscula y número.</p>
      {technician ? (
        <>
          <BaseCommuneField error={errors.city ?? errors.coverageAreas} idPrefix="registro" />
          <fieldset className="rounded-2xl border border-border p-4">
            <legend className="px-2 text-sm font-semibold">¿Qué trabajos haces?</legend>
            <div className="grid gap-x-4 sm:grid-cols-2">
              {categories.map((category) => <CheckboxRow key={category.id}><Checkbox name="categoryIds" value={category.id} />{category.name}</CheckboxRow>)}
            </div>
            {errors.categoryIds ? <p className="mt-2 text-sm text-destructive-soft-foreground" role="alert">{errors.categoryIds}</p> : null}
          </fieldset>
          <p className="text-sm leading-6 text-muted-foreground">Siguiente paso: confirma tu correo y sube tu cédula. Eso es todo lo que necesitamos para revisar tu postulación; tu presentación y tu experiencia las puedes completar después. Tu perfil se publica solo después de la revisión.</p>
        </>
      ) : null}
      <ConsentFields errors={errors} technician={technician} />
      {message ? <Alert tone="danger">{message}</Alert> : null}
      <Button className="w-full" loading={pending} size="lg" type="submit">{technician ? "Enviar postulación" : "Crear cuenta"}</Button>
    </form>
  );
}

export function CustomerSignUpForm() { return <RegistrationForm />; }
export function TechnicianSignUpForm({ categories }: { categories: readonly Category[] }) { return <RegistrationForm technician categories={categories} />; }
