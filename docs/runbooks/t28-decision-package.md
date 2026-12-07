# T-28 decision package — Next.js cutover

One page for Hazem. Six decisions block
[`nextjs-cutover.md`](nextjs-cutover.md); each has options, a default, what it
costs, and a one-line recommendation. Answer them as a comment on Plane
LLMTELEMET-299; the runbook marks every one of these points `DECISION: Hazem`.

Context, unchanged from plan §12: cutover is day-0 reversible for **14 days**
because both stacks write the same artifacts, to the same directory, with the
same schema — no data migration is involved. The Python dashboard keeps serving
`:8477` through the whole window.

---

### 1. Cutover window time

| Option | Cost |
|---|---|
| **Sun 03:00–04:00 local, 60 min budget** | one lost night's live history detail; nobody is watching dashboards |
| Weekday 22:00–23:00 | more traffic in flight, you are tired if it breaks |
| Best effort, no fixed window | freeze rule and rollback timing become ad hoc — don't |

Consequence of any choice under the default order (option A, runbook §2.2–§2.5):
the Python `live`/`probe` 5 s timers and the 1-minute cron set are stopped at the
**start** of the window, and their Node twins are enabled only after the first
validated Node cycle — so `/life` and `/flow` show a gap of ≤ 2 min and the
1-minute artifacts lose at most one sample. Option B (§2.7 variant) keeps the gap
near zero at the cost of a few minutes in which both stacks write the same files.

**Recommendation: Sunday 03:00, rollback decision due 03:45, window closed 04:00.**

---

### 2. Access path — `:8477` direct, proxy, or new port

| Option | What changes | Rollback |
|---|---|---|
| **A. Swap the port: Next binds `:8477`, `hermes-dash-http` stops** | one `ExecStart` line on the new unit; bookmarks, links and Tailscale hostnames keep working | `systemctl --user start hermes-dash-http.service` — seconds |
| B. Keep `:8481`, put a reverse proxy on `:8477` | new proxy unit + TLS/headers to own and debug | proxy off + Python start |
| C. Leave `:8481`, tell clients to change URL | every saved link/doc breaks; two URLs forever | none needed |

The swap is a *second* binding change at the end of the window, after §3 passes
— it never happens before verification.

**Recommendation: A — swap to `:8477` at the end of the window; clients never see a new URL.**

---

### 3. Collectors during the overlap — who owns the switch, and when

| Option | Cost |
|---|---|
| **A (default, runbook §2.2–§2.5). Stop the Python writers first, save the cron lines, point the Node collectors at the shared dir, run one schema-gated Node cycle, then enable the Node timers, then start the Next app** | ≤2 min gap on the 5 s and 1-minute artifacts, zero minutes of double writing (single-writer rule held throughout) |
| B (runbook §2.7 variant, only if you want the gap near zero). Start the Node writers next to Python, verify, then stop Python | 2–10 min of two writers on the same paths; `pricing-cache.json` is last-writer-wins — acceptable only if explicitly chosen, and never for `pricing` |
| C. Hazem edits crontab and units personally, brain only watches | removes the credential question, adds a human in the loop at 03:00 |

Either way **only one `pricing` writer may exist**: both stacks use
`pricing-cache.json` / `nous-pricing-cache.json` in the reports dir
(`pricing.py`, `fetchCatalog`).

**Recommendation: A — the zero-double-write order the runbook makes the default; B exists only as the labeled overlap variant for a zero-downtime window.**

---

### 4. Rollback trigger — who calls it and on what evidence

Proposed list (runbook §4), any one is sufficient, no consultation:

- any of the ten headline numbers differs from the pre-cutover capture;
- `live-data.json` older than 30 s, or any artifact stale past 2× its cadence —
  measured once the Node timers are enabled (runbook §2.5); the planned ≤ 2 min
  gap of the default order is the only exception;
- any 5xx, dead SSE feed, or console error on a headline page;
- any collector exit non-zero or schema error in a log;
- Node timers not firing for 2 consecutive cycles.

| Option | Cost |
|---|---|
| **A. The engineer at the keyboard declares it, ≤10 min after the first signal** | a false rollback costs one night |
| B. Hazem must confirm | minutes of drift while waiting; worse than the rollback |

**Recommendation: A, with the list above unchanged — tighten it if you want, do not loosen it.**

---

### 5. 14-day cleanup authority

| Option | Cost |
|---|---|
| **A. Hazem signs the cleanup PR; the brain writes and tests it** | one review cycle, no surprise deletions |
| B. Brain signs off on parity evidence alone | risk of deleting something parity never covered (Hive, dashboard build) |
| C. Keep Python indefinitely | two stacks, double cron noise, no reason to have cut over |

**Recommendation: A. Rule: anything the parity harness does not prove equal does not get deleted.**

---

### 6. Hive — the one precondition that is red today

`docs/qa/hive-parity-h8.md` currently records **9 FAIL rows** and `apps/web/app/`
has **no `hive` route**, so the Hive page is not ported (plan T-10..T-14).

| Option | Cost |
|---|---|
| A. Block the cutover until the Hive port is green (runbook §1.3) | cutover waits on T-10..T-14 |
| B. Cut over without Hive, keep the Python server alive | `serve.py` + `hermes-dash-http` never retire — defeats the migration |
| **C. Cut over without Hive, point the Hive nav entry at the standalone Hive (`:8790`) and track the port as its own ticket** | one URL outside the dashboard until the port lands |

**Recommendation: C — it keeps the retirement path intact and costs one nav link.**

---

### Answer block (paste into LLMTELEMET-299)

```
1 window:      ____ (rec: Sun 03:00-04:00)
2 access:      ____ (rec: A, swap to :8477)
3 collectors:  ____ (rec: A, stop Python first)
4 rollback:    ____ (rec: A as listed)
5 cleanup:     ____ (rec: A, Hazem signs)
6 hive:        ____ (rec: C, nav -> :8790)
```
