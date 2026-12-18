/**
 * pnpm ops:export [--root games] [--json]
 * Exports the day from 2 days ago for every game (see src/lib/exporter.ts).
 * Needs KV_REST_API_URL and KV_REST_API_TOKEN, or REDIS_MOCK=1.
 */
import { loadAllGames } from "../src/lib/content";
import { exportGames } from "../src/lib/exporter";
import { getStore } from "../src/lib/redis";
import { parseCli, print } from "./lib/cli";

const cli = parseCli();
const { games } = loadAllGames(cli.root);
exportGames(games, getStore(), new Date(`${cli.today}T12:00:00Z`))
  .then((results) =>
    print(cli, { results }, () =>
      results.length
        ? results
            .map(
              (r) =>
                `${r.status.padEnd(13)} ${r.game} ${r.date}${r.plays !== undefined ? ` (${r.plays} plays)` : ""}`,
            )
            .join("\n")
        : "no games",
    ),
  )
  .catch((e: Error) => {
    console.error(`export failed: ${e.message}`);
    process.exit(1);
  });
