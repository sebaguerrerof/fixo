import { describe, expect, it } from "vitest";

import { mapInvitation } from "./invitation-service";

describe("mapInvitation", () => {
  it("returns null when the request is not directed", () => {
    expect(mapInvitation(null)).toBeNull();
  });
  it("maps the invitation and only trusts a literal true for canOpen", () => {
    const row = { technicianName: "Ana", technicianSlug: "ana", invitedAt: "2026-12-08T10:00:00Z", expiresAt: "2026-12-09T10:00:00Z", quotedAt: null, declinedAt: "2026-12-08T12:00:00Z", declineReason: "Sin agenda", openedAt: null, canOpen: "true" };
    expect(mapInvitation(row)).toMatchObject({ technicianName: "Ana", declinedAt: "2026-12-08T12:00:00Z", declineReason: "Sin agenda", quotedAt: null, canOpen: false });
    expect(mapInvitation({ ...row, canOpen: true })?.canOpen).toBe(true);
  });
});
