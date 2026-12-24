/**
 * What an unattended triage branch may change: it may add answers and aliases,
 * and add rejects. Everything a player may already have been scored on stays.
 */
import type { Answer, Prompt } from "./schema";

export const TRIAGE_FILE =
  /^games\/[a-z0-9-]+\/prompts\/[a-z0-9]+-\d{4}\.json$/;
export const MAX_TRIAGE_FILES = 40;
export const MAX_NEW_ANSWERS = 60;

export type FileChange = {
  path: string;
  before: Prompt | null;
  after: Prompt | null;
};

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Problems with one prompt's change; empty when it only adds. */
export function promptProblems(before: Prompt, after: Prompt): string[] {
  const out: string[] = [];
  const rest = (p: Prompt) =>
    Object.entries({ ...p, answers: null, rejects: null }).sort(([x], [y]) =>
      x.localeCompare(y),
    );
  if (!same(rest(before), rest(after)))
    out.push("changes something other than answers and rejects");
  if (!(before.rejects ?? []).every((r) => after.rejects?.includes(r)))
    out.push("removes a reject");
  const byId = new Map<string, Answer>(after.answers.map((a) => [a.id, a]));
  for (const a of before.answers) {
    const b = byId.get(a.id);
    if (!b) out.push(`removes answer ${a.id}`);
    else if (b.display !== a.display || b.pop !== a.pop)
      out.push(`changes answer ${a.id}`);
    else if (!a.aliases.every((x) => b.aliases.includes(x)))
      out.push(`removes an alias of ${a.id}`);
  }
  const added = after.answers.length - before.answers.length;
  if (added > MAX_NEW_ANSWERS)
    out.push(`adds ${added} answers (limit ${MAX_NEW_ANSWERS})`);
  return out;
}

export function triageProblems(changes: FileChange[]): string[] {
  if (!changes.length) return ["no changes"];
  const out: string[] = [];
  if (changes.length > MAX_TRIAGE_FILES)
    out.push(`${changes.length} files (limit ${MAX_TRIAGE_FILES})`);
  for (const c of changes) {
    if (!TRIAGE_FILE.test(c.path)) out.push(`${c.path}: not a prompt file`);
    else if (!c.before || !c.after)
      out.push(`${c.path}: prompts may not be added or deleted`);
    else
      out.push(
        ...promptProblems(c.before, c.after).map((p) => `${c.path}: ${p}`),
      );
  }
  return out;
}
