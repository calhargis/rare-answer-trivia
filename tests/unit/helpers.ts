import type { LoadedGame } from "@/lib/content";
import type { GameConfig, Prompt } from "@/lib/schema";
import { gameConfigSchema } from "@/lib/schema";

export const TIERS = [
  { name: "Common", points: 10, maxShare: 1.0 },
  { name: "Good", points: 30, maxShare: 0.2 },
  { name: "Great", points: 60, maxShare: 0.08 },
  { name: "Rare", points: 85, maxShare: 0.025 },
  { name: "Unicorn", points: 100, maxShare: 0.006 },
];

export function config(over: Partial<GameConfig> = {}): GameConfig {
  return gameConfigSchema.parse({
    slug: "t",
    name: "Test Game",
    tagline: "A test game.",
    disclaimer: "Test fixture only.",
    launchDate: "2027-01-01",
    promptsPerDay: 2,
    secondsPerPrompt: 20,
    reuseCooldownDays: 2,
    tiers: TIERS,
    progress: { unit: "ft", perPoint: 10, label: "up" },
    theme: {
      bg: "#000000",
      fg: "#ffffff",
      accent: "#ff0000",
      accent2: "#00ff00",
      font: "system",
      motif: "road",
    },
    domains: [],
    ...over,
  });
}

let n = 0;
export function prompt(
  over: Partial<Prompt> & { tag?: string; pops?: number[] } = {},
): Prompt {
  const { tag, pops, ...rest } = over;
  const id = rest.id ?? `tt-${String(++n).padStart(4, "0")}`;
  const answerPops = pops ?? Array.from({ length: 30 }, () => 2);
  return {
    id,
    text: `Name a thing ${id}`,
    tags: [tag ?? id],
    answers: answerPops.map((pop, i) => ({
      id: `a${i}`,
      display: `Answer ${String.fromCharCode(97 + (i % 26))}${Math.floor(i / 26)}x`,
      aliases: [],
      pop,
    })),
    ...rest,
  };
}

export function game(
  prompts: Prompt[],
  schedule: Record<string, string[]> = {},
  over: Partial<GameConfig> = {},
): LoadedGame {
  return {
    config: config(over),
    prompts: new Map(prompts.map((p) => [p.id, p])),
    schedule,
    dir: "/nonexistent",
  };
}
