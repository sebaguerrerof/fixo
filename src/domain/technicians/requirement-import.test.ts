import { describe, expect, it } from "vitest";
import { buildRequirementTemplate, readRequirementSpreadsheet } from "@/services/technicians/requirement-spreadsheet";
import type { ProfessionalRequirement } from "./application";
import { parseRequirementRows, planRequirements, REQUIREMENT_COLUMNS } from "./requirement-import";

const categories = [{ id: "electricidad", name: "Electricidad" }, { id: "gasfiteria", name: "Gasfitería" }];
const header = [...REQUIREMENT_COLUMNS];
const identity = ["Todos", "identidad", "Interno", "Sí", "Identidad", "Cédula vigente", null];
const parse = (...rows: unknown[][]) => parseRequirementRows([header, ...rows], categories);

describe("requirement spreadsheet", () => {
  it("expands 'Todos' to every category and skips blank rows", () => {
    const result = parse(identity, [null, "", null]);
    expect(result.errors).toEqual([]);
    expect(result.entries.map((e) => `${e.category}/${e.key}`)).toEqual(["electricidad/identidad", "gasfiteria/identidad"]);
    expect(result.entries[0]).toMatchObject({ requirement_kind: "internal", is_required: true, document_kind: "identity", source_url: null });
  });

  it("lets a specific row override 'Todos' whatever the order, accepting names without accents", () => {
    const specific = ["gasfiteria", "identidad", "interno", "no", "otro", "Solo gasfitería", ""];
    for (const rows of [[identity, specific], [specific, identity]]) {
      const result = parse(...rows);
      expect(result.entries.find((e) => e.category === "gasfiteria")).toMatchObject({ description: "Solo gasfitería", is_required: false });
      expect(result.entries).toHaveLength(2);
    }
  });

  it("accepts the columns in any order", () => {
    const reversed = parseRequirementRows([[...header].reverse(), [...identity].reverse()], categories);
    expect(reversed.entries).toEqual(parse(identity).entries);
  });

  it.each([
    [["Plomería", "identidad", "Interno", "Sí", "Identidad", "Cédula", ""], "no existe"],
    [["Todos", "Mi Clave", "Interno", "Sí", "Identidad", "Cédula", ""], "la Clave"],
    [["Todos", "identidad", "Otra", "Sí", "Identidad", "Cédula", ""], "Clasificación"],
    [["Todos", "identidad", "Interno", "Quizás", "Identidad", "Cédula", ""], "Sí o No"],
    [["Todos", "identidad", "Interno", "Sí", "Foto", "Cédula", ""], "Tipo de documento"],
    [["Todos", "identidad", "Interno", "Sí", "Identidad", "", ""], "Descripción"],
    [["Todos", "identidad", "Legal", "Sí", "Identidad", "Cédula", ""], "fuente oficial"],
    [["Todos", "identidad", "Legal", "Sí", "Identidad", "Cédula", "http://example.invalid"], "https"],
    [["Todos", "identidad", "Opcional", "Sí", "Identidad", "Cédula", ""], "no puede ser obligatoria"],
  ])("reports the row and returns nothing to save: %j", (row, message) => {
    const result = parse(identity.map((v, i) => (i === 1 ? "otra-clave" : v)), row);
    expect(result.entries).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatch(/^Fila 3: /);
    expect(result.errors[0]).toContain(message);
  });

  it("rejects duplicated keys, missing columns and empty sheets", () => {
    expect(parse(identity, identity).errors[0]).toContain("repetida");
    expect(parseRequirementRows([["Rubro"]], categories).errors[0]).toContain("Faltan columnas");
    expect(parse().errors[0]).toContain("no tiene filas");
    expect(parse(...Array.from({ length: 201 }, () => identity)).errors[0]).toContain("200 filas");
  });

  it("classifies each entry as new, changed or unchanged against the current rules", () => {
    const rule: ProfessionalRequirement = { id: "00000000-0000-4000-8000-000000000001", category_id: "electricidad", requirement_key: "identidad", version: 1, kind: "internal", required: true, document_type: "identity", description: "Cédula vigente", source_url: null };
    const { entries } = parse(identity);
    expect(planRequirements(entries, [rule]).map((i) => i.action)).toEqual(["unchanged", "create"]);
    expect(planRequirements(entries, [{ ...rule, required: false }]).map((i) => i.action)).toEqual(["update", "create"]);
  });

  it("the downloadable example is a real .xlsx that uploads without errors", async () => {
    const result = parseRequirementRows(await readRequirementSpreadsheet(await buildRequirementTemplate(categories)), categories);
    expect(result.errors).toEqual([]);
    expect(result.entries.map((e) => e.key).sort()).toEqual(["identidad", "identidad", "respaldo", "respaldo"]);
  });
});
