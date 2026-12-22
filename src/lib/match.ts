import { editDistance } from "./match-distance";
import { digitTokens, normalize } from "./normalize";
import {
  compact,
  contentStems,
  coreOverlap,
  digitRuns,
  stems,
  words,
} from "./words";

export { editDistance };

/** The parts of a prompt that matching needs. The client and the server both use this. */
export type MatchablePrompt = {
  answers: ReadonlyArray<{
    id: string;
    display: string;
    aliases?: ReadonlyArray<string>;
  }>;
  strictSpelling?: boolean;
  /** Things and ideas, not names: also match on core words. */
  loose?: boolean;
  rejects?: ReadonlyArray<string>;
};

export type MatchResult =
  | { kind: "hit"; answerId: string; exact: boolean }
  | { kind: "miss"; reason: MissReason; normalized: string };

export type MissReason = "length" | "empty" | "reject" | "no-match" | "tie";

type Entry = {
  norm: string;
  digits: string;
  runs: string;
  core: string[];
  answerId: string | null; // null = a reject
};

export type MatchIndex = {
  entries: Entry[];
  exact: Map<string, string | null>;
  /** Joined words and plural-free words → answer; undefined when two answers share a form. */
  forms: Map<string, string | null | undefined>;
  strictSpelling: boolean;
  loose: boolean;
};

export const MIN_INPUT = 2;
export const MAX_INPUT = 60;
/** Normalized rejected inputs longer than this are not counted (Redis misses hash). */
export const MAX_MISS_KEY = 40;

/** One past the largest allowance: the depth every fuzzy comparison searches to. */
const SEARCH_DEPTH = 3;

/** Edits allowed between two strings: one letter may be missing from a 5-letter word ("japn"). */
export function editsBetween(a: string, b: string): number {
  const [short, long] = [a.length, b.length].sort((x, y) => x - y);
  return short === 4 && long === 5 ? 1 : allowedEdits(short);
}

/** Edits allowed for a string of this many characters. */
export function allowedEdits(length: number): number {
  if (length <= 4) return 0;
  if (length <= 8) return 1;
  return 2;
}

/** Spelling-neutral forms of an input: joined words, and joined singular words. */
function formsOf(ws: string[], plurals: boolean): string[] {
  const runs = digitRuns(ws);
  const out = [`${compact(ws)}|${runs}`];
  if (plurals) out.push(`${compact(stems(ws))}|${runs}`);
  return out;
}

export function buildIndex(prompt: MatchablePrompt): MatchIndex {
  const entries: Entry[] = [];
  const exact = new Map<string, string | null>();
  const forms = new Map<string, string | null | undefined>();
  const strictSpelling = prompt.strictSpelling === true;
  const add = (raw: string, answerId: string | null) => {
    const norm = normalize(raw);
    if (!norm) return;
    const ws = words(raw);
    entries.push({
      norm,
      digits: digitTokens(norm).join(" "),
      runs: digitRuns(ws),
      core: contentStems(ws),
      answerId,
    });
    // A reject never overrides an answer string (validation forbids the overlap).
    if (!exact.has(norm) || answerId !== null) exact.set(norm, answerId);
    for (const f of formsOf(ws, !strictSpelling)) {
      forms.set(
        f,
        forms.has(f) && forms.get(f) !== answerId ? undefined : answerId,
      );
    }
  };
  for (const a of prompt.answers) {
    add(a.display, a.id);
    for (const alias of a.aliases ?? []) add(alias, a.id);
  }
  for (const r of prompt.rejects ?? []) add(r, null);
  return {
    entries,
    exact,
    forms,
    strictSpelling,
    loose: prompt.loose === true,
  };
}

/** The one answer that shares the most core words with the input, if it is alone at the top. */
function matchCore(
  index: MatchIndex,
  input: string,
): string | "reject" | "tie" | null {
  const ws = words(input);
  const core = contentStems(ws);
  const runs = digitRuns(ws);
  const best = new Map<string, number>();
  for (const e of index.entries) {
    if (e.runs !== runs) continue;
    const score = coreOverlap(core, e.core);
    if (!score) continue;
    const key = e.answerId ?? "reject";
    if (score > (best.get(key) ?? 0)) best.set(key, score);
  }
  const ranked = [...best].sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  if (ranked[1] && ranked[1][1] === ranked[0][1]) return "tie";
  return ranked[0][0];
}

/**
 * Match one typed input against a prompt.
 *
 * 1. Inputs over 60 characters (trimmed) miss, and so do inputs under 2 unless
 *    they are exactly a listed answer.
 * 2. An exact normalized match gives that answer; an exact reject misses.
 * 3. Otherwise fuzzy match: edits allowed by the shorter string's length
 *    (0 up to 4 chars, 1 up to 8, else 2; and 1 between 4 and 5 characters).
 *    Digit tokens must match exactly.
 *    Exactly one answer may be in range, and it must beat the runner-up
 *    (another answer or a reject) by at least 1 edit; else it is a miss.
 *
 * Between 2 and 3, joined words and plurals count as exact ("a pillar" =
 * "A-pillar", "seat" = "seats"). After 3, a `loose` prompt also matches on core
 * words when one answer clearly fits best ("pop up headlight cover" →
 * "Pop-up headlights").
 */
export function matchAnswer(index: MatchIndex, input: string): MatchResult {
  const trimmed = input.trim();
  const norm = normalize(trimmed);
  // One character counts only when it is exactly a listed answer ("X", "7").
  const single = trimmed.length < MIN_INPUT ? index.exact.get(norm) : undefined;
  if (single) return { kind: "hit", answerId: single, exact: true };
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
  for (const f of formsOf(words(trimmed), !index.strictSpelling)) {
    const id = index.forms.get(f);
    if (id) return { kind: "hit", answerId: id, exact: true };
    if (id === null)
      return { kind: "miss", reason: "reject", normalized: norm };
  }
  if (index.strictSpelling)
    return { kind: "miss", reason: "no-match", normalized: norm };

  const inputDigits = digitTokens(norm).join(" ");
  // Best distance per candidate (answer id, or "reject:<norm>" for rejects).
  const best = new Map<string, number>();
  for (const e of index.entries) {
    if (e.digits !== inputDigits) continue;
    const limit = editsBetween(norm, e.norm);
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
    const core = index.loose ? matchCore(index, trimmed) : null;
    if (core === null)
      return { kind: "miss", reason: "no-match", normalized: norm };
    if (core === "tie" || core === "reject")
      return { kind: "miss", reason: core, normalized: norm };
    return { kind: "hit", answerId: core, exact: false };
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
