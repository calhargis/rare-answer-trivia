/**
 * Content checks (`pnpm content:validate`). CI fails on any error.
 * See the plan, "Game config and content schema".
 */
import type { LoadedGame } from "./content";
import { addDays, dateRange, daysBetween } from "./dates";
import { normalize } from "./normalize";
import type { GameConfig, Prompt } from "./schema";

export const MIN_ANSWERS = 30;
export const RUNWAY_DAYS = 14;
export const BANNED_WORDS = ["lyric", "lyrics", "verse"] as const;

export type Finding = { game: string; where: string; message: string };
export type ValidationReport = { errors: Finding[]; warnings: Finding[] };

/** Mean author pop of a prompt's answers; under 2.5 counts as an "easy" prompt. */
export function meanPop(p: Prompt): number {
  return p.answers.reduce((s, a) => s + a.pop, 0) / p.answers.length;
}

export const EASY_MEAN_POP = 2.5;
export const EASY_COMMON_ANSWERS = 15;

/** Easy = a low mean pop, or plenty of common (pop 1-2) answers in a long list. */
export function isEasy(p: Prompt): boolean {
  return (
    meanPop(p) < EASY_MEAN_POP ||
    p.answers.filter((a) => a.pop <= 2).length >= EASY_COMMON_ANSWERS
  );
}

/** Why a prompt may not be scheduled on a date under the game's openPrompts rule, or null. */
export function openPromptProblem(
  config: Pick<GameConfig, "openPrompts">,
  p: Prompt,
  date: string,
): string | null {
  const rule = config.openPrompts;
  if (!rule || date < rule.from) return null;
  if (p.smallSet) return "is a closed list (smallSet)";
  if (p.answers.length < rule.minAnswers)
    return `has ${p.answers.length} answers; scheduled prompts need ${rule.minAnswers}`;
  return null;
}

export function validatePrompt(game: string, p: Prompt): ValidationReport {
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  const where = `prompts/${p.id}.json`;

  if (!p.smallSet && p.answers.length < MIN_ANSWERS) {
    errors.push({
      game,
      where,
      message: `has ${p.answers.length} answers; needs ${MIN_ANSWERS} or set "smallSet": true`,
    });
  }

  const ids = new Set<string>();
  const seen = new Map<string, string>();
  for (const a of p.answers) {
    if (ids.has(a.id))
      errors.push({ game, where, message: `duplicate answer id ${a.id}` });
    ids.add(a.id);
    for (const s of [a.display, ...a.aliases]) {
      const n = normalize(s);
      if (!n) {
        errors.push({
          game,
          where,
          message: `answer ${a.id}: "${s}" normalizes to nothing`,
        });
        continue;
      }
      const owner = seen.get(n);
      if (owner !== undefined && owner !== a.id) {
        errors.push({
          game,
          where,
          message: `"${s}" (${a.id}) normalizes the same as an entry of ${owner}`,
        });
      } else if (owner === a.id && s !== a.display) {
        warnings.push({
          game,
          where,
          message: `answer ${a.id}: alias "${s}" repeats another entry`,
        });
      }
      seen.set(n, a.id);
    }
    if (a.verify)
      warnings.push({
        game,
        where,
        message: `answer ${a.id} is marked verify`,
      });
  }

  if (p.loose && p.strictSpelling)
    errors.push({
      game,
      where,
      message: "loose and strictSpelling can't both be set",
    });

  for (const r of p.rejects ?? []) {
    const owner = seen.get(normalize(r));
    if (owner)
      errors.push({
        game,
        where,
        message: `reject "${r}" is also an entry of answer ${owner}`,
      });
  }

  const words: string[] = p.text.toLowerCase().match(/[a-z]+/g) ?? [];
  for (const w of BANNED_WORDS) {
    if (words.includes(w))
      errors.push({
        game,
        where,
        message: `prompt text uses the banned word "${w}"`,
      });
  }
  return { errors, warnings };
}

export function validateGame(
  game: LoadedGame,
  today: string,
): ValidationReport {
  const slug = game.config.slug;
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  for (const p of game.prompts.values()) {
    const r = validatePrompt(slug, p);
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }

  const { promptsPerDay, reuseCooldownDays, launchDate } = game.config;
  const lastUse = new Map<string, string>();
  const dates = Object.keys(game.schedule).sort();
  for (const date of dates) {
    const ids = game.schedule[date];
    const where = `schedule.json ${date}`;
    if (date < launchDate)
      errors.push({
        game: slug,
        where,
        message: `is before launchDate ${launchDate}`,
      });
    if (ids.length !== promptsPerDay) {
      errors.push({
        game: slug,
        where,
        message: `has ${ids.length} prompts; needs ${promptsPerDay}`,
      });
    }
    if (new Set(ids).size !== ids.length)
      errors.push({ game: slug, where, message: "repeats a prompt" });
    for (const id of ids) {
      const p = game.prompts.get(id);
      if (!p) {
        errors.push({ game: slug, where, message: `unknown prompt ${id}` });
        continue;
      }
      const problem = openPromptProblem(game.config, p, date);
      if (problem)
        errors.push({ game: slug, where, message: `${id} ${problem}` });
      if (p.draft)
        errors.push({ game: slug, where, message: `${id} is a draft` });
      if (p.answers.some((a) => a.verify)) {
        errors.push({
          game: slug,
          where,
          message: `${id} has answers marked verify`,
        });
      }
      const prev = lastUse.get(id);
      if (prev !== undefined && daysBetween(prev, date) < reuseCooldownDays) {
        errors.push({
          game: slug,
          where,
          message: `${id} was used ${daysBetween(prev, date)} days earlier (cooldown ${reuseCooldownDays})`,
        });
      }
      lastUse.set(id, date);
    }
  }

  const end = addDays(today, RUNWAY_DAYS);
  if (launchDate <= end) {
    const missing = dateRange(launchDate, end).filter((d) => !game.schedule[d]);
    if (missing.length) {
      const shown =
        missing.length > 5
          ? `${missing.slice(0, 5).join(", ")} … (${missing.length} days)`
          : missing.join(", ");
      errors.push({
        game: slug,
        where: "schedule.json",
        message: `runway: no prompts for ${shown}`,
      });
    }
  }
  return { errors, warnings };
}

/** Days scheduled ahead, counting today: consecutive scheduled days starting at `today`. */
export function runwayDays(game: LoadedGame, today: string): number {
  const start = game.config.launchDate > today ? game.config.launchDate : today;
  let n = 0;
  for (let d = start; game.schedule[d]; d = addDays(d, 1)) n++;
  return n + (start > today ? daysBetween(today, start) : 0);
}
