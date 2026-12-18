"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { localDate } from "@/lib/dates";
import {
  gameReducer,
  initialState,
  REVEAL_MS,
  type PromptOutcome,
} from "@/lib/gameMachine";
import type { ClientGame } from "@/lib/games.server";
import { buildIndex, matchAnswer } from "@/lib/match";
import type { DayPuzzle } from "@/lib/schema";
import { scoreAnswer } from "@/lib/scoring";
import {
  currentStreak,
  dayRecord,
  markHowToSeen,
  playerId,
  saveDay,
  seenHowTo,
} from "@/lib/storage";
import { tierColors } from "@/lib/theme";
import { useHydrated } from "@/hooks/useHydrated";
import { HowToPlay } from "./HowToPlay";
import { Results } from "./Results";
import { Timer } from "./Timer";
import { MissBadge, TierBadge } from "./TierBadge";

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; puzzle: DayPuzzle; restored?: PromptOutcome[] };

/**
 * Plays one day. Without `date` it plays today's local date and submits the
 * result; with `date` (archive) it plays that day and never submits.
 */
export function Game({
  game,
  date: archiveDate,
}: {
  game: ClientGame;
  date?: string;
}) {
  const hydrated = useHydrated();
  const date = archiveDate ?? (hydrated ? localDate() : null);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [howToAsked, setHowToAsked] = useState(false);
  const [howToClosed, setHowToClosed] = useState(false);
  const [savedStreak, setSavedStreak] = useState<number | null>(null);
  const howTo =
    howToAsked ||
    (hydrated && !howToClosed && !seenHowTo(localStorage, game.slug));
  const streak =
    savedStreak ??
    (hydrated ? currentStreak(localStorage, game.slug, localDate()) : 0);
  const colors = useMemo(
    () =>
      tierColors(
        game.theme.accent,
        game.theme.accent2,
        game.theme.bg,
        game.tiers.length,
      ),
    [game],
  );

  const beforeLaunch = !!date && date < game.launchDate;

  useEffect(() => {
    if (!date || date < game.launchDate) return;
    let cancelled = false;
    fetch(`/api/${game.slug}/day/${date}`)
      .then(async (r) => {
        if (!r.ok)
          throw new Error(
            r.status === 404 ? "No puzzle for this day." : `Error ${r.status}`,
          );
        return (await r.json()) as DayPuzzle;
      })
      .then((puzzle) => {
        if (cancelled) return;
        const saved = dayRecord(localStorage, game.slug, date);
        setLoad({ status: "ready", puzzle, restored: saved?.outcomes });
      })
      .catch(
        (e: Error) =>
          !cancelled && setLoad({ status: "error", message: e.message }),
      );
    return () => {
      cancelled = true;
    };
  }, [game.slug, game.launchDate, date]);

  const closeHowTo = useCallback(() => {
    setHowToAsked(false);
    setHowToClosed(true);
    markHowToSeen(localStorage, game.slug);
  }, [game.slug]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">
        <button
          type="button"
          className="text-sm underline underline-offset-4"
          onClick={() => setHowToAsked(true)}
        >
          How to play
        </button>
      </div>
      <HowToPlay game={game} open={howTo} onClose={closeHowTo} />
      {beforeLaunch && (
        <p
          className="rounded-xl bg-[var(--panel)] p-4 text-lg"
          data-testid="before-launch"
        >
          The first puzzle arrives on{" "}
          <strong>
            {new Date(`${game.launchDate}T12:00:00`).toLocaleDateString(
              "en-US",
              {
                month: "long",
                day: "numeric",
                year: "numeric",
              },
            )}
          </strong>
          . Come back then.
        </p>
      )}
      {!beforeLaunch && load.status === "loading" && (
        <p aria-live="polite">Loading today’s puzzle…</p>
      )}
      {load.status === "error" && (
        <p role="alert" className="rounded-xl bg-[var(--panel)] p-4">
          {load.message}
        </p>
      )}
      {load.status === "ready" && date && (
        <Play
          key={date}
          game={game}
          puzzle={load.puzzle}
          restored={load.restored}
          colors={colors}
          archive={!!archiveDate}
          streak={streak}
          onStreak={setSavedStreak}
          paused={howTo}
        />
      )}
    </div>
  );
}

