# Next.js cutover and rollback runbook

Executable runbook for migration plan §12
([`docs/plans/node-nextjs-migration.md`](../plans/node-nextjs-migration.md), task
T-28, Plane LLMTELEMET-299). Every command below was checked against the tree at
`1e5e458` — against `package.json` scripts, `systemd/*.service`, the collector
CLI (`packages/collectors/src/cli.ts`), the deployed units on the host and the
Python CLI (`src/llm_telemetry/cli.py`). Nothing here is invented.

**Status of this document:** written; the *rehearsal evidence* and the *24 h soak
report* it requires are still pending (plan §10 T-28). Precondition P3 (Hive) is
**red today** — see §1.3. The cutover must not start until every gate in §1 is
green.

Read [`t28-decision-package.md`](t28-decision-package.md) first; six points in
this runbook are marked `DECISION: Hazem` and are not executable without an
answer.

---

## 0. Ground truth (re-check at the top of every window)

```bash
REPO="$HOME/workspace/beinno/LLM-Telemtry"      # the deployed checkout
cd "$REPO" && git fetch origin && git status --short && git rev-parse --short HEAD
node -v                                          # must be >= 24 (apps/web engines)
llm-telemetry doctor | grep -E 'reports dir|profiles|batch'
```

| Fact | Value / where it comes from |
|---|---|
| Live Python dashboard | `hermes-dash-http.service`, port **8477**, `ExecStart=.../.venv/bin/llm-telemetry serve 8477` (unit lives in the user config, not in this repo — `docs/setup-and-deploy.md`) |
| Next dev / prod preview | **8480** / **8481** (`apps/web/package.json`: `dev`, `start`) |
| Reports dir (shared artifacts) | whatever `llm-telemetry doctor` prints (`~/.hermes/reports` on the maintainer host) — never hard-code it, the deployed config decides (plan §14.6) |
| Python CLI | `$HOME/.local/bin/llm-telemetry` (the `%h/.local/bin` path the systemd units use) |
| Node collector CLI | `node packages/collectors/dist/cli.js <command>` after `npm run build -w @llm-telemetry/collectors` |
| Node-side schema gate | write-time only: `writeArtifact()` validates before any bytes are written (`packages/collectors/src/artifactWriter.ts`) |
| Shared-writer switch | `LLM_TELEMETRY_SHARED_REPORTS=1` — the deliberate cutover flag that lets the Node writer into the Python reports dir (`artifactWriter.ts:60,72`) |

Set these once per shell for the whole window:

```bash
export REPO="$HOME/workspace/beinno/LLM-Telemtry"
REPORTS="$(llm-telemetry doctor | sed -n 's/.*reports dir *//p')"
echo "reports_dir=$REPORTS"
export WIN="$HOME/t28-window-$(date +%F)"        # evidence dir for this window
mkdir -p "$WIN"
```

---

## 1. Preconditions — all must be green

Each row is a gate. "Proof" is the command or ticket that proves it; a
screenshot or a worker's claim is not proof.

### 1.1 P1 — collector parity harness green

```bash
cd "$REPO"
npm ci                                              # root workspace install
npm run build -w @llm-telemetry/collectors          # dist/ + parity/dist/
npm run parity                                      # all cases, exit 0 = identical
npm run parity -- --self-test                       # exit 0 = a seeded mismatch was detected
```

Pass = every command exits 0 and `npm run parity` prints no field-level diff.
`npm run parity` is the root script that runs `packages/collectors/parity/dist/parity/cli.js`
(`package.json`). Cases covered: live, analytics, ollama, router, quota, logs,
transcripts, rankings, timeline, ingest (`packages/collectors/parity/README.md`).

### 1.2 P2 — UI number diff clean

```bash
cd "$REPO"
node scripts/run-tests.mjs          # apps/web vitest, apps/web parity, leak gate, pytest
npm run test:e2e -w apps/web        # Playwright smoke on the built app
```

`scripts/run-tests.mjs` is the successor to `tests/run-all.js` and sets
`LLM_TELEMETRY_PARITY_PYTHON` itself, so it works from a `.worktrees/<id>`
checkout. It stops at the first failing section; `--keep-going` runs all four.
Pass = `all sections passed` and Playwright green.

