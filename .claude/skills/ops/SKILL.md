---
name: ops
description: Run the weekly operations loop — read the weekly-report issue, act on content-runway and usage warnings, tune tiers, and close the issue with a summary. Use when a weekly report or runway issue is open, or when asked to check on the games' health.
---

# Weekly operations

1. **Read the report.** `gh issue list --label weekly-report --state open`, then
   `gh issue view <n>`. To refresh it locally, run `pnpm ops:report`.
2. **Runway.** For any game with under 14 days scheduled: write prompts (the
   `write-prompts` skill) if the pool is too small, then run
   `pnpm content:schedule <slug> --days 30` and `pnpm content:validate`, and open
   a PR. Close the `runway` issue when it is merged.
3. **Usage.** For anything at 60% or more (`pnpm ops:usage`):
   - Upstash near its free 500K commands a month: tell the owner. The fix is
     pay-as-you-go (about 2 cents per 1,000 plays). The figure is an estimate;
     the owner can confirm it in the Upstash console.
   - A Vercel Hobby limit: tell the owner at once. Going over can pause the
     feature for up to 30 days. Vercel Pro (US$20 a month) is the owner's call.
     Never buy, upgrade or change billing yourself.
4. **Rejected answers.** Run the `triage-misses` skill for each game with misses.
5. **Tiers.** Run `pnpm ops:tiers <slug> --days 7`. If the mix is far from
   35/25/20/12/8 after a week of real plays, adjust that game's tier `maxShare`
   values in `game.json` (lower means rarer) in a PR.
6. **Close the issue** with a summary comment: what you changed (PR links),
   what needs the owner, and anything you left alone.

Health checks: `bash scripts/smoke.sh https://rare-answer-trivia-delta.vercel.app`
and `gh run list --workflow nightly.yml --limit 3`. The nightly export must keep
running; GitHub disables schedules after 60 days without repo activity.
