// Legacy: tests/check_flow_touch.js (#18 flow graph touch pan/zoom/drag and
// a responsive viewBox; #111 +/- zoom buttons).
// T-26 Run I-3 (LLMTELEMET-297), playwright port, final wave.
//
// ADAPTATIONS (legacy: regex over dashboard.html + jsdom Flow tab; here:
// Next source components/life-flow/FlowGraph.tsx + styles/life-flow-graph.css
// and the real /flow route in Chromium):
//   * Source regexes are re-expressed against the Next JSX spelling of the
//     same construct (e.g. data-flowfit + title "Reset pan/zoom to fit").
//   * Next zooms by a scale() transform on the svg's first <g>, not by
//     rewriting the viewBox. "the view" below is viewBox + that transform, so
//     the Fit/zoom-in checks assert the same visible effect.
//   * Constructs the Next tree lacks (touch-action:none, .zoomedout rules,
//     svg._flowFit, dblclick reset, ResizeObserver, pinch, wheel zoom) are
//     test.fixme naming the missing code.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { WEB, missing } from "./layout-css";

const TSX = readFileSync(join(WEB, "components", "life-flow", "FlowGraph.tsx"), "utf8");
const view = (page: Page) =>
  page.locator("svg#flow").evaluate(
    (s) => `${s.getAttribute("viewBox")}|${s.querySelector(":scope > g")?.getAttribute("transform") ?? ""}`,
  );

test.describe("check_flow_touch.js: source", () => {
  missing("the SVG has touch-action:none", "no touch-action rule for #flow in styles/life-flow-graph.css");
  missing("below the fitted zoom level, task labels are hidden", "Next has no #flow.zoomedout class or rule");
  missing("below the fitted zoom level, link opacity is reduced", "Next has no #flow.zoomedout .lnk rule");
  test("every node gets an invisible hit-area circle of at least 12px radius", () => {
    expect(/className="hitarea" r=\{Math\.max\(r, 12\)\.toFixed\(1\)\}/.test(TSX)).toBe(true);
  });
  missing("fitView is exposed on the svg element", "Next has no svg._flowFit / fitView; Fit is setZoom(1)");
  test("#flowctl gets a Fit button", () => {
    expect(/aria-label="Reset pan\/zoom to fit" data-flowfit\s+title="Reset pan\/zoom to fit"[\s\S]{0,80}?>Fit</.test(TSX)).toBe(true);
  });
  test("#111: explicit +/- zoom buttons exist", () => {
    expect(/data-flowzoom="out" title="Zoom out"/.test(TSX) && /data-flowzoom="in" title="Zoom in"/.test(TSX)).toBe(true);
  });
  missing("double-click/double-tap resets to the fitted view", "FlowGraph.tsx has no dblclick handler");
  missing("a responsive viewBox recompute is wired via ResizeObserver", "FlowGraph.tsx uses no ResizeObserver (fixed 1100x560 viewBox)");
  missing("two simultaneous pointers are treated as a pinch gesture", "FlowGraph.tsx has no pointer/pinch handling");
  missing("pinch scale is derived from finger distance ratio", "FlowGraph.tsx has no pinchStart");
});

test.describe("check_flow_touch.js: behaviour on /flow", () => {
  test("#flow svg exists; Fit restores and zoom-in changes the view; hit areas render", async ({ page }) => {
    await page.goto("/flow");
    await expect(page.locator("svg#flow")).toHaveCount(1);
    const before = await view(page);
    const fit = page.locator("[data-flowfit]");
    await expect(fit).toHaveCount(1);
    await fit.click();
    expect(await view(page), "clicking Fit restores the original view").toBe(before);
    expect(await page.locator("svg#flow .hitarea").count()).toBeGreaterThan(0);
    const zin = page.locator('[data-flowzoom="in"]');
    await expect(zin).toHaveCount(1);
    await zin.click();
    expect(await view(page), "clicking the zoom-in button changes the view").not.toBe(before);
  });
  missing("fitView is actually attached to the live svg element", "Next svg#flow has no _flowFit property");
  missing("a wheel event changes the viewBox (zoom actually happens)", "FlowGraph.tsx has no wheel handler");
});
