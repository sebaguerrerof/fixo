import { z } from "zod";
import { requirementInputSchema, type ProfessionalRequirement } from "./application";

/** Columnas de la planilla de requisitos (la misma en el Excel de ejemplo y en Google Sheets). */
export const REQUIREMENT_COLUMNS = ["Rubro", "Clave", "Clasificación", "Obligatorio", "Tipo de documento", "Descripción", "Fuente oficial"] as const;
export const ALL_CATEGORIES_LABEL = "Todos";
export const REQUIREMENT_SHEET = "Requisitos";
export const MAX_IMPORT_ROWS = 200;
export const MAX_IMPORT_BYTES = 512 * 1024;

export const KIND_VALUES = { internal: "Interno", optional: "Opcional", legal: "Legal" } as const;
export const DOCUMENT_VALUES = { identity: "Identidad", certificate: "Certificado", license: "Licencia", other: "Otro" } as const;

export type Category = { id: string; name: string };
export type RequirementEntry = Omit<z.infer<typeof requirementInputSchema>, "reason">;
export type RequirementAction = "create" | "update" | "unchanged";
export type PlannedRequirement = RequirementEntry & { action: RequirementAction };

export const requirementBatchSchema = z.object({
  requirements: z.array(z.record(z.string(), z.unknown())).min(1).max(MAX_IMPORT_ROWS * 8),
  reason: z.string().trim().min(3).max(1000),
}).strict();

const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
const text = (value: unknown) => String(value ?? "").trim();

const kinds: Record<string, RequirementEntry["requirement_kind"]> = {
  interno: "internal", "criterio interno": "internal", opcional: "optional", "informacion opcional": "optional", legal: "legal", "requisito legal": "legal",
};
const documents: Record<string, RequirementEntry["document_kind"]> = { identidad: "identity", certificado: "certificate", licencia: "license", otro: "other" };
const booleans: Record<string, boolean> = { si: true, no: false, true: true, false: false };

function problem(entry: Record<string, unknown>): string | null {
  const parsed = requirementInputSchema.safeParse({ ...entry, reason: "validación" });
  if (parsed.success) return null;
  const issue = parsed.error.issues[0];
  const field = String(issue.path[0] ?? "");
  if (field === "key") return "la Clave admite de 2 a 60 minúsculas, números o guiones, sin espacios ni tildes";
  if (field === "description") return "la Descripción debe tener entre 3 y 1000 caracteres";
  if (field === "source_url") return "la Fuente oficial debe ser un enlace https://";
  return issue.message;
}

/**
 * Convierte las filas de la planilla en un requisito por rubro. "Todos" se expande a todos los rubros y una fila de un rubro
 * específico con la misma clave la reemplaza. Si hay un solo error no se devuelve nada: la planilla se aplica completa o no se aplica.
 */
export function parseRequirementRows(rows: readonly (readonly unknown[])[], categories: readonly Category[]): { entries: RequirementEntry[]; errors: string[] } {
  const fail = (...errors: string[]) => ({ entries: [], errors });
  const header = (rows[0] ?? []).map(normalize);
  const columns = REQUIREMENT_COLUMNS.map((name) => header.indexOf(normalize(name)));
  const missing = REQUIREMENT_COLUMNS.filter((_, index) => columns[index] < 0);
  if (missing.length) return fail(`Faltan columnas en la primera fila: ${missing.join(", ")}. Descarga el ejemplo y usa sus encabezados.`);

  const filled = rows.map((row, index) => ({ row, line: index + 1 })).slice(1).filter(({ row }) => row.some((cell) => text(cell) !== ""));
  if (!filled.length) return fail("La planilla no tiene filas con requisitos.");
  if (filled.length > MAX_IMPORT_ROWS) return fail(`La planilla supera las ${MAX_IMPORT_ROWS} filas.`);

  const errors: string[] = [];
  const general = new Map<string, RequirementEntry>();
  const specific = new Map<string, RequirementEntry>();
  for (const { row, line } of filled) {
    const [rubro, clave, kind, required, documentKind, description, source] = columns.map((column) => row[column]);
    const isAll = normalize(rubro) === normalize(ALL_CATEGORIES_LABEL);
    const category = categories.find((item) => normalize(item.name) === normalize(rubro) || item.id === normalize(rubro));
    const issues: string[] = [];
    if (!isAll && !category) issues.push(`el Rubro "${text(rubro)}" no existe`);
    if (!(normalize(kind) in kinds)) issues.push(`la Clasificación debe ser ${Object.values(KIND_VALUES).join(", ")}`);
    if (!(normalize(required) in booleans)) issues.push("Obligatorio debe ser Sí o No");
    if (!(normalize(documentKind) in documents)) issues.push(`el Tipo de documento debe ser ${Object.values(DOCUMENT_VALUES).join(", ")}`);
    if (issues.length) { errors.push(`Fila ${line}: ${issues.join("; ")}.`); continue; }

    const entry: RequirementEntry = {
      category: isAll ? categories[0]?.id ?? "" : category!.id,
      key: text(clave),
      requirement_kind: kinds[normalize(kind)],
      is_required: booleans[normalize(required)],
      document_kind: documents[normalize(documentKind)],
      description: text(description),
      source_url: text(source) || null,
    };
    const invalid = problem(entry);
    if (invalid) { errors.push(`Fila ${line}: ${invalid.replace(/\.$/, "")}.`); continue; }

    const target = isAll ? general : specific;
    const id = isAll ? entry.key : `${entry.category}/${entry.key}`;
    if (target.has(id)) errors.push(`Fila ${line}: la clave "${entry.key}" está repetida para ${isAll ? ALL_CATEGORIES_LABEL : category!.name}.`);
    else target.set(id, entry);
  }
  if (errors.length) return fail(...errors);

  const result = new Map<string, RequirementEntry>();
  for (const entry of general.values()) for (const category of categories) result.set(`${category.id}/${entry.key}`, { ...entry, category: category.id });
  for (const [id, entry] of specific) result.set(id, entry);
  return { entries: [...result.values()], errors: [] };
}

/** Compara con las versiones vigentes usando los mismos campos que la base: si nada cambia, no se crea una versión nueva. */
export function planRequirements(entries: readonly RequirementEntry[], current: readonly ProfessionalRequirement[]): PlannedRequirement[] {
  return entries.map((entry) => {
    const found = current.find((rule) => rule.category_id === entry.category && rule.requirement_key === entry.key);
    const same = found && found.kind === entry.requirement_kind && found.required === entry.is_required && found.document_type === entry.document_kind
      && found.description === entry.description && found.source_url === entry.source_url;
    return { ...entry, action: !found ? "create" : same ? "unchanged" : "update" };
  });
}
