/**
 * pnpm ops:redis-check — run the submit Lua script once against the real
 * Upstash database, on throwaway keys, then delete them.
 * Needs KV_REST_API_URL and KV_REST_API_TOKEN in the environment. Prints no secrets.
 * Costs about 20 Redis commands.
 */
import { randomUUID } from "node:crypto";
import { utcDate } from "../src/lib/dates";
import { countsKey, missesKey, playerKey } from "../src/lib/keys";
import { UpstashStore, upstashFromEnv } from "../src/lib/redis";

const GAME = "zz-selftest";

async function main() {
  const redis = upstashFromEnv();
  const store = new UpstashStore(redis);
  const date = utcDate();
  const player = randomUUID();
  const keys = [
    countsKey(GAME, date),
    missesKey(GAME, date),
    playerKey(GAME, date, player),
  ];
  const checks: [string, boolean][] = [];
  try {
    const play = {
      game: GAME,
      date,
      playerId: player,
      hits: ["0:red", "1:blue"],
      misses: ["2:hot dog"],
    };
    checks.push([
      "first submit counted",
      (await store.recordPlay(play)).counted === true,
    ]);
    checks.push([
      "second submit not counted",
      (await store.recordPlay(play)).counted === false,
    ]);
    const other = {
      ...play,
      playerId: randomUUID(),
      hits: ["0:red"],
      misses: [],
    };
    keys.push(playerKey(GAME, date, other.playerId));
    checks.push([
      "other player counted",
      (await store.recordPlay(other)).counted === true,
    ]);
    const snap = await store.snapshot(GAME, date);
    checks.push(["snapshot plays = 2", snap.plays === 2]);
    checks.push([
      "snapshot counts",
      snap.counts["0:red"] === 2 && snap.counts["1:blue"] === 1,
    ]);
    checks.push([
      "misses hash",
      (await store.hash(missesKey(GAME, date)))["2:hot dog"] === 1,
    ]);
    const ttl = await redis.ttl(playerKey(GAME, date, player));
    checks.push(["player marker TTL ≈ 48 h", ttl > 172_000 && ttl <= 172_800]);
  } finally {
    await redis.del(...keys);
  }
  for (const [name, ok] of checks)
    console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
}

main().catch((e) => {
  console.error(`redis-check failed: ${(e as Error).message}`);
  process.exit(1);
});
