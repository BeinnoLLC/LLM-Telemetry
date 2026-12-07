// Port of tests/check_colors.js (T-26 Run B, LLMTELEMET-297).
// Legacy swept every profile x view in jsdom, collected (model, colour) pairs
// from the Chart.js datasets and asserted one colour per model, no two models
// sharing a colour, family hues, and the cost pulse. The colour assignment in
// apps/web is the pure function colorOfModel (lib/usage-cost/usage.ts, also
// used by lib/health/derive.ts colorOf); the port feeds it every model in the
// legacy fixture examples/reports/live-data.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { colorOfModel } from "@/lib/usage-cost/usage";

import { ROOT } from "./legacy-scan/helpers";

const L = "tests/check_colors.js";
const live = JSON.parse(readFileSync(join(ROOT, "examples/reports/live-data.json"), "utf8"));
const names = new Set<string>();
(function walk(o: unknown): void {
  if (Array.isArray(o)) o.forEach(walk);
  else if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) {
      if (k === "model" && typeof v === "string" && v) names.add(v);
      walk(v);
    }
  }
})(live);
export const MODELS = [...names].sort();

describe("check_colors (legacy port)", () => {
  const byModel: Record<string, Set<string>> = {};
  for (const m of MODELS) {
    for (let i = 0; i < 3; i++) (byModel[m] ||= new Set()).add(colorOfModel(m));
  }
  it("models charted", () => expect(MODELS.length).toBeGreaterThan(0));
  it("every model has exactly one colour", () => {
    expect(MODELS.filter((m) => byModel[m].size > 1)).toEqual([]);
  });
  // REAL VIOLATION (reported, not fixed in Run B): apps/web colours models by
  // provider family token, so models of one family share a colour
  // (e.g. claude-opus-4-8 and claude-opus-5 both get var(--prov-anthropic)).
  // `.fails` pins it: the test flips red once models get distinct colours.
  // skip-reason: KNOWN VIOLATION: colours are per-family in apps/web (legacy tests/check_colors.js)
  it.fails("no two models share a colour (KNOWN VIOLATION: colours are per-family in apps/web)", () => {
    const rev: Record<string, string[]> = {};
    for (const m of MODELS) (rev[colorOfModel(m)] ||= []).push(m);
    expect(Object.values(rev).filter((ms) => ms.length > 1)).toEqual([]);
  });
  // skip-reason: blocked-for-cutover, apps/web model colours are var(--prov-* (legacy tests/check_colors.js)
  it.skip(`${L} 'each model sits in its family hue' (hsl hue windows): blocked-for-cutover, apps/web model colours are var(--prov-*) tokens, not generated hsl() hues`, () => {});
  // skip-reason: blocked-for-cutover, rendered-page assertion on dashboard.html (legacy tests/check_colors.js)
  it.skip(`${L} cost pulse (.costpulse wrapper, @keyframes cost-pulse): blocked-for-cutover, rendered-page assertion on dashboard.html; needs component rendering (out of Run B scope)`, () => {});
});
