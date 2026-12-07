// Legacy: tests/check_chart_no_reanimate.js (Chart.js entrance animation only
// on first paint, never on the 60s refresh / 5s live poll).
// T-26 Run I-3 (LLMTELEMET-297), playwright port, final wave.
//
// ADAPTATIONS: none possible. Every legacy check inspects the Chart.js config
// objects that mk() hands to a stubbed window.Chart, plus the page globals
// bootDone(), CHART_ANIM_DONE, render() and mk(). The Next tree has no
// Chart.js dependency (apps/web/package.json), draws charts as static inline
// SVG (components/ChartCard.tsx) and exposes none of those globals, so each
// check is test.fixme naming the missing subject.
import { test } from "@playwright/test";
import { missing } from "./layout-css";

test.describe("check_chart_no_reanimate.js", () => {
  missing("no chart built before the first paint has animation explicitly disabled",
    "Next has no Chart.js; no chart config objects (options.animation) to inspect");
  missing("bootDone() flips CHART_ANIM_DONE to true",
    "Next defines no bootDone() / CHART_ANIM_DONE page globals");
  missing("render() after bootDone() actually (re)builds charts",
    "Next has no global render(); React re-renders SVG charts");
  missing("every chart rebuilt after the first paint has animation:false",
    "Next has no Chart.js configs; SVG charts (ChartCard.tsx) carry no animation option");
  missing("an explicit opts.animation from a caller is never overridden",
    "Next has no mk() chart factory taking opts.animation");
});
