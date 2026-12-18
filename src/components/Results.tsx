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
import { ProgressTrack } from "./ProgressTrack";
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
        <h2
          id="results-title"
          className="text-sm font-semibold tracking-wide text-[var(--muted)] uppercase"
        >
          {game.name} #{puzzle.puzzleNumber}
          {archive ? " · archive" : ""}
        </h2>
        <p
          className="mt-1 text-5xl font-black tabular-nums"
          data-testid="total-score"
        >
          {score}
        </p>
        <p className="text-[var(--muted)]">of {max} points</p>
      </div>

      <ProgressTrack
        motif={game.theme.motif}
        fraction={score / max}
        stops={game.promptsPerDay}
        label={`${progress} ${game.progress.label} (${Math.round(progressFor(max, game)).toLocaleString("en-US")} max)`}
      />

      {!archive && streak > 0 && (
        <p className="text-center font-semibold">
          Streak: {streak} day{streak === 1 ? "" : "s"}
        </p>
      )}

      <ShareButton text={text} />

      <ol className="flex flex-col gap-4">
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
              className="rounded-xl bg-[var(--panel)] p-4"
              data-testid="result-row"
            >
              <p className="font-semibold">{p.text}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-[var(--muted)]">You:</span>
                <span className="font-medium">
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
              <p className="mt-2 text-sm">
                <span className="text-[var(--muted)]">Most common: </span>
                {topCommon(p, i, puzzle.snapshot)
                  .map((a) => a.display)
                  .join(" · ")}
              </p>
              <p className="text-sm">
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
