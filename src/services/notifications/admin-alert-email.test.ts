import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sendNewApplicationAlert } from "./admin-alert-email";

const input = { technicianId: "10000000-0000-4000-8000-000000000001", categoryId: "gasfiteria", city: "Maipú", operationId: "20000000-0000-4000-8000-000000000002" };
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 }));
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("FIXO_ADMIN_ALERT_EMAIL", "owner@local.invalid");
  vi.stubEnv("FIXO_APP_URL", "https://app.example.invalid/");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("sendNewApplicationAlert", () => {
  it("sends one message to the owner with the review link and an idempotency key", async () => {
    await sendNewApplicationAlert(input);

    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(options.headers["Idempotency-Key"]).toBe(`application-${input.operationId}`);
    const body = JSON.parse(options.body);
    expect(body.to).toEqual(["owner@local.invalid"]);
    expect(body.subject).toContain("Maipú");
    expect(body.text).toContain(`https://app.example.invalid/admin/postulaciones/${input.technicianId}`);
  });

  it.each(["RESEND_API_KEY", "FIXO_ADMIN_ALERT_EMAIL", "FIXO_APP_URL"])("sends nothing without %s", async (name) => {
    vi.stubEnv(name, "");
    await sendNewApplicationAlert(input);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never throws when the provider rejects or is unreachable", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403 }).mockRejectedValueOnce(new Error("offline"));
    await expect(sendNewApplicationAlert(input)).resolves.toBeUndefined();
    await expect(sendNewApplicationAlert(input)).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
