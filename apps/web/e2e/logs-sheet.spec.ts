// Legacy: tests/check_logs_sheet.js (#17 logs drawer as a mobile bottom sheet).
// T-26 Run I-1 (LLMTELEMET-297), playwright port, wave 1.
//
// ADAPTATIONS (the legacy suite read examples/reports/dashboard.html in jsdom
// and asserted the Python dashboard's #drawer live-tail sheet):
//   * The Next app has NO live-tail drawer: no #drawer, #navdrawerbtn (rail
//     "Live tail" item) or #draghandle exists in any route, and no stylesheet
//     carries a 92dvh sheet, translateY(100%) slide-up or scroll-snap .dtabs
//     strip. The only drawers are #pdrawer (project detail, desktop side
//     panel) and #tmodal, which are different components with different
//     contracts. Nothing is invented: every assertion that needs the missing
//     feature is test.fixme with that reason, so the gap stays visible in the
//     report instead of being asserted against another component.
//   * Each legacy chk() is one test, names kept verbatim.
//   * Presence probes below are REAL (they run against the live server) and
//     assert the gap still exists, so adding the sheet flips them red and
//     forces the fixmes to be unblocked.
import { expect, test } from "@playwright/test";

const ROUTES = ["/", "/logs", "/sessions", "/health"];

test.describe("check_logs_sheet.js", () => {
  test("gap probe: no #drawer / #navdrawerbtn / #draghandle in the Next shell yet", async ({ page }) => {
    for (const r of ROUTES) {
      await page.goto(r);
      const found = await page.evaluate(() =>
        ["drawer", "navdrawerbtn", "draghandle"].filter((i) => document.getElementById(i)),
      );
      expect(found, `route ${r}`).toEqual([]);
    }
  });

  const GAP = "Next has no live-tail bottom-sheet drawer (#drawer/#navdrawerbtn/#draghandle); see file header";
  const names = [
    "tablet (641-1024px) drawer widens to 60vw",
    "mobile (<=640px) drawer override block found",
    "mobile drawer becomes a bottom sheet at ~92dvh",
    "mobile drawer is anchored to the bottom edge, not the side",
    "mobile drawer slides up from the bottom (translateY), not in from the side",
    "the drag handle is shown at mobile width",
    "filter tabs become a horizontally scrollable non-wrapping strip with scroll-snap",
    "the drag handle is hidden by default (desktop never shows it)",
    "the drag handle element exists in markup",
    "#drawer exists",
    "#navdrawerbtn entry point exists (rail Live tail item; the floating tab was retired by UI pass A)",
    "clicking the rail Live tail opens the drawer",
    "opening the drawer pushes a history entry (so back closes it, #17)",
    "body scroll is locked (position:fixed) while the drawer is open",
    "a popstate (back gesture) closes the drawer",
    "body scroll lock is released when the drawer closes",
    "drawer reopens for the Escape check",
    "Escape still closes the drawer (no regression)",
  ];
  for (const n of names) {
    test.fixme(n, async () => {
      test.info().annotations.push({ type: "gap", description: GAP });
    });
  }
});
