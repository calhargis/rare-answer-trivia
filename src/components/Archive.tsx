"use client";

import { useState } from "react";
import { useHydrated } from "@/hooks/useHydrated";
import { addDays, localDate, puzzleNumber } from "@/lib/dates";
import type { ClientGame } from "@/lib/games.server";
import { history } from "@/lib/storage";
import { Game } from "./Game";

/** Past puzzles from launch to yesterday (the player's local date). Archive plays are never submitted. */
export function Archive({
  game,
  dates,
}: {
  game: ClientGame;
  dates: string[];
}) {
  const hydrated = useHydrated();
  const [pick, setPick] = useState<string | null>(null);
  const today = hydrated ? localDate() : null;
  const played: Record<string, number> = hydrated
    ? Object.fromEntries(
        Object.entries(history(localStorage, game.slug)).map(([d, r]) => [
          d,
          r.score,
        ]),
      )
    : {};

  if (pick) {
    return (
      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setPick(null)}
          className="px-btn px-btn-sm px-btn-quiet self-start"
        >
          ← All past puzzles
        </button>
        <Game game={game} date={pick} />
      </div>
    );
  }

  if (!today) return <p>Loading…</p>;
  const past = dates
    .filter((d) => d >= game.launchDate && d <= addDays(today, -1))
    .reverse();

  return (
    <section className="flex flex-col gap-4">
      <h1 className="px-title text-base text-[var(--accent2)] sm:text-xl">
        Past puzzles
      </h1>
      {past.length === 0 ? (
        <p>No past puzzles yet.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-x-1 gap-y-2 sm:grid-cols-4">
          {past.map((d) => (
            <li key={d}>
              <button
                type="button"
                onClick={() => setPick(d)}
                className="px-btn px-btn-quiet w-[calc(100%-8px)] flex-col gap-1 px-1 py-3"
              >
                <span className="text-xs">
                  #{puzzleNumber(game.launchDate, d)}
                </span>
                <span className="font-[family-name:var(--font-body)] text-lg text-[var(--muted)]">
                  {d}
                </span>
                <span className="font-[family-name:var(--font-body)] text-xl">
                  {played[d] !== undefined ? `${played[d]} pts` : "Play"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
