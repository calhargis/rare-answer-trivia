import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadAllGames } from "@/lib/content";
import { exportGames, trimSnapshot } from "@/lib/exporter";
import { MemoryStore } from "@/lib/redis";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "rat-export-"));
  cpSync("tests/fixtures/games", root, { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("trimSnapshot", () => {
  it("keeps everything up to 5,000 plays and sorts keys", () => {
    expect(trimSnapshot({ plays: 10, counts: { "1:b": 1, "0:a": 3 } })).toEqual(
      { plays: 10, counts: { "0:a": 3, "1:b": 1 } },
    );
  });
  it("drops single-player answers above 5,000 plays", () => {
    expect(
      trimSnapshot({ plays: 5001, counts: { "0:a": 1, "0:b": 2 } }),
    ).toEqual({ plays: 5001, counts: { "0:b": 2 } });
  });
});

describe("exportGames", () => {
  it("writes the day from 2 days ago once, and expires its keys", async () => {
    const store = new MemoryStore();
    await store.recordPlay({
      game: "demo",
      date: "2027-01-08",
      playerId: "p",
      hits: ["0:red"],
      misses: ["1:zz"],
    });
    const games = loadAllGames(root).games;
    const now = new Date("2027-01-10T09:00:00Z");

    const first = await exportGames(games, store, now);
    expect(first).toEqual([
      { game: "demo", date: "2027-01-08", status: "written", plays: 1 },
    ]);
    const file = join(root, "demo/snapshots/2027-01-08.json");
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
      plays: 1,
      counts: { "0:red": 1 },
    });
    expect(store.ttls.get("c:demo:2027-01-08")).toBe(7 * 86_400);
    expect(store.ttls.get("m:demo:2027-01-08")).toBe(30 * 86_400);

    const again = await exportGames(loadAllGames(root).games, store, now);
    expect(again[0].status).toBe("exists");
  });

  it("skips days before launch", async () => {
    const res = await exportGames(
      loadAllGames(root).games,
      new MemoryStore(),
      new Date("2027-01-02T09:00:00Z"),
    );
    expect(res).toEqual([
      { game: "demo", date: "2026-12-31", status: "before-launch" },
    ]);
    expect(existsSync(join(root, "demo/snapshots/2026-12-31.json"))).toBe(
      false,
    );
  });
});
