import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadGame } from "@/lib/content";
import { validateGame } from "@/lib/validate";

let root: string;
const run = (...args: string[]) => {
  try {
    return {
      code: 0,
      out: execFileSync(
        "pnpm",
        ["-s", "exec", "tsx", "scripts/new-game.ts", ...args, "--root", root],
        { encoding: "utf8" },
      ),
    };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: err.stdout + err.stderr };
  }
};
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "rat-new-"));
  cpSync("games/_template", join(root, "_template"), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("new-game", () => {
  it("scaffolds a game from the template", () => {
    const r = run(
      "bts",
      "--name",
      "Purple Dive",
      "--tagline",
      "Daily BTS trivia",
      "--motif",
      "stage",
      "--accent",
      "#7b4fd6",
      "--launch",
      "2027-03-01",
      "--json",
    );
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toMatchObject({
      game: "bts",
      prefix: "bt",
      launchDate: "2027-03-01",
    });
    const { game, errors } = loadGame(root, "bts");
    expect(errors).toEqual([]);
    expect(game!.config).toMatchObject({
      name: "Purple Dive",
      theme: { motif: "stage", accent: "#7b4fd6" },
    });
    expect(readdirSync(join(root, "bts/prompts")).sort()).toEqual([
      "bt-0001.json",
      "bt-0002.json",
      "bt-0003.json",
    ]);
    expect([...game!.prompts.values()].every((p) => p.draft)).toBe(true);
  });

  it("leaves drafts that can't ship: scheduling them fails validation", () => {
    run(
      "one-direction",
      "--name",
      "Midnight Memories",
      "--tagline",
      "x",
      "--launch",
      "2027-03-01",
    );
    const { game } = loadGame(root, "one-direction");
    const ids = [...game!.prompts.keys()];
    expect(ids[0]).toMatch(/^od-/);
    const scheduled = {
      ...game!,
      schedule: { "2027-03-01": [...ids, ...ids, ids[0]] },
    };
    const errors = validateGame(scheduled, "2027-02-01")
      .errors.map((e) => e.message)
      .join("\n");
    expect(errors).toMatch(/is a draft/);
  });

  it("escapes quotes in names", () => {
    expect(run("q-game", "--name", 'Say "Hi"', "--tagline", "x").code).toBe(0);
    expect(
      JSON.parse(readFileSync(join(root, "q-game/game.json"), "utf8")).name,
    ).toBe('Say "Hi"');
  });

  it("refuses bad, taken or banned slugs and bad options", () => {
    expect(run("Bad Slug", "--name", "x", "--tagline", "x").code).toBe(2);
    expect(run("krillion-cars", "--name", "x", "--tagline", "x").code).toBe(2);
    expect(run("cars", "--name", "Krillion Cars", "--tagline", "x").code).toBe(
      2,
    );
    expect(run("cars", "--tagline", "x").code).toBe(2);
    expect(run("cars", "--name", "x").code).toBe(2);
    expect(
      run("cars", "--name", "x", "--tagline", "x", "--motif", "boat").code,
    ).toBe(2);
    expect(
      run("cars", "--name", "x", "--tagline", "x", "--launch", "soon").code,
    ).toBe(2);
    expect(
      run("cars", "--name", "x", "--tagline", "x", "--accent", "red").code,
    ).toBe(2);
    expect(run("cars", "--name", "x", "--tagline", "x").code).toBe(0);
    expect(run("cars", "--name", "x", "--tagline", "x").code).toBe(2);
    expect(existsSync(join(root, "cars"))).toBe(true);
  });
});
