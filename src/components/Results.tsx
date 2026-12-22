"use client";

import type { PromptOutcome } from "@/lib/gameMachine";
import type { ClientGame } from "@/lib/games.server";
import type { DayPuzzle } from "@/lib/schema";
import {
  deepCuts,
  formatProgress,
  maxScore,
  progressFor,
  shareText,
  topCommon,
} from "@/lib/scoring";
import type { TierColor } from "@/lib/theme";
import { useRollUp } from "@/hooks/useRollUp";
import { ShareButton } from "./ShareButton";
import { MissBadge, TierBadge } from "./TierBadge";

export function Results({
  game,
  puzzle,
  outcomes,
  colors,
  streak,
  shareUrl,
  archive,
}: {
  game: ClientGame;
  puzzle: DayPuzzle;
  outcomes: PromptOutcome[];
  colors: TierColor[];
  streak: number;
  shareUrl: string;
  archive: boolean;
}) {
  const score = outcomes.reduce((s, o) => s + o.points, 0);
  const max = maxScore(game);
  const progress = formatProgress(score, game);
  const rolled = useRollUp(score);
  const text = shareText(
    game,
    puzzle.puzzleNumber,
    score,
    outcomes.map((o) => o.tierIndex),
    shareUrl,
  );

  return (
    <section aria-labelledby="results-title" className="flex flex-col gap-6">
      <div className="text-center">
        <h2 id="results-title" className="px-label text-[var(--muted)]">
          {game.name} #{puzzle.puzzleNumber}
          {archive ? " · archive" : ""}
        </h2>
        <p
          className="px-title mt-3 text-5xl text-[var(--accent2)] [text-shadow:4px_4px_0_var(--panel)]"
          data-testid="total-score"
        >
          {rolled}
        </p>
        <p className="mt-1 text-[var(--muted)]">of {max} points</p>
      </div>

      {/* The scene above shows the trip; this says how far it went. */}
      <p className="text-center text-xl text-[var(--muted)]">
        {progress} {game.progress.label} (
        {Math.round(progressFor(max, game)).toLocaleString("en-US")} max)
      </p>

      {!archive && streak > 0 && (
        <p className="px-label text-center text-[var(--accent2)]">
          Streak: {streak} day{streak === 1 ? "" : "s"}
        </p>
      )}

      <ShareButton text={text} />

      <ol className="flex flex-col gap-5">
        {puzzle.prompts.map((p, i) => {
          const o = outcomes[i];
          const given = o?.answerId
            ? p.answers.find((a) => a.id === o.answerId)
            : undefined;
          const tier =
            o?.tierIndex != null ? game.tiers[o.tierIndex] : undefined;
          return (
            <li
              key={p.id}
              className="px-box px-box-quiet"
              data-testid="result-row"
            >
              <p className="text-[1.625rem] leading-tight">{p.text}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-[var(--muted)]">You:</span>
                <span>
                  {given?.display ?? (o?.input ? `“${o.input}”` : "no answer")}
                </span>
                {tier && o?.tierIndex != null ? (
                  <TierBadge
                    name={tier.name}
                    points={tier.points}
                    color={colors[o.tierIndex]}
                  />
                ) : (
                  <MissBadge label={o?.timedOut ? "Time" : "Miss"} />
                )}
              </div>
              <p className="mt-3 text-xl">
                <span className="text-[var(--muted)]">Most common: </span>
                {topCommon(p, i, puzzle.snapshot)
                  .map((a) => a.display)
                  .join(" · ")}
              </p>
              <p className="text-xl">
                <span className="text-[var(--muted)]">Deep cuts: </span>
                {deepCuts(p, i, puzzle.snapshot, o?.answerId ?? null)
                  .map((a) => a.display)
                  .join(" · ")}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
