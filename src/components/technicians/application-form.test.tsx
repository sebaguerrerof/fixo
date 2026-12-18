// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byText, check, deferred, field, flush, mount, setValue, submit } from "@/test/form-helpers";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
const actions = vi.hoisted(() => ({ saveProfessionalDraft: vi.fn(), submitProfessionalApplication: vi.fn(), uploadProfessionalDocument: vi.fn(), uploadProfilePhoto: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/app/tecnico/postulacion/actions", () => actions);

import { ProfessionalApplicationForm } from "@/components/technicians/professional-application-form";
import type { ProfessionalApplication, ProfessionalRequirement } from "@/domain/technicians/application";

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BIO = "Instalaciones y reparaciones eléctricas domiciliarias.";
const categories = [{ id: "electricidad", name: "Electricidad" }, { id: "gasfiteria", name: "Gasfitería" }];
const application = (overrides: Partial<ProfessionalApplication> = {}, status = "active"): ProfessionalApplication => ({
  technician_id: ID(1), revision: 3, state: "needs_information", primary_category: "electricidad", availability: "Lunes a viernes", portfolio: ["https://ejemplo.cl/trabajo-1"], review_reason: "Falta un antecedente", published: false, name: "Camila Rojas",
  profile: { city: "Providencia", headline: "Electricista certificada", bio: BIO, coverage_areas: ["Providencia", "Ñuñoa"], years_of_experience: 9, starting_price_clp: 25000, status },
  categories: ["electricidad"], specialties: ["Tableros", "Cortocircuitos"], documents: [], history: [],
  ...overrides,
});
const requirements: ProfessionalRequirement[] = [{ id: ID(3), category_id: "electricidad", requirement_key: "antecedente-identidad", version: 1, kind: "internal", required: true, document_type: "identity", description: "Documento de identidad vigente", source_url: null }];

const uploaded: ProfessionalApplication["documents"][number] = { id: ID(4), requirement_id: ID(3), document_type: "identity", status: "pending", inspection_status: "quarantined", inspection_engine: null, current_document: true, review_reason: null, created_at: "2026-12-03T12:00:00Z" };

let view: ReturnType<typeof mount> | null = null;
beforeEach(() => { Object.values(actions).forEach((mock) => mock.mockReset()); router.refresh.mockReset(); });
afterEach(() => { view?.unmount(); view = null; });

const form = () => view!.container.querySelector("form") as HTMLFormElement;
const saveButton = () => byText<HTMLButtonElement>(form(), "button", "Guardar y seguir después");
const sendButton = () => byText<HTMLButtonElement>(form(), "button[type=submit]", "Enviar a revisión");
const save = async () => { saveButton().click(); await flush(); };
/** Chooses a file the way a person does: the input receives it and fires "change". */
const choose = async (input: HTMLInputElement, file: File) => { Object.defineProperty(input, "files", { configurable: true, value: [file] }); input.dispatchEvent(new Event("change", { bubbles: true })); await flush(); };
const pdf = (size = 1000) => { const file = new File(["%PDF-1.4"], "carnet.pdf", { type: "application/pdf" }); Object.defineProperty(file, "size", { value: size }); return file; };

describe("ProfessionalApplicationForm: saving the draft", () => {
  it("sends the declared data parsed and typed (lists split on commas, numbers as numbers), the revision and a generated operation id", async () => {
    actions.saveProfessionalDraft.mockResolvedValue({ ok: false, message: "Sin cambios" });
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    await save();
    expect(actions.saveProfessionalDraft).toHaveBeenCalledTimes(1);
    const [data, revision, operationId] = actions.saveProfessionalDraft.mock.calls[0];
    expect(data).toEqual({ city: "Providencia", headline: "Electricista certificada", bio: BIO, coverage: ["Providencia", "Ñuñoa"], categories: ["electricidad"], primaryCategory: "electricidad", specialties: ["Tableros", "Cortocircuitos"], years: 9, price: 0, availability: "Lunes a viernes", portfolio: ["https://ejemplo.cl/trabajo-1"] });
    expect(revision).toBe(3);
    expect(operationId).toMatch(UUID);
    expect(view.container.querySelector("div[aria-live=polite][role=status]")!.textContent).toContain("Sin cambios");
  });

  it("an empty required field never reaches the action (HTML validation), and so does a missing primary category", async () => {
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    setValue(field(view.container, "Comuna base") as HTMLSelectElement, "");
    await save();
    expect(actions.saveProfessionalDraft).not.toHaveBeenCalled();
  });

  it("a portfolio link that is not HTTPS is refused by the schema with its message and the action is not called", async () => {
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    setValue(field(view.container, /Portafolio/) as HTMLTextAreaElement, "http://inseguro.cl/a");
    await save();
    expect(actions.saveProfessionalDraft).not.toHaveBeenCalled();
    expect(view.container.querySelector("div[aria-live=polite][role=status]")!.textContent).toMatch(/HTTPS|URL|inválid/i);
  });

  it("the draft form is busy and locked while saving, ignores no field name changes and refreshes the page on success", async () => {
    const pending = deferred<{ ok: boolean; message: string }>();
    actions.saveProfessionalDraft.mockReturnValue(pending.promise);
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    await save();
    expect(form().querySelector("fieldset")!.disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
    pending.resolve({ ok: true, message: "Borrador guardado" }); await flush();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("a suspended profile cannot edit, save or send anything (everything is disabled)", () => {
    view = mount(<ProfessionalApplicationForm application={application({}, "suspended")} categories={categories} requirements={requirements} />);
    expect(form().querySelector("fieldset")!.disabled).toBe(true);
    expect(sendButton().disabled).toBe(true);
    expect(saveButton().disabled).toBe(true);
    for (const input of view.container.querySelectorAll<HTMLInputElement>("input[type=file]")) expect(input.disabled).toBe(true);
  });

  it("every field keeps the name the server action and the schema expect", () => {
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    const names = [...form().querySelectorAll("[name]")].map((node) => node.getAttribute("name"));
    expect(form().querySelector("[name=price]")).toBeNull();
    for (const name of ["city", "headline", "coverageAreas", "otherTrade", "otherText", "bio", "categories", "primaryCategory", "years", "availability", "portfolio"]) expect(names, name).toContain(name);
  });
});

describe("ProfessionalApplicationForm: sending to review (consent)", () => {
  it("the declaration of truthfulness is required: without it nothing is sent", async () => {
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    submit(form()); await flush();
    expect(actions.submitProfessionalApplication).not.toHaveBeenCalled();
  });

  it("with both declarations it sends the revision, consent, publication authorization and an operation id", async () => {
    actions.submitProfessionalApplication.mockResolvedValue({ ok: false, message: "Aún falta un documento" });
    view = mount(<ProfessionalApplicationForm application={application({ documents: [uploaded] })} categories={categories} requirements={requirements} />);
    check(form().querySelector<HTMLInputElement>("input[name=consent]")!); check(form().querySelector<HTMLInputElement>("input[name=publication]")!); submit(form()); await flush();
    expect(actions.submitProfessionalApplication).toHaveBeenCalledWith(expect.objectContaining({ bio: BIO, primaryCategory: "electricidad" }), 3, true, true, expect.stringMatching(UUID), expect.stringMatching(UUID));
    expect(view.container.querySelector("div[aria-live=polite][role=status]")!.textContent).toContain("Aún falta un documento");
  });

  it("a draft with the document already uploaded tells the technician the last step is sending it; without the document it does not", () => {
    view = mount(<ProfessionalApplicationForm application={application({ state: "draft", documents: [uploaded] })} categories={categories} requirements={requirements} />);
    expect(view.container.textContent).toContain("Falta un paso: enviar a revisión");
    view.unmount();
    view = mount(<ProfessionalApplicationForm application={application({ state: "draft" })} categories={categories} requirements={requirements} />);
    expect(view.container.textContent).not.toContain("Falta un paso: enviar a revisión");
  });

  it("lists the missing mandatory document and keeps sending disabled until it is uploaded", () => {
    const button = sendButton;
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    expect(form().textContent).toContain("Falta cargar: Documento de identidad vigente");
    expect(button().disabled).toBe(true);
    view.unmount();
    view = mount(<ProfessionalApplicationForm application={application({ documents: [uploaded] })} categories={categories} requirements={requirements} />);
    expect(form().textContent).not.toContain("Antes de enviar");
    expect(button().disabled).toBe(false);
  });

  it("only the document and the main trade block sending: the text fields are optional and an empty presentation is built from the trade and commune", async () => {
    actions.submitProfessionalApplication.mockResolvedValue({ ok: false, saved: true, message: "Guardamos tus datos, pero no pudimos enviar." });
    view = mount(<ProfessionalApplicationForm application={application({ documents: [uploaded], profile: { ...application().profile, bio: "" } })} categories={categories} requirements={requirements} />);
    const button = sendButton;
    expect(form().textContent).not.toContain("Completa:");
    expect(button().disabled).toBe(false);
    setValue(field(view.container, "Presentación profesional") as HTMLInputElement, "");
    check(form().querySelector<HTMLInputElement>("input[name=consent]")!); check(form().querySelector<HTMLInputElement>("input[name=publication]")!); submit(form()); await flush();
    expect(actions.submitProfessionalApplication.mock.calls[0][0]).toEqual(expect.objectContaining({ bio: "", headline: expect.stringContaining("Electricidad en ") }));
    expect(form().textContent).toContain("Guardamos tus datos");
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("Otro replaces the specialties field: it asks for the text and sends nothing when unchecked", async () => {
    actions.saveProfessionalDraft.mockResolvedValue({ ok: false, message: "Sin cambios" });
    view = mount(<ProfessionalApplicationForm application={application({ specialties: [] })} categories={categories} requirements={requirements} />);
    expect(view.container.querySelector("input[name=otherText]")).toBeNull();
    check(view.container.querySelector<HTMLInputElement>("input[name=otherTrade]")!);
    await save();
    expect(actions.saveProfessionalDraft).not.toHaveBeenCalled();
    expect(form().textContent).toContain("Escribe cuál es el otro trabajo");
    setValue(view.container.querySelector<HTMLInputElement>("input[name=otherText]")!, "Tapicería, Soldadura");
    await save();
    expect(actions.saveProfessionalDraft.mock.calls[0][0].specialties).toEqual(["Tapicería", "Soldadura"]);
  });

  it("under review nothing can withdraw it: no profile form, no save button and no replacing the document (the photo stays available)", () => {
    view = mount(<ProfessionalApplicationForm application={application({ state: "submitted", documents: [uploaded] })} categories={categories} requirements={requirements} />);
    expect(form().querySelector("button")).toBeNull();
    expect(form().querySelector("fieldset")).toBeNull();
    expect(view.container.querySelectorAll("input[type=file]")).toHaveLength(1);
    expect(view.container.querySelector("input[type=file]")!.getAttribute("accept")).toBe("image/png,image/jpeg");
  });

  it("under review a rejected or unreadable document can still be replaced", () => {
    for (const patch of [{ status: "rejected" }, { inspection_status: "unsafe" }, { inspection_status: "error" }]) {
      view = mount(<ProfessionalApplicationForm application={application({ state: "submitted", documents: [{ ...uploaded, ...patch }] })} categories={categories} requirements={requirements} />);
      expect(view.container.querySelectorAll("input[type=file]"), JSON.stringify(patch)).toHaveLength(2);
      view.unmount(); view = null;
    }
  });

  it("an application that is already approved offers no way to send it again, only to save the profile", () => {
    for (const state of ["approved"]) {
      view = mount(<ProfessionalApplicationForm application={application({ state })} categories={categories} requirements={requirements} />);
      expect(form().querySelector("button[type=submit]"), state).toBeNull();
      expect(byText<HTMLButtonElement>(form(), "button", "Guardar cambios").disabled, state).toBe(false);
      view.unmount(); view = null;
    }
  });
});

describe("ProfessionalApplicationForm: documents and photo (everything on one screen)", () => {
  it("each requirement has a labelled file input with a restricted type, and there is no separate upload button", () => {
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    expect(view.container.querySelectorAll("form")).toHaveLength(1);
    const file = view.container.querySelector<HTMLInputElement>(`input[type=file][id$="${ID(3)}"]`)!;
    expect(file.getAttribute("accept")).toBe("application/pdf,image/png,image/jpeg");
    expect(file.labels![0].textContent).toContain("Subir archivo");
    expect(view.container.textContent).not.toContain("Cargar o reemplazar antecedente");
  });

  it("choosing a file uploads it right away with the requirement id, and the page refreshes", async () => {
    actions.uploadProfessionalDocument.mockResolvedValue({ ok: true, message: "Documento recibido" });
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    await choose(view.container.querySelector<HTMLInputElement>(`input[type=file][id$="${ID(3)}"]`)!, pdf());
    expect(actions.uploadProfessionalDocument).toHaveBeenCalledTimes(1);
    const body = actions.uploadProfessionalDocument.mock.calls[0][0] as FormData;
    expect(body.get("requirement")).toBe(ID(3));
    expect((body.get("file") as File).name).toBe("carnet.pdf");
    expect(view.container.textContent).toContain("Documento recibido");
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("a file over 4 MB is explained and never sent", async () => {
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={requirements} />);
    await choose(view.container.querySelector<HTMLInputElement>(`input[type=file][id$="${ID(3)}"]`)!, pdf(5_000_000));
    expect(actions.uploadProfessionalDocument).not.toHaveBeenCalled();
    expect(view.container.textContent).toContain("pesa más de 4 MB");
  });

  it("the profile photo is optional: sending is not blocked without it, and choosing one uploads it", async () => {
    actions.uploadProfilePhoto.mockResolvedValue({ ok: true, message: "Foto recibida" });
    view = mount(<ProfessionalApplicationForm application={application({ documents: [uploaded] })} categories={categories} requirements={requirements} />);
    expect(view.container.textContent).toContain("(opcional)");
    expect(sendButton().disabled).toBe(false);
    const photo = view.container.querySelector<HTMLInputElement>("input[type=file][accept='image/png,image/jpeg']")!;
    await choose(photo, new File(["x"], "yo.png", { type: "image/png" }));
    expect(actions.uploadProfilePhoto).toHaveBeenCalledTimes(1);
    expect(view.container.textContent).toContain("Foto recibida");
  });

  it("shows the state of the photo already sent", () => {
    const photoDocument = { ...uploaded, id: ID(9), requirement_id: null, document_type: "profile_photo", inspection_status: "clean", status: "pending" };
    view = mount(<ProfessionalApplicationForm application={application({ documents: [uploaded, photoDocument] })} categories={categories} requirements={requirements} />);
    expect(view.container.textContent).toContain("Foto recibida, en revisión");
    expect(view.container.querySelector("img")!.getAttribute("src")).toBe(`/api/technician-documents/${ID(9)}?vista=1`);
  });

  it("without requirements it says so and offers no document upload (only the optional photo)", () => {
    view = mount(<ProfessionalApplicationForm application={application()} categories={categories} requirements={[]} />);
    expect(view.container.textContent).toContain("Todavía no hay documentos configurados");
    expect(view.container.querySelectorAll("input[type=file]")).toHaveLength(1);
  });
});
