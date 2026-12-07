// Legacy: tests/check_nav_collapse.js (#102 collapsible nav rail).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS (legacy: jsdom on dashboard.html, #navdrawer rail with a
// #navcollapse toggle and body.navcollapsed; here: Next AppShell/NavRail):
//   * Next's .nav-rail has no collapse toggle, no body.navcollapsed class, no
//     hermes-dash-navcollapsed localStorage key and no data-tip tooltips:
//     each of those assertions is test.fixme naming the missing element.
//   * "rail still lists sections" / "rail still navigates": real, on the
//     Next .nav-link "Cost" (navigation = route change to /cost, the Cost
//     link becomes aria-current=page).
//   * Layout regression (.page margin-left): the Next content box is
//     main.app-main; computed margin-left must be 0px at 1440px, real test.
//     The hard-coded 232px rule is scanned in the Next CSS (negative, real).
//   * mk()/Chart.getChart canvas reuse: Next does not use Chart.js: fixme.
import { expect, test } from "@playwright/test";
import { allCss, missing } from "./layout-css";

const NO_TOGGLE = "Next NavRail has no #navcollapse toggle / body.navcollapsed state";
const NO_PREF = "Next has no hermes-dash-navcollapsed localStorage key";

test.describe("check_nav_collapse.js: toggle", () => {
  missing("rail is COLLAPSED by default (no stored preference)", NO_TOGGLE);
  missing("collapse toggle exists", NO_TOGGLE);
  missing("toggle reports collapsed", NO_TOGGLE);
  missing("collapsed toggle offers to expand", NO_TOGGLE);
  missing("toggle points at the rail", "Next has no #navcollapse[aria-controls=navdrawer]");
  missing("clicking expands the rail", NO_TOGGLE);
  missing("toggle reports expanded", NO_TOGGLE);
  missing("expanded choice is persisted", NO_PREF);
  missing("clicking again collapses it", NO_TOGGLE);
  missing("collapsed choice is persisted", NO_PREF);
  missing("a stored \"expanded\" preference survives reload", NO_PREF);
});

test.describe("check_nav_collapse.js: navigation", () => {
  test("rail still lists sections when collapsed", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".nav-rail .nav-link", { hasText: /^Cost$/ })).toHaveCount(1);
  });
  missing("collapsed items carry a tooltip label", "Next .nav-link has no data-tip attribute");
  test("a collapsed rail still navigates", async ({ page }) => {
    await page.goto("/");
    await page.locator(".nav-rail .nav-link", { hasText: /^Cost$/ }).click();
    await page.waitForURL("**/cost");
    await expect(page.locator(".nav-link[aria-current=page]")).toHaveText("Cost");
  });
  missing("navigating does not expand the rail", NO_TOGGLE);
});

test.describe("check_nav_collapse.js: layout", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test(".page is never offset with a non-zero margin-left (overflow bug)", async ({ page }) => {
    await page.goto("/");
    expect(await page.locator("main.app-main").evaluate((e) => getComputedStyle(e).marginLeft)).toBe("0px");
  });
  missing(".page reserves rail space with padding on a border-box element", "Next reserves rail space with a CSS grid track (.app-shell), no body.hasnav .page padding-left rule");
  missing("rail width is a single shared variable", "Next has no --rail-now variable");
  missing("the rail itself reads that variable", "Next has no #navdrawer rule");
  test("the hard-coded 232px offset is gone", () => {
    expect(/@media \(min-width:1200px\)\{ body\.hasnav \.page\{ margin-left:232px/.test(allCss())).toBe(false);
  });
  missing("mk() releases a canvas already owned by another chart", "Next does not use the Chart.js mk() helper");
  missing("and destroys it before rebinding", "Next does not use the Chart.js mk() helper");
});
