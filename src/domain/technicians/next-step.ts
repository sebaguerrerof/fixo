import type { TechnicianStatus } from "@/domain/enums/technician-status";

export interface TechnicianNextStep {
  readonly title: string;
  readonly description: string;
  readonly href: string;
  readonly action: string;
}

/** The one thing a technician should do next, by the state of their application. Null when there is nothing to propose (e.g. suspended). */
export function technicianNextStep(status: TechnicianStatus): TechnicianNextStep | null {
  switch (status) {
    case "draft":
      return { title: "Sube tu cédula y envía tu postulación", description: "Es lo único que necesitamos para revisar tu perfil. La presentación y la experiencia las puedes completar después.", href: "/tecnico/perfil", action: "Completar mi postulación" };
    case "needs_information":
    case "rejected":
      return { title: "El equipo dejó una observación en tu postulación", description: "Revísala, corrige lo que falta y vuelve a enviarla.", href: "/tecnico/perfil", action: "Ver la observación" };
    case "pending_verification":
      return { title: "Tu postulación está en revisión", description: "El equipo está revisando tu cédula. Cuando termine, el estado de tu perfil cambiará aquí. Mientras tanto puedes completar tu perfil.", href: "/tecnico/perfil", action: "Completar mi perfil" };
    case "verified":
    case "active":
      return { title: "Tu perfil está publicado", description: "Ya puedes revisar las oportunidades disponibles y enviar cotizaciones.", href: "/tecnico/oportunidades", action: "Ver oportunidades" };
    default:
      return null;
  }
}
