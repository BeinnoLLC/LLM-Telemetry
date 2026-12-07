// Legacy: tests/check_tablet_pass.js (#14 tablet pass, 641-1024px).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS (legacy regex-scanned dashboard.html inline CSS):
//   * Negative rules ("old 899/1000/900/1024px livegrid rule is gone") use the
//     same regexes on apps/web/styles + app/globals.css: real tests.
//   * .livegrid, canvas max-height clamp() ceilings, portrait/landscape
//     orientation bands and the --rail-now icon rail do not exist in Next:
//     test.fixme naming the missing element/rule.
//   * "portrait tablet collapses chart pairs to a single column": Next's only
//     chart-pair .grid-2 rule is #ctxcard .grid-2 on /detail
//     (styles/detail-view.css, @media max-width:900px). Measured rendered at an
//     800x1100 portrait viewport: the grid must resolve to one track. The
//     e2e fixture has no context data (card renders nothing), so the test
//     mounts the ContextCards #ctxcard > .grid-2 shell into /detail's <main>
//     and measures the shipped CSS on it.
import { expect, test } from "@playwright/test";
import { allCss, missing } from "./layout-css";

test.describe("check_tablet_pass.js", () => {
  missing(".livegrid stacks at <=1023px (agents panel beside the table from 1024px)", "no Next .livegrid element or rule");

  test("the old 899px livegrid rule is gone", () => {
    expect(/max-width:899px\)\{\s*\n\s*\.livegrid/.test(allCss())).toBe(false);
  });
  test("the old max-width:1000px livegrid rule is gone", () => {
    expect(/max-width:1000px\)\{\s*\n\s*\.livegrid/.test(allCss())).toBe(false);
  });
  test("no OTHER livegrid stacking rule reintroduces a landscape-tablet force-stack", () => {
    const css = allCss();
    expect(!/max-width:900px\)\{\s*\n\s*\.livegrid/.test(css) && !/max-width:1024px\)\{\s*\n\s*\.livegrid/.test(css)).toBe(true);
  });

  test.describe("portrait tablet 800x1100", () => {
    test.use({ viewport: { width: 800, height: 1100 } });
    test("portrait tablet (<=899px) collapses chart pairs to a single column", async ({ page }) => {
      await page.goto("/detail");
      // Wait until the page and its route stylesheet (styles/detail-view.css)
      // are loaded and hydration/streaming has settled: under CI load the
      // shell injected into React-owned <main> before that point was wiped by
      // React's reconciliation, leaving 0 matches (CI run 47887875874).
      await page.waitForLoadState("networkidle");
      // The e2e fixture has no context data, so ContextCards renders nothing;
      // mount the exact ContextCards shell (#ctxcard > .grid-2 > 2 cells) so
      // the shipped stylesheet rule is what gets measured. Mount and measure
      // in ONE evaluate (React hydration can re-render <main> between two
      // calls), and append to <body>, outside the React root, so a late
      // re-render cannot remove it; the #ctxcard .grid-2 rule has no <main>
      // ancestor requirement.
      const tracks = await page.evaluate(() => {
        if (!document.querySelector("#ctxcard .grid-2")) {
          const card = document.createElement("div");
          card.id = "ctxcard";
          card.innerHTML = '<div class="grid-2 mb-3"><div>a</div><div>b</div></div>';
          document.body.appendChild(card);
        }
        return Array.from(document.querySelectorAll("#ctxcard .grid-2")).map(
          (e) => getComputedStyle(e).gridTemplateColumns.trim().split(/\s+/).length,
        );
      });
      expect(tracks.length, "no #ctxcard .grid-2 on /detail").toBeGreaterThan(0);
      expect(tracks.every((n) => n === 1)).toBe(true);
    });
  });

  missing("portrait tablet charts use a viewport-height-driven clamp() ceiling, not a fixed px height", "no Next orientation:portrait `canvas{max-height:min(...)}` rule");
  missing("landscape tablet (900-1024px) charts use a viewport-height clamp() ceiling", "no Next orientation:landscape canvas max-height rule");
  missing("portrait/landscape tablet bands are contiguous with no gap or overlap", "Next defines no orientation:portrait/landscape media bands");
  missing("nav rail width is driven by --rail-now (icon-rail-by-default still applies at tablet widths)", "Next .nav-rail has no #navdrawer/--rail-now icon rail (fixed --nav-width)");
});
