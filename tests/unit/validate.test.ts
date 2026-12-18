import { describe, expect, it } from "vitest";
import { runwayDays, validateGame, validatePrompt } from "@/lib/validate";
import { game, prompt } from "./helpers";

const msgs = (r: { errors: { message: string }[] }) =>
  r.errors.map((e) => e.message).join("\n");

describe("validatePrompt", () => {
  it("passes a full prompt", () => {
    expect(validatePrompt("t", prompt()).errors).toEqual([]);
  });

  it("needs 30 answers unless smallSet", () => {
    const small = prompt({ pops: [1, 2, 3] });
    expect(msgs(validatePrompt("t", small))).toMatch(/needs 30/);
    expect(validatePrompt("t", { ...small, smallSet: true }).errors).toEqual(
      [],
    );
  });

  it("finds answers that normalize the same, aliases included", () => {
    const p = prompt();
    p.answers[1] = {
      ...p.answers[1],
      aliases: [p.answers[0].display.toUpperCase()],
    };
    expect(msgs(validatePrompt("t", p))).toMatch(/normalizes the same/);
  });

  it("finds duplicate answer ids and empty strings", () => {
    const p = prompt();
    p.answers[1] = { ...p.answers[1], id: p.answers[0].id };
    p.answers[2] = { ...p.answers[2], aliases: ["!!!"] };
    const m = msgs(validatePrompt("t", p));
    expect(m).toMatch(/duplicate answer id/);
    expect(m).toMatch(/normalizes to nothing/);
  });

  it("warns on a repeated alias and on verify", () => {
    const p = prompt();
    p.answers[0] = {
      ...p.answers[0],
      aliases: [p.answers[0].display.toLowerCase()],
      verify: true,
    };
    const r = validatePrompt("t", p);
    expect(r.errors).toEqual([]);
    expect(r.warnings.map((w) => w.message).join()).toMatch(
      /repeats.*verify|verify/,
    );
    expect(r.warnings).toHaveLength(2);
  });

  it("forbids a reject that is also an answer", () => {
    const p = prompt();
    p.rejects = [p.answers[3].display];
    expect(msgs(validatePrompt("t", p))).toMatch(/reject/);
  });

  it("bans lyric words in prompt text", () => {
    expect(
      msgs(validatePrompt("t", prompt({ text: "Finish the lyric" }))),
    ).toMatch(/banned word "lyric"/);
    expect(
      msgs(validatePrompt("t", prompt({ text: "Name a Verse from…" }))),
    ).toMatch(/"verse"/);
    expect(
      validatePrompt("t", prompt({ text: "Name a universe" })).errors,
    ).toEqual([]);
  });
});

describe("validateGame", () => {
  const a = prompt({ id: "tt-0101" });
  const b = prompt({ id: "tt-0102" });
  const c = prompt({ id: "tt-0103" });
  const d = prompt({ id: "tt-0104" });
  const full = (from: string, n: number) => {
    const s: Record<string, string[]> = {};
    const pairs = [
      [a.id, b.id],
      [c.id, d.id],
    ];
    for (let i = 0; i < n; i++) {
      const date = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000)
        .toISOString()
        .slice(0, 10);
      s[date] = pairs[i % 2];
    }
    return s;
  };

  it("passes a good schedule with runway", () => {
    const g = game([a, b, c, d], full("2027-01-01", 20));
    expect(validateGame(g, "2027-01-05").errors).toEqual([]);
  });

  it("finds unknown, draft, verify and wrong-count days", () => {
    const draft = prompt({ id: "tt-0105", draft: true });
    const ver = prompt({ id: "tt-0106" });
    ver.answers[0] = { ...ver.answers[0], verify: true };
    const s = {
      ...full("2027-01-01", 20),
      "2027-01-03": ["tt-9999", draft.id],
      "2027-01-05": [ver.id],
      "2027-01-07": [a.id, a.id],
    };
    const m = msgs(
      validateGame(game([a, b, c, d, draft, ver], s), "2027-01-01"),
    );
    expect(m).toMatch(/unknown prompt tt-9999/);
    expect(m).toMatch(/is a draft/);
    expect(m).toMatch(/marked verify/);
    expect(m).toMatch(/has 1 prompts; needs 2/);
    expect(m).toMatch(/repeats a prompt/);
  });

  it("enforces the reuse cooldown", () => {
    const s = full("2027-01-01", 20);
    s["2027-01-02"] = [a.id, b.id]; // used on 01-01 too, cooldown 2
    expect(msgs(validateGame(game([a, b, c, d], s), "2027-01-01"))).toMatch(
      /used 1 days earlier \(cooldown 2\)/,
    );
  });

  it("finds dates before launch and missing runway", () => {
    const s = { "2026-12-31": [a.id, b.id], ...full("2027-01-01", 5) };
    const m = msgs(validateGame(game([a, b, c, d], s), "2027-01-01"));
    expect(m).toMatch(/before launchDate/);
    expect(m).toMatch(/runway: no prompts for 2027-01-06/);
    expect(m).toMatch(/\(10 days\)/);
  });

  it("needs no runway before a far-off launch", () => {
    expect(
      validateGame(game([a, b], {}, { launchDate: "2027-06-01" }), "2027-01-01")
        .errors,
    ).toEqual([]);
  });
});

describe("runwayDays", () => {
  it("counts consecutive scheduled days from today", () => {
    const s = {
      "2027-01-01": ["x"],
      "2027-01-02": ["x"],
      "2027-01-03": ["x"],
      "2027-01-05": ["x"],
    };
    expect(runwayDays(game([], s), "2027-01-01")).toBe(3);
    expect(runwayDays(game([], s), "2027-01-04")).toBe(0);
  });

  it("counts the days before a future launch", () => {
    const s = { "2027-01-10": ["x"], "2027-01-11": ["x"] };
    expect(
      runwayDays(game([], s, { launchDate: "2027-01-10" }), "2027-01-05"),
    ).toBe(7);
  });
});
