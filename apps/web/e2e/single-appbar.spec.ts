// Legacy: tests/check_single_appbar.js (LLMTELEMET-315 exactly one app bar).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS: legacy scanned src/llm_telemetry/web/{css,js,dashboard.html};
// here the same regexes scan apps/web/styles + app/globals.css (CSS) and
// apps/web/{components,lib,app} TS/TSX (comments stripped), and the rendered
// "/" page replaces the template HTML.
//   * Next has no #appbar shell at all (no role=banner, no sticky top bar,
//     no theme toggle): "exactly one app bar shell rule", "the one shell rule
//     is #appbar", "#appbar keeps its sticky rule", "exactly one role=banner",
//     "exactly one #appbar" and the theme-toggle smoke are test.fixme naming
//     #appbar.
//   * Every "retired shell is gone" check is real. The four legacy JS checks
//     per file are grouped into one test per source file.
//   * jsdom smoke "exactly one h1": real on rendered "/".
import { expect, test } from "@playwright/test";
import { join } from "node:path";
import { WEB, cssSources, missing, srcFiles } from "./layout-css";

const NO_APPBAR = "Next AppShell renders no #appbar / role=banner app bar";
const JS = ["components", "lib", "app"].flatMap((d) => srcFiles(join(WEB, d)));

test.describe("check_single_appbar.js: CSS", () => {
  const RETIRED = [/\.appbar\b/, /#hamburger\b/, /#barmore\b/, /#barmenu\b/];
  for (const [f, text] of cssSources()) {
    for (const re of RETIRED) {
      test(`${f}: retired selector ${re} is gone`, () => {
        expect(text.match(re)?.[0]).toBeUndefined();
      });
    }
  }
  missing("exactly one app bar shell rule", `${NO_APPBAR} (legacy counts exactly the #appbar sticky flex rule)`);
  missing("the one shell rule is #appbar", NO_APPBAR);
  missing("#appbar keeps its sticky top shell rule", NO_APPBAR);
});

test.describe("check_single_appbar.js: markup", () => {
  missing("exactly one role=\"banner\" in the template", NO_APPBAR);
  missing("exactly one #appbar element in the template", NO_APPBAR);
  test("no .appbar markup in the template", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".appbar")).toHaveCount(0);
  });
  for (const id of ["hamburger", "barmore", "barmenu"]) {
    test(`no #${id} markup in the template`, async ({ page }) => {
      await page.goto("/");
      await expect(page.locator(`#${id}`)).toHaveCount(0);
    });
  }
});

test.describe("check_single_appbar.js: JS", () => {
  for (const [f, text] of JS) {
    test(`${f}: no JS for a second app bar`, () => {
      expect(
        text.match(/getElementById\(\s*['"](?:hamburger|barmore|barmenu|appbar2)['"]|querySelector(?:All)?\(\s*['"][^'"]*\.(?:appbar|topbar|app-bar)\b/)?.[0],
      ).toBeUndefined();
      expect(text.match(/role\s*=\s*["']banner["']/)?.[0], "template string with role=banner").toBeUndefined();
      expect(text.match(/id\s*=\s*["']appbar["']/)?.[0], "template string with id=appbar").toBeUndefined();
      expect(text.match(/classList\.add\([^)]*['"]appbar['"]/)?.[0], "classList.add of appbar").toBeUndefined();
    });
  }
});

test.describe("check_single_appbar.js: smoke", () => {
  missing("jsdom: exactly one role=banner", NO_APPBAR);
  test("jsdom: exactly one h1", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
  });
  missing("jsdom: exactly one Toggle theme button", "Next has no button[aria-label=\"Toggle theme\"]");
  missing("jsdom: clicking toggle changes data-theme", "Next has no theme toggle");
});