### 1.3 P3 — Hive §6 checklist — **BLOCKED today**

```bash
cd "$REPO"
grep -c '| FAIL' docs/qa/hive-parity-h8.md      # must be 0
ls apps/web/app/hive                            # must exist (the Next Hive route)
```

Current evidence: `docs/qa/hive-parity-h8.md` records **9 FAIL rows** (F7, F8,
F10, F14, F17, F18 and their follow-ups) and `apps/web/app/` has **no `hive`
route**, so the Hive page is not ported yet (plan T-10..T-14). Checklist source
is `docs/plans/hive-tab.md` §6. **Cutover cannot proceed while this is red** —
either the Hive work lands, or Hazem explicitly cuts Hive out of the cutover
scope (`DECISION: Hazem`, decision 6 in the package).

### 1.4 P4 — 24 h dual-run soak without divergence

Run both servers against the **same** reports dir and sample the numbers. The
sample script below is the whole procedure; keep the output in-repo as
`docs/qa/t28-soak-<date>.md` (or attach it to the Plane ticket) so the gate has
evidence.

```bash
# once: build + start the Next app next to the untouched Python one
cd "$REPO"
npm run build -w apps/web
LLM_TELEMETRY_REPORTS_DIR="$REPORTS" npm run start -w apps/web -- -H 127.0.0.1 &
# sample every 15 min for 24 h (96 samples); $KPI is defined in §3.1
KPI=...   # paste the jq program from §3.1
for i in $(seq 96); do
  printf '%s\t' "$(date -Is)"
  curl -s --max-time 60 "http://127.0.0.1:8477/analytics-data.json" | jq -c "$KPI"
  printf '\t'
  curl -s --max-time 60 "http://127.0.0.1:8481/api/data/analytics-data.json" | jq -c "$KPI"
  sleep 900
done | tee "$WIN/soak.tsv"
```

Pass = left and right JSON identical on every line, no `null`/`n/a` regressions,
and no 5xx in the Next server log for the 24 h. Both endpoints are verified to
exist: the Python server serves the reports dir at `/` (`/analytics-data.json`
returns 200), the Next app serves the allowlisted artifacts under `/api/data/`
(`apps/web/README.md`).

### 1.5 P5 — guards green

```bash
cd "$REPO"
npm run lint                                  # js, css, inline-sized, spacing, elevation, design-tokens
node tests/check_qt_ball_provider_icons.js    # provider SVGs, never letters (AGENTS.md hard rule)
node scripts/check-leaks.mjs                  # no sample/fixture carries identifying data
npm run typecheck -w apps/web                 # tsc --noEmit, strict
```

All exit 0. The provider-icon guard is non-negotiable (AGENTS.md): if it fails,
fix the rendering, never loosen the guard.

### 1.6 P6 — Hazem's explicit OK

`DECISION: Hazem` — recorded as a comment on Plane LLMTELEMET-299. No command
proves this; the ticket comment is the evidence. Both P3 exception (if used) and
§6 decisions must be written down in the same comment.

### 1.7 P7 — one clean Python cycle recorded *before* any change

```bash
llm-telemetry doctor
llm-telemetry dashboard >/dev/null && llm-telemetry live && llm-telemetry probe
llm-telemetry analytics && llm-telemetry router && llm-telemetry quota \
  && llm-telemetry logs && llm-telemetry costs && llm-telemetry rankings \
  && llm-telemetry transcripts && llm-telemetry session-timeline
echo "rc=$?"
```

Proves the Python side is healthy at the moment of freeze, so a later failure is
attributable to the cutover and not to pre-existing damage.

---

## 2. Change window

Total: ~45 min (default) or ~60 min (overlap variant, §2.7). Every step records
evidence into `$WIN`. If a step's `ABORT` condition hits, jump to §4 (rollback) —
do not improvise.

**The order is part of the contract.** The default path is the
zero-double-write order of package decision 3 (option A, the recommended
default):

