/**
 * pnpm content:schedule <slug> --days N [--root dir] [--json]
 * Fills the next N unscheduled days from launchDate on. Never rewrites a scheduled date.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadGame } from "../src/lib/content";
import { extendSchedule, ScheduleError } from "../src/lib/scheduler";
import { fail, parseCli, print } from "./lib/cli";

const cli = parseCli(undefined, ["days"]);
const slug =
  cli.positional[0] ?? fail("usage: content:schedule <slug> --days N");
const days = Number(cli.flags.get("days"));
if (!Number.isInteger(days) || days < 1)
  fail("--days must be a whole number of at least 1");

const { game, errors } = loadGame(cli.root, slug);
if (!game || errors.length)
  fail(
    `cannot load ${slug}:\n${errors.map((e) => `  ${e.file}: ${e.message}`).join("\n")}`,
  );

try {
  const { schedule, added } = extendSchedule(game, days);
  writeFileSync(
    join(game.dir, "schedule.json"),
    JSON.stringify(schedule, null, 2) + "\n",
  );
  print(
    cli,
    { game: slug, added },
    () =>
      `${slug}: scheduled ${added.length} day(s), ${added[0]} … ${added.at(-1)}`,
  );
} catch (e) {
  if (e instanceof ScheduleError) fail(e.message);
  throw e;
}
