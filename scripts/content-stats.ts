/**
 * pnpm content:stats <slug> [--root games] [--json]
 * Prompt count, answers per prompt, pop mix, easy share, primary tags,
 * verify/draft counts and prompts never scheduled.
 */
import { loadGame } from "../src/lib/content";
import { isEasy, MIN_ANSWERS, openPromptProblem } from "../src/lib/validate";
import { fail, parseCli, print } from "./lib/cli";

const cli = parseCli();
const slug = cli.positional[0] ?? fail("usage: content:stats <slug>");
const { game, errors } = loadGame(cli.root, slug);
if (!game)
  fail(
    `cannot load ${slug}: ${errors.map((e) => `${e.file}: ${e.message}`).join("; ")}`,
  );

const prompts = [...game.prompts.values()];
const live = prompts.filter((p) => !p.draft);
const counts = live.map((p) => p.answers.length).sort((a, b) => a - b);
const pop: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
for (const p of live) for (const a of p.answers) pop[a.pop]++;
const easy = live.filter(isEasy);
const tags: Record<string, number> = {};
for (const p of live) tags[p.tags[0]] = (tags[p.tags[0]] ?? 0) + 1;
const scheduled = new Set(Object.values(game.schedule).flat());
const data = {
  game: slug,
  prompts: prompts.length,
  live: live.length,
  drafts: prompts.length - live.length,
  smallSet: live.filter((p) => p.smallSet).length,
  withVerify: live
    .filter((p) => p.answers.some((a) => a.verify))
    .map((p) => p.id),
  short: live
    .filter((p) => !p.smallSet && p.answers.length < MIN_ANSWERS)
    .map((p) => p.id),
  answers: {
    total: counts.reduce((s, n) => s + n, 0),
    min: counts[0] ?? 0,
    median: counts[Math.floor(counts.length / 2)] ?? 0,
    max: counts.at(-1) ?? 0,
  },
  pop,
  easy: {
    count: easy.length,
    share: live.length ? Math.round((easy.length / live.length) * 100) : 0,
  },
  schedulable: live.filter(
    (p) => !p.retired && !openPromptProblem(game.config, p, "9999-12-31"),
  ).length,
  needed: game.config.promptsPerDay * game.config.reuseCooldownDays,
  primaryTags: Object.fromEntries(
    Object.entries(tags).sort((a, b) => b[1] - a[1]),
  ),
  neverScheduled: live.filter((p) => !scheduled.has(p.id)).length,
};
print(cli, data, () =>
  [
    `${slug}: ${data.live} live prompts (${data.drafts} drafts, ${data.smallSet} smallSet), ${data.schedulable} schedulable; ready needs ${data.needed}`,
    `answers: ${data.answers.total} total, per prompt min ${data.answers.min} / median ${data.answers.median} / max ${data.answers.max}`,
    `pop 1-5: ${Object.values(pop).join(" / ")}`,
    `easy: ${data.easy.count} (${data.easy.share}%)`,
    `primary tags: ${Object.entries(data.primaryTags)
      .map(([t, n]) => `${t} ${n}`)
      .join(", ")}`,
    `verify: ${data.withVerify.length ? data.withVerify.join(", ") : "none"}; under ${MIN_ANSWERS} answers: ${data.short.length ? data.short.join(", ") : "none"}`,
    `never scheduled: ${data.neverScheduled}`,
  ].join("\n"),
);
