import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { LEGAL_DOCUMENTS, LEGAL_VERSION } from "@/content/legal/documents";
import { publicationDocuments, signUpDocuments } from "@/domain/legal/acceptance";

const migrations = readdirSync("supabase/migrations").sort().map((file) => readFileSync(`supabase/migrations/${file}`, "utf8")).join("\n");

describe("published legal texts", () => {
  it.each(Object.entries(LEGAL_DOCUMENTS))("%s: the database records exactly the text that is shown", (id, document) => {
    const sha256 = createHash("sha256").update(`${document.title}\n${document.body.replace(/\r\n/g, "\n")}`).digest("hex");
    expect(sha256, "si cambias un texto, publica una versión nueva con su migración").toBe(document.sha256);
    expect(migrations).toContain(`('${id}','${document.version}','${sha256}')`);
  });

  it("publishes no editorial note", () => {
    for (const document of Object.values(LEGAL_DOCUMENTS)) expect(document.body).not.toMatch(/Versión propuesta|NO PUBLICAR|La política propuesta|antes de publicar/i);
  });

  it("signing up records terms and privacy, plus technician conditions only for technicians; publication is separate", () => {
    expect(Object.keys(signUpDocuments(false))).toEqual(["terminos", "privacidad"]);
    expect(Object.keys(signUpDocuments(true))).toEqual(["terminos", "privacidad", "condiciones-tecnicos"]);
    expect(publicationDocuments()).toEqual({ publicacion: LEGAL_VERSION });
  });
});
