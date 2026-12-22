import { describe, expect, it } from "vitest";
import { matchOnce, type MatchablePrompt } from "@/lib/match";
import { coreOverlap, singular } from "@/lib/words";

const parts: MatchablePrompt = {
  loose: true,
  answers: [
    { id: "a-pillar", display: "A-pillar trim", aliases: ["A-pillar"] },
    { id: "pop-ups", display: "Pop-up headlights" },
    { id: "seat", display: "Seats" },
    { id: "radio", display: "Radio", aliases: ["head unit"] },
    { id: "shift-knob", display: "Shift knob" },
    { id: "shift-boot", display: "Shift boot" },
    { id: "battery", display: "Battery" },
  ],
  rejects: ["Glove box light"],
};
const hit = (p: MatchablePrompt, s: string) => {
  const r = matchOnce(p, s);
  return r.kind === "hit" ? r.answerId : r.reason;
};

describe("joined words, articles and plurals (every prompt)", () => {
  const plain = { ...parts, loose: false };
  it.each([
    ["A pillar", "a-pillar"],
    ["a-pillar", "a-pillar"],
    ["apillar", "a-pillar"],
    ["seat", "seat"],
    ["headunit", "radio"],
    ["batteries", "battery"],
    ["popup headlight", "pop-ups"],
  ])("%s → %s", (input, want) => expect(hit(plain, input)).toBe(want));

  it("keeps digits apart when words are joined", () => {
    const p = {
      answers: [
        { id: "x", display: "1 18" },
        { id: "na6", display: "NA6" },
      ],
    };
    expect(hit(p, "11 8")).toBe("no-match");
    expect(hit(p, "NA 6")).toBe("na6");
    expect(hit(p, "NA 8")).toBe("no-match");
  });

  it("does not guess when two answers share a joined form", () => {
    const p = {
      answers: [
        { id: "x", display: "super car" },
        { id: "y", display: "supercar" },
      ],
    };
    expect(hit(p, "super-car")).toBe("y");
  });

  it("blocks a reject written with other spacing", () => {
    expect(hit(plain, "glovebox light")).toBe("reject");
  });
});

describe("core words (loose prompts only)", () => {
  it.each([
    ["pop up headlight cover", "pop-ups"],
    ["plastic a pillar", "a-pillar"],
    ["the pillar trim piece", "a-pillar"],
    ["shift", "tie"],
    ["radio cover panel", "no-match"],
    ["steering wheel", "no-match"],
  ])("%s → %s", (input, want) => expect(hit(parts, input)).toBe(want));

  it("stays off for names and titles", () => {
    const songs = { answers: [{ id: "nc", display: "Night Changes" }] };
    expect(hit(songs, "changes")).toBe("no-match");
    expect(hit(songs, "the night changes song")).toBe("no-match");
  });

  it("lets a closer reject win", () => {
    expect(hit(parts, "glove box light cover")).toBe("reject");
  });

  it("needs half of the longer side", () => {
    expect(coreOverlap(["radio"], ["radio", "cover", "panel"])).toBe(0);
    expect(coreOverlap([], ["x"])).toBe(0);
    expect(coreOverlap(["headlght"], ["headlight"])).toBeGreaterThan(0.8);
  });
});

it("singular leaves words that only look plural", () => {
  expect(
    ["glass", "bus", "gas", "chassis", "boxes", "bodies", "tires", "ND2s"].map(
      singular,
    ),
  ).toEqual(["glass", "bus", "gas", "chassis", "box", "body", "tire", "ND2s"]);
});