1. §2.2 stop the Python writers and save the cron lines — no writer runs at all;
2. §2.3 point the Node collectors at the shared reports dir;
3. §2.4 one full Node cycle, schema-gated at write time;
4. §2.5 enable the Node timers — the Node side now owns the cadence;
5. §2.6 build and start the Next app next to the still-serving Python server;
6. §3 verify, then the app switch of decision 2, if that option was chosen.

At no point in that path do two writers own the same artifact, and the
single-`pricing`-writer rule is never broken. The price is one planned gap of
≤ 2 min on the 5 s and 1-minute artifacts between §2.2 and §2.5. Only §2.7 — the
explicitly labeled alternative — inverts steps 1 and 3–4 to buy a zero-downtime
window, and only when that variant was chosen on purpose.

### 2.1 Freeze and record the baseline

```bash
cd "$REPO"
git rev-parse HEAD  | tee "$WIN/python-sha.txt"      # the deployed Python commit
llm-telemetry doctor | tee "$WIN/doctor-before.txt"
( cd "$REPORTS" && find . -maxdepth 2 -name '*.json' -print0 | sort -z \
    | xargs -0 sha256sum ) > "$WIN/artifacts-before.txt"
cp "$REPORTS/quota-history.json" "$WIN/" 2>/dev/null
crontab -l > "$WIN/crontab.before"
systemctl --user cat hermes-live-export.service  hermes-live-export.timer \
  hermes-ollama-probe.service hermes-ollama-probe.timer > "$WIN/units-before.txt"
```

Also capture the ten headline numbers (§3.1) and screenshots of `/`, `/usage`,
`/cost`, `/life`, `/flow` at 1920×1080 **before** anything changes. There is no
`/hive` route to capture: `apps/web/app/` has no `hive` route until P3 (§1.3) is
green, and the standalone Hive on `:8790` is out of scope (Appendix B).

Freeze rule: no merges to `main` during the window; no `git pull` in `$REPO`
until §3 passes.

`DECISION: Hazem` — the window time (package decision 1). A quiet hour matters:
the per-minute cron cycle and the 5 s live/probe timers keep running until §2.2
stops them, and §2.2 is the first step that changes anything on the host.

### 2.2 Stop the Python writers and save the schedule — default step 1

This is the default order (package decision 3, option A): the Python writers stop
**first**, so nothing else owns the artifacts while the Node cycle proves itself.
Cost: a planned gap of ≤ 2 min on the `live`/`probe` (5 s) and 1-minute
artifacts between this step and §2.5.

Scheduled Python writers on the maintainer host (verified live; the cron copy
lives outside the repo, which is why it is saved in §2.1):

| What | Where | Cadence |
|---|---|---|
| `dashboard` + `quota` + `live` + `logs` + `costs` + `rankings` + `transcripts` + `session-timeline` | crontab: `* * * * * $HOME/.hermes/bin/refresh-dashboard.sh` | 1 min |
| `pricing --force` | crontab: `17 */6 * * * ... pricing.py --force` | 6 h |
| `quota` + history | crontab: `0 * * * * ... quota-refresh.sh` | 1 h |
| `live` | `hermes-live-export.timer` → `llm-telemetry live` | 5 s |
| `probe` | `hermes-ollama-probe.timer` → `llm-telemetry probe` | 5 s |

```bash
systemctl --user stop    hermes-live-export.timer hermes-ollama-probe.timer
systemctl --user disable hermes-live-export.timer hermes-ollama-probe.timer
systemctl --user is-active hermes-live-export.timer hermes-ollama-probe.timer  # both: inactive
crontab -l > "$WIN/crontab.before-stop"    # must be identical to $WIN/crontab.before
crontab -e     # comment the three collector lines; save. Restore file: $WIN/crontab.before
crontab -l | grep -E '^[^#]*(refresh-dashboard|pricing|quota-refresh)' || echo "no active python collector lines"
```

Expected: `inactive` twice, then `no active python collector lines`. The
`pricing` cron line is commented here as well — `pricing-cache.json` /
`nous-pricing-cache.json` are the one pair of artifacts both stacks write, and
§2.4 does not run a Node `pricing` at all (`DECISION: Hazem`, package decision 3).

