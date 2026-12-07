// Port of tests/check_kinds.js (T-26 Run B, LLMTELEMET-297).
// Failure-kind palette: >= 6 kinds, closest pair dE > 12, 'unavailable'
// distinct from the empty track (--border, BD) when that is a hex.
// Legacy read FKIND from dashboard.html (views.js); apps/web's FKIND lives in
// lib/health/derive.ts as var(--c-*) tokens, resolved here per theme against
// tokens.css (legacy resolved them with getComputedStyle in the default theme).
import { describe, expect, it } from "vitest";

import { FKIND } from "@/lib/health/derive";

import { type Theme, dE, resolve, worstPair } from "./legacy-scan/colour";
import type { RGB } from "./legacy-scan/helpers";

const L = "tests/check_kinds.js";

describe("check_kinds (legacy port)", () => {
  it("FKIND reachable", () => expect(FKIND).toBeTruthy());
  const kinds = Object.keys(FKIND);
  it(`failure kinds defined (>= 6)`, () => expect(kinds.length).toBeGreaterThanOrEqual(6));

  for (const theme of ["dark", "light"] as Theme[]) {
    const rgb: Record<string, RGB> = {};
    for (const k of kinds) {
      const c = resolve(theme, FKIND[k].c);
      if (c) rgb[k] = c;
    }
    it(`${theme}: every FKIND colour resolves`, () => expect(Object.keys(rgb)).toEqual(kinds));
    it(`${theme}: closest kind pair is distinguishable (dE > 12)`, () => {
      const [d, a, b] = worstPair(rgb);
      expect(d, `${a} vs ${b}`).toBeGreaterThan(12);
    });
    const bd = resolve(theme, "var(--border)");
    // Legacy: `if (BD is hex) check, else ok('not a hex (skipped)')`. Light
    // --border is an rgba() (not hex), so the legacy rule passes it as skipped.
    it(`${theme}: unavailable distinct from empty track (dE > 25, only when BD is a hex)`, () => {
      if (!bd) return;
      expect(dE(rgb.unavailable, bd)).toBeGreaterThan(25);
    });
  }
  // skip-reason: blocked-for-cutover, apps/web colours kind chips inline from FKIND, no generated .k-* rules (legacy tests/check_kinds.js)
  it.skip(`${L} every kind has generated .k-<kind>{background;color} CSS matching FKIND: blocked-for-cutover, apps/web colours kind chips inline from FKIND, no generated .k-* rules`, () => {});
  // skip-reason: needs jsdom component rendering (out of Run B scope) (legacy tests/check_kinds.js)
  it.skip(`${L} health rows rendered / 100%-failure row uses the red fail track / partial row keeps normal track: needs jsdom component rendering (out of Run B scope)`, () => {});
  // skip-reason: needs jsdom component rendering (out of Run B scope) (legacy tests/check_kinds.js)
  it.skip(`${L} drawer chip is coloured: needs jsdom component rendering (out of Run B scope)`, () => {});
});
