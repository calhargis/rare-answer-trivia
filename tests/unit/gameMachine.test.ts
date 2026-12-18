import { describe, expect, it } from "vitest";
import {
  gameReducer,
  initialState,
  totalScore,
  type GameState,
} from "@/lib/gameMachine";

const hit = (points: number) => ({
  type: "SUBMIT" as const,
  outcome: { input: "x", answerId: "x", tierIndex: 0, points },
});

describe("gameReducer", () => {
  it("walks intro → prompt → reveal → … → results", () => {
    let s: GameState = initialState(2);
    expect(s.phase).toBe("intro");
    s = gameReducer(s, { type: "START" });
    expect(s).toMatchObject({ phase: "prompt", i: 0 });
    s = gameReducer(s, hit(30));
    expect(s).toMatchObject({ phase: "reveal", i: 0 });
    s = gameReducer(s, { type: "NEXT" });
    expect(s).toMatchObject({ phase: "prompt", i: 1 });
    s = gameReducer(s, { type: "TIMEOUT" });
    expect(s.outcomes[1]).toMatchObject({
      answerId: null,
      points: 0,
      timedOut: true,
    });
    s = gameReducer(s, { type: "NEXT" });
    expect(s.phase).toBe("results");
    expect(totalScore(s)).toBe(30);
  });

  it("ignores actions in the wrong phase", () => {
    const intro = initialState(1);
    expect(gameReducer(intro, hit(10))).toBe(intro);
    expect(gameReducer(intro, { type: "NEXT" })).toBe(intro);
    const prompt = gameReducer(intro, { type: "START" });
    expect(gameReducer(prompt, { type: "START" })).toBe(prompt);
    expect(gameReducer(prompt, { type: "NEXT" })).toBe(prompt);
    const reveal = gameReducer(prompt, hit(10));
    expect(gameReducer(reveal, hit(10))).toBe(reveal); // no double submit
    expect(gameReducer(reveal, { type: "TIMEOUT" })).toBe(reveal);
  });

  it("restores a finished day", () => {
    const outcomes = [
      { input: "a", answerId: "a", tierIndex: 1, points: 30, timedOut: false },
    ];
    const s = gameReducer(initialState(1), { type: "RESTORE", outcomes });
    expect(s).toMatchObject({ phase: "results", outcomes });
    const wrong = initialState(2);
    expect(gameReducer(wrong, { type: "RESTORE", outcomes })).toBe(wrong);
  });

  it("needs at least one prompt", () => {
    expect(() => initialState(0)).toThrow();
  });
});
