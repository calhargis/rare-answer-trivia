# Decisions

Choices made where the implementation plan left an option open.
Newest last. Each entry: date, decision, reason.

## 2026-12-18 — Repo name `rare-answer-trivia`, under the owner's personal GitHub account

Owner chose the name. A personal project, outside Artesia HQ.

## 2026-12-18 — Upstash database comes from the Vercel Marketplace

The owner installed Upstash through the Vercel Marketplace. The free-plan
database `upstash-kv-green-cable` (`store_hEteqHa6RyJzYnU1`) already exists.
`setup:infra` connects it to the Vercel project instead of creating a database
with the Upstash Developer API. So `UPSTASH_EMAIL` and `UPSTASH_API_KEY` are not
used; usage is read through Vercel.

## 2026-12-18 — Next.js 16.5 from `create-next-app`, with its defaults

`cacheComponents` and the Tailwind Turbopack loader came from the scaffold and
are kept. Next.js ships its own docs in `node_modules/next/dist/docs/`; read
them before writing framework code (see `AGENTS.md`).

## 2026-12-18 — Node 22 in CI; any Node ≥ 22.12 locally

The plan says Node 22 LTS. CI and Vercel use 22 (`.nvmrc`, `engines`). The
owner's laptop runs Node 25, which builds the app; CI is the reference.

## 2026-12-18 — pnpm 12 via `packageManager`

CI installs the pnpm version named in `package.json`.

## 2026-12-18 — Playwright e2e runs against the production build

`pnpm e2e` starts `pnpm start` on port 3100, so run `pnpm build` first.
Projects: a 390-wide mobile viewport (iPhone 13) and desktop Chrome.

## 2026-12-18 — Redis variable names are the integration's `KV_REST_API_*`

The plan names `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` and
`UPSTASH_REDIS_REST_READONLY_TOKEN`. The Vercel Upstash integration sets
`KV_REST_API_URL`, `KV_REST_API_TOKEN` and `KV_REST_API_READ_ONLY_TOKEN`
instead. We use the integration's names everywhere (Vercel env, GitHub
secrets, code): `Redis.fromEnv()` reads them, and renaming would need a copy
that goes stale when the integration rotates its tokens.

## 2026-12-18 — Redis connected to production and preview only

As the plan says. Local runs and CI e2e use the in-memory mock.

## 2026-12-18 — Production address is `rare-answer-trivia-delta.vercel.app`

`rare-answer-trivia.vercel.app` belongs to an unrelated app, so Vercel gave this
project the `-delta` address. The deploy smoke test uses it and also checks that
the home page names this app, so it can never pass against another site.

## 2026-12-18 — Matching details the plan left open

- Length limits (under 2, over 60) apply to the trimmed raw input.
- The edit allowance uses the shorter of the two normalized strings.
- The digit rule is symmetric: input and candidate must have the same digit
  tokens. So "1.6" never matches "1.8", and a number can't be dropped or added.
- Rejects compete like answers in fuzzy matching; if a reject is the closest
  candidate, or ties the closest answer, the input is a miss.
- Every candidate is searched to depth 3 so the runner-up margin uses real
  distances.

## 2026-12-18 — Reuse cooldown means "at least N days apart"

A prompt used on day d may be used again on day d + reuseCooldownDays. This is
what makes the plan's readiness number work (147 prompts = 7 per day × 21).

## 2026-12-18 — Scheduler fill order

Least recently used first, ties broken by a hash of slug, date and prompt id.
It takes 2 easy prompts (mean pop under 2.5) first, then fills the rest with
harder prompts before easy ones, so easy prompts stay free for later days.

## 2026-12-18 — The first tier must have maxShare 1.0

So every estimate lands in some tier.

## 2026-12-18 — Coverage gate

`pnpm test:coverage` fails under 95% line coverage on `src/lib`. CI runs it in
place of `pnpm test`.

## 2026-12-18 — Cache Components off

The scaffold turned on `cacheComponents` and `partialPrefetching`. With them on,
a dynamic route's `generateStaticParams` must return at least one param, so the
build fails while `games/` is empty, and `dynamicParams` is not available. The
plan caches at the CDN with `Cache-Control` headers, so plain static pages plus
dynamic route handlers are simpler. Both flags are off.

## 2026-12-18 — Route handlers read `games/` at request time

`next.config.ts` traces `games/**/*.json` into the API functions
(`outputFileTracingIncludes`). Pages read content at build time.

## 2026-12-18 — Test mode: `REDIS_MOCK=1`, `ALLOW_TEST_CLOCK=1` and `TEST_NOW`

