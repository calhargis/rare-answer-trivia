/**
 * pnpm new-game <slug> --name "…" --tagline "…" [--motif road|stage] [--accent #hex]
 *   [--accent2 #hex] [--bg #hex] [--fg #hex] [--launch YYYY-MM-DD] [--disclaimer "…"]
 *   [--prefix ab] [--root games] [--json]
 *
 * Copies games/_template/ to games/<slug>/ and fills in game.json. The example
 * prompts are drafts: validation fails while drafts are scheduled.
 */
import {
  cpSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { addDays } from "../src/lib/dates";
import { gameConfigSchema, ISO_DATE, MOTIFS, SLUG } from "../src/lib/schema";
import { fail, parseCli, print } from "./lib/cli";

const cli = parseCli(undefined, [
  "name",
  "tagline",
  "motif",
  "accent",
  "accent2",
  "bg",
  "fg",
  "launch",
  "disclaimer",
  "prefix",
]);
const flag = (n: string) => {
  const v = cli.flags.get(n);
  return typeof v === "string" ? v : undefined;
};

const slug =
  cli.positional[0] ?? fail('usage: new-game <slug> --name "…" --tagline "…"');
if (!SLUG.test(slug))
  fail(`slug "${slug}" must be lowercase letters, digits and single hyphens`);
if (slug.toLowerCase().includes("krillion"))
  fail('names may not use the word "Krillion"');
const name = flag("name") ?? fail("--name is required");
if (name.toLowerCase().includes("krillion"))
  fail('names may not use the word "Krillion"');
const tagline = flag("tagline") ?? fail("--tagline is required");
const motif = flag("motif") ?? "road";
if (!(MOTIFS as readonly string[]).includes(motif))
  fail(`--motif must be one of ${MOTIFS.join(", ")}`);
const launch = flag("launch") ?? addDays(cli.today, 30);
if (!ISO_DATE.test(launch)) fail("--launch must be YYYY-MM-DD");

/** Prompt id prefix: initials of a multi-part slug, else its first two letters. */
function defaultPrefix(s: string): string {
  const parts = s.split("-");
  return (
    (parts.length > 1
      ? parts.map((p) => p[0]).join("")
      : s.slice(0, 2)
    ).replace(/[^a-z0-9]/g, "") || "gm"
  );
}
const prefix = flag("prefix") ?? defaultPrefix(slug);
if (!/^[a-z0-9]+$/.test(prefix))
  fail("--prefix must be lowercase letters and digits");

const template = join(cli.root, "_template");
const dest = join(cli.root, slug);
if (!existsSync(template)) fail(`no template at ${template}`);
if (existsSync(dest)) fail(`${dest} already exists`);

const values: Record<string, string> = {
  __SLUG__: slug,
  __NAME__: name,
  __TAGLINE__: tagline,
  __DISCLAIMER__:
    flag("disclaimer") ??
    `Unofficial fan game. Not affiliated with the subject of ${name}.`,
  __LAUNCH__: launch,
  __MOTIF__: motif,
  __ACCENT__: flag("accent") ?? "#e4572e",
  __ACCENT2__: flag("accent2") ?? "#f2c14e",
  __BG__: flag("bg") ?? "#14181f",
  __FG__: flag("fg") ?? "#f4efe6",
  __PREFIX__: prefix,
};
const fill = (text: string) =>
  text.replace(/__[A-Z0-9]+__/g, (m) =>
    m in values ? JSON.stringify(values[m]).slice(1, -1) : m,
  );

// Check the filled-in game.json before writing anything.
const gameJson = fill(readFileSync(join(template, "game.json"), "utf8"));
const parsed = gameConfigSchema.safeParse(JSON.parse(gameJson));
if (!parsed.success) {
  fail(
    `game.json would be invalid:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`,
  );
}

cpSync(template, dest, { recursive: true });
writeFileSync(join(dest, "game.json"), gameJson);
const promptDir = join(dest, "prompts");
for (const file of readdirSync(promptDir)) {
  const path = join(promptDir, file);
  const text = fill(readFileSync(path, "utf8"));
  const id = JSON.parse(text).id as string;
  writeFileSync(path, text);
  renameSync(path, join(promptDir, `${id}.json`));
}

const next = [
  `Write prompts in ${promptDir}/ (skill: write-prompts). Delete the 3 draft examples.`,
  `pnpm content:schedule ${slug} --days 30`,
  `pnpm content:validate ${slug}`,
  `Open a PR. Merging it deploys /${slug}.`,
];
print(cli, { game: slug, dir: dest, prefix, launchDate: launch, next }, () =>
  [
    `Created ${dest} (prompt ids ${prefix}-0001…, launch ${launch}).`,
    "Next steps:",
    ...next.map((s, i) => `  ${i + 1}. ${s}`),
  ].join("\n"),
);
