# Flaky e2e notes

## usage-cost-prices-parity.spec.ts: intermittent React #418 (hydration)

Investigated in T-26 Run I-3 (LLMTELEMET-297) by reading the spec and the
Usage/Cost/Prices components and re-running the spec. App source was not
changed.

### Symptom

The test fails only on its last assertion, `expect(errors).toEqual([])`.
Every parity comparison before it passes. The extra entry is a `pageerror`
from the Next page:

    next: Minified React error #418; ...?args[]=HTML&args[]=

React #418 means the client render did not match the server HTML. Here the
server node is HTML text and the client expected an empty string.

Measured on this branch (production `next build` + `next start`, fixture
reports dir): 1 of 5 runs failed and 2 of 10 failed with `--repeat-each`.

Pitfall seen while measuring: `webServer.reuseExistingServer` is `true`. A
`next start` already on :8481 without `LLM_TELEMETRY_REPORTS_DIR` set to the
fixture gets reused. The spec then fails on every run with real data
mismatches (for example, anthropic 24174 vs 55785). That is a different
failure from #418. Make sure nothing is listening on :8481 before you run it.

### What was ruled out

* **Test-side hydration race.** We tried a test-only fix: before reading or
  clicking, wait until each Next anchor (`cProvDist .uc-point`,
  `tblProv tbody tr`, `pv-tbl tbody tr`) has its React `__reactFiber$` key.
  Polling ran from Node because `page.clock.install` freezes page timers.
  It still failed 2 of 10 runs, so the mismatch happens during hydration
  itself and does not depend on when the test interacts. The change was
  reverted, so the spec is unchanged.
* **Props drift.** The client components (`UsagePanels.tsx`,
  `PriceSheet.tsx`) hydrate from the RSC payload of the same response. Their
  numbers come from server-derived props, such as `sheetAge` passed as a
  number, so the props cannot differ between the server and client render.

### Root-cause hypothesis

Text that depends on the environment is rendered inside a client component
or a component it imports. That text comes out differently on the server and
in the browser:

1. **Clock.** The browser has `page.clock.install({ time: 2026-09-25T13:51:12Z })`
   (frozen). The server uses real wall-clock time. Any `Date.now()` reached
   during a client render can produce different strings on each side. Examples:
   `rtAgo` in `lib/home-board/format.ts`, or the `ago(...)` helpers in
   `lib/usage-cost/prices.ts` and `cost.ts` if a client component calls them
   with a time instead of a precomputed age. The failure is intermittent
   because `ago()` and `rtAgo` round into buckets, so the two strings differ
   only when real time crosses a bucket edge relative to the fixture.
2. **Time zone.** The browser context is `timezoneId: "UTC"`. The `next start`
   process inherits the host time zone. `localDay()` in `lib/usage-cost/cost.ts`
   uses local `getDate()`, so it gives different days near midnight if it is
   reached from a client render.

The empty client-side text (`args[]=`) fits a string that is blank in one
environment, for example `rtAgo` returning `""`, or a conditional label.

### Suggested follow-up ticket

> **Title:** Usage/Cost/Prices: hydration mismatch (React #418) under the parity run
>
> `apps/web/e2e/usage-cost-prices-parity.spec.ts` fails intermittently
> (about 10-20%) on `expect(errors).toEqual([])` with React #418 from the
> Next page. A test-side hydration wait does not fix it.
>
> 1. Find the node: rerun the spec against `next dev` (unminified errors) or
>    log `pageerror` with `page.url()`. The diff then names the component and
>    the server and client text.
> 2. Fix it in the app: make that text deterministic between server and
>    client. Either compute it on the server and pass it as a prop, use a
>    fixed `timeZone: "UTC"` for date formatting, or render time-relative text
>    after mount (`useEffect`) or with `suppressHydrationWarning` on that one
>    node only.
> 3. Optionally start the Playwright `webServer` with `TZ=UTC` so the server
>    and browser time zones match. Set `reuseExistingServer: !process.env.CI`,
>    or check the reports dir, so a stray non-fixture server cannot be reused.
>
> Acceptance: `npx playwright test usage-cost-prices-parity --repeat-each=20`
> passes 20/20 with no change to the assertions.
