#!/usr/bin/env bash
# CI check for "adding a game needs no engine edits": scaffold a game into a
# throwaway games root, give it content, schedule, validate, build, serve, and
# request its pages. Nothing is written into the repo's games/ folder.
set -euo pipefail
work="$(mktemp -d)"
root="$work/games"
port=3300
trap 'kill "${server:-0}" 2>/dev/null || true; rm -rf "$work"' EXIT

cp -R tests/fixtures/games "$root"
cp -R games/_template "$root/_template"
pnpm -s new-game ci-smoke --name "CI Smoke" --tagline "Scaffolder smoke test." \
  --motif stage --launch 2027-01-01 --prefix cs --root "$root"

# Content: the demo's non-draft prompts under new ids, and a smaller day.
rm "$root/ci-smoke/prompts/"*.json
for f in tests/fixtures/games/demo/prompts/dm-000[1-9].json; do
  id="cs-$(basename "$f" .json | cut -d- -f2)"
  node -e 'const fs=require("fs");const p=JSON.parse(fs.readFileSync(process.argv[1]));p.id=process.argv[2];fs.writeFileSync(process.argv[3],JSON.stringify(p,null,2));' \
    "$f" "$id" "$root/ci-smoke/prompts/$id.json"
done
node -e 'const fs=require("fs");const f=process.argv[1];const g=JSON.parse(fs.readFileSync(f));g.promptsPerDay=3;g.reuseCooldownDays=3;delete g.openPrompts;fs.writeFileSync(f,JSON.stringify(g,null,2));' \
  "$root/ci-smoke/game.json"

pnpm -s content:schedule ci-smoke --days 30 --root "$root"
pnpm -s content:validate ci-smoke --today 2027-01-10 --root "$root"

GAMES_DIR="$root" pnpm -s exec next build >/dev/null
GAMES_DIR="$root" REDIS_MOCK=1 ALLOW_TEST_CLOCK=1 TEST_NOW=2027-01-10T15:00:00Z \
  pnpm -s exec next start --port "$port" >"$work/server.log" 2>&1 &
server=$!
for _ in $(seq 1 30); do curl -sf "http://127.0.0.1:$port/" >/dev/null && break; sleep 1; done

fail=0
expect() { # url, text
  if curl -sf "$1" | grep -q "$2"; then echo "PASS $1"; else echo "FAIL $1 (no \"$2\")"; fail=1; fi
}
expect "http://127.0.0.1:$port/" "CI Smoke"
expect "http://127.0.0.1:$port/ci-smoke" "CI Smoke"
expect "http://127.0.0.1:$port/ci-smoke/about" "Scaffolder smoke test."
expect "http://127.0.0.1:$port/api/ci-smoke/day/2027-01-10" '"puzzleNumber":10'
exit "$fail"
