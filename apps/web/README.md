# apps/web — Next.js dashboard (migration scaffold, tracked as an open ticket)

Next.js 15 (App Router) + TypeScript (`strict: true`) dashboard app from
`docs/plans/node-nextjs-migration.md` §4. Scaffold only: the shell, theme
tokens, nav, feeds, collectors and page ports arrive in T-1..T-28.

**The Python app is untouched and stays live** (`hermes-dash-http` on :8477)
until the plan §12 cutover with the owner's explicit OK.

## Ports (plan §4)

| Port | What |
|---|---|
| 8477 | Python dashboard (deployed, unchanged) |
| 8480 | `npm run dev` — Next dev server |
| 8481 | `npm run start` — Next prod preview |
| 8790 | standalone Hive (outside this repo) |

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | dev server on :8480 |
| `npm run build` | `next build` |
| `npm run start` | prod preview on :8481 (needs a build first) |
| `npm run lint` | ESLint (flat config, `next/core-web-vitals` + `next/typescript`) |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run test` | vitest (jsdom) unit tests |
| `npm run test:parity` | T-19 serve.py response/status diff harness (Python oracle) |
| `npm run test:e2e` | Playwright smoke (system Chrome channel) |

## Loopback-only write endpoints

`POST /api/settings` and `POST /api/refresh` are guarded by a loopback peer
check. Next route handlers cannot see the TCP socket peer, so the app assumes
peer `127.0.0.1` unless `LLM_TELEMETRY_PEER_IP` is set. Bind the Next app to
loopback when it is not behind a trusted proxy:

```sh
npm run start -- -H 127.0.0.1   # next start -p 8481 -H 127.0.0.1
```

Client-supplied `x-forwarded-for` and `x-real-ip` headers are ignored by
default, so a spoofed loopback value cannot pass the guard. Only when the app
really runs behind a trusted reverse proxy, set `LLM_TELEMETRY_TRUST_PROXY=1`
(`true`, `yes` and `on` are also accepted, case-insensitively). In that mode
the rightmost `x-forwarded-for` hop is treated as the trusted proxy and the
address immediately to its left is used as the peer; `x-real-ip` is consulted
only in this mode. Set `LLM_TELEMETRY_PEER_IP` to the proxy's address when the
route cannot otherwise derive a reliable direct peer.

## Bundle weight budget

`next build` output is metered by `tests/unit/bundle-weight.test.ts` (ported
from `tests/test_page_weight.py` in T-26). Sizes are gzipped bytes, i.e. what
`next build` prints as "First Load JS". The budgets live in `ROUTE_BUDGETS_KB`
in that test:

| What | Today | Budget |
|---|---|---|
| Heaviest route (`/`) first-load JS | 121 KiB | 140 KiB |
| Other page routes (as tabulated) | 101–119 KiB | 120–135 KiB |
| API routes + `/[view]` (default) | 101 KiB | 120 KiB |
| All route CSS, gzipped | 21 KiB | 40 KiB |

Growth beyond a budget is a decision: trim it, or raise the constant **and**
this table in the same commit. The test skips (with a visible skip) only when
`.next` is absent — never when a build exists.

## QA bug-report widget

The shared `@beinno/qa-widget` is mounted in the root layout and served at
`/api/qa-report/[action]` (`config`, `format`, `submit`, `transcribe`). It is off
unless `QA_WIDGET_ENABLED=1`. This app has no user sessions: on dev/test sites run
it with `QA_ALLOW_ANONYMOUS=1` and a `QA_ANON_SECRET`, or configure
`QA_REPORTER_EMAIL_HEADER` / `QA_REPORTER_ID_HEADER` for a trusted proxy identity
and use `QA_ALLOWED_EMAILS`. See `apps/web/.env.example` for the Plane and
LLM/STT variables.

## Report-data endpoints

`GET /api/sessions/[profile]/[id]` serves the raw bytes of
`<reports>/sessions/<profile>/<id>.json` (the `.json` suffix on `id` is
optional). `GET` and `HEAD /api/data/[name]` serve the allowlisted artifacts
`live-data.json`, `analytics-data.json`, `logs-data.json`, `quota-data.json`,
`router-data.json`, `transcripts.json`, `rankings-data.json`,
`kanban-data.json`, `costs-data.json` and `ollama-data.json`. The reports
directory comes from the shared `lib/live-feed/artifacts.ts` resolver
(`LLM_TELEMETRY_REPORTS_DIR` or config), not a second implementation.

Every response carries the Python server's no-cache headers
(`Cache-Control: no-store, no-cache, must-revalidate, max-age=0`,
`Pragma: no-cache`, `Expires: 0`); served files also carry
`Content-Type: application/json`, `Content-Length` and a `Last-Modified` in
the same format as `SimpleHTTPRequestHandler`. Paths are confined to the
reports directory: empty, dotted, slash/backslash-bearing, NUL-bearing,
absolute and outward-symlinked segments are refused.

**Intentional 404 difference:** `SimpleHTTPRequestHandler` returns an HTML
error page with `Content-Type: text/html;charset=utf-8` for a missing or
rejected file. These routes return HTTP 404 with
`Content-Type: application/json` and the body `{"error": "not found"}` so
Next clients get a predictable JSON error. The no-cache headers and status
match Python; the parity harness asserts this documented body/Content-Type
divergence explicitly.

This package is an npm workspace member of the repo root
(`npm ci` at the repo root installs it). New npm dependencies may only be
added inside `apps/web`, pinned exactly, with the root `package-lock.json`
committed. The `tests/` package stays standalone (`npm ci --prefix tests`).
