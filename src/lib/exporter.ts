/**
 * Nightly export: for each game, write the day from 2 days ago to
 * games/<slug>/snapshots/<date>.json, then expire its Redis keys
 * (counts 7 days, misses 30 days). Archive pages and archive play read these files.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LoadedGame } from "./content";
import { addDays, utcDate } from "./dates";
import {
  countsKey,
  COUNTS_TTL_SECONDS,
  missesKey,
  MISSES_TTL_SECONDS,
} from "./keys";
import { toSnapshot, type Store } from "./redis";
import type { Snapshot } from "./schema";

export const EXPORT_LAG_DAYS = 2;
/** Above this many plays, answers given by one player are dropped to keep files under ~200 KB. */
export const TRIM_ABOVE_PLAYS = 5000;

export function trimSnapshot(s: Snapshot): Snapshot {
  const entries = Object.entries(s.counts)
    .filter(([, n]) => s.plays <= TRIM_ABOVE_PLAYS || n > 1)
    .sort(([a], [b]) => a.localeCompare(b));
  return { plays: s.plays, counts: Object.fromEntries(entries) };
}

export type ExportResult = {
  game: string;
  date: string;
  status: "written" | "exists" | "before-launch";
  plays?: number;
};

export async function exportGames(
  gamesList: LoadedGame[],
  store: Store,
  now: Date,
): Promise<ExportResult[]> {
  const date = addDays(utcDate(now), -EXPORT_LAG_DAYS);
  const out: ExportResult[] = [];
  for (const g of gamesList) {
    const slug = g.config.slug;
    if (date < g.config.launchDate || !g.schedule[date]) {
      out.push({ game: slug, date, status: "before-launch" });
      continue;
    }
    const file = join(g.dir, "snapshots", `${date}.json`);
    if (existsSync(file)) {
      out.push({ game: slug, date, status: "exists" });
    } else {
      const snap = trimSnapshot(
        toSnapshot(await store.hash(countsKey(slug, date))),
      );
      mkdirSync(join(g.dir, "snapshots"), { recursive: true });
      writeFileSync(file, JSON.stringify(snap, null, 2) + "\n");
      out.push({ game: slug, date, status: "written", plays: snap.plays });
    }
    await store.expire(countsKey(slug, date), COUNTS_TTL_SECONDS);
    await store.expire(missesKey(slug, date), MISSES_TTL_SECONDS);
  }
  return out;
}
