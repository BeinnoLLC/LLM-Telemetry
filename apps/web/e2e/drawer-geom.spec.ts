// Legacy: tests/check_drawer_geom.js (drawer real geometry when open).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS: legacy measured #drawer opened by #navdrawerbtn on
// dashboard.html. Next has neither; the nearest real drawer is #pdrawer on
// /sessions (components/sessions-logs/ProjectDrawer.tsx) opened from the
// first #projmatrix row, with its #pdscrim. Real Chromium computed style
// replaces jsdom, so the transform is read as a matrix:
//   * "closed translates off-screen" = closed matrix has a non-zero translate.
//   * "open translates back to 0" = open matrix translate is 0,0.
//   * ".drawer.open rule exists" = a .drawer.open or #pdrawer.open rule in
//     apps/web/styles.
//   * Next mounts the drawer inside main.app-main, not as a <body> child:
//     those two placement checks are test.fail at the exact legacy assertion.
import { expect, test, type Page } from "@playwright/test";
import { allCss } from "./layout-css";

const OPENER = '#projmatrix tbody tr:first-child td:first-child[role="button"]';
const translate = (page: Page) =>
  page.locator("#pdrawer").evaluate((e) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(e).transform);
    return [m.m41, m.m42];
  });

test.describe("check_drawer_geom.js", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/sessions");
    await page.locator("#pdrawer").waitFor({ state: "attached" });
  });

  test("drawer is a direct child of <body>", async ({ page }) => {
    test.fail(true, "Next mounts #pdrawer inside the /sessions view (main.app-main), not as a <body> child");
    expect(await page.locator("#pdrawer").evaluate((e) => e.parentElement === document.body)).toBe(true);
  });
  test("scrim is a direct child of <body>", async ({ page }) => {
    test.fail(true, "Next mounts #pdscrim inside the /sessions view (main.app-main), not as a <body> child");
    expect(await page.locator("#pdscrim").evaluate((e) => e.parentElement === document.body)).toBe(true);
  });
  test("no containing-block trap on any ancestor", async ({ page }) => {
    const bad = await page.locator("#pdrawer").evaluate((el) => {
      const out: string[] = [];
      let p = el.parentElement;
      while (p && p !== document.documentElement) {
        const s = getComputedStyle(p) as unknown as Record<string, string>;
        const c = ["transform", "filter", "perspective", "contain", "willChange"].find(
          (k) => s[k] && s[k] !== "none" && s[k] !== "auto" && s[k] !== "",
        );
        if (c) out.push(`${p.className || p.tagName}: ${c}=${s[c]}`);
        p = p.parentElement;
      }
      return out;
    });
    expect(bad).toEqual([]);
  });
  test("drawer is position:fixed", async ({ page }) => {
    expect(await page.locator("#pdrawer").evaluate((e) => getComputedStyle(e).position)).toBe("fixed");
  });
  test("drawer z-index is above the page", async ({ page }) => {
    const z = await page.locator("#pdrawer").evaluate((e) => getComputedStyle(e).zIndex);
    expect(parseInt(z, 10)).toBeGreaterThanOrEqual(50);
  });
  test("open class applied", async ({ page }) => {
    await page.locator(OPENER).click();
    await expect(page.locator("#pdrawer")).toHaveClass(/(^|\s)open(\s|$)/);
  });
  test(".drawer.open rule exists", () => {
    expect(/(?:\.drawer|#pdrawer)\.open\s*\{[^}]*\}/.test(allCss())).toBe(true);
  });
  test("closed state translates off-screen", async ({ page }) => {
    const [x, y] = await translate(page);
    expect(x !== 0 || y !== 0).toBe(true);
  });
  test("open state translates back to 0", async ({ page }) => {
    await page.locator(OPENER).click();
    await page.locator("#pdrawer.open").waitFor({ state: "attached" });
    await expect.poll(() => translate(page)).toEqual([0, 0]);
  });
});
