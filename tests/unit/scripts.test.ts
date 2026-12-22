import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30_000 }); // each case starts several CLI processes

let root: string;
const tsx = (script: string, ...args: string[]) => {
  try {
    return {
      code: 0,
      out: execFileSync(
        "node_modules/.bin/tsx",
        [`scripts/${script}.ts`, ...args, "--root", root],
        { encoding: "utf8" },
      ),
    };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: err.stdout + err.stderr };
  }
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "rat-scripts-"));
  cpSync("tests/fixtures/games", root, { recursive: true });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("content scripts on the demo fixture", () => {
  it("content:validate passes and prints JSON", () => {
    const r = tsx("content-validate", "--today", "2027-01-10", "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toMatchObject({
      ok: true,
      games: ["demo"],
      errors: [],
    });
  });

  it("content:validate fails when the runway is short", () => {
    const r = tsx("content-validate", "demo", "--today", "2027-01-25");
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/runway: no prompts for 2027-01-31/);
  });

  it("content:schedule extends without touching existing days", () => {
    const before = JSON.parse(
      readFileSync(join(root, "demo/schedule.json"), "utf8"),
    );
    const r = tsx("content-schedule", "demo", "--days", "5", "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).added).toEqual([
      "2027-01-31",
      "2027-02-01",
      "2027-02-02",
      "2027-02-03",
      "2027-02-04",
    ]);
    const after = JSON.parse(
      readFileSync(join(root, "demo/schedule.json"), "utf8"),
    );
    for (const [d, ids] of Object.entries(before))
      expect(after[d]).toEqual(ids);
    expect(tsx("content-validate", "--today", "2027-01-21").code).toBe(0);
  });

  it("content:runway reports days ahead", () => {
    const r = tsx("content-runway", "--today", "2027-01-30", "--json");
    expect(JSON.parse(r.out).games).toEqual([
      { game: "demo", days: 6, low: true },
    ]);
  });

  it("rejects bad arguments", () => {
    expect(tsx("content-schedule", "demo", "--days", "0").code).toBe(2);
    expect(tsx("content-validate", "nope").code).toBe(2);
    expect(tsx("content-validate", "--today", "tomorrow").code).toBe(2);
  });
});
