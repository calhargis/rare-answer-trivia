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
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-6 text-[var(--fg)] backdrop:bg-black/60"
    >
      <h2 id="howto-title" className="text-xl font-bold">
        How to play
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5">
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
      <p className="mt-3 text-sm text-[var(--muted)]">
        Tiers, from common to rare:
      </p>
      <ol className="mt-1 flex flex-wrap gap-2 text-sm">
        {game.tiers.map((t) => (
          <li
            key={t.name}
            className="rounded-full border border-[var(--line)] px-2 py-0.5"
          >
            {t.name} · {t.points}
          </li>
        ))}
      </ol>
      <form method="dialog" className="mt-5 text-right">
        <button
          className="rounded-lg bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--on-accent)]"
          autoFocus
        >
          Got it
        </button>
      </form>
    </dialog>
  );
}
