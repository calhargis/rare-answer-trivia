import { readFileSync } from "node:fs";
import type { Tier } from "../../src/lib/schema";

export const TIERS_FROM_FIXTURE: Tier[] = JSON.parse(
  readFileSync("tests/fixtures/games/demo/game.json", "utf8"),
).tiers;