ABORT: a Python collector still fires after this step
(`journalctl --user -u hermes-live-export.service -n 5 --no-pager` shows a run
timestamped after the `disable`). Nothing has been written by Node yet, so the
rollback here is only §4 steps 2–3 (`crontab "$WIN/crontab.before"` and the two
`enable --now`s) — no artifact can be inconsistent.

### 2.3 Point the Node collectors at the shared reports dir — default step 2

```bash
cd "$REPO"
export LLM_TELEMETRY_SHARED_REPORTS=1
export LLM_TELEMETRY_NODE_REPORTS_DIR="$REPORTS"
node packages/collectors/dist/cli.js config | jq -r '.reports_dir, .node_reports_dir'
```

Expected: both print the deployed reports dir. Without
`LLM_TELEMETRY_SHARED_REPORTS=1` the writer refuses the Python dir outright
(`assertSafeOutDir`, single-writer rule) — that refusal is a feature, not a bug
to work around. On the default path the refusal cannot mask a double write
anyway: the Python writers were stopped in §2.2.

### 2.4 One full Node cycle, schema-gated at write time — default step 3

```bash
cd "$REPO"
for c in live probe analytics router quota logs costs rankings \
         transcripts session-timeline ingest; do
  echo "== $c"; node packages/collectors/dist/cli.js "$c" || { echo "FAIL $c"; break; }
done | tee "$WIN/node-cycle.log"
node tests/check_schema.js                        # reading side of the shared contract
PYTHONPATH=src "$REPO/.venv/bin/python" \
  -m llm_telemetry.schema_check                    # same four schemas, Python side
```

Notes, all verified in the code:

- `node packages/collectors/dist/cli.js --help` is the authoritative
  "what is ported" list: only `dashboard`, `serve` and `doctor` may carry
  `[not yet ported: …]`. Anything else showing that marker is a rollback
  condition, not something to work around.
- `dashboard` and `doctor` are **stubs** in the Node CLI (`dashboard` is replaced
  by `next build`; `serve` by the Next app). Do not call them and do not treat
  their exit 1 as a collector failure.
- `pricing` (6 h cadence) is deliberately **not** in the loop above: both stacks
  write the *same* `pricing-cache.json` / `nous-pricing-cache.json` file names in
  the reports dir (`src/llm_telemetry/pricing.py`, `packages/collectors/src/pricingFetch.ts`).
  Its Python cron line was commented out in §2.2; the Node `pricing` is enabled
  with the rest of the cadence only after §3 is green (`DECISION: Hazem`,
  package decision 3).
- `node tests/check_schema.js` and `python -m llm_telemetry.schema_check` validate
  the committed samples (`examples/reports/`), not the production dir: the
  production gate is the write-time check that just ran, per command.
- `ingest` writes the Node analytics DB; it is the only step that touches
  `better-sqlite3`. If it fails, stop — that is a rollback condition, not
  something to retry mid-window.

ABORT: any command exits non-zero, or `.tmp` files are left behind in `$REPORTS`
(`find "$REPORTS" -name '*.json.tmp'`).

Staleness during this step is expected and is **not** a §4 trigger: the Python
5 s writers are already off (§2.2), so `live-data.json` ages until the Node
timers take over in §2.5. The "older than 30 s" rollback clock starts when §2.5
completes.

### 2.5 Enable the Node timers — default step 4, the Node side takes the cadence

The templates are files only until now (`packages/collectors/scheduler/README.md`):

