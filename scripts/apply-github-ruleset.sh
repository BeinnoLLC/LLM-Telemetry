#!/usr/bin/env bash
# Apply .github/rulesets/main-protection.json to BeinnoLLC/LLM-Telemetry.
#
# Usage:
#   scripts/apply-github-ruleset.sh            # dry run (default): print the
#                                              # endpoint and payload, no write
#   scripts/apply-github-ruleset.sh --apply    # create the ruleset via gh api
#   scripts/apply-github-ruleset.sh --help
#
# Dry run is the default and performs no API write. --apply runs
#   gh api -X POST repos/BeinnoLLC/LLM-Telemetry/rulesets --input <json>
# and needs an authenticated gh CLI with admin rights on the repository.
# Authentication is taken from gh's own login; this script never reads or
# prints a token.
set -euo pipefail

REPO="BeinnoLLC/LLM-Telemetry"
ENDPOINT="repos/${REPO}/rulesets"

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
payload="${script_dir}/../.github/rulesets/main-protection.json"

mode="dry-run"
case "${1:-}" in
  "")       ;;
  --apply)  mode="apply" ;;
  -h|--help)
    sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *)
    echo "unknown argument: $1 (use --apply or --help)" >&2
    exit 2
    ;;
esac

if [[ ! -f "$payload" ]]; then
  echo "ruleset payload not found: $payload" >&2
  exit 1
fi
python3 -m json.tool "$payload" >/dev/null

echo "target endpoint: POST ${ENDPOINT}"
echo "payload: ${payload}"
cat "$payload"

if [[ "$mode" == "dry-run" ]]; then
  echo
  echo "dry run: nothing was written. Re-run with --apply to create the ruleset."
  exit 0
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "gh CLI not found on PATH" >&2
  exit 1
fi

echo
echo "applying ruleset to ${REPO} ..."
gh api -X POST "${ENDPOINT}" --input "$payload"