`REDIS_MOCK=1` swaps Upstash for an in-memory store. With
`ALLOW_TEST_CLOCK=1` the server reads `TEST_NOW` (an ISO time) as its clock, so
e2e tests can play the demo fixture's dates; the Redis-down e2e server uses the
clock without the mock. Production sets none of these.

## 2026-12-18 — e2e builds from the fixture games

CI runs `pnpm build` on the real `games/`, then a second build with
`GAMES_DIR=tests/fixtures/games` for Playwright (`pnpm e2e:build`).

## 2026-12-18 — Submit details

- Every failure answers HTTP 200 `{ ok: false, error }` (plan: the client ignores it).
- Repeated prompt indexes in one body count once; indexes past the day's prompts are ignored.
- Rejected inputs are counted in the misses hash when their normalized form is
  2-40 characters.

## 2026-12-18 — Upstash replies are read raw

The client runs with `automaticDeserialization: false`, so values stay strings
and HGETALL comes back as `[field, value, …]`. `hashEntries()` reads both that
and object replies. `pnpm ops:redis-check` (run against the real database on
2026-12-18: 7/7 PASS) caught this; the in-memory mock could not.

## 2026-12-18 — Scaffolder defaults

`pnpm new-game` uses the template's 7 prompts a day, 25 seconds and a 21-day
cooldown, launch = today + 30 days, and prompt ids prefixed with the slug's
initials (or its first two letters). It checks the filled-in `game.json` before
it writes anything.

## 2026-12-18 — The scaffold CI check runs outside `games/`

`scripts/ci-scaffold-smoke.sh` scaffolds `ci-smoke` into a temp games root,
gives it the demo prompts, schedules, validates, builds, serves and requests
its pages, then deletes the temp root. So "test it, then delete it" never
touches the repo's `games/`.

## 2026-12-18 — Nightly export writes a file even for a day with 0 plays

It skips a day whose file already exists, so re-runs change nothing. It
deploys only when it committed something.

## 2026-12-18 — Launch content

- Both games: launch date 2027-01-15 (the plan's example; the owner picks the
  final date and names in Phase 7). 30 days scheduled; a throwaway run showed
  both pools can schedule a full year at the 21-day cooldown.
- Miata "Pop-Up": 160 prompts, 4,568 answers, 44% easy, 61 smallSet.
- One Direction "Midnight Memories": 112 prompts, 2,474 answers, 43% easy, 87
  smallSet (track lists, singles, credits). Open for review in Phase 7.
- One Direction progress: 5 prompts a day, so one city per 100 points gives 5
  stops, not the plan's 7.
- Dropped one profane real track title from od-0053 to keep the game clean; a
  player who types it gets a miss.
- Merged look-alike primary tags ("films" → "film", "intakes" → "intake").
- Horsepower answers accept the bare number ("116") as an alias: with exact
  digits and no edits on short strings, "116" would otherwise miss "116 hp".
- Before launch, a game page says when the first puzzle arrives.

## 2026-12-18 — Launch moved to 2026-12-22; content reworked (owner: "go with your recommendations")

- Both games launch 2026-12-22 so the owner can play 3 days on a phone before
  sign-off. No one had played, so both schedules were rebuilt from scratch
  (30 days each). After launch, schedules are only ever extended.
