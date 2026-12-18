import { digitTokens, normalize } from "./normalize";

/** The parts of a prompt that matching needs. The client and the server both use this. */
export type MatchablePrompt = {
  answers: ReadonlyArray<{
    id: string;
    display: string;
    aliases?: ReadonlyArray<string>;
  }>;
  strictSpelling?: boolean;
  rejects?: ReadonlyArray<string>;
};

export type MatchResult =
  | { kind: "hit"; answerId: string; exact: boolean }
  | { kind: "miss"; reason: MissReason; normalized: string };

export type MissReason = "length" | "empty" | "reject" | "no-match" | "tie";

type Entry = { norm: string; digits: string; answerId: string | null }; // null = a reject

export type MatchIndex = {
  entries: Entry[];
  exact: Map<string, string | null>;
  strictSpelling: boolean;
};

export const MIN_INPUT = 2;
export const MAX_INPUT = 60;
/** Normalized rejected inputs longer than this are not counted (Redis misses hash). */
export const MAX_MISS_KEY = 40;

/** One past the largest allowance: the depth every fuzzy comparison searches to. */
const SEARCH_DEPTH = 3;

/** Edits allowed for a string of this many characters. */
export function allowedEdits(length: number): number {
  if (length <= 4) return 0;
  if (length <= 8) return 1;
  return 2;
}

export function buildIndex(prompt: MatchablePrompt): MatchIndex {
  const entries: Entry[] = [];
  const exact = new Map<string, string | null>();
  const add = (raw: string, answerId: string | null) => {
    const norm = normalize(raw);
    if (!norm) return;
    entries.push({ norm, digits: digitTokens(norm).join(" "), answerId });
    // A reject never overrides an answer string (validation forbids the overlap).
    if (!exact.has(norm) || answerId !== null) exact.set(norm, answerId);
  };
  for (const a of prompt.answers) {
    add(a.display, a.id);
    for (const alias of a.aliases ?? []) add(alias, a.id);
  }
  for (const r of prompt.rejects ?? []) add(r, null);
  return { entries, exact, strictSpelling: prompt.strictSpelling === true };
}

/**
 * Damerau–Levenshtein distance (optimal string alignment), stopping early
 * once every path is longer than `max`. Returns max + 1 for "too far".
 */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length;
  const m = b.length;
  let prev2 = new Array<number>(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let cur = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return Math.min(prev[m], max + 1);
}

/**
 * Match one typed input against a prompt.
 *
 * 1. Inputs under 2 or over 60 characters (trimmed) miss.
 * 2. An exact normalized match gives that answer; an exact reject misses.
 * 3. Otherwise fuzzy match: edits allowed by the shorter string's length
 *    (0 up to 4 chars, 1 up to 8, else 2). Digit tokens must match exactly.
 *    Exactly one answer may be in range, and it must beat the runner-up
 *    (another answer or a reject) by at least 1 edit; else it is a miss.
 */
export function matchAnswer(index: MatchIndex, input: string): MatchResult {
  const trimmed = input.trim();
  const norm = normalize(trimmed);
  if (trimmed.length < MIN_INPUT || trimmed.length > MAX_INPUT) {
    return { kind: "miss", reason: "length", normalized: norm };
  }
  if (!norm) return { kind: "miss", reason: "empty", normalized: norm };

  if (index.exact.has(norm)) {
    const id = index.exact.get(norm);
    return id
      ? { kind: "hit", answerId: id, exact: true }
      : { kind: "miss", reason: "reject", normalized: norm };
  }
  if (index.strictSpelling)
    return { kind: "miss", reason: "no-match", normalized: norm };

  const inputDigits = digitTokens(norm).join(" ");
  // Best distance per candidate (answer id, or "reject:<norm>" for rejects).
  const best = new Map<string, number>();
  for (const e of index.entries) {
    if (e.digits !== inputDigits) continue;
    const limit = allowedEdits(Math.min(norm.length, e.norm.length));
    // Search every candidate to the same depth (one past the largest allowance),
    // so a runner-up's distance is real and never an early-stop cap.
    const d = editDistance(norm, e.norm, SEARCH_DEPTH);
    const key = e.answerId ?? `reject:${e.norm}`;
    const prevBest = best.get(key);
    // Out of its own allowance: keep the distance for the runner-up check, plus 0.5
    // so it can never win, and so an equal distance still counts as a tie.
    const val = d <= limit ? d : d + 0.5;
    if (prevBest === undefined || val < prevBest) best.set(key, val);
  }

  let winner: string | null = null;
  let winnerDist = Infinity;
  let runnerUp = Infinity;
  for (const [key, dist] of best) {
    if (dist < winnerDist) {
      runnerUp = winnerDist;
      winnerDist = dist;
      winner = key;
    } else if (dist < runnerUp) {
      runnerUp = dist;
    }
  }

  if (winner === null || !Number.isInteger(winnerDist)) {
    return { kind: "miss", reason: "no-match", normalized: norm };
  }
  if (winner.startsWith("reject:"))
    return { kind: "miss", reason: "reject", normalized: norm };
  if (runnerUp - winnerDist < 1)
    return { kind: "miss", reason: "tie", normalized: norm };
  return { kind: "hit", answerId: winner, exact: false };
}

/** Convenience: build the index and match once. */
export function matchOnce(prompt: MatchablePrompt, input: string): MatchResult {
  return matchAnswer(buildIndex(prompt), input);
}
