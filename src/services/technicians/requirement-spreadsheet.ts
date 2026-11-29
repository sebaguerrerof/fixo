import readXlsxFile from "read-excel-file/node";
import writeXlsxFile from "write-excel-file/node";
import { ALL_CATEGORIES_LABEL, DOCUMENT_VALUES, KIND_VALUES, REQUIREMENT_COLUMNS, REQUIREMENT_SHEET, type Category } from "@/domain/technicians/requirement-import";

/** Filas de la hoja "Requisitos" (o de la primera hoja si el archivo no tiene una con ese nombre). */
export async function readRequirementSpreadsheet(file: Buffer): Promise<unknown[][]> {
  const sheets = await readXlsxFile(file);
  const sheet = sheets.find((item) => item.sheet.trim().toLowerCase() === REQUIREMENT_SHEET.toLowerCase()) ?? sheets[0];
  return sheet?.data ?? [];
}

const cell = (value: string) => ({ value, type: String, wrap: true, alignVertical: "top" as const });
const heading = (value: string) => ({ ...cell(value), fontWeight: "bold" as const });

/** El ejemplo se puede subir tal cual: solo trae los dos requisitos básicos para todos los rubros. */
export const EXAMPLE_ROWS = [
  [ALL_CATEGORIES_LABEL, "identidad", KIND_VALUES.internal, "Sí", DOCUMENT_VALUES.identity, "Cédula de identidad vigente, por ambos lados, en un solo archivo (PDF, PNG o JPEG).", ""],
  [ALL_CATEGORIES_LABEL, "respaldo", KIND_VALUES.optional, "No", DOCUMENT_VALUES.certificate, "Certificado, curso o licencia que respalde tu oficio, si lo tienes.", ""],
];

export async function buildRequirementTemplate(categories: readonly Category[]): Promise<Buffer> {
  const instructions = [
    ["Columna", "Qué escribir"],
    ["Rubro", `"${ALL_CATEGORIES_LABEL}" o uno de estos: ${categories.map((item) => item.name).join(", ")}. Una fila de un rubro con la misma clave reemplaza a la de "${ALL_CATEGORIES_LABEL}".`],
    ["Clave", "Nombre corto en minúsculas, números y guiones. Ejemplo: licencia-sec. Repetir una clave crea una nueva versión."],
    ["Clasificación", `${Object.values(KIND_VALUES).join(", ")}. "Legal" exige una fuente oficial revisada.`],
    ["Obligatorio", 'Sí o No. Un requisito "Opcional" no puede ser obligatorio.'],
    ["Tipo de documento", Object.values(DOCUMENT_VALUES).join(", ")],
    ["Descripción", "Lo que verá el técnico (3 a 1000 caracteres)."],
    ["Fuente oficial", "Enlace https://. Obligatorio solo para Legal; si no, déjalo vacío."],
    ["Importante", "Subir el archivo no elimina requisitos. Crear o cambiar uno retira de publicación a los perfiles aprobados de ese rubro hasta una nueva revisión."],
  ];
  return writeXlsxFile([
    { sheet: REQUIREMENT_SHEET, data: [REQUIREMENT_COLUMNS.map(heading), ...EXAMPLE_ROWS.map((row) => row.map(cell))], columns: [18, 20, 16, 13, 20, 70, 30].map((width) => ({ width })), stickyRowsCount: 1 },
    { sheet: "Instrucciones", data: instructions.map((row, index) => row.map(index ? cell : heading)), columns: [{ width: 22 }, { width: 100 }] },
  ]).toBuffer();
}
