/**
 * pnpm content:runway [--today YYYY-MM-DD] [--root dir] [--json]
 * Days scheduled ahead (counting today) for each game.
 */
import { loadAllGames } from "../src/lib/content";
import { RUNWAY_DAYS, runwayDays } from "../src/lib/validate";
import { parseCli, print } from "./lib/cli";

const cli = parseCli();
const { games } = loadAllGames(cli.root);
const rows = games.map((g) => {
  const days = runwayDays(g, cli.today);
  return { game: g.config.slug, days, low: days < RUNWAY_DAYS };
});
print(cli, { today: cli.today, minimum: RUNWAY_DAYS, games: rows }, () =>
  rows.length
    ? rows
        .map(
          (r) =>
            `${r.game.padEnd(20)} ${String(r.days).padStart(4)} days${r.low ? "  LOW" : ""}`,
        )
        .join("\n")
    : "no games",
);
