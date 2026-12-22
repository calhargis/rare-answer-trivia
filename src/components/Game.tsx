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
import { formatProgress, maxScore, progressFor } from "@/lib/scoring";
import { tierColors } from "@/lib/theme";
import { useHydrated } from "@/hooks/useHydrated";
import { useKeyboardOpen } from "@/hooks/useKeyboardOpen";
import { useRollUp } from "@/hooks/useRollUp";
import { Burst } from "./Burst";
import { Scene } from "./scene/Scene";
import type { SceneEvent, SceneMode } from "./scene/draw";
import { HowToPlay } from "./HowToPlay";
import { Results } from "./Results";
import { Timer } from "./Timer";
import { MissBadge, TierBadge } from "./TierBadge";

/** What the scene above the play area should show; Play reports it. */
type SceneView = {
  progress: number;
  mode: SceneMode;
  event?: SceneEvent;
  label?: string;
};

const IDLE: SceneView = { progress: 0, mode: "idle" };

/** Milliseconds each number of the count-in stays up. */
const COUNT_MS = 380;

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

  const [scene, setScene] = useState<SceneView>(IDLE);
  const view = load.status === "ready" ? scene : IDLE;
  // With the keyboard open there is little room: the scene shrinks to its
  // progress strip and the prompt moves to the top of what is visible.
  const keyboard = useKeyboardOpen();
  const strip = keyboard && view.mode === "play";
  const sceneBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (strip) sceneBox.current?.scrollIntoView({ block: "start" });
  }, [strip, view.event]);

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
          className="px-btn px-btn-sm px-btn-quiet"
          onClick={() => setHowToAsked(true)}
        >
          How to play
        </button>
      </div>
      <HowToPlay game={game} open={howTo} onClose={closeHowTo} />
      <div ref={sceneBox} className="scroll-mt-2">
        <Scene
          motif={game.theme.motif}
          theme={game.theme}
          progress={view.progress}
          mode={view.mode}
          event={view.event}
          stops={game.promptsPerDay}
          size={strip ? "strip" : "full"}
          label={view.label}
        />
      </div>
      {beforeLaunch && (
        <p className="px-box" data-testid="before-launch">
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
        <p role="alert" className="px-box">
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
          onScene={setScene}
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
  onScene,
  paused,
}: {
  game: ClientGame;
  puzzle: DayPuzzle;
  restored?: PromptOutcome[];
  colors: ReturnType<typeof tierColors>;
  archive: boolean;
  streak: number;
  onStreak: (n: number) => void;
  onScene: (view: SceneView) => void;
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
  const [count, setCount] = useState<number | null>(null);
  const scoreSoFar = state.outcomes.reduce((s, o) => s + (o?.points ?? 0), 0);
  const rolled = useRollUp(scoreSoFar);
  const saved = useRef(!!restored);
  // Play only renders in the browser (after the puzzle fetch), so window is defined.
  const shareUrl = `${window.location.origin}/${game.slug}`;

  // Reveal → next prompt after a short pause.
  useEffect(() => {
    if (state.phase !== "reveal") return;
    const id = window.setTimeout(() => dispatch({ type: "NEXT" }), REVEAL_MS);
    return () => window.clearTimeout(id);
  }, [state]);

  // Count-in: 3, 2, 1, then the first prompt.
  useEffect(() => {
    if (count === null) return;
    const id = window.setTimeout(() => {
      if (count > 1) return setCount(count - 1);
      setCount(null);
      dispatch({ type: "START" });
    }, COUNT_MS);
    return () => window.clearTimeout(id);
  }, [count]);

  const start = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      dispatch({ type: "START" });
    else setCount(3);
  };

  // Tell the scene how far the player has come and what just happened.
  useEffect(() => {
    const max = maxScore(game);
    const score = state.outcomes.reduce((s, o) => s + (o?.points ?? 0), 0);
    const at = state.phase === "reveal" ? state.i : -1;
    const last = at >= 0 ? state.outcomes[at] : undefined;
    onScene({
      progress: score / max,
      mode:
        state.phase === "intro"
          ? "idle"
          : state.phase === "results"
            ? "finale"
            : "play",
      event: last
        ? {
            id: at + 1,
            kind: last.tierIndex != null ? "hit" : "miss",
            level:
              last.tierIndex != null && game.tiers.length > 1
                ? last.tierIndex / (game.tiers.length - 1)
                : 0,
          }
        : undefined,
      label:
        state.phase === "results"
          ? `${formatProgress(score, game)} ${game.progress.label} (${Math.round(progressFor(max, game)).toLocaleString("en-US")} max)`
          : undefined,
    });
  }, [state, game, onScene]);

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
      <section className="px-box flex min-h-52 flex-col items-center justify-center gap-5 py-6 text-center">
        <p className="px-title text-sm text-[var(--accent2)]">
          Puzzle #{puzzle.puzzleNumber}
          {archive ? ` · ${puzzle.date}` : ""}
        </p>
        <p>
          {total} prompts · {game.secondsPerPrompt} seconds each
        </p>
        {count === null ? (
          <button type="button" onClick={start} className="px-btn px-btn-lg">
            Start
          </button>
        ) : (
          <p
            key={count}
            role="status"
            className="px-title px-pop px-count text-5xl text-[var(--accent)]"
          >
            {count}
          </p>
        )}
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
      <p className="px-label flex justify-between gap-3 text-[var(--muted)]">
        <span>
          Prompt {i + 1} of {total}
        </span>
        <span className="text-[var(--accent2)] tabular-nums">
          Score {rolled}
        </span>
      </p>
      <h2
        id="prompt-text"
        className="text-[2rem] leading-none sm:text-[2.5rem]"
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
          <form onSubmit={submit} className="flex items-start gap-3">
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
              className="px-input min-w-0 flex-1"
            />
            <button type="submit" className="px-btn self-stretch">
              Go
            </button>
          </form>
        </>
      ) : (
        <div
          className="px-pop relative flex min-h-24 flex-col items-start gap-3"
          data-testid="reveal"
        >
          {lastTier && last?.tierIndex != null ? (
            <>
              <p className="text-[2rem] leading-none text-[var(--accent2)]">
                {lastAnswer?.display}
              </p>
              <span className="relative">
                <TierBadge
                  name={lastTier.name}
                  points={lastTier.points}
                  color={colors[last.tierIndex]}
                />
                <Burst
                  level={
                    game.tiers.length > 1
                      ? last.tierIndex / (game.tiers.length - 1)
                      : 0
                  }
                />
              </span>
            </>
          ) : (
            <>
              <p className="text-[1.75rem] leading-none">
                {last?.timedOut
                  ? "Out of time"
                  : last?.input
                    ? `“${last.input}” isn’t on the list`
                    : ""}
              </p>
              <span className="px-stumble">
                <MissBadge label={last?.timedOut ? "Time" : "Miss"} />
              </span>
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
