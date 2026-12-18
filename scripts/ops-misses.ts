/**
 * pnpm ops:misses <slug> [--days 7] [--limit 50] [--json]
 * Top rejected inputs with counts, grouped by prompt. Reads Redis (read-only token when set).
 */
import { loadGame } from "../src/lib/content";
import { lastDays, rankMisses } from "../src/lib/ops";
import { fail, parseCli, print } from "./lib/cli";
import { missesFor, readStore } from "./lib/ops-data";

const cli = parseCli(undefined, ["days", "limit"]);
const slug = cli.positional[0] ?? fail("usage: ops:misses <slug> [--days 7]");
const days = Number(cli.flags.get("days") ?? 7);
const limit = Number(cli.flags.get("limit") ?? 50);
const { game } = loadGame(cli.root, slug);
if (!game) fail(`no game "${slug}"`);

Promise.resolve()
  .then(() => missesFor(readStore(), game, lastDays(cli.today, days)))
  .then((byDate) => {
    const rows = rankMisses(game, byDate, limit);
    print(cli, { game: slug, days, rows }, () => {
      if (!rows.length)
        return `${slug}: no rejected inputs in the last ${days} days`;
      const groups = new Map<string, typeof rows>();
      for (const r of rows)
        groups.set(r.promptId, [...(groups.get(r.promptId) ?? []), r]);
      return [...groups.entries()]
        .map(([id, rs]) =>
          [
            `${id}: ${rs[0].promptText}`,
            ...rs.map((r) => `  ${String(r.count).padStart(5)}  ${r.input}`),
          ].join("\n"),
        )
        .join("\n");
    });
  })
  .catch((e: Error) => fail(`ops:misses failed: ${e.message}`));
