// Legacy: tests/check_forced_colors.js (forced-colors: active blocks).
// T-26 Run I-3 (LLMTELEMET-297), playwright port, final wave.
//
// ADAPTATIONS (legacy: regex over src/llm_telemetry/web/css/hive.css and
// dashboard.css; here: the Next stylesheets apps/web/styles + globals.css via
// layout-css.ts allCss()):
//   * hive.css checks: Next renders no Hive view (.hv-hex/.hv-crown appear in
//     no Next component or stylesheet): test.fixme.
//   * dashboard.css checks map to the Next CSS that styles .qt-ball
//     (styles/home-jars.css). Next has no @media (forced-colors: active)
//     block, so the exact legacy count (=== 1) and the block-content checks
//     are test.fail with that reason and flip red once the block lands.
import { expect, test } from "@playwright/test";
import { allCss, missing } from "./layout-css";

const RE = /@media\s*\(\s*forced-colors\s*:\s*active\s*\)/g;
function extractForcedBlock(css: string): string {
  const m = /@media\s*\(\s*forced-colors\s*:\s*active\s*\)\{/.exec(css);
  if (!m) return "";
  const start = m.index + m[0].length - 1;
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      depth--;
      if (depth === 0) return css.slice(m.index, i + 1);
    }
  }
  return "";
}
const NO_BLOCK = "Next stylesheets contain no @media (forced-colors: active) block";

test.describe("check_forced_colors.js", () => {
  missing("hive.css exactly one forced-colors block", "Next has no Hive view or hive stylesheet");
  test("dashboard.css exactly one forced-colors block", () => {
    test.fail(true, NO_BLOCK);
    expect((allCss().match(RE) || []).length).toBe(1);
  });
  missing("hive block covers .hv-hex", "Next renders no .hv-hex (no Hive view)");
  missing("hive block covers .hv-crown", "Next renders no .hv-crown (no Hive view)");
  missing("hive block uses Canvas", "Next has no Hive forced-colors block");
  missing("hive block uses CanvasText", "Next has no Hive forced-colors block");
  missing("hive block uses Highlight", "Next has no Hive forced-colors block");
  test("dashboard block covers .qt-ball", () => {
    test.fail(true, NO_BLOCK);
    expect(/\.qt-ball/.test(extractForcedBlock(allCss()))).toBe(true);
  });
  test("dashboard block uses CanvasText border", () => {
    test.fail(true, NO_BLOCK);
    expect(/CanvasText/.test(extractForcedBlock(allCss()))).toBe(true);
  });
  test("svg forced-color-adjust none", () => {
    test.fail(true, NO_BLOCK);
    const db = extractForcedBlock(allCss());
    expect(/forced-color-adjust\s*:\s*none/.test(db) && /\.qt-ball\s*svg/.test(db)).toBe(true);
  });
});
