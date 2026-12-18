import { describe, expect, it } from "vitest";
import { extendSchedule, ScheduleError } from "@/lib/scheduler";
import { validateGame } from "@/lib/validate";
import { game, prompt } from "./helpers";

const easyPops = Array.from({ length: 30 }, () => 1);
const hardPops = Array.from({ length: 30 }, () => 4);

function pool() {
  return [
    prompt({ id: "sc-0001", tag: "a", pops: easyPops }),
    prompt({ id: "sc-0002", tag: "b", pops: easyPops }),
    prompt({ id: "sc-0003", tag: "c", pops: easyPops }),
    prompt({ id: "sc-0004", tag: "d", pops: easyPops }),
    prompt({ id: "sc-0005", tag: "e", pops: hardPops }),
    prompt({ id: "sc-0006", tag: "f", pops: hardPops }),
    prompt({ id: "sc-0007", tag: "a", pops: hardPops }),
    prompt({ id: "sc-0008", tag: "g", pops: easyPops, draft: true }),
  ];
}

const over = { promptsPerDay: 3, reuseCooldownDays: 2 };

describe("extendSchedule", () => {
  it("fills days that pass validation", () => {
    const g = game(pool(), {}, over);
    const { schedule, added } = extendSchedule(g, 20);
    expect(added).toHaveLength(20);
    expect(added[0]).toBe("2027-01-01");
    expect(validateGame({ ...g, schedule }, "2027-01-01").errors).toEqual([]);
  });

  it("is deterministic", () => {
    const one = extendSchedule(game(pool(), {}, over), 10).schedule;
    const two = extendSchedule(game(pool(), {}, over), 10).schedule;
    expect(one).toEqual(two);
  });

  it("puts 2 easy prompts on each day, never two of one primary tag, never a draft", () => {
    const { schedule } = extendSchedule(game(pool(), {}, over), 15);
    for (const ids of Object.values(schedule)) {
      const ps = ids.map((id) => pool().find((p) => p.id === id)!);
      expect(
        ps.filter((p) => p.answers[0].pop === 1).length,
      ).toBeGreaterThanOrEqual(2);
      expect(new Set(ps.map((p) => p.tags[0])).size).toBe(ps.length);
      expect(ids).not.toContain("sc-0008");
    }
  });

  it("never rewrites scheduled dates and fills gaps first", () => {
    const fixed = { "2027-01-02": ["sc-0001", "sc-0005", "sc-0002"] };
    const { schedule, added } = extendSchedule(game(pool(), fixed, over), 3);
    expect(schedule["2027-01-02"]).toEqual(fixed["2027-01-02"]);
    expect(added).toEqual(["2027-01-01", "2027-01-03", "2027-01-04"]);
    // The cooldown holds against the later fixed day too.
    expect(schedule["2027-01-01"]).not.toContain("sc-0001");
  });

  it("explains when the pool is too small", () => {
    expect(() => extendSchedule(game(pool().slice(0, 2), {}, over), 1)).toThrow(
      ScheduleError,
    );
    const noEasy = pool().filter((p) => p.answers[0].pop === 4);
    expect(() =>
      extendSchedule(
        game(
          [...noEasy, prompt({ id: "sc-0009", tag: "z", pops: hardPops })],
          {},
          over,
        ),
        1,
      ),
    ).toThrow(/easy/);
  });

  it("schedules one-prompt days without the easy rule", () => {
    const g = game(
      [prompt({ id: "sc-0001", pops: hardPops })],
      {},
      { promptsPerDay: 1, reuseCooldownDays: 0 },
    );
    expect(extendSchedule(g, 2).added).toHaveLength(2);
  });
});
