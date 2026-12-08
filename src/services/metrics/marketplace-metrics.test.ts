import { describe, expect, it } from "vitest";

import { mapMetrics, parsePeriod, share } from "./marketplace-metrics";

describe("marketplace metrics", () => {
  it("accepts only 7, 30 or 90 days, defaulting to 30", () => {
    expect([parsePeriod("7"), parsePeriod("90"), parsePeriod("15"), parsePeriod(undefined)]).toEqual([7, 90, 30, 30]);
  });
  it("computes whole percentages and nothing when the base is zero", () => {
    expect([share(1, 3), share(2, 2), share(0, 0)]).toEqual([33, 100, null]);
  });
  it("maps the database answer and fills anything missing or invalid with safe values", () => {
    const m = mapMetrics({ funnel: { published: 10, withQuote: 6, rated: -1 }, timesHours: { publishToFirstQuote: { n: 6, median: 2.5, p90: 20 } }, health: { ratingAverage: 4.6 }, sandboxAmountsClp: { total: 52500 } }, 30);
    expect(m.funnel).toMatchObject({ published: 10, withQuote: 6, accepted: 0, rated: 0 });
    expect(m.timesHours.publishToFirstQuote).toEqual({ n: 6, median: 2.5, p90: 20 });
    expect(m.timesHours.acceptanceToPayment).toEqual({ n: 0, median: null, p90: null });
    expect(m.health.ratingAverage).toBe(4.6);
    expect(m.sandboxAmountsClp).toEqual({ professional: 0, platformFee: 0, total: 52500 });
    expect(mapMetrics(null, 7).funnel.published).toBe(0);
  });
});
