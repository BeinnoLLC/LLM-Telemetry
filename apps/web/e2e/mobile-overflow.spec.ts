// Legacy: tests/check_mobile_overflow.js (#LST-230/232 no horizontal page
// scroll at 390x844 on any view).
// T-26 Run I-3 (LLMTELEMET-297), playwright port, final wave.
//
// ADAPTATIONS: legacy enumerated [data-view] panels in dashboard.html, switched
// by location.hash and printed one ok/FAIL line per view; Next has one route
// per view, so each view of lib/nav.ts ALL_VIEWS (the same list the nav rail
// renders) is one test visited by URL. Same viewport and the same assertion
// (scrollWidth <= clientWidth).
//   * Known real deviations measured in Chromium at 390px are test.fail with
//     the overflowing element, so they flip red once fixed:
//       /usage    SVG chart text/groups extend to ~412px (scrollWidth 473)
//       /cost     attribution list items (li) extend to ~482px
//       /sessions .sm-card section and its h1 extend to ~2146px
import { expect, test } from "@playwright/test";
import { ALL_VIEWS, pathForView } from "../lib/nav";

const KNOWN_OVERFLOW: Record<string, string> = {
  "/usage": "Usage SVG chart groups/text extend past 390px (scrollWidth 473)",
  "/cost": "Cost attribution list items extend past 390px (scrollWidth 482)",
  "/sessions": "Sessions .sm-card matrix extends past 390px (scrollWidth 2146)",
};

test.use({ viewport: { width: 390, height: 844 } });

test.describe("check_mobile_overflow.js", () => {
  test("the view list is not empty", () => {
    expect(ALL_VIEWS.length).toBeGreaterThan(0);
  });
  for (const view of ALL_VIEWS) {
    const path = pathForView(view);
    test(`no horizontal scroll on view ${view} (${path})`, async ({ page }) => {
      test.fail(path in KNOWN_OVERFLOW, KNOWN_OVERFLOW[path]);
      await page.goto(path);
      await page.waitForTimeout(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
    });
  }
});
