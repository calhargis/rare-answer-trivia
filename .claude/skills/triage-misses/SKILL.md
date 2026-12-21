---
name: triage-misses
description: Turn players' rejected answers into answer-list fixes — run ops:misses, decide valid answer / spelling variant / wrong, edit prompts, open one PR per game. Use after the weekly report, or when asked to fix missing answers or "missing-answer" issues.
---

# Triaging rejected answers

Needs `KV_REST_API_URL` and a token in the environment (see "Secrets" in `CLAUDE.md`).

1. For each game, run `pnpm ops:misses <slug> --days 7 --json`. Also read open
   GitHub issues labeled `missing-answer`: `gh issue list --label missing-answer`.
2. For each frequent rejected input (shown normalized: lowercase, no
   punctuation), decide:
   - **A valid answer that is missing.** Add it to `answers` with an honest `pop`
     (many players typed it, so usually 2 or 3). Check the fact first.
   - **A spelling variant or nickname** of an existing answer. Add it to that
     answer's `aliases`, unless it is a 1-edit typo: those match already.
   - **Wrong.** Leave it out. If it is close enough to a real answer to slip
     through fuzzy matching, add it to the prompt's `rejects`.
   - **Lyrics or a banned topic.** Never add.
3. Run `pnpm content:validate <slug>`; it must pass. Keep answer `id`s stable:
   never rename or delete an answer players may already have been scored on.
4. Open **one PR per game** (`gh pr create`) that lists each input and the
   decision. Close the `missing-answer` issues it fixes.

Added answers count from the next deploy on. Past scores and stored snapshots
do not change.
