/**
 * pnpm domains:sync [--no-add] [--json]
 * Regenerates the host rewrites in vercel.json from each game's "domains", then
 * adds each domain to the Vercel project (`vercel domains add`). The owner still
 * points each domain's DNS at Vercel.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { loadAllGames } from "../src/lib/content";
import { hostRewrites } from "../src/lib/domains";
import { parseCli, print } from "./lib/cli";

const cli = parseCli();
const { games } = loadAllGames(cli.root);
const rewrites = hostRewrites(
  games.map((g) => ({ slug: g.config.slug, domains: g.config.domains })),
);
const file = "vercel.json";
const current = JSON.parse(readFileSync(file, "utf8"));
const next = { ...current, rewrites };
const changed = JSON.stringify(current) !== JSON.stringify(next);
if (changed) writeFileSync(file, JSON.stringify(next, null, 2) + "\n");

const domains = games.flatMap((g) => g.config.domains);
const added: { domain: string; ok: boolean; message?: string }[] = [];
if (!cli.flags.has("no-add")) {
  for (const d of domains) {
    try {
      const args = [
        "domains",
        "add",
        d,
        "rare-answer-trivia",
        "--scope",
        "artesia-labs",
      ];
      if (process.env.VERCEL_TOKEN)
        args.push("--token", process.env.VERCEL_TOKEN);
      execFileSync("vercel", args, { stdio: ["ignore", "pipe", "pipe"] });
      added.push({ domain: d, ok: true });
    } catch (e) {
      added.push({
        domain: d,
        ok: false,
        // stderr only: the error's own message repeats the command line, token included.
        message: String(
          (e as { stderr?: Buffer }).stderr ?? "vercel domains add failed",
        ).split("\n")[0],
      });
    }
  }
}
print(cli, { changed, rewrites: rewrites.length, domains, added }, () =>
  [
    `vercel.json: ${changed ? "updated" : "unchanged"} (${rewrites.length} rewrites)`,
    ...added.map(
      (a) =>
        `${a.ok ? "added " : "FAILED"} ${a.domain}${a.message ? ` — ${a.message}` : ""}`,
    ),
    ...(domains.length
      ? [
          "Owner step: point each domain's DNS at Vercel (vercel domains inspect <domain> shows the records).",
        ]
      : []),
  ].join("\n"),
);
