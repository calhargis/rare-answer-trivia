/** Word-level helpers for matching: joined words, plurals and core words. */
import { editDistance } from "./match-distance";

const STOP = new Set(
  "a an the of for to in on at and or with my your his her their its some any kind type piece pieces thing things stuff part parts plastic metal rubber".split(
    " ",
  ),
);

/** Lowercase words, splitting on anything that is not a letter or digit ("A-pillar" → a, pillar). */
export function words(input: string): string[] {
  return (
    input
      .normalize("NFKD")
      .replace(/\p{M}+/gu, "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/&/g, " and ")
      .replace(/\+/g, " plus ")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** Words joined with nothing between: "a pillar", "A-pillar" and "apillar" are all "apillar". */
export function compact(ws: string[]): string {
  return ws.join("");
}

/** Runs of digits in order. Joining words must not turn "11 8" into "1 18". */
export function digitRuns(ws: string[]): string {
  return ws.flatMap((w) => w.match(/\p{N}+/gu) ?? []).join(",");
}

/** A simple English singular: seats → seat, batteries → battery, boxes → box. */
export function singular(w: string): string {
  if (/\p{N}/u.test(w) || w.length < 4) return w;
  if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/(sh|ch|x|ss|zz)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

export function stems(ws: string[]): string[] {
  return ws.map(singular);
}

/** The words that carry meaning. If only stop words are left, keep them all. */
export function contentStems(ws: string[]): string[] {
  const content = ws.filter((w) => !STOP.has(w));
  return stems(content.length ? content : ws);
}

/** Same word, allowing one typo in words of 6 letters or more. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 6 || /\p{N}/u.test(a + b)) return false;
  return editDistance(a, b, 1) <= 1;
}

const size = (ws: string[]) => ws.reduce((n, w) => n + w.length, 0);

/** The smallest share of the longer side's letters the shorter side must cover. */
export const MIN_COVER = 0.5;

/**
 * How well two answers share their core words, 0 to 1. One side must contain
 * every core word of the other, and the shared words must be at least half of
 * the longer side: "pop up headlight cover" / "pop-up headlights" passes,
 * "radio cover panel" / "radio" does not.
 */
export function coreOverlap(input: string[], answer: string[]): number {
  if (!input.length || !answer.length) return 0;
  const [short, long] =
    size(input) <= size(answer) ? [input, answer] : [answer, input];
  if (!short.every((w) => long.some((l) => sameWord(w, l)))) return 0;
  const cover = size(short) / size(long);
  return cover >= MIN_COVER ? Math.min(1, cover) : 0;
}
