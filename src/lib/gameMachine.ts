/**
 * The game's flow as a small reducer:
 * intro → prompt(0) → reveal(0) → prompt(1) → … → reveal(n-1) → results.
 *
 * Matching and scoring happen outside; the SUBMIT action carries the outcome.
 */

export type PromptOutcome = {
  input: string;
  answerId: string | null; // null = miss (invalid answer or timeout)
  tierIndex: number | null;
  points: number;
  timedOut: boolean;
};

export type GameState =
  | { phase: "intro"; total: number; outcomes: PromptOutcome[] }
  | { phase: "prompt"; total: number; i: number; outcomes: PromptOutcome[] }
  | { phase: "reveal"; total: number; i: number; outcomes: PromptOutcome[] }
  | { phase: "results"; total: number; outcomes: PromptOutcome[] };

export type GameAction =
  | { type: "START" }
  | { type: "SUBMIT"; outcome: Omit<PromptOutcome, "timedOut"> }
  | { type: "TIMEOUT" }
  | { type: "NEXT" }
  | { type: "RESTORE"; outcomes: PromptOutcome[] };

export const REVEAL_MS = 1200;

export function initialState(total: number): GameState {
  if (!Number.isInteger(total) || total < 1)
    throw new Error("a game needs at least one prompt");
  return { phase: "intro", total, outcomes: [] };
}

const MISS_ON_TIMEOUT: PromptOutcome = {
  input: "",
  answerId: null,
  tierIndex: null,
  points: 0,
  timedOut: true,
};

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "START":
      return state.phase === "intro"
        ? { phase: "prompt", total: state.total, i: 0, outcomes: [] }
        : state;

    case "SUBMIT":
    case "TIMEOUT": {
      if (state.phase !== "prompt") return state;
      const outcome =
        action.type === "TIMEOUT"
          ? MISS_ON_TIMEOUT
          : { ...action.outcome, timedOut: false };
      return {
        phase: "reveal",
        total: state.total,
        i: state.i,
        outcomes: [...state.outcomes, outcome],
      };
    }

    case "NEXT": {
      if (state.phase !== "reveal") return state;
      const next = state.i + 1;
      return next >= state.total
        ? { phase: "results", total: state.total, outcomes: state.outcomes }
        : {
            phase: "prompt",
            total: state.total,
            i: next,
            outcomes: state.outcomes,
          };
    }

    case "RESTORE":
      if (action.outcomes.length !== state.total) return state;
      return {
        phase: "results",
        total: state.total,
        outcomes: action.outcomes,
      };
  }
}

export function totalScore(state: Pick<GameState, "outcomes">): number {
  return state.outcomes.reduce((sum, o) => sum + o.points, 0);
}
