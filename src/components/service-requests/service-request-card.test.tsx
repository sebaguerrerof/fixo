import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ServiceRequestCard } from "@/components/service-requests/service-request-card";
import type { ServiceRequest } from "@/domain/entities/service-request";

const request: ServiceRequest = {
  id: "a4b7dca4-63be-479f-a9dc-52ee5efd5733", customerId: "4da3f641-ae65-462e-8403-7036ef6571d2", title: "Cambiar chapa", categoryId: "cerrajeria",
  description: "Chapa trabada", priority: "standard", status: "receiving_quotes", locationLabel: "Santiago", createdAt: "2026-12-09T00:41:00Z",
  scheduledFor: "2026-12-10T13:00:00Z",
};

describe("ServiceRequestCard", () => {
  // Server components render on UTC hosts; the date must still be the Chilean wall clock (13:00 UTC = 10:00 in Santiago, summer time).
  it("shows the scheduled date in America/Santiago, not in the server time zone", () => {
    const html = renderToStaticMarkup(<ServiceRequestCard request={request} />);
    expect(html).toContain("10:00");
    expect(html).not.toContain("13:00");
  });
});