```bash
cd "$REPO"
export REPO="$PWD"
# 1) render the templates: real node path, real checkout, shared reports dir
NODE_BIN="$(command -v node)"
for u in llm-telemetry-node-live llm-telemetry-node-probe; do
  sed -e "s#/usr/bin/node#$NODE_BIN#" \
      -e "s#%h/workspace/beinno/LLM-Telemtry#$REPO#" \
      -e "s#^Environment=LLM_TELEMETRY_NODE_REPORTS_DIR=.*#Environment=LLM_TELEMETRY_NODE_REPORTS_DIR=$REPORTS#" \
      "packages/collectors/scheduler/systemd/$u.service" > "$WIN/$u.service"
  # the shared-reports switch is mandatory inside this window — the templates
  # ship without it (single-writer rule); with it the Node writer may use the
  # Python dir.
  grep -q '^Environment=LLM_TELEMETRY_SHARED_REPORTS=1' "$WIN/$u.service" \
    || sed -i "/^Environment=LLM_TELEMETRY_NODE_REPORTS_DIR=/a Environment=LLM_TELEMETRY_SHARED_REPORTS=1" "$WIN/$u.service"
done
grep -H '^Environment\|^ExecStart' "$WIN"/llm-telemetry-node-*.service   # review before installing
systemd-analyze verify --user "$WIN/llm-telemetry-node-live.service"     # must not complain about this unit

# 2) install and enable
cp "$WIN"/llm-telemetry-node-*.service "$HOME/.config/systemd/user/"
cp packages/collectors/scheduler/systemd/llm-telemetry-node-*.timer "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable --now llm-telemetry-node-live.timer llm-telemetry-node-probe.timer
systemctl --user list-timers --no-pager | grep llm-telemetry-node
journalctl --user -u llm-telemetry-node-live.service -n 20 --no-pager
sleep 15 && stat -c '%y %n' "$REPORTS/live-data.json"   # must now be < 30 s old
```

The Python writers are already off, so this step is what closes the gap from
§2.2: from here on the 5 s `live`/`probe` cadence is Node's, and the 1-minute
artifacts are Node's again at the next cycle.

ABORT: `live-data.json` still older than 30 s a minute after the timers are
enabled, a `not yet ported` marker, or a schema error in the unit journal.

### 2.6 Build and start the Next app on 8481 — default step 5

```bash
cd "$REPO"
ss -ltn | grep -E ':8481\b' || echo "8481 free"
npm run build -w apps/web
set -a; LLM_TELEMETRY_REPORTS_DIR="$REPORTS"; set +a
npm run start -w apps/web -- -H 127.0.0.1 &
echo $! > "$WIN/next.pid"          # §4 step 5 stops exactly this process
sleep 5
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8481/api/health
curl -s http://127.0.0.1:8481/api/health | jq -c .
```

`-H 127.0.0.1` keeps the write endpoints loopback-only, exactly as
`apps/web/README.md` requires; without it the loopback peer guard cannot be
trusted. **`:8477` is not touched in this step**:

```bash
systemctl --user is-active hermes-dash-http.service     # must still print: active
```

`DECISION: Hazem` — access path (package decision 2): keep `:8481` + proxy, or
swap the port so clients keep `:8477`. The swap is the *last* action of the
window, after §3 is green; it is one unit change (`hermes-dash-http.service`
stops, the Next app serves 8477), and until that decision this runbook only ever
*adds* 8481.

### 2.7 Alternative variant — overlap window (not the default)

> **Do not use this unless it was chosen on purpose.** It applies only when
> Hazem picked package decision 3 option B *and* accepted 2–10 min of two
> writers on the same paths, to avoid the §2.2–§2.5 gap. It is the one path on
> which the "never two writers" rule of Appendix B is knowingly suspended, and it
> is never allowed for `pricing`.

Order in this variant: §2.1 → §2.3 (point the Node collectors at the dir) →
§2.4 (one Node cycle) → §2.6 (Next app on 8481) → §3 verification → *then* §2.2
(stop the Python writers) → §2.5 (enable the Node timers) → §3.1 again.

Rules while the two stacks overlap:

- Leave the three Python cron lines and both 5 s timers running; do **not** run
  `cli.js pricing` until the Python pricing line is commented out in §2.2.
- Both stacks write the same files last-writer-wins; every artifact must still
  parse. After 2 min of overlap, `find "$REPORTS" -name '*.json.tmp'` must print
  nothing.
- The staleness ABORT of §4 does not apply during the deliberate overlap, but
  "two writers, same artifact, same second" does: compare the unit journals and
  `cron.log` before declaring §3 green.

ABORT the variant immediately — stop whatever Node writer is live (the running
cycle, or the timers via §4 step 1) and resume on the default order at §2.2 — if
a `.tmp` file survives a cycle, or if the same artifact is written by both stacks
within one cadence interval.

