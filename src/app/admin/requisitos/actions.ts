"use server";
import { revalidatePath } from "next/cache";
import { requirementInputSchema } from "@/domain/technicians/application";
import { MAX_IMPORT_BYTES, parseRequirementRows, planRequirements, requirementBatchSchema, type PlannedRequirement } from "@/domain/technicians/requirement-import";
import { getSupabaseServerClient } from "@/integrations/supabase/server-client";
import { requireServerRole } from "@/services/auth/server-authentication-service";
import { loadProfessionalCategories, loadProfessionalRequirements } from "@/services/technicians/professional-application-service";
import { readRequirementSpreadsheet } from "@/services/technicians/requirement-spreadsheet";

export type RequirementPreview = { ok: boolean; errors: string[]; items: PlannedRequirement[] };

/** Lee la planilla y dice qué cambiaría. No guarda nada. */
export async function previewRequirementFile(data: FormData): Promise<RequirementPreview> {
  const failed = (message: string): RequirementPreview => ({ ok: false, errors: [message], items: [] });
  try {
    await requireServerRole(["superadmin"]);
    const file = data.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx")) return failed("Selecciona un archivo Excel (.xlsx).");
    if (file.size === 0 || file.size > MAX_IMPORT_BYTES) return failed("El archivo está vacío o supera los 512 KB.");
    let rows: unknown[][];
    try { rows = await readRequirementSpreadsheet(Buffer.from(await file.arrayBuffer())); }
    catch { return failed("No pudimos leer el archivo. Guárdalo como .xlsx y vuelve a intentarlo."); }
    const categories = await loadProfessionalCategories();
    const { entries, errors } = parseRequirementRows(rows, categories);
    if (errors.length) return { ok: false, errors, items: [] };
    const current = (await Promise.all(categories.map((category) => loadProfessionalRequirements(category.id)))).flat();
    return { ok: true, errors: [], items: planRequirements(entries, current) };
  } catch { return failed("No pudimos revisar el archivo. Intenta de nuevo."); }
}

/**
 * Guarda los requisitos uno a uno con la misma función de la base que el formulario. Esa función no crea versión si nada cambió,
 * por lo que repetir una carga interrumpida es seguro.
 */
export async function applyRequirements(raw: unknown): Promise<{ ok: boolean; message: string }> {
  let saved = 0, total = 0, current = "";
  try {
    await requireServerRole(["superadmin"]);
    const batch = requirementBatchSchema.parse(raw);
    // Todo se valida antes de guardar el primero.
    const inputs = batch.requirements.map((item) => requirementInputSchema.parse({ ...item, reason: batch.reason }));
    total = inputs.length;
    const client = await getSupabaseServerClient();
    for (const input of inputs) {
      current = `${input.category} · ${input.key}`;
      const result = await client.rpc("admin_version_requirement", input);
      if (result.error) throw result.error;
      saved += 1;
    }
    return { ok: true, message: total === 1 ? "Nueva versión guardada. Las postulaciones deben cumplir los criterios vigentes antes de publicarse." : `Requisitos guardados: ${total}. Las postulaciones deben cumplir los criterios vigentes antes de publicarse.` };
  } catch {
    if (saved > 0) return { ok: false, message: `Se guardaron ${saved} de ${total}. Falló ${current}. Puedes intentarlo de nuevo: no se duplican versiones.` };
    return { ok: false, message: "No se guardó el requisito. Revisa los datos, permisos y la fuente del requisito legal." };
  } finally {
    if (saved > 0) for (const path of ["/admin/postulaciones", "/admin/requisitos", "/tecnico/perfil", "/tecnicos"]) revalidatePath(path, "layout");
  }
}
