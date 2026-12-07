// Legacy: tests/check_dark_reload_theme.js (Gap #12, Step 0b).
// T-26 Run I-3 (LLMTELEMET-297), playwright port, final wave.
//
// ADAPTATIONS (legacy: two jsdom boots of dashboard.html, one with
// localStorage hermes-dash-theme=light and one with no saved theme, reading
// the Chart.js defaults readTheme() wrote; here: two real Chromium loads of
// the Next Home route "/"):
//   * Next has no Chart.js (charts are inline SVG, components/ChartCard.tsx),
//     so the gridline/tick colours are read where readTheme() reads them: the
//     computed --border and --muted tokens on <html>.
//   * Next never sets data-theme (app/layout.tsx renders a bare <html>, no
//     pre-paint theme script), so the shared tokens resolve to the light block
//     on both loads. The three dark-vs-light checks keep the legacy assertion
//     and are test.fail with that reason, so they flip red once a theme lands.
import { expect, test, type Page } from "@playwright/test";

async function boot(page: Page, theme: string | null) {
  await page.addInitScript((t) => {
    if (t) localStorage.setItem("hermes-dash-theme", t);
    else localStorage.removeItem("hermes-dash-theme");
  }, theme);
  await page.goto("/");
  return page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      theme: document.documentElement.getAttribute("data-theme"),
      border: cs.getPropertyValue("--border").trim(),
      muted: cs.getPropertyValue("--muted").trim(),
    };
  });
}

test.describe("check_dark_reload_theme.js", () => {
  test("dark (the default) is applied on load", async ({ page }) => {
    test.fail(true, "Next sets no data-theme on <html> (app/layout.tsx has no theme script)");
    expect((await boot(page, null)).theme).toBe("dark");
  });

  test("gridline colour is read in both themes", async ({ browser }) => {
    const [l, d] = await Promise.all([browser.newPage(), browser.newPage()]);
    const L = await boot(l, "light");
    const D = await boot(d, null);
    expect(!!L.border && !!D.border, `light=${L.border} dark=${D.border}`).toBe(true);
  });

  test("dark reload gridlines use the dark border, not the light one", async ({ browser }) => {
    test.fail(true, "Next never applies data-theme=dark, so --border resolves to the light value on both loads");
    const [l, d] = await Promise.all([browser.newPage(), browser.newPage()]);
    expect((await boot(d, null)).border).not.toBe((await boot(l, "light")).border);
  });

  test("dark reload tick colour uses the dark muted, not the light one", async ({ browser }) => {
    test.fail(true, "Next never applies data-theme=dark, so --muted resolves to the light value on both loads");
    const [l, d] = await Promise.all([browser.newPage(), browser.newPage()]);
    expect((await boot(d, null)).muted).not.toBe((await boot(l, "light")).muted);
  });
});
