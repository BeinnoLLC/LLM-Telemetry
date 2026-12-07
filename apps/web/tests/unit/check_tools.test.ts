// Port of tests/check_tools.js (T-26 Run B, LLMTELEMET-297).
// BLOCKED-FOR-CUTOVER: the legacy suite evaluated TOOLCOLORS, allToolNames(),
// buildToolColors() and labelColor() from views.js inside dashboard.html and
// inspected the rendered drawer. apps/web has no per-tool colour palette (no
// TOOLCOLORS / buildToolColors / labelColor in app, components or lib), so
// there is nothing to compute against. One skip line per legacy assertion.
import { describe, expect, it } from "vitest";

import { read, webCodeFiles } from "./legacy-scan/helpers";

const L = "tests/check_tools.js";
const R = "blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette";

describe("check_tools (legacy port)", () => {
  it("precondition of the skips: apps/web really has no tool palette", () => {
    const hits = webCodeFiles().filter((f) => /TOOLCOLORS|buildToolColors|allToolNames|labelColor/.test(read(f)));
    expect(hits).toEqual([]);
  });
  // skip-reason: blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette (legacy tests/check_tools.js)
  it.skip(`${L} TOOLCOLORS built: ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette (legacy tests/check_tools.js)
  it.skip(`${L} every discovered tool has a colour: ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette (legacy tests/check_tools.js)
  it.skip(`${L} no two tools share a colour: ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette (legacy tests/check_tools.js)
  it.skip(`${L} closest tool pair is distinguishable (dE>=9): ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette (legacy tests/check_tools.js)
  it.skip(`${L} palette is deterministic across rebuilds: ${R}`, () => {});
  // skip-reason: needs component rendering (out of Run B scope) (legacy tests/check_tools.js)
  it.skip(`${L} Home no longer builds a tool-calls chart / no #cTools canvas: needs component rendering (out of Run B scope)`, () => {});
  // skip-reason: blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette (legacy tests/check_tools.js)
  it.skip(`${L} axis label resolves to the tool colour: ${R}`, () => {});
  // skip-reason: blocked-for-cutover, apps/web has no TOOLCOLORS/buildToolColors tool palette (legacy tests/check_tools.js)
  it.skip(`${L} drawer renders/colours tool names from the palette: ${R}; also needs component rendering`, () => {});
});
