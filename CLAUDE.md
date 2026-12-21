# Rare-answer trivia — agent manual

One open-source Next.js app on Vercel Hobby that hosts many daily trivia games where any valid answer counts and rarer answers score more.
Each game is a folder of JSON content plus a theme in `games/<slug>/`; the engine in `src/` never names a game.

Also read `AGENTS.md` (this Next.js version differs from older ones; its docs are in `node_modules/next/dist/docs/`) and `docs/DECISIONS.md` (every choice the plan left open).

## Fixed decisions (ask the owner before changing any)

| Area              | Decision                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hosting           | One Vercel project on Hobby (team `artesia-labs`, project `rare-answer-trivia`). Production: `https://rare-answer-trivia-delta.vercel.app` (`rare-answer-trivia.vercel.app` is someone else's). Non-commercial: no ads, no payments. |
| Routing           | `/<game-slug>`. Custom domains only through `vercel.json` host rewrites (`pnpm domains:sync`), never middleware.                                                                                                                     |
| Database          | One Upstash Redis free database (`upstash-kv-green-cable`, from the Vercel Marketplace) shared by all games; env names `KV_REST_API_*`.                                                                                              |
| Command budget    | About 11 Redis commands per completed play; about 1,300 plays a day across all games fit the free tier.                                                                                                                              |
| Scoring           | The browser scores each answer at once from a CDN-cached rarity snapshot; one submit per finished game.                                                                                                                              |
| Content           | JSON in the repo, checked by zod (`pnpm content:validate`) in CI.                                                                                                                                                                    |
| Answer visibility | The repo is public; the API serves only today's puzzle (± 1 day).                                                                                                                                                                    |
| Deploys           | GitHub Actions with `vercel build` / `vercel deploy --prebuilt` and `VERCEL_TOKEN`. Vercel's Git integration stays disconnected.                                                                                                     |
| Day boundary      | The player's local date; the server accepts ± 1 day of UTC.                                                                                                                                                                          |
| Naming            | No game, repo or domain uses the word "Krillion". Every game shows an "unofficial fan game" disclaimer; no logos or photos.                                                                                                          |
| Lyrics            | Never. Song and album titles are fine.                                                                                                                                                                                               |

## Commands

| Command                                                                                                                                                                           | Does                                                                                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev` / `pnpm build`                                                                                                                                                         | Local dev server / production build                                                                                             |
| `pnpm lint`, `pnpm format`, `pnpm format:check`, `pnpm typecheck`                                                                                                                 | ESLint, Prettier, TypeScript                                                                                                    |
| `pnpm test` / `pnpm test:coverage`                                                                                                                                                | Vitest (coverage gate: 95% of lines in `src/lib`)                                                                               |
| `pnpm e2e:build`, then `pnpm e2e`                                                                                                                                                 | Playwright on the fixture games (`tests/fixtures/games`) with an in-memory Redis                                                |
| `pnpm setup:infra`                                                                                                                                                                | Creates or reuses the Vercel project, Redis connection, GitHub secrets and labels. Safe to re-run.                              |
| `pnpm new-game <slug> --name … --tagline … [--motif road\|stage] [--accent #hex] [--accent2 #hex] [--bg #hex] [--fg #hex] [--launch YYYY-MM-DD] [--disclaimer "…"] [--prefix ab]` | Scaffolds a game from `games/_template/`                                                                                        |
| `pnpm content:validate [slug]`                                                                                                                                                    | Every content check (CI fails on errors), including 14 days of runway                                                           |
| `pnpm content:schedule <slug> --days N`                                                                                                                                           | Fills the next N unscheduled days from the launch date; never rewrites a date; all or nothing (exit 2 if a day can't be filled) |
| `pnpm content:runway`                                                                                                                                                             | Days scheduled ahead, per game                                                                                                  |
| `pnpm content:stats <slug>`                                                                                                                                                       | Prompts, answers per prompt, pop mix, easy share, primary tags                                                                  |
| `pnpm ops:misses <slug> --days 7`                                                                                                                                                 | Top rejected inputs, by prompt                                                                                                  |
| `pnpm ops:tiers <slug> --days 7`                                                                                                                                                  | Actual tier mix vs. the target 35/25/20/12/8                                                                                    |
| `pnpm ops:usage`                                                                                                                                                                  | Vercel usage and an Upstash command estimate; flags 60% or more                                                                 |
| `pnpm ops:report`                                                                                                                                                                 | All of the above as one markdown report                                                                                         |
| `pnpm ops:export`                                                                                                                                                                 | Nightly snapshot export (`nightly.yml` runs it)                                                                                 |
| `pnpm ops:redis-check`                                                                                                                                                            | Runs the submit Lua script against real Upstash on throwaway keys                                                               |
| `pnpm domains:sync`                                                                                                                                                               | Regenerates host rewrites and adds domains to Vercel                                                                            |

Every script takes `--json`. Content scripts also take `--root <dir>` (a games folder other than `games/`) and `--today YYYY-MM-DD` (default: today, UTC). Exit codes: 0 ok, 1 failed checks, 2 bad arguments or a schedule that can't be filled.

Skills in `.claude/skills/`: `new-game`, `write-prompts`, `triage-misses`, `ops`.

## Content rules

- One prompt per file, `games/<slug>/prompts/<id>.json`: `id`, `text`, `tags` (`tags[0]` is the primary tag), `answers` (`id`, `display`, `aliases`, `pop` 1-5, optional `note`, `verify`), and optional `smallSet`, `strictSpelling`, `rejects`, `draft`. The `write-prompts` skill has the details.
- At least 30 answers per prompt unless `smallSet` (then list every valid answer). No two entries in a prompt may normalize to the same string.
- Banned: lyrics anywhere (prompts, answers, aliases, notes); "finish the line" prompts; prompts about real people's private lives, deaths, health, relationships, family or legal matters; anything mocking or defamatory. Keep fandom prompts kind.
- One Direction: Liam Payne died in October 2024. Treat him as a full member: his songs, solo work and career are fair game, the same as the others'. No prompt may concern his death, or any member's health, relationships, family or legal matters.

## Definition of done (any change)

1. `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test:coverage`, `pnpm content:validate` and `pnpm build` all pass. For UI or API changes, also `pnpm e2e:build && pnpm e2e`.
2. Open a PR with `gh pr create`. CI must pass. Merging to `main` deploys production.
3. Never push straight to `main`. Only the nightly bot (`github-actions[bot]`) commits to `main`.
4. Once a game has launched, never rewrite its past or current schedule dates, and never rename or delete an answer id players may have been scored on.

## Secrets

- Never commit, print or paste a secret value. `.env*` is git-ignored except `.env.example`, which lists names only.
- To load values locally without printing them: `vercel env pull <tmpfile> --environment=production`, source the file in a subshell, then delete it.
- Secrets live in Vercel env (`KV_REST_API_*`, set by the Upstash integration) and in GitHub Actions secrets (`KV_REST_API_*`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`). Only the owner creates `VERCEL_TOKEN`.
- Never pass a command's error text into a report or log when the command line held a token.
