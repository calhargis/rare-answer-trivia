import { describe, expect, it } from "vitest";
import { loadAllGames } from "@/lib/content";
import { planPlay } from "@/lib/submit";

const demo = loadAllGames("tests/fixtures/games").games[0];
const NOW = new Date("2027-01-10T15:00:00Z");
const PLAYER = "3b241101-e2bb-4255-8caf-4136c566a962";
const day = (date: string) =>
  demo.schedule[date].map((id) => demo.prompts.get(id)!);

describe("planPlay", () => {
  it("re-matches inputs on the server and never trusts the client", () => {
    // Day 10: months, planets (strictSpelling), animals.
    const [p0, p1, p2] = day("2027-01-10");
    expect(p1.strictSpelling).toBe(true);
    const typo = p2.answers.find((a) => a.display.length >= 6)!;
    const r = planPlay(
      demo,
      {
        date: "2027-01-10",
        playerId: PLAYER,
        answers: [
          { i: 0, input: p0.answers[0].display.toUpperCase() },
          { i: 1, input: "Mercur" }, // strict spelling: a typo misses
          { i: 2, input: typo.display.slice(0, -1) },
          { i: 2, input: "counted once" },
          { i: 9, input: "out of range" },
        ],
      },
      NOW,
    );
    expect(r).toEqual({
      ok: true,
      play: {
        game: "demo",
        date: "2027-01-10",
        playerId: PLAYER,
        hits: [`0:${p0.answers[0].id}`, `2:${typo.id}`],
        misses: ["1:mercur"],
      },
    });
  });

  it("skips misses that are too short or too long to count", () => {
    const r = planPlay(
      demo,
      {
        date: "2027-01-10",
        playerId: PLAYER,
        answers: [
          { i: 0, input: "?!" },
          { i: 1, input: "x".repeat(50) },
        ],
      },
      NOW,
    );
    expect(r.ok && r.play.misses).toEqual([]);
  });

  it("rejects bad bodies, dates outside ±1 day, and unscheduled days", () => {
    expect(planPlay(demo, { nope: 1 }, NOW)).toEqual({
      ok: false,
      error: "bad body",
    });
    expect(
      planPlay(
        demo,
        { date: "2027-01-12", playerId: PLAYER, answers: [] },
        NOW,
      ),
    ).toEqual({
      ok: false,
      error: "date out of range",
    });
    expect(
      planPlay(
        demo,
        { date: "2027-01-08", playerId: PLAYER, answers: [] },
        NOW,
      ),
    ).toMatchObject({ ok: false });
    expect(
      planPlay(
        demo,
        { date: "2027-01-09", playerId: PLAYER, answers: [] },
        NOW,
      ),
    ).toMatchObject({ ok: true });
    const late = new Date("2027-03-01T00:00:00Z");
    expect(
      planPlay(
        demo,
        { date: "2027-03-01", playerId: PLAYER, answers: [] },
        late,
      ),
    ).toEqual({
      ok: false,
      error: "no puzzle",
    });
  });
});
