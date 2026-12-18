import { afterEach, describe, expect, it, vi } from "vitest";
import { serverNow } from "@/lib/clock";
import { loadAllGames } from "@/lib/content";
import { buildPuzzle, checkDay, dayPrompts, isArchived } from "@/lib/day";
import { clientGame, games, getGame, resetGames } from "@/lib/games.server";
import { countsKey, missesKey, playerKey } from "@/lib/keys";
import {
  getStore,
  MemoryStore,
  RECORD_PLAY_LUA,
  setStore,
  toSnapshot,
  UpstashStore,
  upstashFromEnv,
} from "@/lib/redis";
import type { Redis } from "@upstash/redis";

const demo = loadAllGames("tests/fixtures/games").games[0];
const NOW = new Date("2027-01-10T15:00:00Z");

afterEach(() => {
  vi.unstubAllEnvs();
  setStore(undefined);
  resetGames();
});

describe("clock", () => {
  it("uses TEST_NOW only when ALLOW_TEST_CLOCK=1", () => {
    vi.stubEnv("TEST_NOW", "2027-01-10T15:00:00Z");
    vi.stubEnv("REDIS_MOCK", "1");
    expect(serverNow().toISOString()).not.toBe("2027-01-10T15:00:00.000Z");
    vi.stubEnv("ALLOW_TEST_CLOCK", "1");
    expect(serverNow().toISOString()).toBe("2027-01-10T15:00:00.000Z");
    vi.stubEnv("TEST_NOW", "garbage");
    expect(Number.isNaN(serverNow().getTime())).toBe(false);
  });
});

describe("keys", () => {
  it("start with their kind and the game slug", () => {
    expect(countsKey("miata", "2027-01-15")).toBe("c:miata:2027-01-15");
    expect(missesKey("miata", "2027-01-15")).toBe("m:miata:2027-01-15");
    expect(playerKey("miata", "2027-01-15", "abc")).toBe(
      "p:miata:2027-01-15:abc",
    );
  });
});

describe("day", () => {
  it("accepts launch through tomorrow (UTC), scheduled days only", () => {
    expect(checkDay(demo, "2027-01-10", NOW)).toMatchObject({ ok: true });
    expect(checkDay(demo, "2027-01-11", NOW)).toMatchObject({ ok: true });
    expect(checkDay(demo, "2027-01-12", NOW)).toMatchObject({
      ok: false,
      status: 404,
      error: "not yet",
    });
    expect(checkDay(demo, "2026-12-31", NOW)).toMatchObject({
      ok: false,
      status: 404,
      error: "before launch",
    });
    expect(checkDay(demo, "10-01-2027", NOW)).toMatchObject({
      ok: false,
      status: 400,
    });
    const far = new Date("2027-03-01T00:00:00Z");
    expect(checkDay(demo, "2027-02-27", far)).toMatchObject({
      ok: false,
      error: "no puzzle",
    });
  });

  it("archives days older than 2 days", () => {
    expect(isArchived("2027-01-08", NOW)).toBe(false);
    expect(isArchived("2027-01-07", NOW)).toBe(true);
  });

  it("sends only what the client needs", () => {
    const [planets] = dayPrompts(demo, ["dm-0008"]);
    expect(planets).toMatchObject({
      id: "dm-0008",
      smallSet: true,
      strictSpelling: true,
    });
    expect(planets).not.toHaveProperty("tags");
    const [sports] = dayPrompts(demo, ["dm-0007"]);
    expect(sports.rejects).toEqual(["Sports"]);
    expect(sports).not.toHaveProperty("smallSet");
    expect(() => dayPrompts(demo, ["dm-9999"])).toThrow(/missing/);
  });

  it("numbers the puzzle and stamps it", () => {
    const p = buildPuzzle(
      demo,
      "2027-01-10",
      demo.schedule["2027-01-10"],
      { plays: 0, counts: {} },
      NOW,
    );
    expect(p).toMatchObject({
      game: "demo",
      puzzleNumber: 10,
      generatedAt: NOW.toISOString(),
    });
    expect(p.prompts).toHaveLength(3);
  });
});

describe("games.server", () => {
  it("loads games once from GAMES_DIR and trims config for the client", () => {
    vi.stubEnv("GAMES_DIR", "tests/fixtures/games");
    expect([...games().keys()]).toEqual(["demo"]);
    expect(getGame("demo")?.config.name).toBe("Demo Dash");
    expect(getGame("nope")).toBeUndefined();
    const c = clientGame(demo.config);
    expect(c).not.toHaveProperty("domains");
    expect(c).not.toHaveProperty("reuseCooldownDays");
  });
});

