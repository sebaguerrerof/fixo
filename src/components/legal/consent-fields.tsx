import Link from "next/link";

import { Checkbox, CheckboxRow } from "@/components/ui/field";
import { brand } from "@/design-system/brand";
import { LEGAL_DOCUMENTS, type LegalDocumentId } from "@/content/legal/documents";

const DocumentLink = ({ id, children }: { id: LegalDocumentId; children: string }) => <Link className="font-semibold underline" href={LEGAL_DOCUMENTS[id].path} rel="noopener noreferrer" target="_blank">{children}</Link>;

/** Dos casillas separadas y sin marcar: aceptación de condiciones y autorización de datos. */
export function ConsentFields({ technician = false, errors = {} }: { technician?: boolean; errors?: Record<string, string> }) {
  return (
    <div className="space-y-3">
      <CheckboxRow className="items-start">
        <Checkbox aria-invalid={errors.acceptTerms ? true : undefined} name="acceptTerms" required />
        <span className="text-sm">Acepto los <DocumentLink id="terminos">Términos y condiciones</DocumentLink> de {brand.name}{technician ? <> y las <DocumentLink id="condiciones-tecnicos">Condiciones para técnicos</DocumentLink></> : null}.</span>
      </CheckboxRow>
      {errors.acceptTerms ? <p className="text-sm text-destructive-soft-foreground" role="alert">{errors.acceptTerms}</p> : null}
      <CheckboxRow className="items-start">
        <Checkbox aria-invalid={errors.acceptPrivacy ? true : undefined} name="acceptPrivacy" required />
        <span className="text-sm">He leído la <DocumentLink id="privacidad">Política de privacidad</DocumentLink> y autorizo el tratamiento de mis datos para crear y administrar mi cuenta y, cuando corresponda, revisar mi postulación, conforme a las finalidades informadas.</span>
      </CheckboxRow>
      {errors.acceptPrivacy ? <p className="text-sm text-destructive-soft-foreground" role="alert">{errors.acceptPrivacy}</p> : null}
    </div>
  );
}
