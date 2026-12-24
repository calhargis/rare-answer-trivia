import { describe, expect, it } from "vitest";
import type { Prompt } from "@/lib/schema";
import { promptProblems, triageProblems } from "@/lib/triage-guard";
import { prompt } from "./helpers";

const before = { ...prompt({ id: "tg-0001", rejects: ["nope"] }) };
before.answers = before.answers.map((a, i) =>
  i === 0 ? { ...a, aliases: ["first"] } : a,
);
const change = (f: (p: Prompt) => void) => {
  const p = structuredClone(before);
  f(p);
  return promptProblems(before, p);
};
const extra = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `new-${i}`,
    display: `New ${i}`,
    aliases: [],
    pop: 4,
  }));

describe("triage guard", () => {
  it("allows added answers, aliases and rejects", () => {
    expect(
      change((p) => {
        p.answers.push(...extra(60));
        p.answers[0].aliases.push("one");
        p.rejects!.push("also not");
      }),
    ).toEqual([]);
  });

  it.each<[string, (p: Prompt) => void, RegExp]>([
    ["removed answer", (p) => void p.answers.pop(), /removes answer/],
    [
      "renamed answer",
      (p) => void (p.answers[1].display = "Else"),
      /changes answer/,
    ],
    ["changed pop", (p) => void (p.answers[1].pop = 5), /changes answer/],
    [
      "removed alias",
      (p) => void (p.answers[0].aliases = []),
      /removes an alias/,
    ],
    ["removed reject", (p) => void (p.rejects = []), /removes a reject/],
    [
      "new question text",
      (p) => void (p.text = "Name anything"),
      /something other/,
    ],
    ["loose switched on", (p) => void (p.loose = true), /something other/],
    ["flood", (p) => void p.answers.push(...extra(61)), /adds 61 answers/],
  ])("blocks a %s", (_, f, want) => expect(change(f).join()).toMatch(want));

  it("blocks every other file, new or deleted prompts, and empty branches", () => {
    const path = "games/miata/prompts/mx-0001.json";
    expect(triageProblems([{ path, before, after: before }])).toEqual([]);
    expect(triageProblems([])).toEqual(["no changes"]);
    for (const bad of [
      ".github/workflows/ci.yml",
      "games/miata/schedule.json",
      "games/miata/game.json",
      "games/miata/prompts/../game.json",
      "package.json",
    ])
      expect(
        triageProblems([{ path: bad, before, after: before }]).join(),
      ).toMatch(/not a prompt file/);
    expect(
      triageProblems([{ path, before: null, after: before }]).join(),
    ).toMatch(/added or deleted/);
    expect(triageProblems([{ path, before, after: null }]).join()).toMatch(
      /added or deleted/,
    );
    expect(
      triageProblems(Array(41).fill({ path, before, after: before })).join(),
    ).toMatch(/41 files/);
  });
});