### 2.8 Verification — do not announce the cutover before §3 is green

Run §3 in full. Ten numbers, both servers, plus the live feed. (The Hive page is
verified only once P3, §1.3, is green; the standalone Hive on `:8790` is out of
scope, Appendix B.)

---

## 3. Verification checklist

### 3.1 The ten headline KPI spot-checks

Six analytics totals, computed exactly as the UI computes them
(`apps/web/lib/home-board/kpis.ts` `analyticsTotals`: calls, inp+outp, cache
ratio, sessions, health ok/fail ratio, market value), plus four live/queue
numbers. Paste this jq program once:

```bash
KPI='
  .profiles | to_entries[] | .key as $p | .value as $v |
  [ $p,
    ($v.rows     | map(.calls // 0) | add),
    ($v.rows     | map((.inp // 0) + (.outp // 0)) | add),
    (($v.rows    | map(.cread // 0) | add) as $c
      | (($v.rows| map(.inp // 0) | add) + $c) as $d
      | if $d > 0 then ($c * 100 / $d | round) else "n/a" end),
    ($v.sessions | map(.sessions // 0) | add),
    (($v.health  | map(.ok  // 0) | add) as $ok
      | ($v.health | map(.fail // 0) | add) as $f
      | if ($ok + $f) > 0 then ($ok * 100 / ($ok + $f) | round) else "n/a" end),
    ($v.rows     | map(.market_value_usd // 0) | add)
  ] | @tsv'
```

Run it against both servers and diff:

```bash
curl -s "http://127.0.0.1:8477/analytics-data.json"          | jq -r "$KPI" > "$WIN/kpi-8477.tsv"
curl -s "http://127.0.0.1:8481/api/data/analytics-data.json" | jq -r "$KPI" > "$WIN/kpi-8481.tsv"
diff -u "$WIN/kpi-8477.tsv" "$WIN/kpi-8481.tsv" && echo "analytics totals identical"
```

| # | Number (UI label, where) | Artifact · field |
|---|---|---|
| 1 | API calls (Usage) | `analytics-data.json` `profiles[].rows[].calls` |
| 2 | Tokens (Usage) | `rows[].inp + rows[].outp` |
| 3 | Cache hit rate (Usage) | `cread / (inp + cread)` |
| 4 | Sessions (Usage) | `profiles[].sessions[].sessions` |
| 5 | Success rate (Usage) | `health[].ok / (ok + fail)` |
| 6 | Est. cost (Cost / Usage) | `rows[].market_value_usd` |
| 7 | Sessions in flight (Home) | `live-data.json` `profiles[].live[]` + `pi_live[]` + agent-live |
| 8 | Agents alive (Home) | `live-data.json` `profiles[].agents[]` where `state == "alive"` |
| 9 | Active alerts (Home) | `analytics-data.json` `profiles[].alerts[]` count |
| 10 | Quota near limit / Router tiers | `quota-data.json` `summary`, `router-data.json` tiers |

Quick checks for 7–9:

```bash
curl -s "http://127.0.0.1:8481/api/data/live-data.json" | jq -r '
  .profiles | to_entries[] |
  [.key, ((.value.live // []) | length),
        ((.value.agents // []) | map(select(.state == "alive")) | length),
        ((.value.agents // []) | length)] | @tsv'
curl -s "http://127.0.0.1:8481/api/data/quota-data.json" | jq -c '.summary'
```

Every row must match the pre-cutover screenshot from §2.1 exactly. A single
mismatch is a rollback trigger (§4).

### 3.2 Behaviour checks

```bash
curl -s -N --max-time 5 http://127.0.0.1:8481/api/events/stream | head -c 400   # SSE frames arrive
for p in / /usage /cost /prices /life /flow /sessions /logs /health /router \
         /quota /rankings /kanban /orchestration /detail /settings; do
  printf '%-14s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:8481$p")"
done
curl -s -o /dev/null -w 'python :8477 -> %{http_code}\n' http://127.0.0.1:8477/dashboard.html
```

