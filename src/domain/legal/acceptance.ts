import { LEGAL_VERSION } from "@/content/legal/documents";

/** Documentos que se aceptan o autorizan al crear una cuenta, con la versión mostrada. */
export function signUpDocuments(technician: boolean): Record<string, string> {
  return { terminos: LEGAL_VERSION, privacidad: LEGAL_VERSION, ...(technician ? { "condiciones-tecnicos": LEGAL_VERSION } : {}) };
}

/** Autorización específica para publicar el perfil profesional. */
export const publicationDocuments = (): Record<string, string> => ({ publicacion: LEGAL_VERSION });
