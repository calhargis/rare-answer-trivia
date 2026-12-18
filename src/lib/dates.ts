/** Calendar-date helpers. Dates are "YYYY-MM-DD" strings; math is done in UTC. */

const DAY_MS = 86_400_000;

function toUtcMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

export function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The player's local calendar date (like Wordle). */
export function localDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function utcDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/** Puzzle #1 is the launch date. */
export function puzzleNumber(launchDate: string, date: string): number {
  return daysBetween(launchDate, date) + 1;
}

/** The server accepts a player's local date only within ±1 day of its own UTC date. */
export function withinServerWindow(
  date: string,
  now: Date = new Date(),
): boolean {
  return Math.abs(daysBetween(utcDate(now), date)) <= 1;
}

/** Every date from `from` to `to`, inclusive. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
