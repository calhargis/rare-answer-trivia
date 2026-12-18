/** Small shared helpers for the tsx CLIs in scripts/. */
import { resolve } from "node:path";
import { utcDate } from "../../src/lib/dates";
import { ISO_DATE } from "../../src/lib/schema";

export type Cli = {
  positional: string[];
  flags: Map<string, string | true>;
  json: boolean;
  root: string;
  today: string;
};

/** Parses `--name value`, `--name=value` and bare `--flag`. Common flags: --json, --root, --today. */
export function parseCli(
  argv = process.argv.slice(2),
  valued: string[] = [],
): Cli {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  const takesValue = new Set(["root", "today", ...valued]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      positional.push(a);
      continue;
    }
    const [name, inline] = a.slice(2).split("=", 2);
    if (inline !== undefined) flags.set(name, inline);
    else if (takesValue.has(name)) {
      const v = argv[++i];
      if (v === undefined) fail(`--${name} needs a value`);
      flags.set(name, v);
    } else flags.set(name, true);
  }
  const today = String(flags.get("today") ?? process.env.TODAY ?? utcDate());
  if (!ISO_DATE.test(today)) fail(`--today must be YYYY-MM-DD`);
  const root = resolve(
    String(flags.get("root") ?? process.env.GAMES_DIR ?? "games"),
  );
  return { positional, flags, json: flags.has("json"), root, today };
}

export function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

export function print(cli: Cli, data: unknown, text: () => string) {
  console.log(cli.json ? JSON.stringify(data, null, 2) : text());
}
