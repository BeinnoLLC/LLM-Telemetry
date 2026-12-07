// Legacy: tests/check_wide_tables.js (#19 wide tables/lists responsive).
// T-26 Run I-1 (LLMTELEMET-297), playwright port, wave 1.
//
// ADAPTATIONS (legacy regex-scanned dashboard.html / dashboard.css source in
// Node; here the same contracts are read from the real rendered Next pages at
// the legacy 640px breakpoint, via computed style, which is stricter than a
// source regex):
//   * Mobile = 390x844 viewport (legacy block: @media(max-width:640px)).
//     Next's rule is @media (max-width:639px) (styles/health-view.css:96),
//     one pixel off; 390px is inside both.
//   * ".hrow wrap, name 100% line, overflow-wrap:anywhere": /health rows
//     (.hrow/.hname) read via getComputedStyle.
//   * ".frow wrap / .fmsg own line / .fmodel anywhere": Next's mobile CSS has
//     .frow{flex-wrap:wrap} and .fmodel{overflow-wrap:anywhere} but NO
//     `.frow .fmsg{flex:1 1 100%}` rule, so that one is test.fail (asserts
//     the exact legacy threshold and is expected to fail until the CSS is
//     added); not loosened.
//   * Desktop widths (.hname 172px, .hrate 52px): Next sizes these with
//     Tailwind arbitrary classes; asserted at 1280px on the rendered rows.
//   * pv-wrap / pv-tbl: /prices. The legacy ::after fade edge and sticky
//     first column rules do not exist in Next (.pv-wrap{padding:0} only), so
//     they are test.fail, as is .pv-wrap position:relative (Next computes
//     static). "old overflow-x wrapper gone" is checked on the DOM.
import { expect, test } from "@playwright/test";

const MOBILE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 900 };

test.describe("check_wide_tables.js: health rows and failure list", () => {
  test.use({ viewport: MOBILE });

  test("mobile block found: health rows exist at mobile width", async ({ page }) => {
    await page.goto("/health");
    expect(await page.locator(".hrow").count()).toBeGreaterThan(0);
  });

  test("health rows (.hrow) wrap onto multiple lines at mobile width instead of a fixed-width single row", async ({ page }) => {
    await page.goto("/health");
    const wraps = await page.locator(".hrow").evaluateAll((els) => els.map((e) => getComputedStyle(e).flexWrap));
    expect(wraps.length).toBeGreaterThan(0);
    expect(wraps.every((w) => w === "wrap")).toBe(true);
  });

  test("health row model name takes its own full-width line", async ({ page }) => {
    await page.goto("/health");
    const r = await page.locator(".hrow .hname").evaluateAll((els) =>
      els.map((e) => {
        const s = getComputedStyle(e);
        return { grow: s.flexGrow, shrink: s.flexShrink, basis: s.flexBasis, w: e.getBoundingClientRect().width, pw: (e.parentElement as HTMLElement).clientWidth };
      }),
    );
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.grow === "1" && x.shrink === "1" && x.basis === "100%")).toBe(true);
  });

  test("health row model name can break mid-word (overflow-wrap:anywhere) so a long id never forces horizontal scroll", async ({ page }) => {
    await page.goto("/health");
    const ow = await page.locator(".hrow .hname").evaluateAll((els) => els.map((e) => getComputedStyle(e).overflowWrap));
    expect(ow.length).toBeGreaterThan(0);
    expect(ow.every((v) => v === "anywhere")).toBe(true);
  });

  test("failure rows (.frow) wrap at mobile width", async ({ page }) => {
    await page.goto("/health");
    const n = await page.locator(".frow").count();
    test.skip(n === 0, "frozen fixture renders no failure rows; nothing to measure");
    const wraps = await page.locator(".frow").evaluateAll((els) => els.map((e) => getComputedStyle(e).flexWrap));
    expect(wraps.every((w) => w === "wrap")).toBe(true);
  });

  test("failure message takes its own full-width line so it is never truncated to a sliver", async ({ page }) => {
    test.fail(true, "Next styles/health-view.css has no `.frow .fmsg{flex:1 1 100%}` mobile rule (legacy has it)");
    await page.goto("/health");
    const n = await page.locator(".frow .fmsg").count();
    expect(n, "no .fmsg rows in fixture; cannot be measured").toBeGreaterThan(0);
    const b = await page.locator(".frow .fmsg").evaluateAll((els) => els.map((e) => getComputedStyle(e).flexBasis));
    expect(b.every((v) => v === "100%")).toBe(true);
  });

  test("failure row model name can break mid-word too", async ({ page }) => {
    await page.goto("/health");
    const n = await page.locator(".frow .fmodel").count();
    test.skip(n === 0, "frozen fixture renders no failure rows; nothing to measure");
    const ow = await page.locator(".frow .fmodel").evaluateAll((els) => els.map((e) => getComputedStyle(e).overflowWrap));
    expect(ow.every((v) => v === "anywhere")).toBe(true);
  });
});

test.describe("check_wide_tables.js: desktop keeps the fixed-width layout", () => {
  test.use({ viewport: DESKTOP });

  test("desktop health-row name column still exists at its original fixed width outside the mobile override", async ({ page }) => {
    await page.goto("/health");
    const w = await page.locator(".hrow .hname").first().evaluate((e) => getComputedStyle(e).width);
    expect(w).toBe("172px");
  });

  test("desktop health-row rate column still exists at its original width", async ({ page }) => {
    await page.goto("/health");
    const w = await page.locator(".hrow .hrate").first().evaluate((e) => getComputedStyle(e).width);
    expect(w).toBe("52px");
  });
});

test.describe("check_wide_tables.js: Prices rates table", () => {
  test.use({ viewport: MOBILE });

  test("rates table wrapper is positioned for the sticky column (.pv-wrap)", async ({ page }) => {
    test.fail(true, "Next .pv-wrap computes position:static (legacy: relative)");
    await page.goto("/prices");
    const pos = await page.locator(".pv-wrap").first().evaluate((e) => getComputedStyle(e).position);
    expect(pos).toBe("relative");
  });

  test("fading right edge signalling more columns off-screen", async ({ page }) => {
    test.fail(true, "Next .pv-wrap has no ::after fade edge (padding:0 only)");
    await page.goto("/prices");
    const r = await page.locator(".pv-wrap").first().evaluate((e) => {
      const s = getComputedStyle(e, "::after");
      return { c: s.content, bg: s.backgroundImage, w: s.width };
    });
    expect(r.c).toBe('""');
    expect(r.w).toBe("26px");
    expect(r.bg).toContain("linear-gradient");
  });

  test("rates table pins its first column (model identity) while scrolling horizontally", async ({ page }) => {
    test.fail(true, "Next .pv-tbl first column is not position:sticky");
    await page.goto("/prices");
    const pos = await page.locator(".pv-tbl tbody td:first-child").first().evaluate((e) => getComputedStyle(e).position);
    expect(pos).toBe("sticky");
  });

  test("the Prices view table renders inside .pv-wrap (class on the wrapper element)", async ({ page }) => {
    await page.goto("/prices");
    expect(await page.locator(".pv-wrap .pv-tbl").count()).toBeGreaterThan(0);
  });

  test("the old unstyled overflow-x wrapper div is gone (pv-wrap owns scrolling now)", async ({ page }) => {
    await page.goto("/prices");
    const n = await page.locator('div[style*="overflow-x:auto"], div[style*="overflow-x: auto"]').count();
    expect(n).toBe(0);
  });
});