- Every route 200. A 500 is a rollback trigger. (`/` is served by the catch-all
  `app/[view]` with `live → Home`; there is no `/hive` route yet — add it to the
  loop only once P3 is green.)
- Browser console clean on `/`, `/life`, `/flow`, `/usage` (no console errors, no
  failed requests) at 1920×1080 and 390×844.
- Provider marks are SVGs, never letters (guard P5 + eyeball).
- `systemctl --user is-active hermes-dash-http.service` still `active` and
  `:8477` still serving — rollback depends on it.
- Collector logs: no `not yet ported`, no schema errors, no stack traces in
  `$REPORTS/cron.log` or the node unit journal.

---

## 4. Rollback (valid for 14 days after cutover)

Trigger immediately, with no debate, if any of these happen (`DECISION: Hazem`,
package decision 4):

- any headline number in §3.1 differs from the pre-cutover value;
- `live-data.json` older than 30 s, or any artifact stale past 2× its cadence —
  measured once §2.5 has completed, or at any time in the §2.7 overlap variant
  (the planned §2.2–§2.5 gap of the default order is the one exception, and it
  is bounded by the ABORT in §2.5);
- any 5xx route, a dead SSE feed, or a console error on a headline page;
- a collector exit non-zero, or a schema error in a log;
- Node timers not executing (journal shows no run in 2 cycles).

Restore, in this order:

```bash
cd "$REPO"
# 1) stop the Node writers first, so nothing races the Python ones
systemctl --user disable --now llm-telemetry-node-live.timer llm-telemetry-node-probe.timer
systemctl --user list-timers --no-pager | grep llm-telemetry-node || echo "node timers off"

# 2) restore the cron set byte-for-byte
crontab "$WIN/crontab.before"
crontab -l | grep -E 'refresh-dashboard|pricing|quota-refresh'

# 3) restore the 5 s units
systemctl --user enable --now hermes-live-export.timer hermes-ollama-probe.timer
systemctl --user list-timers --no-pager | grep -E 'hermes-(live-export|ollama-probe)'

# 4) the Python server never stopped; just prove it
systemctl --user is-active hermes-dash-http.service
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8477/dashboard.html

# 5) stop the Next app started in §2.6 and prove the port is closed
if [ -f "$WIN/next.pid" ]; then kill "$(cat "$WIN/next.pid")"; sleep 2; fi        # npm wrapper
ss -ltnp | grep -q ':8481' && pkill -f 'next start -p 8481'                        # next-server child
sleep 2
ss -ltnp | grep ':8481' || echo "8481 closed"
```

Then re-run §3.1 against `:8477` and compare with `$WIN/kpi-8477.tsv`: the
numbers must come back within one cycle (≤ 2 min).

**Why nothing is lost:** both stacks write the *same* artifacts, in the *same*
directory, with the *same* `schema_version`, through the same atomic
`<file>.tmp` + rename convention. No data is copied, transformed, or migrated in
either direction. The Python JSON files written during the window remain valid
Python inputs, and the files the Node writers produced remain valid Node inputs.
`quota-history.json` is an append-only ledger with the same sample shape, so the
history continues across the switch. The only state that is not shared is the
Node analytics DB (`better-sqlite3`, written by `ingest`), which the Python
stack does not read — it can be discarded.

**Rollback limit:** 14 days. After that the post-cutover cleanup (§5) removes the
Python writers and the rollback path, by design — that is the point at which a
"restore the old stack" answer stops being cheap and Hazem's 14-day authority
(`DECISION: Hazem`, package decision 5) lapses.

---

## 5. Post-14-day cleanup

Only after 14 consecutive days of green operation, and only for things the parity
harness proved equivalent.

**Remove:**

| What | Why it is safe |
|---|---|
| Python collectors (`src/llm_telemetry/collect_*.py`, `build_costs.py`, `pricing.py`, `probe_hosts.py`, …) | every one has a Node counterpart proven by `npm run parity` |
| `src/llm_telemetry/serve.py` + `hermes-dash-http.service` | Next serves the artifacts (`/api/data/*`, `/api/sessions/*`) |
| `src/llm_telemetry/web/` (14 JS modules + CSS) | ported pages T-20..T-25 |
| `src/llm_telemetry/build_dashboard.py` and the dashboard HTML build | replaced by `next build` |
| Python test job in CI (`.github/workflows/ci.yml`), per the T-27 follow-up | `scripts/run-tests.mjs` keeps pytest only for what is still Python |
| `scripts/refresh-dashboard.sh` cron line, `pricing.py` cron line | replaced by the Node units/cron |

