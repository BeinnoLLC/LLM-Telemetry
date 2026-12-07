// Port of tests/check_zfg_contrast.js (T-26 Run B, LLMTELEMET-297).
// LST-309 / LLMTELEMET-340: --z-*-fg >= 4.5:1 on --bg and --card in both
// themes; --card text on the --z-bad fill >= 4.5; dark --z-*-fg pinned.
// The legacy .navbadge.alert rule checks read dashboard.css; apps/web has no
// .navbadge, so those two lines are skip-with-reason (blocked-for-cutover).
// The other filled pill named by the legacy suite, .qv-astat.qv-bad, exists in
// apps/web/styles/quota-view.css and is checked there instead.
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  DARK_SEL,
  LIGHT_SEL,
  WEB,
  hexTok as tok,
  ratio,
  read,
  rgbOf,
  themeBlock,
  tokensCss,
} from "./legacy-scan/helpers";

const tokens = tokensCss();
const dark = themeBlock(tokens, DARK_SEL);
const light = themeBlock(tokens, LIGHT_SEL);
const r = (a?: string, b?: string): number => (a && b ? ratio(rgbOf(a), rgbOf(b)) : 0);

describe("check_zfg_contrast (legacy port)", () => {
  for (const [name, b] of [["dark", dark], ["light", light]] as const) {
    for (const z of ["ok", "warn", "bad"]) {
      for (const s of ["bg", "card"]) {
        it(`${name} --z-${z}-fg on --${s} >= 4.5`, () => {
          expect(r(tok(b, `z-${z}-fg`), tok(b, s))).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
    it(`${name} --card on --z-bad fill >= 4.5`, () => {
      expect(r(tok(b, "card"), tok(b, "z-bad"))).toBeGreaterThanOrEqual(4.5);
    });
  }
  // skip-reason: blocked-for-cutover, no .navbadge in apps/web (legacy tests/check_zfg_contrast.js)
  it.skip("tests/check_zfg_contrast.js light .navbadge.alert color:var(--card) in dashboard.css: blocked-for-cutover, no .navbadge in apps/web", () => {});
  // skip-reason: blocked-for-cutover, no .navbadge in apps/web (legacy tests/check_zfg_contrast.js)
  it.skip("tests/check_zfg_contrast.js .navbadge.alert --z-bad fill + --card text in dashboard.css: blocked-for-cutover, no .navbadge in apps/web", () => {});
  it(".qv-astat.qv-bad pairs --card text with the --z-bad fill (quota-view.css)", () => {
    const q = read(join(WEB, "styles/quota-view.css"));
    expect(/\.qv-astat\.qv-bad\s*\{[^}]*color:\s*var\(--card\)[^}]*background:\s*var\(--z-bad\)/.test(q)).toBe(true);
  });
  const D: Record<string, string> = { "z-ok-fg": "#dff0e4", "z-warn-fg": "#f4ecda", "z-bad-fg": "#f7e3e3" };
  for (const [k, v] of Object.entries(D)) {
    it(`dark --${k} is ${v} (unchanged)`, () => expect((tok(dark, k) || "").toLowerCase()).toBe(v));
  }
});
