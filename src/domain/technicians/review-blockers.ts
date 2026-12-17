import type { ProfessionalApplication, ProfessionalRequirement } from "@/domain/technicians/application";
import { applicationStateLabel } from "@/domain/technicians/application-labels";

// Explica en pantalla lo mismo que exige la base de datos. La base sigue siendo quien decide.
type Application = Pick<ProfessionalApplication, "state" | "documents"> & { consent_at?: string | null };

const currentFor = (application: Application, requirement: ProfessionalRequirement) =>
  application.documents.find((d) => d.current_document && d.requirement_id === requirement.id);

/** Documentos obligatorios que el técnico debe cargar (o reemplazar) antes de enviar. No exige la inspección terminada. */
export function submissionBlockers(application: Application, requirements: readonly ProfessionalRequirement[]): string[] {
  if (!requirements.length) return ["Tu rubro principal aún no tiene requisitos de revisión configurados."];
  return requirements.filter((r) => r.required).flatMap((r) => {
    const document = currentFor(application, r);
    if (!document) return [`Falta cargar: ${r.description}`];
    if (document.status === "rejected" || document.inspection_status === "unsafe") return [`Reemplaza el documento rechazado: ${r.description}`];
    return [];
  });
}

/** Lo único que la base exige del perfil para enviar: el rubro principal. Presentación, experiencia y disponibilidad son opcionales. */
export function draftBlockers(fields: { primaryCategory: string }): string[] {
  return fields.primaryCategory ? [] : ["Rubro principal"];
}

/** Lo que impide aprobar y publicar la postulación. */
export function approvalBlockers(application: Application, requirements: readonly ProfessionalRequirement[]): string[] {
  // Una postulación que volvió a borrador pero ya tiene el consentimiento del técnico también se puede aprobar; la base exige además que su autorización de publicación siga vigente.
  const reviewable = application.state === "submitted" || (application.state === "draft" && Boolean(application.consent_at));
  const unsent = application.state === "draft" && !application.consent_at;
  const state = reviewable ? [] : [unsent
    ? "El técnico aún no envió su postulación ni aceptó la autorización de publicación (estado: Borrador). Pídele que entre a su postulación y pulse «Enviar a revisión»."
    : `La postulación no está enviada a revisión (estado: ${applicationStateLabel(application.state)}).`];
  if (!requirements.length) return [...state, "No hay requisitos configurados para el rubro principal."];
  return [...state, ...requirements.filter((r) => r.required).flatMap((r) => {
    const document = currentFor(application, r);
    if (!document) return [`Falta el documento de: ${r.description}`];
    if (document.inspection_status === "unsafe") return [`La inspección rechazó el documento de: ${r.description}`];
    if (document.inspection_status !== "clean") return [`Falta que termine la inspección del documento de: ${r.description}`];
    if (document.status !== "approved") return [`Falta aprobar el documento de: ${r.description}`];
    return [];
  })];
}

/** Lo que impide aprobar en un solo paso: igual que approvalBlockers, salvo que un documento pendiente se aprueba junto con la postulación. */
export function quickApprovalBlockers(application: Application, requirements: readonly ProfessionalRequirement[]): string[] {
  const documents = application.documents.map((d) => (d.status === "pending" ? { ...d, status: "approved" } : d));
  return approvalBlockers({ state: application.state, consent_at: application.consent_at, documents }, requirements);
}

/** Documentos que se aprueban junto con la postulación: los obligatorios vigentes y la foto, si están inspeccionados y pendientes. */
export function quickApprovalDocuments(application: Application, requirements: readonly ProfessionalRequirement[]): string[] {
  const required = requirements.filter((r) => r.required).flatMap((r) => currentFor(application, r) ?? []);
  const photo = application.documents.filter((d) => d.current_document && d.document_type === "profile_photo");
  return [...required, ...photo].filter((d) => d.inspection_status === "clean" && d.status === "pending").map((d) => d.id);
}
