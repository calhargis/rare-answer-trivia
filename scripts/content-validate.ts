/**
 * pnpm content:validate [slug] [--today YYYY-MM-DD] [--root dir] [--json]
 * Runs every content check. Exit 1 on any error; warnings do not fail.
 */
import { loadAllGames } from "../src/lib/content";
import { validateGame, type Finding } from "../src/lib/validate";
import { fail, parseCli, print } from "./lib/cli";

const cli = parseCli();
const only = cli.positional[0];
const { games, errors: loadErrors } = loadAllGames(cli.root);
if (
  only &&
  !games.some((g) => g.config.slug === only) &&
  !loadErrors.some((e) => e.game === only)
) {
  fail(`no game "${only}" in ${cli.root}`);
}

const errors: Finding[] = loadErrors
  .filter((e) => !only || e.game === only)
  .map((e) => ({ game: e.game, where: e.file, message: e.message }));
const warnings: Finding[] = [];
const checked: string[] = [];
for (const g of games) {
  if (only && g.config.slug !== only) continue;
  checked.push(g.config.slug);
  const r = validateGame(g, cli.today);
  errors.push(...r.errors);
  warnings.push(...r.warnings);
}

const line = (f: Finding) => `  ${f.game} ${f.where}: ${f.message}`;
print(
  cli,
  {
    ok: errors.length === 0,
    today: cli.today,
    games: checked,
    errors,
    warnings,
  },
  () =>
    [
      `content:validate (${cli.today}) — ${checked.length} game(s): ${checked.join(", ") || "none"}`,
      ...(errors.length
        ? [`${errors.length} error(s):`, ...errors.map(line)]
        : []),
      ...(warnings.length
        ? [`${warnings.length} warning(s):`, ...warnings.map(line)]
        : []),
      errors.length ? "FAILED" : "OK",
    ].join("\n"),
);
process.exit(errors.length ? 1 : 0);
