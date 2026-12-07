// Port of tests/check_chip_family.js (T-26 Run B, LLMTELEMET-297).
// Legacy read select.chip / .combo-btn / base .chip / the 640px tap-target
// block from src/llm_telemetry/web/css/dashboard.css. apps/web does not load
// dashboard.css and declares none of those rules (its .chip rules are
// view-scoped), so the rule-shape checks are skip-with-reason
// (blocked-for-cutover). The one family-wide rule that still applies, no raw
// px border-radius in chip/combo rules, is scanned over every apps/web CSS file.
import { describe, expect, it } from "vitest";

import { read, rel, webCssFiles } from "./legacy-scan/helpers";

const L = "tests/check_chip_family.js";
const R = "blocked-for-cutover: apps/web has no select.chip/.combo-btn/base .chip/tap-target rule (dashboard.css not loaded)";

describe("check_chip_family (legacy port)", () => {
  // skip-reason: blocked-for-cutover: apps/web has no select.chip/.combo-btn/base .chip/tap-target rule (dashboard.css not loaded) (legacy tests/check_chip_family.js)
  it.skip(`${L} select.chip and .combo-btn same height var(--ctl-md): ${R}`, () => {});
  // skip-reason: blocked-for-cutover: apps/web has no select.chip/.combo-btn/base .chip/tap-target rule (dashboard.css not loaded) (legacy tests/check_chip_family.js)
  it.skip(`${L} select.chip and .combo-btn same border-radius var(--radius-ctl): ${R}`, () => {});
  // skip-reason: blocked-for-cutover: apps/web has no select.chip/.combo-btn/base .chip/tap-target rule (dashboard.css not loaded) (legacy tests/check_chip_family.js)
  it.skip(`${L} mobile tap-target exact block present, min-height/min-width 44px: ${R}`, () => {});
  // skip-reason: blocked-for-cutover: apps/web has no select.chip/.combo-btn/base .chip/tap-target rule (dashboard.css not loaded) (legacy tests/check_chip_family.js)
  it.skip(`${L} base .chip has no display inline-flex / min-height, block found: ${R}`, () => {});
  // skip-reason: blocked-for-cutover: apps/web has no select.chip/.combo-btn/base .chip/tap-target rule (dashboard.css not loaded) (legacy tests/check_chip_family.js)
  it.skip(`${L} mobile tap-target rule keeps select.chip padding-right 28px: ${R}`, () => {});

  it("no raw px border-radius in chip/combo rules (apps/web CSS)", () => {
    const bad: string[] = [];
    for (const f of webCssFiles()) {
      const rules = read(f).match(/(?:\.chip|\.combo-btn|\.combo-pop|select\.chip)[^{]*\{[^}]*\}/g) || [];
      for (const r of rules) {
        const m = r.match(/border-radius\s*:\s*(\d+)px/);
        if (m && m[1] !== "999") bad.push(`${rel(f)}: ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