function Play({
  game,
  puzzle,
  restored,
  colors,
  archive,
  streak,
  onStreak,
  paused,
}: {
  game: ClientGame;
  puzzle: DayPuzzle;
  restored?: PromptOutcome[];
  colors: ReturnType<typeof tierColors>;
  archive: boolean;
  streak: number;
  onStreak: (n: number) => void;
  paused: boolean;
}) {
  const total = puzzle.prompts.length;
  const [state, dispatch] = useReducer(gameReducer, total, (n) =>
    restored?.length === n
      ? gameReducer(initialState(n), { type: "RESTORE", outcomes: restored })
      : initialState(n),
  );
  const indexes = useMemo(
    () => puzzle.prompts.map((p) => buildIndex(p)),
    [puzzle],
  );
  const [input, setInput] = useState("");
  const saved = useRef(!!restored);
  // Play only renders in the browser (after the puzzle fetch), so window is defined.
  const shareUrl = `${window.location.origin}/${game.slug}`;

  // Reveal → next prompt after a short pause.
  useEffect(() => {
    if (state.phase !== "reveal") return;
    const id = window.setTimeout(() => dispatch({ type: "NEXT" }), REVEAL_MS);
    return () => window.clearTimeout(id);
  }, [state]);

  // Save and submit once, when a fresh game reaches results.
  useEffect(() => {
    if (state.phase !== "results" || saved.current) return;
    saved.current = true;
    const score = state.outcomes.reduce((s, o) => s + o.points, 0);
    const st = saveDay(
      localStorage,
      game.slug,
      puzzle.date,
      { outcomes: state.outcomes, score },
      !archive,
    );
    if (!archive) {
      if (st) onStreak(st.count);
      const body = {
        date: puzzle.date,
        playerId: playerId(localStorage, game.slug),
        answers: state.outcomes
          .map((o, i) => ({ i, input: o.input }))
          .filter((a) => a.input),
      };
      fetch(`/api/${game.slug}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => {
        /* A failed submit never blocks the results screen. */
      });
    }
  }, [state, archive, game.slug, puzzle.date, onStreak]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (state.phase !== "prompt") return;
    const text = input.trim();
    if (!text) return;
    const r = matchAnswer(indexes[state.i], text);
    if (r.kind === "hit") {
      const s = scoreAnswer(
        puzzle.prompts[state.i],
        state.i,
        r.answerId,
        puzzle.snapshot,
        game.tiers,
      );
      dispatch({
        type: "SUBMIT",
        outcome: {
          input: text,
          answerId: r.answerId,
          tierIndex: s.tierIndex,
          points: s.points,
        },
      });
    } else {
      dispatch({
        type: "SUBMIT",
        outcome: { input: text, answerId: null, tierIndex: null, points: 0 },
      });
    }
    setInput("");
  };

  const onExpire = useCallback(() => {
    dispatch({ type: "TIMEOUT" });
    setInput("");
  }, []);

  if (state.phase === "results") {
    return (
      <Results
        game={game}
        puzzle={puzzle}
        outcomes={state.outcomes}
        colors={colors}
        streak={streak}
        shareUrl={shareUrl}
        archive={archive}
      />
    );
  }

  if (state.phase === "intro") {
    return (
      <section className="flex flex-col items-center gap-4 py-8 text-center">
        <p className="text-sm tracking-wide text-[var(--muted)] uppercase">
          Puzzle #{puzzle.puzzleNumber}
          {archive ? ` · ${puzzle.date}` : ""}
        </p>
        <p className="text-lg">
          {total} prompts · {game.secondsPerPrompt} seconds each
        </p>
        <button
          type="button"
          onClick={() => dispatch({ type: "START" })}
          className="rounded-xl bg-[var(--accent)] px-8 py-4 text-xl font-bold text-[var(--on-accent)]"
        >
          Start
        </button>
      </section>
    );
  }

  const i = state.i;
  const prompt = puzzle.prompts[i];
  const last = state.phase === "reveal" ? state.outcomes[i] : undefined;
  const lastTier =
    last?.tierIndex != null ? game.tiers[last.tierIndex] : undefined;
  const lastAnswer = last?.answerId
    ? prompt.answers.find((a) => a.id === last.answerId)
    : undefined;

  return (
    <section aria-labelledby="prompt-text" className="flex flex-col gap-5">
      <p className="text-sm text-[var(--muted)]">
        Prompt {i + 1} of {total}
      </p>
      <h2
        id="prompt-text"
        className="text-2xl leading-tight font-bold sm:text-3xl"
        data-testid="prompt-text"
      >
        {prompt.text}
      </h2>
      {state.phase === "prompt" ? (
        <>
          <Timer
            key={i}
            seconds={game.secondsPerPrompt}
            onExpire={onExpire}
            paused={paused}
          />
          <form onSubmit={submit} className="flex gap-2">
            <label htmlFor="answer" className="sr-only">
              Your answer
            </label>
            <input
              id="answer"
              name="answer"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={80}
              className="min-w-0 flex-1 rounded-xl border-2 border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-lg text-[var(--fg)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="rounded-xl bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)]"
            >
              Go
            </button>
          </form>
        </>
      ) : (
        <div
          className="flex min-h-24 flex-col items-start gap-2"
          data-testid="reveal"
        >
          {lastTier && last?.tierIndex != null ? (
            <>
              <p className="text-lg font-semibold">{lastAnswer?.display}</p>
              <TierBadge
                name={lastTier.name}
                points={lastTier.points}
                color={colors[last.tierIndex]}
              />
            </>
          ) : (
            <>
              <p className="text-lg">
                {last?.timedOut
                  ? "Out of time"
                  : last?.input
                    ? `“${last.input}” isn’t on the list`
                    : ""}
              </p>
              <MissBadge label={last?.timedOut ? "Time" : "Miss"} />
            </>
          )}
        </div>
      )}
      <p aria-live="assertive" className="sr-only">
        {state.phase === "reveal"
          ? lastTier
            ? `${lastAnswer?.display}: ${lastTier.name}, ${lastTier.points} points`
            : last?.timedOut
              ? "Out of time. Zero points."
              : "Not on the list. Zero points."
          : ""}
      </p>
    </section>
  );
}
