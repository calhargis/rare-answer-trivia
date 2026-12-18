import { describe, expect, it } from "vitest";
import {
  deepCuts,
  EMPTY_SNAPSHOT,
  estimateShare,
  formatProgress,
  maxScore,
  priorShare,
  progressFor,
  rankedAnswers,
  scoreAnswer,
  shareText,
  tierIndexFor,
  topCommon,
} from "@/lib/scoring";
import { TIERS } from "./helpers";

const prompt = {
  answers: [
    { id: "red", display: "Red", aliases: [], pop: 1 },
    { id: "blue", display: "Blue", aliases: [], pop: 2 },
    { id: "teal", display: "Teal", aliases: [], pop: 3 },
    { id: "ochre", display: "Ochre", aliases: [], pop: 4 },
    { id: "mauve", display: "Mauve", aliases: [], pop: 5 },
  ],
};

describe("estimateShare", () => {
  it("uses the prior alone with no plays", () => {
    expect(estimateShare(0, 0, 1)).toBeCloseTo(0.3);
    expect(estimateShare(0, 0, 5)).toBeCloseTo(0.003);
  });

  it("moves toward real counts as plays come in", () => {
    // 1000 plays, 500 said it: (500 + 40*0.003) / 1040
    expect(estimateShare(500, 1000, 5)).toBeCloseTo((500 + 0.12) / 1040);
    expect(estimateShare(0, 10_000, 1)).toBeCloseTo(12 / 10_040);
  });

  it("rejects pop outside 1-5", () => {
    expect(() => priorShare(0)).toThrow();
    expect(() => priorShare(6)).toThrow();
  });
});

describe("tierIndexFor", () => {
  it("picks the highest-scoring tier whose maxShare covers the estimate", () => {
    expect(tierIndexFor(0.5, TIERS)).toBe(0);
    expect(tierIndexFor(0.2, TIERS)).toBe(1); // boundary is inclusive
    expect(tierIndexFor(0.1, TIERS)).toBe(1);
    expect(tierIndexFor(0.05, TIERS)).toBe(2);
    expect(tierIndexFor(0.01, TIERS)).toBe(3);
    expect(tierIndexFor(0.006, TIERS)).toBe(4);
    expect(tierIndexFor(0.0001, TIERS)).toBe(4);
  });

  it("falls back to the first tier above every maxShare", () => {
    expect(tierIndexFor(2, TIERS)).toBe(0);
  });

  it("maps each prior pop to the expected tier", () => {
    const tiers = [1, 2, 3, 4, 5].map((pop) =>
      tierIndexFor(estimateShare(0, 0, pop), TIERS),
    );
    expect(tiers).toEqual([0, 1, 2, 3, 4]);
  });
});

describe("scoreAnswer", () => {
  it("scores from the snapshot", () => {
    const snap = { plays: 1000, counts: { "0:mauve": 400 } };
    expect(scoreAnswer(prompt, 0, "mauve", snap, TIERS)).toMatchObject({
      tierIndex: 0,
      points: 10,
    });
    // Nobody said red: (0 + 40·0.3) / 1040 ≈ 1.15% → tier 3.
    expect(scoreAnswer(prompt, 0, "red", snap, TIERS)).toMatchObject({
      tierIndex: 3,
      points: 85,
    });
    // Counts are per prompt index.
    expect(scoreAnswer(prompt, 1, "mauve", snap, TIERS).points).toBe(100);
  });

  it("throws on an unknown answer", () => {
    expect(() =>
      scoreAnswer(prompt, 0, "nope", EMPTY_SNAPSHOT, TIERS),
    ).toThrow();
  });
});

describe("ranked answers", () => {
  it("orders most common first", () => {
    expect(rankedAnswers(prompt, 0, EMPTY_SNAPSHOT).map((a) => a.id)).toEqual([
      "red",
      "blue",
      "teal",
      "ochre",
      "mauve",
    ]);
  });

  it("gives the top 3 and the 2 rarest the player missed", () => {
    expect(topCommon(prompt, 0, EMPTY_SNAPSHOT).map((a) => a.id)).toEqual([
      "red",
      "blue",
      "teal",
    ]);
    expect(
      deepCuts(prompt, 0, EMPTY_SNAPSHOT, "mauve").map((a) => a.id),
    ).toEqual(["ochre", "teal"]);
    expect(deepCuts(prompt, 0, EMPTY_SNAPSHOT, null).map((a) => a.id)).toEqual([
      "mauve",
      "ochre",
    ]);
  });

  it("breaks share ties by id", () => {
    const tied = {
      answers: [
        { id: "b", display: "B", aliases: [], pop: 2 },
        { id: "a", display: "A", aliases: [], pop: 2 },
      ],
    };
    expect(rankedAnswers(tied, 0, EMPTY_SNAPSHOT).map((a) => a.id)).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("totals and share text", () => {
  const game = {
    name: "Pop-Up",
    promptsPerDay: 7,
    tiers: TIERS,
    progress: { unit: "ft", perPoint: 10, label: "up" },
  };

  it("computes max score and progress", () => {
    expect(maxScore(game)).toBe(700);
    expect(progressFor(485, game)).toBe(4850);
    expect(formatProgress(485, game)).toBe("4,850 ft");
    expect(
      formatProgress(250, {
        progress: { unit: "cities", perPoint: 0.01, label: "tour" },
      }),
    ).toBe("2 cities");
  });

  it("builds share text with squares and no answers", () => {
    const text = shareText(
      game,
      12,
      485,
      [0, 4, null, 2],
      "https://example.com/miata",
    );
    expect(text).toBe(
      "Pop-Up #12 · 4,850 ft\n🟦🟥⬛🟨\nhttps://example.com/miata",
    );
  });
});
