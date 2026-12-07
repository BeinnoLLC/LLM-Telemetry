# T-28 (LLMTELEMET-299) cutover rehearsal: rollback drill + dual-run soak

Worktree: `$HOME/workspace/beinno/LLM-Telemtry/.worktrees/t-28-drill`, branch `feat/t-28-drill` (base origin/main `1e5e458`).
Note: `docs/plans/node-nextjs-migration.md` (§7, §12) is not present in this checkout; the drill follows the task brief and `packages/collectors/README.md` (single-writer rule).

Production was never touched: no restart/stop of `hermes-dash-http.service`, no cron edit, nothing written to `reports/` or `$HOME/.hermes/reports`.

## 1. Rollback drill (2026-12-07, EET)

Baseline before Node came up:

```
2026-12-07T09:40:25+02:00
py / 200                       # curl localhost:8477/
ActiveState=active
MainPID=6590                   # systemctl --user show -p MainPID hermes-dash-http.service
```

Build: `cd apps/web && npm run build` exit 0. Start: `npm start` (= `next start -p 8481`).

Node up:

```
2026-12-07T09:41:17+02:00
next npm PID 977516; listener: pid=977682
node / 200                     # curl localhost:8481/
node /api/health {"status":"ok","service":"llm-telemetry-prod","version":"0.0.0"} 200
py / 200                       # curl localhost:8477/
ActiveState=active
MainPID=6590                   # unchanged
```

Rollback (SIGTERM to the Next server and its npm parent):

```
2026-12-07T09:41:27+02:00
node / after stop: 000         # connection refused
8481 not listening
next processes gone
py / 200
ActiveState=active
MainPID=6590                   # unchanged throughout
```

Result: Node brought up on :8481 and served `/` and `/api/health` with 200; Python :8477 served 200 at every step; `hermes-dash-http.service` MainPID stayed 6590; Node taken back down cleanly.

## 2. Dual-run soak

Script: `scripts/soak-dualrun.mjs`. Each cycle runs every case of the parity harness
(`packages/collectors/parity`, reused via its built `runCase`) with the Python producer and the
Node collector on the same inputs, into a shadow dir `reports-node/shadow/cycle-<n>/`
(`LLM_TELEMETRY_NODE_REPORTS_DIR` is pointed there; the script refuses a dir inside the real
reports dirs). It appends one line per cycle to `reports-node/soak-log.jsonl`
(`{ts, cycle, artifactsCompared, artifactsIdentical, bytesIdentical, divergences[]}`).
`artifactsIdentical` uses the harness's normalized structural diff; `bytesIdentical` counts raw
byte-equal files and is expected to be 0, since run-stamp timestamps differ per producer.

Verification run (`node scripts/soak-dualrun.mjs`, exit 0):

```
{"ts":"2026-12-07T07:40:20.211Z","cycle":1,"artifactsCompared":11,"artifactsIdentical":11,"bytesIdentical":0,"divergences":[]}
```

### First soak (PID 979338), stopped

The first 24h soak (launched 09:41:42+02:00 at d2e6249, PID 979338) ran every case in one
process. The ingest case is single-shot per process (pid-scoped db name, analyticsStore
singleton), so cycle 2+ would report `ingest: unable to open database file` (10/11). It was
stopped. Captures: `t28-soak-prev-d2e6249.jsonl` (its log), `t28-soak-before-fix.jsonl`
(3-cycle reproduction: 11/11, 10/11, 10/11).

### Fix: one child process per cycle

Each cycle now runs in a fresh `node scripts/soak-dualrun.mjs --child-cycle <n>` process.
3-cycle proof (`--cycles 3`, exit 0) in `t28-soak-after-fix.jsonl`: 11/11 on all three cycles.

### 24h soak (current)

Launched 2026-12-07T10:07:40+02:00 (previous log moved to `reports-node/soak-log.pre-fix.jsonl`):

```
nohup node scripts/soak-dualrun.mjs --interval 1h --cycles 24 >> reports-node/soak-stdout.log 2>&1
PID 1236925
log: reports-node/soak-log.jsonl   (stdout: reports-node/soak-stdout.log)
first cycle: {"ts":"2026-12-07T08:07:50.387Z","cycle":1,"artifactsCompared":11,"artifactsIdentical":11,"bytesIdentical":0,"divergences":[]}
```

`reports-node/` is gitignored. The 24h report is read later from the log above.
