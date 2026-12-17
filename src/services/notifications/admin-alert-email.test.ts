import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sendNewApplicationAlert } from "./admin-alert-email";

const input = { technicianId: "10000000-0000-4000-8000-000000000001", technicianName: "Camila Rojas", categoryId: "gasfiteria", city: "Maipú", operationId: "20000000-0000-4000-8000-000000000002" };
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
    expect(body.subject).toContain("Camila Rojas");
    expect(body.text).toContain("Nombre: Camila Rojas");
    expect(body.text).toContain(`https://app.example.invalid/admin/postulaciones/${input.technicianId}`);
  });

  it.each(["RESEND_API_KEY", "FIXO_ADMIN_ALERT_EMAIL", "FIXO_APP_URL"])("sends nothing without %s", async (name) => {
    vi.stubEnv(name, "");
    await sendNewApplicationAlert(input);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never throws when the provider rejects or is unreachable, and a permanent rejection is not retried", async () => {
    fetchMock.mockReset().mockResolvedValue({ ok: false, status: 403 });
    await expect(sendNewApplicationAlert(input)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockReset().mockRejectedValue(new Error("offline"));
    await expect(sendNewApplicationAlert(input)).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it("retries a temporary failure with the same idempotency key until it is delivered", async () => {
    vi.useFakeTimers();
    fetchMock.mockReset().mockResolvedValueOnce({ ok: false, status: 503 }).mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce({ ok: true, status: 200 });
    const sending = sendNewApplicationAlert(input);
    await vi.runAllTimersAsync(); await sending;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(new Set(fetchMock.mock.calls.map(([, options]) => options.headers["Idempotency-Key"])).size).toBe(1);
    expect(console.error).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("keeps the applicant name on one line", async () => {
    await sendNewApplicationAlert({ ...input, technicianName: "Camila\r\nBcc: x@y.z" });
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).subject).not.toMatch(/[\r\n]/);
  });
});
