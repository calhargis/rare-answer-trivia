/** Build one day's puzzle, and decide where its snapshot comes from. */
import type { LoadedGame } from "./content";
import { addDays, puzzleNumber, utcDate } from "./dates";
import {
  ISO_DATE,
  type DayPrompt,
  type DayPuzzle,
  type Snapshot,
} from "./schema";

/** Days older than this (vs. the server's UTC date) read the exported snapshot file. */
export const LIVE_DAYS = 2;

export type DayCheck =
  { ok: true; ids: string[] } | { ok: false; status: 400 | 404; error: string };

export function checkDay(game: LoadedGame, date: string, now: Date): DayCheck {
  if (!ISO_DATE.test(date))
    return { ok: false, status: 400, error: "bad date" };
  if (date < game.config.launchDate)
    return { ok: false, status: 404, error: "before launch" };
  if (date > addDays(utcDate(now), 1))
    return { ok: false, status: 404, error: "not yet" };
  const ids = game.schedule[date];
  if (!ids?.length) return { ok: false, status: 404, error: "no puzzle" };
  return { ok: true, ids };
}

export function isArchived(date: string, now: Date): boolean {
  return date < addDays(utcDate(now), -LIVE_DAYS);
}

export function dayPrompts(game: LoadedGame, ids: string[]): DayPrompt[] {
  return ids.map((id) => {
    const p = game.prompts.get(id);
    if (!p)
      throw new Error(`${game.config.slug}: scheduled prompt ${id} is missing`);
    const out: DayPrompt = { id: p.id, text: p.text, answers: p.answers };
    if (p.smallSet) out.smallSet = true;
    if (p.strictSpelling) out.strictSpelling = true;
    if (p.loose) out.loose = true;
    if (p.rejects?.length) out.rejects = p.rejects;
    return out;
  });
}

export function buildPuzzle(
  game: LoadedGame,
  date: string,
  ids: string[],
  snapshot: Snapshot,
  now: Date,
): DayPuzzle {
  return {
    game: game.config.slug,
    date,
    puzzleNumber: puzzleNumber(game.config.launchDate, date),
    prompts: dayPrompts(game, ids),
    snapshot,
    generatedAt: now.toISOString(),
  };
}
