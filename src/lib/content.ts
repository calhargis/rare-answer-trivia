/**
 * Build-time content loader. Reads games/<slug>/ from disk.
 * Server code and scripts only: client bundles get today's puzzle from the API.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import {
  gameConfigSchema,
  promptSchema,
  scheduleSchema,
  snapshotSchema,
  type GameConfig,
  type Prompt,
  type Schedule,
  type Snapshot,
} from "./schema";

export type ContentIssue = { game: string; file: string; message: string };

export type LoadedGame = {
  config: GameConfig;
  prompts: Map<string, Prompt>;
  schedule: Schedule;
  dir: string;
};

export type LoadResult = { games: LoadedGame[]; errors: ContentIssue[] };

/**
 * Where games live. Tests and e2e builds point GAMES_DIR at fixtures.
 * The fs calls below carry turbopackIgnore: next.config.ts ships the JSON files
 * under games/ to the API functions explicitly, so the tracer need not follow them.
 */
export function gamesRoot(): string {
  return resolve(/*turbopackIgnore: true*/ process.env.GAMES_DIR ?? "games");
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(/*turbopackIgnore: true*/ path, "utf8"));
}

function issues(game: string, file: string, err: z.ZodError): ContentIssue[] {
  return err.issues.map((i) => ({
    game,
    file,
    message: `${i.path.join(".") || "(root)"}: ${i.message}`,
  }));
}

/** Game folders: every directory in the root not starting with "_" or ".". */
export function listGameDirs(root = gamesRoot()): string[] {
  if (!existsSync(/*turbopackIgnore: true*/ root)) return [];
  return readdirSync(/*turbopackIgnore: true*/ root, { withFileTypes: true })
    .filter(
      (d) =>
        d.isDirectory() && !d.name.startsWith("_") && !d.name.startsWith("."),
    )
    .map((d) => d.name)
    .sort();
}

export function loadGame(
  root: string,
  slug: string,
): { game?: LoadedGame; errors: ContentIssue[] } {
  const dir = join(root, slug);
  const errors: ContentIssue[] = [];
  const read = <T>(file: string, schema: z.ZodType<T>): T | undefined => {
    const path = join(dir, file);
    if (!existsSync(/*turbopackIgnore: true*/ path)) {
      errors.push({ game: slug, file, message: "missing" });
      return undefined;
    }
    let raw: unknown;
    try {
      raw = readJson(path);
    } catch (e) {
      errors.push({
        game: slug,
        file,
        message: `invalid JSON: ${(e as Error).message}`,
      });
      return undefined;
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      errors.push(...issues(slug, file, parsed.error));
      return undefined;
    }
    return parsed.data;
  };

  const config = read("game.json", gameConfigSchema);
  if (config && config.slug !== slug) {
    errors.push({
      game: slug,
      file: "game.json",
      message: `slug "${config.slug}" must match folder "${slug}"`,
    });
  }
  const schedule = read("schedule.json", scheduleSchema) ?? {};

  const prompts = new Map<string, Prompt>();
  const promptDir = join(dir, "prompts");
  if (existsSync(/*turbopackIgnore: true*/ promptDir)) {
    for (const file of readdirSync(/*turbopackIgnore: true*/ promptDir)
      .filter((f) => f.endsWith(".json"))
      .sort()) {
      const p = read(`prompts/${file}`, promptSchema);
      if (!p) continue;
      if (`${p.id}.json` !== file) {
        errors.push({
          game: slug,
          file: `prompts/${file}`,
          message: `file name must be ${p.id}.json`,
        });
      }
      if (prompts.has(p.id)) {
        errors.push({
          game: slug,
          file: `prompts/${file}`,
          message: `duplicate prompt id ${p.id}`,
        });
      }
      prompts.set(p.id, p);
    }
  }

  if (!config) return { errors };
  return { game: { config, prompts, schedule, dir }, errors };
}

export function loadAllGames(root = gamesRoot()): LoadResult {
  const games: LoadedGame[] = [];
  const errors: ContentIssue[] = [];
  for (const slug of listGameDirs(root)) {
    const r = loadGame(root, slug);
    errors.push(...r.errors);
    if (r.game) games.push(r.game);
  }
  return { games, errors };
}

/** A stored snapshot for an archived day, if the nightly export wrote one. */
export function loadSnapshot(
  game: LoadedGame,
  date: string,
): Snapshot | undefined {
  const path = join(game.dir, "snapshots", `${date}.json`);
  if (!existsSync(/*turbopackIgnore: true*/ path)) return undefined;
  const parsed = snapshotSchema.safeParse(readJson(path));
  return parsed.success ? parsed.data : undefined;
}
