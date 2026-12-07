// Legacy: tests/check_nav_offcanvas.js (#4 off-canvas drawer).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS: legacy stubbed matchMedia in jsdom at 375px and 1440px; here
// real Chromium viewports 375x812 and 1440x900 on Next "/".
//   * At 375px Next's .nav-rail stacks statically above the content
//     (home-base.css @media max-width:48rem); there is no #navtoggle
//     hamburger, #navscrim, body.navopen state or focus trap. Every mobile
//     assertion is test.fixme naming the missing element.
//   * Desktop: "never sets the open class" (body.navopen) and "rail stays in
//     the a11y tree" (Next rail = nav.nav-rail, no aria-hidden) are real.
import { expect, test } from "@playwright/test";
import { missing } from "./layout-css";

const NO_HAMB = "Next has no #navtoggle hamburger / body.navopen off-canvas state at 375px";

test.describe("check_nav_offcanvas.js: mobile 375px", () => {
  missing("hamburger exists", "Next has no #navtoggle element");
  missing("scrim exists", "Next has no #navscrim element");
  missing("scrim is a direct body child", "Next has no #navscrim element");
  missing("hamburger points at the drawer", "Next has no #navtoggle[aria-controls=navdrawer]");
  missing("panel starts closed on mobile", NO_HAMB);
  missing("hidden panel is out of the accessibility tree", "Next .nav-rail is always visible (static) at 375px, never aria-hidden");
  missing("hamburger reports collapsed", NO_HAMB);
  missing("hamburger opens the panel", NO_HAMB);
  missing("hamburger reports expanded", NO_HAMB);
  missing("open panel is back in the a11y tree", NO_HAMB);
  missing("focus moves into the open panel", NO_HAMB);
  missing("Esc closes the panel", NO_HAMB);
  missing("focus returns to the hamburger", NO_HAMB);
  missing("scrim click closes the panel", "Next has no #navscrim element");
  missing("activating a section closes the panel", NO_HAMB);
  missing("and the section actually changed", "part of the off-canvas open/activate flow Next lacks");
  missing("no scroll-lock class left after closing", NO_HAMB);
});

test.describe("check_nav_offcanvas.js: desktop 1440px", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("desktop never sets the open class", async ({ page }) => {
    await page.goto("/");
    expect(await page.evaluate(() => document.body.classList.contains("navopen"))).toBe(false);
  });
  test("desktop rail stays in the accessibility tree", async ({ page }) => {
    await page.goto("/");
    const rail = page.locator("nav.nav-rail");
    await expect(rail).toHaveCount(1);
    expect(await rail.evaluate((e) => e.hasAttribute("aria-hidden"))).toBe(false);
  });
});
