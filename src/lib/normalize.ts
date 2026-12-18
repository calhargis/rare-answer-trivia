/**
 * Normalize a typed answer or an answer-list string so that spelling noise
 * (case, accents, punctuation, leading articles) does not matter.
 *
 * Steps, in order (see the plan, "Answer matching"):
 * 1. Unicode NFKD, then strip diacritics.
 * 2. Lowercase. `&` → `and`, `+` → `plus`.
 * 3. Drop every character that is not a letter, digit or space. Collapse whitespace, trim.
 * 4. Drop a leading `the `, `a ` or `an `.
 */
export function normalize(input: string): string {
  let s = input.normalize("NFKD").replace(/\p{M}+/gu, "");
  s = s.toLowerCase().replace(/&/g, " and ").replace(/\+/g, " plus ");
  s = s
    .replace(/[^\p{L}\p{N}\s]+/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  s = s.replace(/^(the|a|an) (?=\S)/, "");
  return s;
}

/** Tokens of a normalized string that contain a digit, sorted, for the digit rule. */
export function digitTokens(normalized: string): string[] {
  return normalized
    .split(" ")
    .filter((t) => /\p{N}/u.test(t))
    .sort();
}
