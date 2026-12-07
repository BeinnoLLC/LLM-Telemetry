// Legacy port: tests/check_hour_range.js (T-26 Run H, LLMTELEMET-297).
// Legacy assertions: 10. Ported: 0. Skipped: 10. Re-checked against apps/web:
// Next has no hour-range presets: no hourRowsFor/setHourRange/HOUR_RANGE, no
// #presets segmented control and no #rangeinfo. Usage/Cost filter by from/to
// DATE only (lib/usage-cost/types.ts UsageFilters) and hour_rows is read whole
// (lib/home-board/kpis.ts). Un-skip when an hour preset lands in Next.
import { describe, it } from "vitest";

describe("check_hour_range.js", () => {
  // skip-reason: no hourRowsFor in apps/web (tests/check_hour_range.js)
  it.skip("hourRowsFor(1) includes a call from 30 minutes ago", () => {});
  // skip-reason: no hourRowsFor in apps/web (tests/check_hour_range.js)
  it.skip("hourRowsFor(1) excludes a 9h-old call", () => {});
  // skip-reason: no hourRowsFor in apps/web (tests/check_hour_range.js)
  it.skip("hourRowsFor(12) includes the same 9h-old call", () => {});
  // skip-reason: no hourRowsFor in apps/web (tests/check_hour_range.js)
  it.skip("hourRowsFor(12) includes both fixture rows", () => {});
  // skip-reason: no #presets hour chips in apps/web (tests/check_hour_range.js)
  it.skip("the presets offer 1h, 6h and 12h", () => {});
  // skip-reason: no setHourRange/HOUR_RANGE in apps/web (tests/check_hour_range.js)
  it.skip("setHourRange(6) sets HOUR_RANGE", () => {});
  // skip-reason: no #presets radiogroup in apps/web (tests/check_hour_range.js)
  it.skip("the 6h preset is the checked radio", () => {});
  // skip-reason: no HOUR_RANGE in apps/web (tests/check_hour_range.js)
  it.skip("a day-range preset clears HOUR_RANGE", () => {});
  // skip-reason: no HOUR_RANGE in apps/web (tests/check_hour_range.js)
  it.skip("a custom date range clears HOUR_RANGE", () => {});
  // skip-reason: no #rangeinfo hour wording in apps/web (tests/check_hour_range.js)
  it.skip("rangeinfo reads 'last Nh' under an hour preset and the calls card counts the window", () => {});
});