describe("MemoryStore (same contract as the Lua script)", () => {
  const play = {
    game: "g",
    date: "2027-01-10",
    playerId: "p1",
    hits: ["0:red", "1:blue"],
    misses: ["2:nope"],
  };

  it("counts a play once per player and date", async () => {
    const s = new MemoryStore();
    expect(await s.recordPlay(play)).toEqual({ counted: true });
    expect(await s.recordPlay(play)).toEqual({ counted: false });
    expect(
      await s.recordPlay({
        ...play,
        playerId: "p2",
        hits: ["0:red"],
        misses: [],
      }),
    ).toEqual({ counted: true });
    expect(await s.snapshot("g", "2027-01-10")).toEqual({
      plays: 2,
      counts: { "0:red": 2, "1:blue": 1 },
    });
    expect(await s.hash(missesKey("g", "2027-01-10"))).toEqual({ "2:nope": 1 });
    expect(await s.snapshot("g", "2027-01-11")).toEqual({
      plays: 0,
      counts: {},
    });
  });

  it("lets the marker expire after 48 hours", async () => {
    let t = 0;
    const s = new MemoryStore(() => t);
    await s.recordPlay(play);
    t = 172_800_000 + 1;
    expect(await s.recordPlay(play)).toEqual({ counted: true });
  });
});

describe("UpstashStore", () => {
  function fakeRedis(
    evalResult: unknown,
    hash: Record<string, unknown> | null,
  ) {
    const calls: unknown[][] = [];
    const redis = {
      eval: vi.fn(async (...a: unknown[]) => (calls.push(a), evalResult)),
      hgetall: vi.fn(async () => hash),
    };
    return { redis: redis as unknown as Redis, calls };
  }

  it("sends one EVAL with the marker, counts and misses keys", async () => {
    const { redis, calls } = fakeRedis(1, null);
    const s = new UpstashStore(redis);
    const r = await s.recordPlay({
      game: "g",
      date: "d",
      playerId: "p",
      hits: ["0:a"],
      misses: ["1:zz"],
    });
    expect(r).toEqual({ counted: true });
    expect(calls[0]).toEqual([
      RECORD_PLAY_LUA,
      ["p:g:d:p", "c:g:d", "m:g:d"],
      ["172800", "h:0:a", "m:1:zz"],
    ]);
    expect(
      await new UpstashStore(fakeRedis(0, null).redis).recordPlay({
        game: "g",
        date: "d",
        playerId: "p",
        hits: [],
        misses: [],
      }),
    ).toEqual({ counted: false });
  });

  it("reads a snapshot and raw hashes as numbers", async () => {
    const { redis } = fakeRedis(1, {
      plays: "12",
      "0:a": "5",
      junk: "x",
      neg: "-1",
    });
    const s = new UpstashStore(redis);
    expect(await s.snapshot("g", "d")).toEqual({
      plays: 12,
      counts: { "0:a": 5 },
    });
    expect(await s.hash("c:g:d")).toEqual({ plays: 12, "0:a": 5, neg: -1 });
    expect(await new UpstashStore(fakeRedis(1, null).redis).hash("x")).toEqual(
      {},
    );
  });

  it("reads the flat [field, value, …] reply real Upstash sends", async () => {
    const { redis } = fakeRedis(1, [
      "plays",
      "2",
      "0:red",
      "1",
    ] as unknown as Record<string, unknown>);
    expect(await new UpstashStore(redis).snapshot("g", "d")).toEqual({
      plays: 2,
      counts: { "0:red": 1 },
    });
    expect(toSnapshot(["plays", "3", "dangling"])).toEqual({
      plays: 3,
      counts: {},
    });
  });

  it("toSnapshot ignores bad values", () => {
    expect(toSnapshot(null)).toEqual({ plays: 0, counts: {} });
    expect(toSnapshot({ plays: 2.7, a: Infinity })).toEqual({
      plays: 2,
      counts: {},
    });
  });
});

describe("store selection", () => {
  it("uses memory in mock mode, Upstash otherwise, and needs credentials", () => {
    vi.stubEnv("REDIS_MOCK", "1");
    expect(getStore()).toBeInstanceOf(MemoryStore);
    setStore(undefined);
    vi.stubEnv("REDIS_MOCK", "");
    vi.stubEnv("KV_REST_API_URL", "");
    expect(() => getStore()).toThrow(/not configured/);
    vi.stubEnv("KV_REST_API_URL", "https://example.upstash.io");
    vi.stubEnv("KV_REST_API_TOKEN", "t");
    expect(getStore()).toBeInstanceOf(UpstashStore);
    vi.stubEnv("KV_REST_API_READ_ONLY_TOKEN", "");
    expect(() => upstashFromEnv(true)).toThrow();
  });
});
