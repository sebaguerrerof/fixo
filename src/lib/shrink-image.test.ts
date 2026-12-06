// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { shrinkImage } from "@/lib/shrink-image";

const file = (type: string, size: number, name = "a.png") => { const f = new File(["x"], name, { type }); Object.defineProperty(f, "size", { value: size }); return f; };

describe("shrinkImage", () => {
  it("never touches a PDF", async () => {
    const pdf = file("application/pdf", 9_000_000, "a.pdf");
    expect(await shrinkImage(pdf, 1200)).toBe(pdf);
  });

  it("leaves an image alone when it is not larger than the threshold", async () => {
    const small = file("image/jpeg", 1_000_000, "a.jpg");
    expect(await shrinkImage(small, 1200, { above: 2_500_000 })).toBe(small);
  });

  it("returns the original when the browser cannot decode or draw it (the server then decides)", async () => {
    const image = file("image/png", 3_000_000);
    expect(await shrinkImage(image, 1200)).toBe(image);
  });
});
