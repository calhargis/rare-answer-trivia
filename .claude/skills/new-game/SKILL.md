---
name: new-game
description: Add a new rare-answer trivia game end to end — scaffold games/<slug>/, write its prompts, schedule 30 days, validate, and open a PR. Use when asked to create, add or launch a new game or topic.
---

# Adding a game

A new game is one scaffold command, then content, then a PR. No engine code changes.

1. **Get the basics.** Topic, slug (lowercase, hyphens), display name, tagline,
   motif (`road` or `stage`), accent color, launch date. Ask the owner only for
   what you were not given. Never use the word "Krillion". Write a short
   disclaimer: "Unofficial fan game. Not affiliated with …."
2. **Scaffold.**
   ```bash
   pnpm new-game <slug> --name "<Name>" --tagline "<Tagline>" --motif stage \
     --accent "#7b4fd6" --launch 2027-03-01 --disclaimer "Unofficial fan game. Not affiliated with …."
   ```
   Then edit `games/<slug>/game.json` if needed: `promptsPerDay`,
   `secondsPerPrompt`, `reuseCooldownDays`, tier names (keep 5 tiers; `maxShare`
   starts at 1.0 and strictly decreases; points strictly increase), `progress`
   unit / perPoint / label, and theme colors (`bg`, `fg`, `accent`, `accent2`).
   The scaffold picks a prompt id prefix (the slug's initials, or its first two
   letters; set it with `--prefix`) and renames the 3 draft examples to
   `<prefix>-0001..0003.json`.
3. **Write prompts** with the `write-prompts` skill. Overwrite or delete the 3
   draft examples (drafts can't be scheduled).
   A game is ready when it has at least `promptsPerDay × reuseCooldownDays`
   non-draft prompts (147 at 7 a day and 21 days), spread over many primary tags,
   with enough easy prompts (2 a day; see `write-prompts` rule 8) and mostly
   open (not smallSet) lists.
4. **Schedule, then check** (validate needs 14 days of runway, so schedule first).
   ```bash
   pnpm content:schedule <slug> --days 30
   pnpm content:validate <slug>
   pnpm content:stats <slug>
   ```
   For a throwaway test, copy `games/` somewhere and pass `--root <copy>` to
   every command; use any launch date.
5. **Look at it.** `pnpm dev` and open `/<slug>`. Before the launch date the page
   says when the first puzzle arrives.
6. **Open a PR** (`gh pr create`). CI validates the content and builds. Merging
   deploys `/<slug>`, and `/` lists it.

Optional custom domain: add it to `domains` in `game.json`, run
`pnpm domains:sync`, and tell the owner to point the domain's DNS at Vercel.
