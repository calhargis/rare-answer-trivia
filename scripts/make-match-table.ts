/**
 * Writes tests/fixtures/match-table.json: 200 matching cases drawn from the launch
 * games. Each case's expected result comes from how the case was built (an exact
 * display, an alias, a decorated variant, a 1-letter typo far from every other entry,
 * a changed digit, an answer from the other game), not from running the matcher.
 * Re-run after big content changes: pnpm tsx scripts/make-match-table.ts
 */
import { writeFileSync } from "node:fs";
import { loadAllGames } from "../src/lib/content";
import { editDistance } from "../src/lib/match";
import { digitTokens, normalize } from "../src/lib/normalize";
import type { Prompt } from "../src/lib/schema";

type Case = {
  game: string;
  promptId: string;
  kind: string;
  input: string;
  expect: string | null;
};

const { games } = loadAllGames("games");
const byGame = new Map(
  games.map((g) => [
    g.config.slug,
    [...g.prompts.values()].filter((p) => !p.draft),
  ]),
);
const entries = (p: Prompt) =>
  p.answers.flatMap((a) =>
    [a.display, ...a.aliases].map((s) => ({ id: a.id, norm: normalize(s) })),
  );

/** Deterministic pick: every k-th item. */
function spread<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  const step = items.length / n;
  return Array.from({ length: n }, (_, i) => items[Math.floor(i * step)]);
}

const cases: Case[] = [];
const add = (
  game: string,
  p: Prompt,
  kind: string,
  input: string,
  expect: string | null,
) => cases.push({ game, promptId: p.id, kind, input, expect });

for (const [game, prompts] of byGame) {
  const other = [...byGame.entries()].find(([g]) => g !== game)![1];

  for (const p of spread(prompts, 25))
    add(
      game,
      p,
      "exact",
      p.answers[p.answers.length >> 1].display,
      p.answers[p.answers.length >> 1].id,
    );

  const withAlias = prompts.flatMap((p) =>
    p.answers.filter((a) => a.aliases.length).map((a) => ({ p, a })),
  );
  for (const { p, a } of spread(withAlias, 15))
    add(game, p, "alias", a.aliases[0], a.id);

  for (const p of spread(prompts, 15)) {
    const a = p.answers[0];
    // One leading article is dropped, so only add "THE" when the answer has none.
    const prefix = /^(the|a|an)\s/i.test(a.display) ? "" : "THE ";
    add(game, p, "decorated", `  ${prefix}${a.display.toUpperCase()}!! `, a.id);
  }

  // A 1-letter deletion inside a long, digit-free display that is 3+ edits from every other entry.
  const typos: Case[] = [];
  for (const p of prompts) {
    if (p.strictSpelling) continue;
    const es = entries(p);
    for (const a of p.answers) {
      const n = normalize(a.display);
      if (n.length < 9 || /\d/.test(n)) continue;
      const input =
        a.display.slice(0, Math.floor(a.display.length / 2)) +
        a.display.slice(Math.floor(a.display.length / 2) + 1);
      const ni = normalize(input);
      if (es.some((e) => e.id !== a.id && editDistance(ni, e.norm, 3) <= 2))
        continue;
      if ((p.rejects ?? []).some((r) => editDistance(ni, normalize(r), 3) <= 2))
        continue;
      typos.push({ game, promptId: p.id, kind: "typo", input, expect: a.id });
      break;
    }
  }
  cases.push(...spread(typos, 20));

  // Change one digit: no entry has the new digit tokens, so it must miss.
  const digits: Case[] = [];
  for (const p of prompts) {
    const es = entries(p);
    for (const a of p.answers) {
      const m = /\d/.exec(a.display);
      if (!m) continue;
      const d = m[0] === "9" ? "0" : String(Number(m[0]) + 1);
      const input =
        a.display.slice(0, m.index) + d + a.display.slice(m.index + 1);
      const dt = digitTokens(normalize(input)).join(" ");
      if (es.some((e) => digitTokens(e.norm).join(" ") === dt)) continue;
      digits.push({ game, promptId: p.id, kind: "digit", input, expect: null });
      break;
    }
  }
  cases.push(...spread(digits, 10));

  // An answer from the other game, 3+ edits from every entry here: must miss.
  const foreign: Case[] = [];
  const pool = other
    .flatMap((p) => p.answers.map((a) => a.display))
    .filter((s) => normalize(s).length >= 5);
  let k = 0;
  for (const p of spread(prompts, 40)) {
    const es = entries(p);
    for (let tries = 0; tries < 20; tries++) {
      const input = pool[(k++ * 7919) % pool.length];
      const ni = normalize(input);
      if (es.some((e) => editDistance(ni, e.norm, 3) <= 2)) continue;
      foreign.push({
        game,
        promptId: p.id,
        kind: "foreign",
        input,
        expect: null,
      });
      break;
    }
  }
  cases.push(...spread(foreign, 15));
}

if (cases.length < 200) throw new Error(`only ${cases.length} cases`);
const table = cases.slice(0, 200);
writeFileSync(
  "tests/fixtures/match-table.json",
  JSON.stringify(table, null, 2) + "\n",
);
const kinds: Record<string, number> = {};
for (const c of table)
  kinds[`${c.game}:${c.kind}`] = (kinds[`${c.game}:${c.kind}`] ?? 0) + 1;
console.log(`wrote ${table.length} cases`, kinds);
