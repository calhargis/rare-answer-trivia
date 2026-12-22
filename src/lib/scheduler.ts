/**
 * `pnpm content:schedule <slug> --days N`: fill the next N unscheduled days.
 *
 * - Deterministic: seeded by slug and date.
 * - Never rewrites a date already in the schedule.
 * - Respects reuseCooldownDays against dates before and after.
 * - No two prompts with the same primary tag (tags[0]) on one day.
 * - At least 2 "easy" prompts (see isEasy) per day, when the day has 2+ prompts.
 * - Skips prompts that break the game's openPrompts rule (closed or thin lists).
 * - Spreads big topics: those with most prompts waiting are placed first.
 * - Prefers prompts used least recently, so the pool cycles evenly; fills slots past
 *   the easy quota with harder prompts first.
 */
import type { LoadedGame } from "./content";
import { addDays, daysBetween } from "./dates";
import type { Prompt, Schedule } from "./schema";
import { isEasy, openPromptProblem } from "./validate";

export const MIN_EASY_PER_DAY = 2;

/** FNV-1a 32-bit hash. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function schedulable(p: Prompt): boolean {
  return !p.draft && !p.retired && !p.answers.some((a) => a.verify);
}

export class ScheduleError extends Error {}

export function extendSchedule(
  game: LoadedGame,
  days: number,
): { schedule: Schedule; added: string[] } {
  const { slug, promptsPerDay, reuseCooldownDays, launchDate } = game.config;
  const schedule: Schedule = { ...game.schedule };
  const pool = [...game.prompts.values()].filter(schedulable);
  if (pool.length < promptsPerDay) {
    throw new ScheduleError(
      `${slug}: ${pool.length} schedulable prompts; a day needs ${promptsPerDay}`,
    );
  }

  // All uses of each prompt, to check the cooldown both ways.
  const uses = new Map<string, string[]>();
  for (const [date, ids] of Object.entries(schedule)) {
    for (const id of ids) uses.set(id, [...(uses.get(id) ?? []), date]);
  }

  const fits = (id: string, date: string) =>
    (uses.get(id) ?? []).every(
      (d) => Math.abs(daysBetween(d, date)) >= reuseCooldownDays,
    );

  const lastUseBefore = (id: string, date: string) =>
    (uses.get(id) ?? [])
      .filter((d) => d < date)
      .sort()
      .at(-1) ?? "";

  const added: string[] = [];
  let date = launchDate;
  while (added.length < days) {
    if (schedule[date]) {
      date = addDays(date, 1);
      continue;
    }
    const eligible = pool.filter(
      (p) => fits(p.id, date) && !openPromptProblem(game.config, p, date),
    );
    // Topics with the most prompts waiting go first; a day takes one per topic,
    // so leaving them for later would jam the end of the cycle.
    const waiting = new Map<string, number>();
    for (const p of eligible)
      waiting.set(p.tags[0], (waiting.get(p.tags[0]) ?? 0) + 1);
    const ordered = eligible.sort(
      (a, b) =>
        lastUseBefore(a.id, date).localeCompare(lastUseBefore(b.id, date)) ||
        waiting.get(b.tags[0])! - waiting.get(a.tags[0])! ||
        hash(`${slug}:${date}:${a.id}`) - hash(`${slug}:${date}:${b.id}`),
    );

    const picked: Prompt[] = [];
    const tags = new Set<string>();
    const take = (p: Prompt) => {
      picked.push(p);
      tags.add(p.tags[0]);
    };
    const needEasy = promptsPerDay >= MIN_EASY_PER_DAY ? MIN_EASY_PER_DAY : 0;
    for (const p of ordered) {
      if (picked.filter((x) => isEasy(x)).length >= needEasy) break;
      if (isEasy(p) && !tags.has(p.tags[0])) take(p);
    }
    // Fill the rest with harder prompts first, so easy ones stay free for later days.
    for (const p of [
      ...ordered.filter((x) => !isEasy(x)),
      ...ordered.filter(isEasy),
    ]) {
      if (picked.length >= promptsPerDay) break;
      if (!picked.includes(p) && !tags.has(p.tags[0])) take(p);
    }

    const easy = picked.filter((x) => isEasy(x)).length;
    if (picked.length < promptsPerDay || easy < needEasy) {
      throw new ScheduleError(
        `${slug}: cannot fill ${date} (found ${picked.length}/${promptsPerDay} prompts, ${easy}/${needEasy} easy). ` +
          `Add prompts with new primary tags or easier answers.`,
      );
    }
    schedule[date] = picked.map((p) => p.id);
    for (const p of picked) uses.set(p.id, [...(uses.get(p.id) ?? []), date]);
    added.push(date);
    date = addDays(date, 1);
  }

  const sorted: Schedule = {};
  for (const d of Object.keys(schedule).sort()) sorted[d] = schedule[d];
  return { schedule: sorted, added };
}
