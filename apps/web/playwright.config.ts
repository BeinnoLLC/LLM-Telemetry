import { defineConfig, devices } from "@playwright/test";

import { ensureFixture } from "./tests/parity/home-fixture";

// T-0 (LST-281): Playwright (real Chromium via the system Chrome channel —
// no browser download) wired for the future UI parity checks (plan §7).
// Prod preview port 8481 (plan §4); Python serves :8477.
// T-20 RUN G: the preview reads the frozen parity fixture, never ~/.hermes.
const fixture = ensureFixture();
const LIVE_FEED_PARITY = ["**/home-parity.spec.ts", "**/life-flow-parity.spec.ts"];

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://localhost:8481",
    ...devices["Desktop Chrome"],
    channel: "chrome",
  },
  projects: [
    {
      name: "utc-fixed-clock",
      use: { timezoneId: "UTC", locale: "en-US" },
      testIgnore: LIVE_FEED_PARITY,
    },
    // The Home and Life/Flow parity specs assert zero console/HTTP errors and
    // compare live-feed-driven values (Home throughput) against the Python
    // oracle. The shared Next server caps SSE at 8 concurrent
    // /api/events/stream connections (lib/live-feed/http.ts, serve.py
    // HIVE_MAX_STREAMS); while other specs' pages hold slots, the parity
    // pages get the designed 503 + polling fallback, which logs 503 console
    // errors and leaves throughput "measuring…" (CI run 47887875874). They
    // pass alone, so they run after every other spec has finished and
    // released its streams, instead of filtering the errors away.
    {
      name: "live-feed-parity",
      use: { timezoneId: "UTC", locale: "en-US" },
      testMatch: LIVE_FEED_PARITY,
      dependencies: ["utc-fixed-clock"],
    },
  ],
  webServer: {
    command: "npm run start",
    url: "http://localhost:8481",
    reuseExistingServer: true,
    timeout: 60_000,
    env: { ...process.env, LLM_TELEMETRY_REPORTS_DIR: fixture },
  },
});
