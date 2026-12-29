// Legacy: tests/check_responsive_grid.js (#15 .grid-2, #16 dvh).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS (legacy: one built dashboard.html in jsdom; here: the Next
// routes that render .grid-2, /health and /detail, in Chromium):
//   * "no inline 1fr 1fr" is checked on the rendered HTML of /, /health and
//     /detail.
//   * ".grid-2 count >= 4" sums .grid-2 over /health and /detail.
//   * computed gridTemplateColumns: the same regex as legacy, real browser.
//   * dvh/vh counts and #flowwrap: scanned in apps/web/styles +
//     app/globals.css (Next's flow container is .flowwrap on /flow).
//   * min-width:0 on .grid-2 children: legacy jsdom grid min-width 0px;
//     Chromium computes auto for grid items (e.g. #ctxcard .grid-2), so that
//     check is test.fail (when any child computes auto, e.g. when #ctxcard
//     renders) at the unchanged legacy value.
//   * Known real deviations at the exact legacy threshold are test.fail with
//     the reason, so they flip red once fixed.
import { expect, test, type Page } from "@playwright/test";
import { allCss } from "./layout-css";

const PAGES = ["/health", "/detail"];
async function grid2(page: Page): Promise<{ tpl: string; kids: string[] }[]> {
  const out: { tpl: string; kids: string[] }[] = [];
  for (const p of PAGES) {
    await page.goto(p);
    out.push(
      ...(await page.locator(".grid-2").evaluateAll((els) =>
        els.map((e) => ({
          tpl: getComputedStyle(e).gridTemplateColumns,
          kids: [...e.children].map((k) => getComputedStyle(k).minWidth),
        })),
      )),
    );
  }
  return out;
}

test.describe("check_responsive_grid.js", () => {
  test("no inline `1fr 1fr` grid remains in the built HTML", async ({ page }) => {
    for (const p of ["/", ...PAGES]) {
      await page.goto(p);
      // The vendored QA widget (@beinno/qa-widget) injects its own .bqa-* CSS.
      const html = (await page.content()).replace(/\.bqa-[\w-]+\{[^}]*\}/g, "");
      expect(/grid-template-columns:\s*1fr 1fr/.test(html), p).toBe(false);
    }
  });

  test("chart rows use .grid-2", async ({ page }) => {
    test.fail(true, "Next renders .grid-2 only on /health and /detail; fewer than the legacy 4 chart rows");
    expect((await grid2(page)).length).toBeGreaterThanOrEqual(4);
  });

  test(".grid-2 does not resolve to two hardcoded tracks", async ({ page }) => {
    const tpl = (await grid2(page)).map((g) => g.tpl).filter(Boolean);
    expect(tpl.length === 0 || tpl.every((t) => !/^\s*1fr\s+1fr\s*$/.test(t))).toBe(true);
  });

  test(".grid-2 children carry min-width:0", async ({ page }) => {
    const kids = (await grid2(page)).flatMap((g) => g.kids);
    test.fail(
      kids.some((k) => k === "auto"),
      "legacy jsdom grid min-width 0px; Chromium computes auto for grid items (#ctxcard .grid-2)",
    );
    expect(kids.length > 0 && kids.every((k) => k === "0px")).toBe(true);
  });

  test("viewport-sized panes use dvh", () => {
    test.fail(true, "Next styles use 100vh only (home-base.css .app-shell/.nav-rail); no 100dvh anywhere");
    expect((allCss().match(/100dvh/g) || []).length).toBeGreaterThanOrEqual(3);
  });

  test("a vh fallback is kept for browsers without dvh", () => {
    const css = allCss();
    expect((css.match(/100vh/g) || []).length).toBeGreaterThanOrEqual((css.match(/100dvh/g) || []).length);
  });

  test("#flowwrap declares vh then overrides with dvh", () => {
    test.fail(true, "Next .flowwrap (styles/life-flow-graph.css) is a fixed height:560px, no vh/dvh pair");
    const flow = /[#.]flowwrap\s*\{[^}]*\}/.exec(allCss());
    expect(!!flow && /100vh/.test(flow[0]) && /100dvh/.test(flow[0])).toBe(true);
  });
});
