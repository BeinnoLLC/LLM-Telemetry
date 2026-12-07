// Port of tests/check_jars_light.js (T-26 Run B, LLMTELEMET-297).
// Light-theme jar tokens (shared tokens.css, forwarded by apps/web) must be
// hsl() and meet the contrast floors; the dark block declares all 15 --jar-*
// tokens with marbles resolving to --kind-* / --qk-wait. Legacy also checked
// the "task queue, LIGHT theme material" rule block in dashboard.css; apps/web
// styles/home-jars.css has no such block (no #qcard-scoped light rules), so
// those rule checks are skip-with-reason (blocked-for-cutover).
import { describe, expect, it } from "vitest";

import { DARK_SEL, LIGHT_SEL, themeBlock, tokensCss } from "./legacy-scan/helpers";

const L = "tests/check_jars_light.js";
const tokens = tokensCss();
const lightBlock = themeBlock(tokens, LIGHT_SEL);
const tok: Record<string, [number, number, number]> = {};
for (const m of lightBlock.matchAll(/--([\w-]+):\s*hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*(?:\/\s*[\d.]+)?\)/g)) {
  tok[m[1]] = [+m[2], +m[3], +m[4]];
}
const lum = ([h, s, l]: [number, number, number]): number => {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const k = (n: number): number => (n + h / 30) % 12;
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const lin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(f(0)) + 0.7152 * lin(f(8)) + 0.0722 * lin(f(4));
};
const ratio = (a: [number, number, number], b: [number, number, number]): number => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const card: [number, number, number] = [0, 0, 100];
const r = (a: string, b: string): number => +ratio(tok[a], b === "card" ? card : tok[b]).toFixed(2);

describe("check_jars_light (legacy port)", () => {
  const need = ["jar-glass", "jar-edge", "jar-ink", "jar-label", "jar-label-soft", "jar-ring", "jar-glow", "jar-hermes", "jar-pi", "jar-claude", "jar-codex", "jar-wait"];
  it("light jar tokens are all hsl() custom properties", () => expect(need.filter((k) => !tok[k])).toEqual([]));
  it("jar outline >= 3:1 vs the card", () => expect(r("jar-edge", "card")).toBeGreaterThanOrEqual(3));
  it("jar outline >= 3:1 vs the jar glass", () => expect(r("jar-edge", "jar-glass")).toBeGreaterThanOrEqual(3));
  for (const k of ["jar-label", "jar-label-soft"]) {
    it(`${k} >= 4.5:1 on glass and card`, () => {
      expect(r(k, "jar-glass")).toBeGreaterThanOrEqual(4.5);
      expect(r(k, "card")).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("count text on the lid >= 4.5:1", () => expect(r("jar-ink", "jar-glass")).toBeGreaterThanOrEqual(4.5));
  for (const k of ["jar-hermes", "jar-pi", "jar-claude", "jar-codex", "jar-wait"]) {
    it(`${k} marble >= 3:1 vs jar glass`, () => expect(r(k, "jar-glass")).toBeGreaterThanOrEqual(3));
    it(`${k} glyph >= 4.5:1 on the marble`, () => expect(r("jar-ink", k)).toBeGreaterThanOrEqual(4.5));
  }
  it("ring and glow cues >= 3:1 vs jar glass", () => {
    expect(r("jar-ring", "jar-glass")).toBeGreaterThanOrEqual(3);
    expect(r("jar-glow", "jar-glass")).toBeGreaterThanOrEqual(3);
  });

  const R = "blocked-for-cutover, apps/web home-jars.css has no 'task queue, LIGHT theme material' #qcard rule block";
  // skip-reason: blocked-for-cutover, apps/web home-jars.css has no 'task queue, LIGHT theme material' #qcard rule block (legacy tests/check_jars_light.js)
  it.skip(`${L} every light rule is scoped to :root:not([data-theme="dark"]) #qcard (>20 rules): ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web home-jars.css has no 'task queue, LIGHT theme material' #qcard rule block (hex is banned in all apps/web CSS by tokens-guard.test.ts (legacy tests/check_jars_light.js)
  it.skip(`${L} light rules use no hex literals: ${R} (hex is banned in all apps/web CSS by tokens-guard.test.ts)`, () => {});
  // skip-reason: blocked-for-cutover, apps/web home-jars.css has no 'task queue, LIGHT theme material' #qcard rule block (legacy tests/check_jars_light.js)
  it.skip(`${L} ring is a 2px dashed outline; glow and ring legend swatches restyled: ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web home-jars.css has no 'task queue, LIGHT theme material' #qcard rule block (legacy tests/check_jars_light.js)
  it.skip(`${L} soft grounding shadow under each jar base (--jar-shadow): ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web home-jars.css has no 'task queue, LIGHT theme material' #qcard rule block (legacy tests/check_jars_light.js)
  it.skip(`${L} count cap .qt-lid 1.5px --jar-edge border + inset highlight: ${R}`, () => {});
  it("--tint is #ffffff (half of the legacy count-cap check)", () => expect(/--tint:#ffffff\b/.test(tokens)).toBe(true));

  const darkBlock = themeBlock(tokens, DARK_SEL);
  const jarNames = [...lightBlock.matchAll(/--(jar-(?:glass|edge|ink|label|label-soft|lid-top|lid-bot|shadow|glow|ring|hermes|pi|claude|codex|wait)):/g)].map((m) => m[1]);
  it("dark block declares all 15 --jar-* tokens", () => {
    expect(jarNames.length).toBe(15);
    expect(jarNames.filter((k) => !new RegExp("--" + k + ":").test(darkBlock))).toEqual([]);
  });
  it("dark marbles resolve to the unchanged --kind-* / --qk-wait", () => {
    for (const k of ["hermes", "pi", "claude", "codex"]) {
      expect(new RegExp("--jar-" + k + ":var\\(--kind-" + k + "\\)").test(darkBlock), k).toBe(true);
    }
    expect(/--jar-wait:var\(--qk-wait\)/.test(darkBlock)).toBe(true);
  });
});
