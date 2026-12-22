import { execFile, execFileSync } from "node:child_process";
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadGame } from "@/lib/content";
import { validateGame } from "@/lib/validate";

vi.setConfig({ testTimeout: 30_000 }); // each case starts several CLI processes

let root: string;
const run = (...args: string[]) => {
  try {
    return {
      code: 0,
      out: execFileSync(
        "node_modules/.bin/tsx",
        ["scripts/new-game.ts", ...args, "--root", root],
        { encoding: "utf8" },
      ),
    };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: err.stdout + err.stderr };
  }
};
/** Exit code only; independent cases can run side by side. */
const runAsync = (args: string[]) =>
  new Promise<number>((done) =>
    execFile(
      "node_modules/.bin/tsx",
      ["scripts/new-game.ts", ...args, "--root", root],
      (e) => done(e ? Number(e.code) : 0),
    ),
  );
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

  it("refuses bad or banned slugs and bad options, writing nothing", async () => {
    const ok = ["--name", "x", "--tagline", "x"];
    const cases = [
      ["Bad Slug", ...ok],
      ["krillion-cars", ...ok],
      ["cars", "--name", "Krillion Cars", "--tagline", "x"],
      ["cars", "--tagline", "x"],
      ["cars", "--name", "x"],
      ["cars", ...ok, "--motif", "boat"],
      ["cars", ...ok, "--launch", "soon"],
      ["cars", ...ok, "--accent", "red"],
    ];
    expect(await Promise.all(cases.map(runAsync))).toEqual(cases.map(() => 2));
    expect(readdirSync(root)).toEqual(["_template"]);
  });

  it("refuses a slug that is taken", () => {
    expect(run("cars", "--name", "x", "--tagline", "x").code).toBe(0);
    expect(run("cars", "--name", "x", "--tagline", "x").code).toBe(2);
    expect(existsSync(join(root, "cars"))).toBe(true);
  });
});
