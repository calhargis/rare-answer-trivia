/** Data gathering for the ops scripts: Redis (read-only token when present), snapshot files, Vercel CLI. */
import { execFileSync } from "node:child_process";
import { loadSnapshot, type LoadedGame } from "../../src/lib/content";
import { countsKey, missesKey } from "../../src/lib/keys";
import {
  estimateCommands,
  lastDays,
  UPSTASH_FREE_COMMANDS,
  usageWarnings,
  type Allowance,
  type UsageReport,
} from "../../src/lib/ops";
import {
  MemoryStore,
  toSnapshot,
  UpstashStore,
  upstashFromEnv,
  type Store,
} from "../../src/lib/redis";
import type { Snapshot } from "../../src/lib/schema";

/** Reports only read, so prefer the read-only token. */
export function readStore(): Store {
  if (process.env.REDIS_MOCK === "1") return new MemoryStore();
  return new UpstashStore(
    upstashFromEnv(!!process.env.KV_REST_API_READ_ONLY_TOKEN),
  );
}

export async function missesFor(
  store: Store,
  game: LoadedGame,
  dates: string[],
) {
  const out: Record<string, Record<string, number>> = {};
  for (const d of dates)
    if (game.schedule[d])
      out[d] = await store.hash(missesKey(game.config.slug, d));
  return out;
}

/** Live counts from Redis, falling back to the exported file once the key has expired. */
export async function snapshotsFor(
  store: Store,
  game: LoadedGame,
  dates: string[],
) {
  const out: Record<string, Snapshot> = {};
  for (const d of dates) {
    if (!game.schedule[d]) continue;
    const live = toSnapshot(await store.hash(countsKey(game.config.slug, d)));
    out[d] = live.plays > 0 ? live : (loadSnapshot(game, d) ?? live);
  }
  return out;
}

export function vercelUsage(): Allowance[] | { error: string } {
  try {
    const args = ["billing", "usage", "--json", "--scope", "artesia-labs"];
    if (process.env.VERCEL_TOKEN)
      args.push("--token", process.env.VERCEL_TOKEN);
    const data = JSON.parse(
      execFileSync("vercel", args, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    );
    return (data.allowances as Allowance[]).map(
      ({ name, used, limit, unit, percentUsed }) => ({
        name,
        used,
        limit,
        unit,
        percentUsed,
      }),
    );
  } catch (e) {
    // Never echo the error message: it repeats the command line, token included.
    const status = (e as { status?: number }).status;
    return {
      error: `vercel billing usage failed${status ? ` (exit ${status})` : ""}`,
    };
  }
}

export async function usage(
  store: Store,
  games: LoadedGame[],
  today: string,
): Promise<UsageReport> {
  const monthStart = `${today.slice(0, 7)}-01`;
  const dates = lastDays(today, Number(today.slice(8, 10))).filter(
    (d) => d >= monthStart,
  );
  const days: { plays: number; answers: number; misses: number }[] = [];
  let gameDays = 0;
  for (const g of games) {
    const snaps = await snapshotsFor(store, g, dates);
    const misses = await missesFor(store, g, dates);
    for (const [d, s] of Object.entries(snaps)) {
      gameDays++;
      days.push({
        plays: s.plays,
        answers: Object.values(s.counts).reduce((a, b) => a + b, 0),
        misses: Object.values(misses[d] ?? {}).reduce((a, b) => a + b, 0),
      });
    }
  }
  const estimatedCommands = estimateCommands(days, gameDays);
  const base = {
    vercel: vercelUsage(),
    upstash: {
      estimatedCommands,
      limit: UPSTASH_FREE_COMMANDS,
      percentUsed: (estimatedCommands / UPSTASH_FREE_COMMANDS) * 100,
      note: "Estimate from recorded plays (a Marketplace database has no usage API here); check the Upstash console for the exact figure.",
    },
  };
  return { ...base, warnings: usageWarnings(base) };
}
