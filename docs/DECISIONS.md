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
