import { describe, expect, it } from "vitest";
import { rehearse } from "@/lib/rehearse";
import { extendSchedule } from "@/lib/scheduler";
import { isEasy, validateGame, validatePrompt } from "@/lib/validate";
import { game, prompt } from "./helpers";

const many = (n: number, pop: number) => Array.from({ length: n }, () => pop);
const rule = {
  openPrompts: { minAnswers: 60, from: "2027-01-02" },
  promptsPerDay: 1,
  reuseCooldownDays: 0,
};

describe("openPrompts rule", () => {
  const thin = prompt({ id: "op-0001", pops: many(30, 2) });
  const closed = prompt({ id: "op-0002", pops: many(80, 2), smallSet: true });
  const open = prompt({ id: "op-0003", pops: many(60, 2) });

  it("rejects thin and closed prompts from its start date only", () => {
    const s = {
      "2027-01-01": [thin.id],
      "2027-01-02": [thin.id],
      "2027-01-03": [closed.id],
      "2027-01-04": [open.id],
    };
    const m = validateGame(
      game([thin, closed, open], s, rule),
      "2026-01-01",
    ).errors.map((e) => `${e.where} ${e.message}`);
    expect(m).toEqual([
      "schedule.json 2027-01-02 op-0001 has 30 answers; scheduled prompts need 60",
      "schedule.json 2027-01-03 op-0002 is a closed list (smallSet)",
    ]);
  });

  it("keeps the scheduler to prompts that pass", () => {
    const { schedule } = extendSchedule(
      game([thin, closed, open], { "2027-01-01": [thin.id] }, rule),
      5,
    );
    expect(Object.values(schedule).slice(1).flat()).toEqual(
      Array(5).fill(open.id),
    );
  });
});

it("never schedules a retired prompt again, but keeps its past days valid", () => {
  const old = prompt({ id: "op-0004", pops: many(60, 2), retired: true });
  const fresh = prompt({ id: "op-0005", pops: many(60, 2) });
  const g = game(
    [old, fresh],
    { "2027-01-01": [old.id] },
    { promptsPerDay: 1, reuseCooldownDays: 0 },
  );
  const { schedule } = extendSchedule(g, 20);
  expect(Object.values(schedule).slice(1).flat()).toEqual(
    Array(20).fill(fresh.id),
  );
  expect(validateGame({ ...g, schedule }, "2027-01-01").errors).toEqual([]);
});

it("a long list is easy when it has 15 common answers", () => {
  expect(isEasy(prompt({ pops: [...many(15, 2), ...many(80, 4)] }))).toBe(true);
  expect(isEasy(prompt({ pops: [...many(14, 2), ...many(80, 4)] }))).toBe(
    false,
  );
});

it("loose and strictSpelling can't both be set", () => {
  const r = validatePrompt("t", prompt({ loose: true, strictSpelling: true }));
  expect(r.errors[0].message).toMatch(/loose and strictSpelling/);
});

it("rehearse counts hits, misses and how often each answer was given", () => {
  const p = prompt({ id: "op-0009" });
  p.answers[0] = { id: "seat", display: "Seat", aliases: [], pop: 1 };
  p.answers[1] = { id: "radio", display: "Radio", aliases: [], pop: 2 };
  const r = rehearse(p, [
    { promptId: p.id, persona: "a", answers: ["seats", "Radio", "zzzz"] },
    { promptId: p.id, persona: "b", answers: ["seat", "ZZZZ "] },
    { promptId: "op-9999", persona: "b", answers: ["ignored"] },
  ]);
  expect(r).toMatchObject({
    typed: 5,
    hits: 3,
    hitRate: 0.6,
    misses: [{ input: "zzzz", count: 2 }],
  });
  expect(r.given).toEqual([
    { id: "seat", count: 2, pop: 1 },
    { id: "radio", count: 1, pop: 2 },
  ]);
  expect(rehearse(p, []).hitRate).toBe(0);
});
