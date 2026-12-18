import { describe, expect, it } from "vitest";
import { digitTokens, normalize } from "@/lib/normalize";

describe("normalize", () => {
  it.each([
    ["Café", "cafe"],
    ["Beyoncé", "beyonce"],
    ["  MAZDA   Miata ", "mazda miata"],
    ["The Beatles", "beatles"],
    ["A Tribe Called Quest", "tribe called quest"],
    ["An Apple", "apple"],
    ["Rock & Roll", "rock and roll"],
    ["C++", "c plus plus"],
    ["1.6L", "16l"],
    ["What's up?!", "whats up"],
    ["ＭＸ－５", "mx5"],
    ["the", "the"],
    ["Ångström", "angstrom"],
    ["", ""],
  ])("%s → %s", (input, want) => {
    expect(normalize(input)).toBe(want);
  });

  it("keeps a lone article that is the whole answer", () => {
    expect(normalize("A")).toBe("a");
  });

  it("finds digit tokens", () => {
    expect(digitTokens("na6 miata 1990")).toEqual(["1990", "na6"]);
    expect(digitTokens("red")).toEqual([]);
  });
});
