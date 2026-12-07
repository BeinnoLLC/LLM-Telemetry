// Legacy: tests/check_vcenter.js (G4: live-row cells vertically centred).
// T-26 Run I-1 (LLMTELEMET-297), playwright port, wave 1.
//
// ADAPTATIONS (legacy booted dashboard.html in jsdom with a stubbed fetch of
// live-data.json and read #livelist > div cards; here the real Home route is
// loaded on the frozen parity fixture and real computed styles are read):
//   * #livelist > div            -> .lv-list > .lvrow (Next LiveTable/LiveRow).
//   * .metacol (meta cell)       -> .lv-meta   (Next's model/meta column).
//   * .loecol  (gauge cell)      -> .lv-load   (Next's load column).
//   * .lvc-sess (session cell)   -> unchanged.
//   * "row itself is items-center": legacy checked the Tailwind class name
//     `items-center` on the row. Next centres via the .lvrow CSS rule, so the
//     assertion is the computed align-items === "center" (the behaviour the
//     class stood for), plus display:grid as in the legacy row check.
//   * Thresholds unchanged: every card, every cell, exact computed values.
//   * Cell checks cover ALL columns in each row that legacy named; the
//     Activity cell (.lvc-act, top-aligned by design in Next) is not one of
//     the legacy cells and is deliberately not asserted.
import { expect, test } from "@playwright/test";

test.describe("check_vcenter.js", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.locator(".lv-list .lvrow").first().waitFor();
  });

  const rows = (page: import("@playwright/test").Page) => page.locator(".lv-list > .lvrow");
  const styles = (page: import("@playwright/test").Page, sel: string) =>
    rows(page).evaluateAll(
      (els, s) =>
        els.map((c) => {
          const e = s ? c.querySelector(s) : c;
          if (!e) return null;
          const cs = getComputedStyle(e);
          return { display: cs.display, alignItems: cs.alignItems, alignSelf: cs.alignSelf, flexDirection: cs.flexDirection };
        }),
      sel,
    );

  test("cards rendered", async ({ page }) => {
    expect(await rows(page).count()).toBeGreaterThan(0);
  });

  test("every card has meta + gauge columns", async ({ page }) => {
    const m = await styles(page, ".lv-meta");
    const l = await styles(page, ".lv-load");
    expect(m.every(Boolean) && l.every(Boolean)).toBe(true);
  });

  test("G4: every row is a grid whose cells are centred on the cross axis", async ({ page }) => {
    const r = await styles(page, "");
    expect(r.every((s) => s!.display === "grid" && s!.alignItems === "center")).toBe(true);
  });

  test("meta cell follows the row centring (no override)", async ({ page }) => {
    const m = await styles(page, ".lv-meta");
    expect(m.every((s) => s!.alignSelf === "auto" || s!.alignSelf === "center")).toBe(true);
  });

  test("meta cell is a centred flex line", async ({ page }) => {
    const m = await styles(page, ".lv-meta");
    expect(m.every((s) => s!.display === "flex" && s!.flexDirection === "row" && s!.alignItems === "center")).toBe(true);
  });

  test("gauge cell follows the row centring (no override)", async ({ page }) => {
    const l = await styles(page, ".lv-load");
    expect(l.every((s) => s!.alignSelf === "auto" || s!.alignSelf === "center")).toBe(true);
  });

  test("gauge centred vertically in its column", async ({ page }) => {
    const l = await styles(page, ".lv-load");
    expect(l.every((s) => s!.alignItems === "center")).toBe(true);
  });

  test("session cell is a centred flex line", async ({ page }) => {
    const b = await styles(page, ".lvc-sess");
    expect(b.every((s) => s !== null && s.alignItems === "center")).toBe(true);
  });

  test("row itself is items-center", async ({ page }) => {
    const r = await styles(page, "");
    expect(r.every((s) => s!.alignItems === "center")).toBe(true);
  });
});
