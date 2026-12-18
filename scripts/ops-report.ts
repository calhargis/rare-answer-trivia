/**
 * pnpm ops:report [--json]
 * Runway per game, top 50 rejected inputs per game, tier mix and usage, as one
 * markdown report (or JSON). Used by .github/workflows/weekly-report.yml.
 */
import { loadAllGames } from "../src/lib/content";
import { lastDays, rankMisses, reportMarkdown, tierMix } from "../src/lib/ops";
import { RUNWAY_DAYS, runwayDays } from "../src/lib/validate";
import { fail, parseCli, print } from "./lib/cli";
import { missesFor, readStore, snapshotsFor, usage } from "./lib/ops-data";

const cli = parseCli();

async function main() {
  const store = readStore();
  const { games } = loadAllGames(cli.root);
  const week = lastDays(cli.today, 7);
  const runway = games.map((g) => {
    const days = runwayDays(g, cli.today);
    return { game: g.config.slug, days, low: days < RUNWAY_DAYS };
  });
  const misses = [];
  const tiers = [];
  for (const g of games) {
    misses.push({
      game: g.config.slug,
      rows: rankMisses(g, await missesFor(store, g, week), 50),
    });
    tiers.push({
      game: g.config.slug,
      names: g.config.tiers.map((t) => t.name),
      ...tierMix(g, await snapshotsFor(store, g, week)),
    });
  }
  const data = {
    date: cli.today,
    runway,
    misses,
    tiers,
    usage: await usage(store, games, cli.today),
  };
  print(cli, data, () => reportMarkdown(data));
}

main().catch((e: Error) => fail(`ops:report failed: ${e.message}`));
