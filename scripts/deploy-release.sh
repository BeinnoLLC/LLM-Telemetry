#!/bin/bash
# Deploy a tested commit of this repo on a server that runs it from a git checkout.
# Usage: deploy-release.sh [ref]   (default origin/main). Install a copy outside the checkout and run it
# from a timer with APP set. A commit that fails its tests or health check is not retried.
set -euo pipefail

main() {
  local app=${APP:?set APP to the checkout} ref=${1:-origin/main}
  # Validate that APP is a git checkout
  if [ ! -d "$app" ] || [ ! -d "$app/.git" ]; then
    echo "APP must be a git checkout" >&2
    exit 1
  fi
  local unit=${UNIT:-llm-telemetry-web.service} url=${URL:-http://127.0.0.1:8477/dashboard.html}
  local require=${REQUIRE:-} state=${STATE:-$app/.local/deploy} py=$app/.venv/bin/python
  mkdir -p "$state" "$app/.worktrees"
  exec 9>"$state/lock"; flock -n 9 || return 0
  cd "$app"
  git fetch -q --prune origin
  local sha prev cand=$app/.worktrees/deploy-candidate
  sha=$(git rev-parse --verify "$ref^{commit}")
  [ "$sha" = "$(cat "$state/deployed" 2>/dev/null)" ] && return 0
  [ "$sha" = "$(cat "$state/failed" 2>/dev/null)" ] && return 0
  if [ -n "$require" ] && ! git grep -q -- "$require" "$sha" -- src; then
    echo "held: ${sha:0:9} has no $require, so it would drop code this server runs"; return 0
  fi

  git worktree remove --force "$cand" 2>/dev/null || true
  git worktree add -q --detach -f "$cand" "$sha"
  local home=$state/test-home; rm -rf "$home"; mkdir -p "$home"
  if ! (cd "$cand" && env -i HOME="$home" PATH="/usr/local/bin:/usr/bin" PYTHONPATH="$cand/src" \
        timeout 900 "$py" -m pytest -q -p no:cacheprovider >"$state/test.log" 2>&1); then
    echo "$sha" >"$state/failed"; echo "tests failed for ${sha:0:9}: $state/test.log"
    git worktree remove --force "$cand"; return 1
  fi
  git worktree remove --force "$cand"; rm -rf "$home"

  prev=$(git rev-parse HEAD)
  git diff HEAD >"$state/pre-deploy.patch"
  git stash push -q -u -m "pre-deploy" || return 1
  switch_to "$sha" "$prev"
  if healthy; then echo "$sha" >"$state/deployed"; echo "deployed ${sha:0:9} (was ${prev:0:9})"; return 0; fi
  echo "health check failed for ${sha:0:9}, rolling back to ${prev:0:9}"
  echo "$sha" >"$state/failed"
  switch_to "$prev" "$sha"
  git stash pop -q || return 1
  [ -s "$state/pre-deploy.patch" ] && git apply "$state/pre-deploy.patch"
  systemctl --user restart "$unit"
  return 1
}

switch_to() {  # <new> <old>
  git checkout -q -f --detach "$1"
  git diff --quiet "$2" "$1" -- pyproject.toml || "$py" -m pip install -q -e "$app"
  systemctl --user restart "$unit"
}

healthy() {
  "$app/.venv/bin/llm-telemetry" --help >/dev/null 2>&1 || return 1
  # the dashboard is a static file, so also run a collector: a oneshot unit fails here if the new code fails
  [ -z "${HEALTH_UNIT:-}" ] || systemctl --user start "$HEALTH_UNIT" || return 1
  local _
  for _ in $(seq 30); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$url")" = 200 ] && return 0
    sleep 2
  done
  return 1
}

main "$@"
