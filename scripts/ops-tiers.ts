/**
 * pnpm ops:tiers <slug> [--days 7] [--json]
 * The tier mix of answers actually given vs. the target 35/25/20/12/8.
 */
import { loadGame } from "../src/lib/content";
import { lastDays, TARGET_TIER_MIX, tierMix } from "../src/lib/ops";
import { fail, parseCli, print } from "./lib/cli";
import { readStore, snapshotsFor } from "./lib/ops-data";

const cli = parseCli(undefined, ["days"]);
const slug = cli.positional[0] ?? fail("usage: ops:tiers <slug> [--days 7]");
const days = Number(cli.flags.get("days") ?? 7);
const { game } = loadGame(cli.root, slug);
if (!game) fail(`no game "${slug}"`);

Promise.resolve()
  .then(() => snapshotsFor(readStore(), game, lastDays(cli.today, days)))
  .then((snaps) => {
    const { mix, answers } = tierMix(game, snaps);
    const tiers = game.config.tiers.map((t, i) => ({
      tier: t.name,
      maxShare: t.maxShare,
      actual: mix[i],
      target: TARGET_TIER_MIX[i] ?? null,
    }));
    print(cli, { game: slug, days, answers, tiers }, () =>
      [
        `${slug}: ${answers} answers over ${days} days`,
        ...tiers.map(
          (t) =>
            `  ${t.tier.padEnd(12)} maxShare ${String(t.maxShare).padEnd(6)} actual ${(t.actual * 100).toFixed(1).padStart(5)}%  target ${t.target === null ? "-" : `${t.target * 100}%`}`,
        ),
        answers
          ? "Lower a tier's maxShare to make it rarer; raise it to make it more common."
          : "No plays yet.",
      ].join("\n"),
    );
  })
  .catch((e: Error) => fail(`ops:tiers failed: ${e.message}`));
