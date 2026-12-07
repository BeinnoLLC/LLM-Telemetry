// Legacy port: tests/check_livegrid.js (T-26 Run H, LLMTELEMET-297; #14, #183).
// Live grid layout contract as a static CSS scan. The Next live area is the
// LiveTable panel (.lv-panel / .lv-scroll, styles/home-live-table.css); there is
// no .livegrid wrapper and no agents column beside it, so the wrapper-specific
// assertions are skipped. The bug the suite exists for (a fixed span against a
// variable track count) and the min-width:0 overflow guard are ported.
// Legacy assertions: 9. Ported: 3. Skipped: 6 (in 1 skip block).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
const css = readFileSync(join(web, "styles/home-live-table.css"), "utf8");
const live = readFileSync(join(web, "components/home-board/LiveTable.tsx"), "utf8")
  + readFileSync(join(web, "components/home-board/LiveRow.tsx"), "utf8");

describe("check_livegrid.js", () => {
  it("explicit tracks with minmax(0,…) and never auto-fit/auto-fill", () => {
    const cols = /--lvcols:([^;]*);/.exec(css);
    expect(cols).not.toBeNull();
    expect(cols![1]).toMatch(/minmax\(0,/);
    expect(/auto-fit|auto-fill/.test(css)).toBe(false);
  });
  it("live panel and its grid rows get min-width:0 (prevents overflow)", () => {
    expect(css).toMatch(/\.lv-panel\{[^}]*min-width:0/);
    expect(css).toMatch(/\.lvhead,\.lvrow\{[^}]*min-width:0/);
  });
  it("no fixed grid-column:span inside the live grid (the dead-space bug)", () => {
    expect(/grid-column:\s*span/.test(css)).toBe(false);
    expect(/gridColumn|grid-column:\s*span/.test(live)).toBe(false);
  });
  // skip-reason: tests/check_livegrid.js asserts the `.livegrid` wrapper (display:grid, single
  // minmax(0,1fr) track, no 3fr, `id="live-grid"`) and its 1023px agents-panel breakpoint (#183);
  // the Next home board has no .livegrid wrapper or agents column beside the table.
  it.skip(".livegrid wrapper, 1023px stacking breakpoint, old 834px breakpoint gone", () => {});
});
