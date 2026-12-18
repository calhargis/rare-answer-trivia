import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  gamesRoot,
  listGameDirs,
  loadAllGames,
  loadGame,
  loadSnapshot,
} from "@/lib/content";

const FIXTURES = "tests/fixtures/games";

describe("content loader on the demo fixture", () => {
  it("loads the demo game cleanly", () => {
    const { games, errors } = loadAllGames(FIXTURES);
    expect(errors).toEqual([]);
    expect(games.map((g) => g.config.slug)).toEqual(["demo"]);
    expect(games[0].prompts.size).toBe(10);
    expect(Object.keys(games[0].schedule).length).toBeGreaterThanOrEqual(30);
  });

  it("uses GAMES_DIR or games/ as the root", () => {
    const before = process.env.GAMES_DIR;
    process.env.GAMES_DIR = FIXTURES;
    expect(gamesRoot()).toMatch(/tests\/fixtures\/games$/);
    delete process.env.GAMES_DIR;
    expect(gamesRoot()).toMatch(/games$/);
    if (before !== undefined) process.env.GAMES_DIR = before;
  });
});

describe("content loader errors", () => {
  let root: string;
  const write = (path: string, data: unknown) => {
    const full = join(root, path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, typeof data === "string" ? data : JSON.stringify(data));
  };
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "rat-content-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("skips _template and dot folders and handles a missing root", () => {
    mkdirSync(join(root, "_template"));
    mkdirSync(join(root, ".hidden"));
    mkdirSync(join(root, "real"));
    expect(listGameDirs(root)).toEqual(["real"]);
    expect(listGameDirs(join(root, "nope"))).toEqual([]);
  });

  it("reports missing files, bad JSON and schema errors", () => {
    write("g1/schedule.json", "{not json");
    write("g2/game.json", { slug: "g2" });
    const { games, errors } = loadAllGames(root);
    expect(games).toEqual([]);
    const text = errors
      .map((e) => `${e.game} ${e.file} ${e.message}`)
      .join("\n");
    expect(text).toMatch(/g1 game.json missing/);
    expect(text).toMatch(/g1 schedule.json invalid JSON/);
    expect(text).toMatch(/g2 game.json name:/);
  });

  it("checks slug, file names and duplicate prompt ids", () => {
    const demo = loadAllGames(FIXTURES).games[0];
    write("other/game.json", { ...demo.config, slug: "wrong" });
    write("other/schedule.json", {});
    const p = demo.prompts.get("dm-0001")!;
    write("other/prompts/dm-0001.json", p);
    write("other/prompts/misnamed.json", p);
    const { errors } = loadGame(root, "other");
    const text = errors.map((e) => e.message).join("\n");
    expect(text).toMatch(/must match folder/);
    expect(text).toMatch(/file name must be dm-0001.json/);
    expect(text).toMatch(/duplicate prompt id/);
  });

  it("reads stored snapshots", () => {
    const demo = loadAllGames(FIXTURES).games[0];
    const g = { ...demo, dir: join(root, "demo") };
    write("demo/snapshots/2027-01-01.json", {
      plays: 3,
      counts: { "0:red": 2 },
    });
    write("demo/snapshots/2027-01-02.json", { plays: -1, counts: {} });
    expect(loadSnapshot(g, "2027-01-01")).toEqual({
      plays: 3,
      counts: { "0:red": 2 },
    });
    expect(loadSnapshot(g, "2027-01-02")).toBeUndefined();
    expect(loadSnapshot(g, "2027-01-03")).toBeUndefined();
  });
});
