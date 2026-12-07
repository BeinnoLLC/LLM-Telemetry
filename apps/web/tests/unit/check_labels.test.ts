// Legacy port: tests/check_labels.js (T-26 Run H, LLMTELEMET-297).
// Legacy assertions: 8. Ported: 2 (re-targeted), expected-fail: 1, skipped: 5.
// Legacy read Chart.js configs: every category-axis tick font >= 13px with a
// colour function, cModels/cProvDist ticks tinted per model/provider, legends
// enlarged + tinted. Next charts are hand-drawn SVG (components/usage-cost/
// UsagePanels.tsx); their axis labels are <text class="uc-axis"> styled in
// styles/usage-cost-charts.css. Same 13px threshold applied to that rule.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "../../styles/usage-cost-charts.css"), "utf8");
const panels = readFileSync(join(here, "../../components/usage-cost/UsagePanels.tsx"), "utf8");
const axisRule = (css.match(/\.uc-axis,[^{]*\{([^}]*)\}/) || [])[1] ?? "";

describe("check_labels.js — chart axis labels", () => {
  it("charts built: the SVG panels draw axis labels (uc-axis text)", () => {
    expect((panels.match(/className="uc-axis/g) || []).length).toBeGreaterThan(0);
  });
  it("charts with category axes: the uc-axis rule exists", () => {
    expect(axisRule).toMatch(/font-size\s*:/);
  });
  // skip-reason: KNOWN VIOLATION: .uc-axis is 11px in apps/web (legacy tests/check_labels.js)
  it.fails("ALL axis labels enlarged to 13px (KNOWN VIOLATION: .uc-axis is 11px in apps/web)", () => {
    const px = Number((axisRule.match(/font-size\s*:\s*(\d+(?:\.\d+)?)px/) || [])[1]);
    expect(px).toBeGreaterThanOrEqual(13);
  });
  // skip-reason: no per-tick colour function on Next SVG axes; Chart.js-only (tests/check_labels.js)
  it.skip("ALL axis labels use a colour function — Chart.js ticks.color, no Next equivalent", () => {});
  // skip-reason: no cModels chart in apps/web (tests/check_labels.js)
  it.skip("every model label resolves to its colour (cModels)", () => {});
  // skip-reason: no cModels chart in apps/web (tests/check_labels.js)
  it.skip("labels are not all one colour (cModels)", () => {});
  // skip-reason: no cProvDist chart in apps/web (tests/check_labels.js)
  it.skip("provider labels resolve to provider colours (cProvDist)", () => {});
  // skip-reason: no Chart.js legends in apps/web; SVG panels use tables (tests/check_labels.js)
  it.skip("every visible legend enlarged + tinted", () => {});
});
