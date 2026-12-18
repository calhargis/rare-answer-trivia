/**
 * The one place that talks to Redis. Upstash in production; an in-memory
 * store with the same behavior when REDIS_MOCK=1 (tests, local dev).
 */
import { Redis } from "@upstash/redis";
import { countsKey, missesKey, playerKey, PLAYER_TTL_SECONDS } from "./keys";
import type { Snapshot } from "./schema";

export type PlayRecord = {
  game: string;
  date: string;
  playerId: string;
  /** Hash fields to add 1 to in the counts hash: "<i>:<answerId>". */
  hits: string[];
  /** Hash fields to add 1 to in the misses hash: "<i>:<normalizedInput>". */
  misses: string[];
};

export interface Store {
  snapshot(game: string, date: string): Promise<Snapshot>;
  /** Counts a finished game once per player and date. */
  recordPlay(play: PlayRecord): Promise<{ counted: boolean }>;
  /** Raw hash read, for the nightly export and reports. */
  hash(key: string): Promise<Record<string, number>>;
  /** Sets a key's time to live. */
  expire(key: string, seconds: number): Promise<void>;
}

/**
 * One EVAL: mark the player, then count. Upstash bills 1 + one per call inside.
 * KEYS: player marker, counts hash, misses hash. ARGV[1]: marker TTL; then
 * "h:<field>" (counts) or "m:<field>" (misses).
 */
export const RECORD_PLAY_LUA = `
if not redis.call('SET', KEYS[1], '1', 'NX', 'EX', ARGV[1]) then return 0 end
redis.call('HINCRBY', KEYS[2], 'plays', 1)
for i = 2, #ARGV do
  local kind = string.sub(ARGV[i], 1, 2)
  local field = string.sub(ARGV[i], 3)
  if kind == 'h:' then redis.call('HINCRBY', KEYS[2], field, 1)
  else redis.call('HINCRBY', KEYS[3], field, 1) end
end
return 1
`;

/** A hash reply. Upstash with automaticDeserialization off answers HGETALL as [field, value, …]. */
export type HashReply = Record<string, unknown> | unknown[] | null;

export function hashEntries(hash: HashReply): [string, unknown][] {
  if (!hash) return [];
  if (Array.isArray(hash)) {
    const out: [string, unknown][] = [];
    for (let i = 0; i + 1 < hash.length; i += 2)
      out.push([String(hash[i]), hash[i + 1]]);
    return out;
  }
  return Object.entries(hash);
}

export function toSnapshot(hash: HashReply): Snapshot {
  const counts: Record<string, number> = {};
  let plays = 0;
  for (const [k, v] of hashEntries(hash)) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) continue;
    if (k === "plays") plays = Math.floor(n);
    else counts[k] = Math.floor(n);
  }
  return { plays, counts };
}

function toNumbers(hash: HashReply): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of hashEntries(hash)) {
    const n = Number(v);
    if (Number.isFinite(n)) out[k] = n;
  }
  return out;
}

export class UpstashStore implements Store {
  constructor(private readonly redis: Redis) {}

  async snapshot(game: string, date: string): Promise<Snapshot> {
    return toSnapshot(
      (await this.redis.hgetall(countsKey(game, date))) as HashReply,
    );
  }

  async recordPlay(p: PlayRecord): Promise<{ counted: boolean }> {
    const args = [
      String(PLAYER_TTL_SECONDS),
      ...p.hits.map((f) => `h:${f}`),
      ...p.misses.map((f) => `m:${f}`),
    ];
    const keys = [
      playerKey(p.game, p.date, p.playerId),
      countsKey(p.game, p.date),
      missesKey(p.game, p.date),
    ];
    const r = await this.redis.eval(RECORD_PLAY_LUA, keys, args);
    return { counted: Number(r) === 1 };
  }

  async hash(key: string): Promise<Record<string, number>> {
    return toNumbers((await this.redis.hgetall(key)) as HashReply);
  }
  async expire(key: string, seconds: number): Promise<void> {
    await this.redis.expire(key, seconds);
  }
}

/** Same behavior as the Lua script, in memory. */
export class MemoryStore implements Store {
  readonly markers = new Map<string, number>(); // key → expiry ms
  readonly hashes = new Map<string, Map<string, number>>();
  constructor(private readonly now: () => number = Date.now) {}

  private incr(key: string, field: string) {
    const h = this.hashes.get(key) ?? new Map<string, number>();
    h.set(field, (h.get(field) ?? 0) + 1);
    this.hashes.set(key, h);
  }

  async snapshot(game: string, date: string): Promise<Snapshot> {
    return toSnapshot(
      Object.fromEntries(this.hashes.get(countsKey(game, date)) ?? []),
    );
  }

  async recordPlay(p: PlayRecord): Promise<{ counted: boolean }> {
    const marker = playerKey(p.game, p.date, p.playerId);
    const exp = this.markers.get(marker);
    if (exp !== undefined && exp > this.now()) return { counted: false };
    this.markers.set(marker, this.now() + PLAYER_TTL_SECONDS * 1000);
    const c = countsKey(p.game, p.date);
    this.incr(c, "plays");
    for (const f of p.hits) this.incr(c, f);
    for (const f of p.misses) this.incr(missesKey(p.game, p.date), f);
    return { counted: true };
  }

  async hash(key: string): Promise<Record<string, number>> {
    return Object.fromEntries(this.hashes.get(key) ?? []);
  }
  readonly ttls = new Map<string, number>();

  async expire(key: string, seconds: number): Promise<void> {
    if (this.hashes.has(key)) this.ttls.set(key, seconds);
  }
}

/** Upstash with the integration's variable names (KV_REST_API_*). */
export function upstashFromEnv(readOnly = false): Redis {
  const url = process.env.KV_REST_API_URL;
  const token = readOnly
    ? process.env.KV_REST_API_READ_ONLY_TOKEN
    : process.env.KV_REST_API_TOKEN;
  if (!url || !token)
    throw new Error(
      "Redis is not configured (KV_REST_API_URL / token missing)",
    );
  return new Redis({
    url,
    token,
    automaticDeserialization: false,
    retry: { retries: 1 },
  });
}

let store: Store | undefined;

export function getStore(): Store {
  if (!store)
    store =
      process.env.REDIS_MOCK === "1"
        ? new MemoryStore()
        : new UpstashStore(upstashFromEnv());
  return store;
}

/** Tests only. */
export function setStore(s: Store | undefined) {
  store = s;
}
