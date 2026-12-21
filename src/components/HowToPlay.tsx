"use client";

import { useEffect, useRef } from "react";
import type { ClientGame } from "@/lib/games.server";

export function HowToPlay({
  game,
  open,
  onClose,
}: {
  game: ClientGame;
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="howto-title"
      className="px-box w-[min(32rem,calc(100%-2rem))] bg-[var(--bg)] p-4 text-[1.375rem] leading-[1.15] text-[var(--fg)] backdrop:bg-black/70"
    >
      <h2 id="howto-title" className="px-title text-sm text-[var(--accent2)]">
        How to play
      </h2>
      <ul className="px-list mt-3 space-y-1.5">
        <li>
          You get {game.promptsPerDay} prompts a day, {game.secondsPerPrompt}{" "}
          seconds each. Everyone gets the same ones.
        </li>
        <li>Type any valid answer and press Enter. Small typos are fine.</li>
        <li>
          The fewer players who give your answer, the more points it scores.
        </li>
        <li>Leaving the tab pauses the timer, so no searching mid-question.</li>
      </ul>
      <p className="mt-3 text-xl text-[var(--muted)]">
        Tiers, from common to rare:
      </p>
      <ol className="mt-2 flex flex-wrap gap-x-1 gap-y-2">
        {game.tiers.map((t) => (
          <li key={t.name} className="px-chip px-box-quiet">
            {t.name} · {t.points}
          </li>
        ))}
      </ol>
      <form method="dialog" className="mt-3 text-right">
        <button className="px-btn" autoFocus>
          Got it
        </button>
      </form>
    </dialog>
  );
}
