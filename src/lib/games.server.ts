/** Loaded games, read once per server process (build or function instance). */
import { loadAllGames, type LoadedGame } from "./content";
import type { GameConfig } from "./schema";

let cache: Map<string, LoadedGame> | undefined;

export function games(): Map<string, LoadedGame> {
  if (!cache) {
    const { games: list } = loadAllGames();
    cache = new Map(list.map((g) => [g.config.slug, g]));
  }
  return cache;
}

export function getGame(slug: string): LoadedGame | undefined {
  return games().get(slug);
}

/** Tests only. */
export function resetGames() {
  cache = undefined;
}

/** The parts of a game config the browser needs. */
export type ClientGame = Pick<
  GameConfig,
  | "slug"
  | "name"
  | "tagline"
  | "disclaimer"
  | "launchDate"
  | "promptsPerDay"
  | "secondsPerPrompt"
  | "tiers"
  | "progress"
  | "theme"
>;

export function clientGame(c: GameConfig): ClientGame {
  const {
    slug,
    name,
    tagline,
    disclaimer,
    launchDate,
    promptsPerDay,
    secondsPerPrompt,
    tiers,
    progress,
    theme,
  } = c;
  return {
    slug,
    name,
    tagline,
    disclaimer,
    launchDate,
    promptsPerDay,
    secondsPerPrompt,
    tiers,
    progress,
    theme,
  };
}
