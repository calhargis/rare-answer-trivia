import { describe, expect, it } from "vitest";
import { SITE } from "@/lib/site";

describe("SITE", () => {
  it("has a name and a tagline", () => {
    expect(SITE.name.length).toBeGreaterThan(0);
    expect(SITE.tagline.length).toBeGreaterThan(0);
  });

  it("never uses the banned brand word", () => {
    expect(JSON.stringify(SITE).toLowerCase()).not.toContain("krillion");
  });
});
