/**
 * pnpm ops:usage [--json]
 * Vercel usage (billing API via the CLI) and an Upstash command estimate for
 * this month. Flags anything at 60% or more of a limit; exit 1 when flagged.
 */
import { loadAllGames } from "../src/lib/content";
import { fail, parseCli, print } from "./lib/cli";
import { readStore, usage } from "./lib/ops-data";

const cli = parseCli();
Promise.resolve()
  .then(() => usage(readStore(), loadAllGames(cli.root).games, cli.today))
  .then((u) => {
    print(cli, u, () =>
      [
        ...(Array.isArray(u.vercel)
          ? u.vercel.map(
              (a) =>
                `Vercel ${a.name.padEnd(22)} ${a.percentUsed.toFixed(2).padStart(6)}%  (${a.used} of ${a.limit} ${a.unit})`,
            )
          : [`Vercel usage unavailable: ${u.vercel.error}`]),
        `Upstash commands (estimate)  ${u.upstash.percentUsed.toFixed(2).padStart(6)}%  (${u.upstash.estimatedCommands} of ${u.upstash.limit})`,
        u.warnings.length
          ? `WARN ${u.warnings.join("; ")}`
          : "OK: nothing at 60% or more",
      ].join("\n"),
    );
    process.exit(u.warnings.length ? 1 : 0);
  })
  .catch((e: Error) => fail(`ops:usage failed: ${e.message}`));
