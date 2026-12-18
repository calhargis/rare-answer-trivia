import type { DayPrompt, GameConfig, Snapshot, Tier } from "./schema";

/** Prior weight, in pseudo-plays. */
export const PRIOR_WEIGHT = 40;

/** Assumed share of players for each author `pop` value (1 = almost everyone, 5 = deep cut). */
export const POP_PRIOR: Record<number, number> = {
  1: 0.3,
  2: 0.12,
  3: 0.04,
  4: 0.012,
  5: 0.003,
};

export function priorShare(pop: number): number {
  const p = POP_PRIOR[pop];
  if (p === undefined) throw new Error(`pop must be 1-5, got ${pop}`);
  return p;
}

/** ŝ = (c + k·p0(pop)) / (N + k) */
export function estimateShare(
  count: number,
  plays: number,
  pop: number,
  k = PRIOR_WEIGHT,
): number {
  return (count + k * priorShare(pop)) / (plays + k);
}

/** The highest-scoring tier whose maxShare is at least the estimate. Tiers run common → rare. */
export function tierIndexFor(
  share: number,
  tiers: ReadonlyArray<Tier>,
): number {
  for (let i = tiers.length - 1; i >= 0; i--) {
    if (tiers[i].maxShare >= share) return i;
  }
  return 0;
}

export function countKey(promptIndex: number, answerId: string): string {
  return `${promptIndex}:${answerId}`;
}

export const EMPTY_SNAPSHOT: Snapshot = { plays: 0, counts: {} };

export type AnswerScore = {
  answerId: string;
  share: number;
  tierIndex: number;
  points: number;
};

export function scoreAnswer(
  prompt: Pick<DayPrompt, "answers">,
  promptIndex: number,
  answerId: string,
  snapshot: Snapshot,
  tiers: ReadonlyArray<Tier>,
): AnswerScore {
  const answer = prompt.answers.find((a) => a.id === answerId);
  if (!answer) throw new Error(`unknown answer ${answerId}`);
  const count = snapshot.counts[countKey(promptIndex, answerId)] ?? 0;
  const share = estimateShare(count, snapshot.plays, answer.pop);
  const tierIndex = tierIndexFor(share, tiers);
  return { answerId, share, tierIndex, points: tiers[tierIndex].points };
}

/** Every answer of a prompt with its estimated share, most common first (ties by id). */
export function rankedAnswers(
  prompt: Pick<DayPrompt, "answers">,
  promptIndex: number,
  snapshot: Snapshot,
): { id: string; display: string; share: number }[] {
  return prompt.answers
    .map((a) => ({
      id: a.id,
      display: a.display,
      share: estimateShare(
        snapshot.counts[countKey(promptIndex, a.id)] ?? 0,
        snapshot.plays,
        a.pop,
      ),
    }))
    .sort((x, y) => y.share - x.share || x.id.localeCompare(y.id));
}

/** The n most common answers. */
export function topCommon(
  prompt: Pick<DayPrompt, "answers">,
  promptIndex: number,
  snapshot: Snapshot,
  n = 3,
) {
  return rankedAnswers(prompt, promptIndex, snapshot).slice(0, n);
}

/** The n rarest answers the player did not give. */
export function deepCuts(
  prompt: Pick<DayPrompt, "answers">,
  promptIndex: number,
  snapshot: Snapshot,
  givenAnswerId: string | null,
  n = 2,
) {
  return rankedAnswers(prompt, promptIndex, snapshot)
    .filter((a) => a.id !== givenAnswerId)
    .reverse()
    .slice(0, n);
}

export function maxScore(
  game: Pick<GameConfig, "promptsPerDay" | "tiers">,
): number {
  return game.promptsPerDay * Math.max(...game.tiers.map((t) => t.points));
}

export function progressFor(
  score: number,
  game: Pick<GameConfig, "progress">,
): number {
  return score * game.progress.perPoint;
}

export function formatProgress(
  score: number,
  game: Pick<GameConfig, "progress">,
): string {
  const value = progressFor(score, game);
  const rounded = Number.isInteger(value) ? value : Math.floor(value);
  return `${rounded.toLocaleString("en-US")} ${game.progress.unit}`;
}

/** One square per tier, common → rare; a miss is black. */
export const TIER_SQUARES = [
  "🟦",
  "🟩",
  "🟨",
  "🟧",
  "🟥",
  "🟪",
  "🟫",
  "⬜",
] as const;
export const MISS_SQUARE = "⬛";

/** Share text: no answers, only squares. */
export function shareText(
  game: Pick<GameConfig, "name" | "progress">,
  puzzle: number,
  score: number,
  tierIndexes: ReadonlyArray<number | null>,
  url: string,
): string {
  const squares = tierIndexes
    .map((t) => (t === null ? MISS_SQUARE : TIER_SQUARES[t]))
    .join("");
  return `${game.name} #${puzzle} · ${formatProgress(score, game)}\n${squares}\n${url}`;
}
