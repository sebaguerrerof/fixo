import type { ProfessionalApplication, ProfessionalRequirement } from "@/domain/technicians/application";
import { applicationStateLabel } from "@/domain/technicians/application-labels";

// Explica en pantalla lo mismo que exige la base de datos. La base sigue siendo quien decide.
type Application = Pick<ProfessionalApplication, "state" | "documents">;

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

/** Antecedentes que la base exige para enviar; las comunas y la comuna base las valida el formulario al enviar. */
export function draftBlockers(fields: { headline: string; bio: string; availability: string; primaryCategory: string }): string[] {
  const short = (value: string, minimum: number) => value.trim().length < minimum;
  return [
    ...(short(fields.headline, 5) ? ["Presentación profesional (mínimo 5 caracteres)"] : []),
    ...(short(fields.bio, 20) ? ["Experiencia y servicios (mínimo 20 caracteres)"] : []),
    ...(short(fields.availability, 3) ? ["Disponibilidad (mínimo 3 caracteres)"] : []),
    ...(fields.primaryCategory ? [] : ["Rubro principal"]),
  ];
}

/** Lo que impide aprobar y publicar la postulación. */
export function approvalBlockers(application: Application, requirements: readonly ProfessionalRequirement[]): string[] {
  const state = application.state === "submitted" ? [] : [`La postulación no está enviada a revisión (estado: ${applicationStateLabel(application.state)}).`];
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
