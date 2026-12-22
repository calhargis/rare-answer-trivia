/**
 * pnpm content:rehearse <slug> <file.json...> [--json]
 * Each file holds [{ promptId, persona, answers: [...] }]: what rehearsal players
 * typed without seeing the lists. Prints hit rate and rejected inputs per prompt.
 */
import { readFileSync } from "node:fs";
import { loadGame } from "../src/lib/content";
import { rehearse, type Rehearsal } from "../src/lib/rehearse";
import { fail, parseCli, print } from "./lib/cli";

const cli = parseCli();
const [slug, ...files] = cli.positional;
if (!slug || !files.length)
  fail("usage: content:rehearse <slug> <file.json...>");
const { game } = loadGame(cli.root, slug);
if (!game) fail(`no game "${slug}"`);
const runs = files.flatMap(
  (f) => JSON.parse(readFileSync(f, "utf8")) as Rehearsal[],
);
const reports = [...new Set(runs.map((r) => r.promptId))].map((id) => {
  const p = game.prompts.get(id) ?? fail(`unknown prompt ${id}`);
  return rehearse(p, runs);
});
const typed = reports.reduce((s, r) => s + r.typed, 0);
const hits = reports.reduce((s, r) => s + r.hits, 0);
print(cli, { game: slug, typed, hits, reports }, () =>
  [
    `${slug}: ${hits} of ${typed} rehearsal answers accepted (${typed ? Math.round((hits / typed) * 100) : 0}%)`,
    ...reports.map(
      (r) =>
        `${r.promptId} ${Math.round(r.hitRate * 100)}% ${r.text}\n    missed: ${r.misses.map((m) => (m.count > 1 ? `${m.input} x${m.count}` : m.input)).join(" | ") || "none"}`,
    ),
  ].join("\n"),
);
