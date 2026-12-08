import { defineConfig, devices } from "@playwright/test";

import { ensureFixture } from "./tests/parity/home-fixture";

// T-0 (LST-281): Playwright (real Chromium via the system Chrome channel —
// no browser download) wired for the future UI parity checks (plan §7).
// Prod preview port 8481 (plan §4); Python serves :8477.
// T-20 RUN G: the preview reads the frozen parity fixture, never ~/.hermes.
const fixture = ensureFixture();

export default defineConfig({
  testDir: "./e2e",
  // CI runs serially: the parity specs drive two pages each against one Next
  // server with a fake clock, and under parallel workers the SSE stream cap
  // (lib/live-feed/cap.ts: 8 concurrent, the 9th gets a designed 503) plus
  // the frozen-timer reconnect path and the throughput sample-count race
  // turned home-parity/life-flow-parity flaky on main (runs 47887875874,
  // 47981739856, 48030333319). Locally they stay green even 4-wide once the
  // load drops; CI keeps the deterministic order instead. Review N1: plain
  // local runs stay parallel — pass CI=1 to reproduce the serial CI order
  // (this is how the parity suite is verified for determinism).
  workers: process.env.CI ? 1 : undefined,
  use: {
    baseURL: "http://localhost:8481",
    ...devices["Desktop Chrome"],
    channel: "chrome",
  },
  projects: [
    {
      name: "utc-fixed-clock",
      use: { timezoneId: "UTC", locale: "en-US" },
    },
  ],
  webServer: {
    command: "npm run start",
    url: "http://localhost:8481",
    reuseExistingServer: true,
    timeout: 60_000,
    // Node cannot see an EventSource client hang-up the way the Python
    // oracle's _peer_closed() does (lib/live-feed/index.ts comment), so a
    // suite's keep-alive sockets park their cap slots until the 600s idle
    // close — raise the cap for the fixture server only (shipped default
    // stays 8) so later parity specs' streams are never shed with 503.
    env: {
      ...process.env,
      LLM_TELEMETRY_REPORTS_DIR: fixture,
      LLM_TELEMETRY_STREAM_CAP: "64",
    },
  },
});
