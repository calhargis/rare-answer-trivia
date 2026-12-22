/** Score what rehearsal players typed against a prompt's list, before real players see it. */
import { buildIndex, matchAnswer } from "./match";
import type { Prompt } from "./schema";

export type Rehearsal = {
  promptId: string;
  persona: string;
  answers: string[];
};

export type RehearsalReport = {
  promptId: string;
  text: string;
  typed: number;
  hits: number;
  hitRate: number;
  /** Rejected inputs, most typed first. */
  misses: { input: string; count: number }[];
  /** How often each answer was given: the evidence for its pop. */
  given: { id: string; pop: number; count: number }[];
};

export function rehearse(p: Prompt, runs: Rehearsal[]): RehearsalReport {
  const index = buildIndex(p);
  const misses = new Map<string, number>();
  const given = new Map<string, number>();
  let typed = 0;
  let hits = 0;
  for (const run of runs.filter((r) => r.promptId === p.id)) {
    for (const input of run.answers) {
      typed++;
      const r = matchAnswer(index, input);
      if (r.kind === "hit") {
        hits++;
        given.set(r.answerId, (given.get(r.answerId) ?? 0) + 1);
      } else {
        const key = input.trim().toLowerCase();
        misses.set(key, (misses.get(key) ?? 0) + 1);
      }
    }
  }
  return {
    promptId: p.id,
    text: p.text,
    typed,
    hits,
    hitRate: typed ? hits / typed : 0,
    misses: [...misses]
      .map(([input, count]) => ({ input, count }))
      .sort((a, b) => b.count - a.count || a.input.localeCompare(b.input)),
    given: [...given]
      .map(([id, count]) => ({
        id,
        count,
        pop: p.answers.find((a) => a.id === id)!.pop,
      }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
  };
}
