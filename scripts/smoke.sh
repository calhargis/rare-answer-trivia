#!/usr/bin/env bash
# Smoke test a deployment: `/` and today's puzzle API for every game must return 200.
# Usage: bash scripts/smoke.sh <base-url>
set -euo pipefail
base="${1:?usage: smoke.sh <base-url>}"
today="$(date -u +%F)"
fail=0

check() {
  local url="$1" code
  code="$(curl -sS -o /dev/null -w '%{http_code}' --retry 3 --retry-delay 5 --retry-all-errors "$url" || true)"
  echo "$code $url"
  [ "$code" = "200" ] || fail=1
}

check "$base/"
# Guard against testing someone else's site: the home page must name this app.
if ! curl -sS --retry 3 "$base/" | grep -q "Rare-answer trivia"; then
  echo "FAIL $base/ does not look like this app"
  fail=1
fi
if [ -d games ]; then
  for dir in games/*/; do
    slug="$(basename "$dir")"
    case "$slug" in _*) continue ;; esac
    launch="$(node -p "require('./${dir}game.json').launchDate")"
    check "$base/$slug"
    if [[ "$today" < "$launch" ]]; then
      # Not launched: the API must know the game and refuse the day.
      body="$(curl -sS --retry 3 "$base/api/$slug/day/$today" || true)"
      if [ "$body" = '{"error":"before launch"}' ]; then
        echo "ok  $base/api/$slug/day/$today (launches $launch)"
      else
        echo "FAIL $base/api/$slug/day/$today: expected before launch, got $body"
        fail=1
      fi
    else
      check "$base/api/$slug/day/$today"
    fi
  done
fi
exit "$fail"