- Miata: 12 general car-trivia prompts were rewritten in place (same ids) as
  Miata-specific open lists. About half are opinion-style ("a word you associate
  with the Miata"); expect weekly triage to fill their gaps.
- One Direction: 28 new open-list prompts (od-0113..od-0140), so the game is
  140 prompts and 4,423 answers, and no longer mostly closed lists.
- Names stay "Pop-Up" and "Midnight Memories"; local-date day boundary, public
  content and no custom domains stay as they are.

## 2026-12-21 — Pixel-art look (owner asked for it)

- Every page has a retro 8-bit look: square corners, notched 4 px outlines made
  from hard box shadows, buttons that press down, blocky tier badges and a timer
  with one block per second. The classes are `px-*` in `src/app/globals.css`.
  All art is original and drawn in code; there are no image files.
- Fonts, both from Google Fonts through `next/font/google` (self-hosted at build
  time, no request to Google from the browser), both SIL Open Font License 1.1:
  - "Press Start 2P" (CodeMan38): headings, buttons, badges, labels, the score.
  - "VT323" (Peter Hull): prompts, answers and paragraphs. It was chosen over
    "Pixelify Sans", whose 5 reads as an S. It has one weight, so emphasis uses
    size and color, and body text is 24 px because the font is small for its size.
- Colors still come only from each game's `theme` through the CSS variables of
  `src/lib/theme.ts`. `theme.font` is now the fallback stack behind the pixel
  body font. The home page uses the site's own colors from `:root`.
- Headings, the score and the revealed answer use `accent2` on `bg`, and the
  focused input ring uses `accent`. Pick theme colors so both contrast with `bg`
  (at least 3:1); the three current themes do.
- `ProgressTrack` is drawn from SVG rects on a 96 × 40 grid: `road` is a small
  car on a stepped mountain road, `stage` is a tour bus between stage stops.
- `src/app/icon.svg` (the site icon) is a pixel "R". The per-game favicon in
  `src/lib/icon.ts` is unchanged.
- Motion (the reveal "pop", the bobbing car, the blinking last seconds) runs
  only when `prefers-reduced-motion` is not set.

## 2026-12-21 — Launch moved to 2026-12-21 (owner)

So the owner could play right away. Only 2026-12-21 was added to each
schedule; every later date stayed as it was. Puzzle #1 is 2026-12-21.

## 2026-12-22 — Moving pixel art (owner asked for more motion)

- A living scene sits above the play area for the whole game
  (`src/components/scene/`): one small `<canvas>`, drawn from rectangles by a
  tiny sprite renderer at about 12 frames a second and scaled up with hard
  pixels. `road` is a mountain road at dusk (stars, two ridges, pines, guard
  rail, an open-top car); `stage` is a night tour (skyline, sweeping stage
  lights, a tour bus, a bobbing crowd). All of it is original art in code,
  chosen by `theme.motif` and colored only by the theme. No image files.
- The scene shows progress live: the strip along its top fills as the score
  grows, and on the road the ridges sink as the car climbs. A hit sends up
  sparks (more for a rarer tier; the rarest sets off fireworks), a miss makes
  the vehicle stumble. On results the trip replays and ends with a flag (road)
  or a spotlight (stage). It replaces the old `ProgressTrack`.
- Other motion: a 3-2-1 count-in after Start (about 1.1 s, skipped with reduced
  motion), sparks around the tier badge, a stumbling Miss badge, a score that
  rolls up, timer blocks that jitter in the last 5 seconds (2.5 times a second),
  a hover frame on buttons, a blinking block cursor on the home page, a mini
  scene on each home-page card and a stamp on played archive days.
- `prefers-reduced-motion`: the scene draws one still frame with the progress
  in place, and every CSS animation is off. The scene also pauses while it is
  off-screen or the tab is hidden. Nothing flashes more than 3 times a second.
- Keyboard open (visible height under 500 px): the scene shrinks to its
  progress strip and scrolls to the top, so prompt, timer and input stay in
  view on a 390 × 664 phone.
- The per-game favicon (`src/lib/icon.ts`) now draws the letter from a built-in
  5 × 7 pixel font, so it needs no font on the visitor's machine.

## 2026-12-22 — Forgiving matching (owner, after the first play-test)

The owner wants close answers accepted, so the plan's "strict about meaning" is
relaxed in three steps, all in `src/lib/match.ts` and `src/lib/words.ts`:

- Spacing and hyphens never matter: "a pillar" = "A-pillar" = "apillar". (The
  dropped leading article used to turn "A pillar" into "pillar".)
- Singular and plural are the same.
- `"loose": true` prompts (things, reasons, words; never names or titles) also
  match on core words when one answer clearly fits best and the shared words are
  at least half of the longer side: "pop up headlight cover" finds "Pop-up
  headlights"; "radio cover panel" does not find "Radio".

Digits must still match exactly, and rejects still compete.

## 2026-12-22 — Open questions only

`openPrompts: { minAnswers, from }` in `game.json` bars closed lists (smallSet)
and thin lists from the schedule from that date on; validator and scheduler both
enforce it. Older prompts stay in the repo because past days used them. A prompt
is "easy" when its mean pop is under 2.5 or it has 15 or more pop 1-2 answers:
a mean alone punishes long lists. Reuse is 14 days until the pools grow.
`"retired": true` keeps a prompt for the days that used it and never schedules it
again; questions only experts could answer were retired after the rehearsals.

## 2026-12-22 — Rehearsals and daily triage

Before a prompt is scheduled, simulated players who have not seen its list type
answers; `pnpm content:rehearse` scores them, and rejected answers are reviewed.
`daily-misses.yml` collects real rejected answers into one issue every evening.

## 2026-12-23 — Evening triage runs by itself (owner)

A cloud scheduled task reads the open `daily-misses` issue every evening and opens
a pull request from a `claude/triage-*` branch. It never merges.
`triage-land.yml` merges and deploys that branch only when CI passed and
`scripts/check-triage.ts` (main's copy) finds nothing but added answers, aliases
and rejects. Anything else waits for the owner. The repo and the players' input
are public, so the limit is in code, not in the agent's instructions.
