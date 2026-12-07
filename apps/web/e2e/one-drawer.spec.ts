// Legacy: tests/check_one_drawer.js (LLMTELEMET-314 one Drawer component).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS: legacy regex-scanned dashboard.html for #drawer and #pdrawer.
//   * Next renders only #pdrawer (on /sessions, components/sessions-logs/
//     ProjectDrawer.tsx); there is no #drawer detail panel: its checks are
//     test.fixme.
//   * #pdrawer class checks read the rendered DOM; id-rule checks use the
//     legacy regexes on apps/web/styles + app/globals.css.
//   * ".drawer-wide stays 420px": measured on the open #pdrawer at 1280px
//     (min(420px,92vw) = 420px).
//   * prefers-reduced-motion: emulated; computed transition-duration of
//     #pdrawer closed and open must be 0.
//   * Real deviations are test.fail at the exact legacy threshold.
import { expect, test, type Page } from "@playwright/test";
import { allCss, missing } from "./layout-css";

const OPENER = '#projmatrix tbody tr:first-child td:first-child[role="button"]';
const SHELL = /(^|[;{\s])(position|transform|width|background|border-left|box-shadow|transition|display|flex-direction)\s*:/;
const idRules = (id: string) => [...allCss().matchAll(new RegExp("(?:^|[}\\s])#" + id + "\\s*\\{([^}]*)\\}", "g"))];
const cls = (page: Page) => page.locator("#pdrawer").evaluate((e) => [...e.classList]);
async function openDrawer(page: Page): Promise<void> {
  await page.goto("/sessions");
  await page.locator(OPENER).click();
  await page.locator("#pdrawer.open").waitFor({ state: "attached" });
}

test.describe("check_one_drawer.js", () => {
  missing("#drawer carries class drawer", "Next renders no #drawer detail panel");
  test("#pdrawer carries class drawer", async ({ page }) => {
    await page.goto("/sessions");
    expect(await cls(page)).toContain("drawer");
  });
  test("#pdrawer is the drawer-wide variant", async ({ page }) => {
    await page.goto("/sessions");
    expect(await cls(page)).toContain("drawer-wide");
  });
  missing("#drawer id rule exists", "Next has no #drawer rule");
  missing("#drawer id rules declare no shell properties", "Next has no #drawer rule");
  test("#pdrawer id rule exists", () => {
    expect(idRules("pdrawer").length).toBeGreaterThan(0);
  });
  test("#pdrawer id rules declare no shell properties", () => {
    test.fail(true, "Next styles/project-drawer.css puts the shell (position, transform, width, ...) on #pdrawer, not on a shared .drawer rule");
    expect(idRules("pdrawer").every((m) => !SHELL.test(m[1]))).toBe(true);
  });

  test.describe("1280px", () => {
    test.use({ viewport: { width: 1280, height: 900 } });
    test(".drawer-wide stays 420px", async ({ page }) => {
      test.fail(true, "Next #pdrawer is max-width:min(46rem,100vw); no .drawer-wide{width:min(420px,92vw)} rule");
      await openDrawer(page);
      await expect.poll(() => page.locator("#pdrawer").evaluate((e) => e.getBoundingClientRect().width)).toBe(420);
    });
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("drawer transitions are off under prefers-reduced-motion", async ({ page }) => {
      const dur = () => page.locator("#pdrawer").evaluate((e) => getComputedStyle(e).transitionDuration);
      await page.goto("/sessions");
      const closed = await dur();
      await page.locator(OPENER).click();
      await page.locator("#pdrawer.open").waitFor({ state: "attached" });
      const open = await dur();
      for (const d of [closed, open]) expect(d.split(",").every((x) => parseFloat(x) === 0), d).toBe(true);
    });
  });
});
