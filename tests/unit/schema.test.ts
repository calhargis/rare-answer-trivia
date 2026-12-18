import { describe, expect, it } from "vitest";
import {
  gameConfigSchema,
  isoDate,
  promptSchema,
  submitSchema,
} from "@/lib/schema";
import { config, TIERS } from "./helpers";

describe("schemas", () => {
  it("accepts a valid config and defaults domains", () => {
    expect(config().domains).toEqual([]);
  });

  it("requires strictly ordered tiers starting at maxShare 1", () => {
    const base = config();
    const bad = (tiers: typeof TIERS) =>
      gameConfigSchema.safeParse({ ...base, tiers }).success;
    expect(bad([TIERS[0], { ...TIERS[1], maxShare: 1 }])).toBe(false);
    expect(bad([TIERS[0], { ...TIERS[1], points: 10 }])).toBe(false);
    expect(bad([{ ...TIERS[0], maxShare: 0.9 }, TIERS[1]])).toBe(false);
    expect(bad(TIERS)).toBe(true);
  });

  it("bans the word Krillion in slug and name", () => {
    const base = config();
    expect(
      gameConfigSchema.safeParse({ ...base, name: "Krillion Cars" }).success,
    ).toBe(false);
    expect(
      gameConfigSchema.safeParse({ ...base, slug: "miata-krillion" }).success,
    ).toBe(false);
  });

  it("checks dates are real", () => {
    expect(isoDate.safeParse("2027-02-29").success).toBe(false);
    expect(isoDate.safeParse("2028-02-29").success).toBe(true);
    expect(isoDate.safeParse("2027-1-5").success).toBe(false);
  });

  it("checks prompt ids and answers", () => {
    const ok = {
      id: "mx-0007",
      text: "Name a color",
      tags: ["colors"],
      answers: [{ id: "red", display: "Red", pop: 1 }],
    };
    expect(promptSchema.parse(ok).answers[0].aliases).toEqual([]);
    expect(promptSchema.safeParse({ ...ok, id: "MX-7" }).success).toBe(false);
    expect(
      promptSchema.safeParse({
        ...ok,
        answers: [{ id: "red", display: "Red", pop: 6 }],
      }).success,
    ).toBe(false);
  });

  it("validates submit bodies", () => {
    const body = {
      date: "2027-01-15",
      playerId: "3b241101-e2bb-4255-8caf-4136c566a962",
      answers: [{ i: 0, input: "red" }],
    };
    expect(submitSchema.safeParse(body).success).toBe(true);
    expect(
      submitSchema.safeParse({ ...body, playerId: "not-a-uuid" }).success,
    ).toBe(false);
    expect(
      submitSchema.safeParse({
        ...body,
        answers: Array(13).fill({ i: 0, input: "x" }),
      }).success,
    ).toBe(false);
  });
});