**Keep (non-negotiable):**

- `src/llm_telemetry/schema/*.schema.json` — the shared payload contract; both
  writers and both readers validate against it.
- The parity harness (`packages/collectors/parity/`) and its fixtures/cassettes —
  it is what proves the contract still holds after any future change.
- `docs/qa/hive-parity-h8.md` + `docs/plans/hive-tab.md` — the Hive done-gate
  evidence.
- This runbook and the decision package.

Anything not proven by the parity harness is **not** deleted. Deletion is a PR
against `main` with the cleanup list above in the body, reviewed before merge —
never a manual `rm` on the host.

---

## 6. Decision points (all `DECISION: Hazem`)

| # | Decision | Where it bites |
|---|---|---|
| 1 | Change-window time | §2.1 freeze |
| 2 | Access path: keep `:8481` + proxy, or swap the port so clients stay on `:8477` | §2.6 |
| 3 | Collectors dedupe timing (default: stop Python first, zero double-writing; variant: overlap) and the single `pricing` writer | §2.2–§2.5 (default), §2.7 (variant) |
| 4 | Rollback trigger criteria — confirm or tighten the list above | §4 |
| 5 | 14-day cleanup authority (who signs off the removal PR) | §5 |
| 6 | Hive scope: block the cutover on P3, or cut Hive out explicitly | §1.3 |

Options, defaults and consequences: [`t28-decision-package.md`](t28-decision-package.md).

---

## Appendix A — artifact ↔ writer map

Both stacks produce these in the shared reports dir; the Python cadences come
from `systemd/*.service`, `scripts/refresh-dashboard.sh` and the deployed units,
the Node command from `packages/collectors/src/cli.ts`.

| Artifact | Python | Node | Cadence | Schema |
|---|---|---|---|---|
| `live-data.json` | `llm-telemetry live` | `cli.js live` | 5 s | `live` |
| `ollama-data.json` | `llm-telemetry probe` | `cli.js probe` | 5 s | `ollama` |
| `analytics-data.json` | `dashboard` (internal) / `analytics` | `cli.js analytics` | 1 min | `analytics` |
| `router-data.json` | `dashboard` (internal) / `router` | `cli.js router` | 1 min / 1 h | `router` |
| `quota-data.json`, `quota-history.json` | `quota` | `cli.js quota` | 1 min + 1 h | — |
| `logs-data.json` | `logs` | `cli.js logs` | 1 min | — |
| `costs-data.json` | `costs` | `cli.js costs` | 1 min | — |
| `rankings-data.json` | `rankings` | `cli.js rankings` | 1 min / 1 h | — |
| `transcripts.json` | `transcripts` | `cli.js transcripts` | 1 min | — |
| `sessions/<profile>/<id>.json` | `session-timeline` | `cli.js session-timeline` | 1 min | — |
| `pricing-cache.json`, `nous-pricing-cache.json` | `pricing --force` | `cli.js pricing` | 6 h | — |
| analytics DB | `ingest` | `cli.js ingest` | — | — |
| `dashboard.html` | `dashboard` | — (replaced by `next build`) | 1 min | — |

## Appendix B — what this runbook deliberately does not do

- It does not change `hermes-dash-http.service`, `:8477`, or any client's URL.
  The port swap is `DECISION: Hazem` (decision 2).
- It does not install, enable, or edit anything until §1 is fully green.
- It does not touch the standalone Hive on `:8790`.
- It does not run two `pricing` writers, two `live` writers, or two `probe`
  writers at the same time — not even for a minute — except inside the
  explicitly labeled overlap variant (§2.7), which exists only for a
  zero-downtime window chosen on purpose. The default path never overlaps.
- It does not delete the Python tree; that is §5, 14 days later, as a reviewed
  PR.
