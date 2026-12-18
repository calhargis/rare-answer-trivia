/** Turn a POSTed finished game into the counts to record. The server re-matches every input. */
import type { LoadedGame } from "./content";
import { checkDay, dayPrompts } from "./day";
import { withinServerWindow } from "./dates";
import { buildIndex, matchAnswer, MAX_MISS_KEY, MIN_INPUT } from "./match";
import type { PlayRecord } from "./redis";
import { submitSchema } from "./schema";

export const MAX_BODY_BYTES = 4096;

export type Plan =
  { ok: true; play: PlayRecord } | { ok: false; error: string };

export function planPlay(game: LoadedGame, raw: unknown, now: Date): Plan {
  const parsed = submitSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "bad body" };
  const { date, playerId, answers } = parsed.data;
  if (!withinServerWindow(date, now))
    return { ok: false, error: "date out of range" };
  const day = checkDay(game, date, now);
  if (!day.ok) return { ok: false, error: day.error };

  const prompts = dayPrompts(game, day.ids);
  const hits: string[] = [];
  const misses: string[] = [];
  const seen = new Set<number>();
  for (const { i, input } of answers) {
    if (i >= prompts.length || seen.has(i)) continue;
    seen.add(i);
    const r = matchAnswer(buildIndex(prompts[i]), input);
    if (r.kind === "hit") hits.push(`${i}:${r.answerId}`);
    else if (
      r.normalized.length >= MIN_INPUT &&
      r.normalized.length <= MAX_MISS_KEY
    )
      misses.push(`${i}:${r.normalized}`);
  }
  return {
    ok: true,
    play: { game: game.config.slug, date, playerId, hits, misses },
  };
}
