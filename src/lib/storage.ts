/**
 * Browser storage per game (keys prefixed with the slug): player id,
 * per-day history, streak, and whether How to Play was seen.
 */
import { addDays } from "./dates";
import type { PromptOutcome } from "./gameMachine";

export type KV = Pick<Storage, "getItem" | "setItem">;
export type DayRecord = { outcomes: PromptOutcome[]; score: number };
export type Streak = { count: number; last: string };

const k = (slug: string, name: string) => `${slug}:${name}`;

function readJson<T>(s: KV, key: string, fallback: T): T {
  try {
    const v = s.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

function newId(): string {
  return crypto.randomUUID();
}

export function playerId(
  s: KV,
  slug: string,
  makeId: () => string = newId,
): string {
  const key = k(slug, "playerId");
  const have = s.getItem(key);
  if (have && /^[0-9a-f-]{36}$/i.test(have)) return have;
  const id = makeId();
  s.setItem(key, id);
  return id;
}

export function history(s: KV, slug: string): Record<string, DayRecord> {
  return readJson(s, k(slug, "history"), {} as Record<string, DayRecord>);
}

export function dayRecord(
  s: KV,
  slug: string,
  date: string,
): DayRecord | undefined {
  return history(s, slug)[date];
}

export function nextStreak(prev: Streak | undefined, date: string): Streak {
  if (!prev) return { count: 1, last: date };
  if (prev.last === date) return prev;
  if (addDays(prev.last, 1) === date)
    return { count: prev.count + 1, last: date };
  return { count: 1, last: date };
}

export function streak(s: KV, slug: string): Streak | undefined {
  return readJson<Streak | undefined>(s, k(slug, "streak"), undefined);
}

/** Saves a finished day (archive plays pass countStreak=false). Returns the streak. */
export function saveDay(
  s: KV,
  slug: string,
  date: string,
  rec: DayRecord,
  countStreak = true,
): Streak | undefined {
  const h = history(s, slug);
  h[date] = rec;
  s.setItem(k(slug, "history"), JSON.stringify(h));
  if (!countStreak) return streak(s, slug);
  const st = nextStreak(streak(s, slug), date);
  s.setItem(k(slug, "streak"), JSON.stringify(st));
  return st;
}

/** The streak as of `today`: 0 once a day was missed. */
export function currentStreak(s: KV, slug: string, today: string): number {
  const st = streak(s, slug);
  if (!st) return 0;
  return st.last === today || addDays(st.last, 1) === today ? st.count : 0;
}

export function seenHowTo(s: KV, slug: string): boolean {
  return s.getItem(k(slug, "seenHowTo")) === "1";
}

export function markHowToSeen(s: KV, slug: string) {
  s.setItem(k(slug, "seenHowTo"), "1");
}
