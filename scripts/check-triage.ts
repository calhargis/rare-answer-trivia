/**
 * tsx scripts/check-triage.ts <base-sha> <head-sha>
 * Exit 0 only if head adds answers to existing prompts and does nothing else.
 * triage-land.yml runs main's copy of this file and reads head only as data.
 */
import { execFileSync } from "node:child_process";
import { promptSchema, type Prompt } from "../src/lib/schema";
import { triageProblems, type FileChange } from "../src/lib/triage-guard";

const [base, head] = process.argv.slice(2);
if (![base, head].every((s) => /^[0-9a-f]{40}$/.test(s ?? ""))) {
  console.error("usage: check-triage.ts <base-sha> <head-sha>");
  process.exit(2);
}
const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const at = (sha: string, path: string): Prompt | null => {
  if (!git("ls-tree", sha, "--", path).trim()) return null;
  const parsed = promptSchema.safeParse(
    JSON.parse(git("show", `${sha}:${path}`)),
  );
  return parsed.success ? parsed.data : null;
};
const paths = git("diff", "--name-only", "--no-renames", "-z", base, head)
  .split("\0")
  .filter(Boolean);
const changes: FileChange[] = paths.map((path) =>
  path.endsWith(".json") && path.startsWith("games/")
    ? { path, before: at(base, path), after: at(head, path) }
    : { path, before: null, after: null },
);
const problems = triageProblems(changes);
for (const p of problems) console.log(`BLOCKED ${p}`);
if (!problems.length)
  console.log(`OK: ${changes.length} prompt(s), additions only`);
process.exit(problems.length ? 1 : 0);
