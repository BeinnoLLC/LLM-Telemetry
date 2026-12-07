// Legacy: tests/check_mobile_pass.js (#13 mobile pass, <=640px).
// T-26 Run I-2 (LLMTELEMET-297), playwright port, wave 2.
//
// ADAPTATIONS (legacy: jsdom on built dashboard.html + regex over its inline
// CSS; here: the real Next Home route "/" at 390x844 plus a scan of the Next
// stylesheets in apps/web/styles + app/globals.css):
//   * Every structure check names a legacy element the Next tree does not
//     render (#filterbar, #presets radiogroup, #rangepop, #fbfilters/#fbsheet,
//     #livelist .liverow/.metacol/.loecol). Each is test.fixme naming the
//     missing element; none is skipped wholesale.
//   * CSS rules for .statgrid, .lvscroll, .olgrid and the filterbar sheet name
//     classes no Next stylesheet or component defines: test.fixme.
//   * "live rows no longer stack as cards" is a negative rule: scanned in the
//     Next CSS, real test.
//   * "44x44 tap target": measured on the visible buttons/chips of "/" at
//     390px (computed min-height/min-width), exact 44px threshold; Next lacks
//     the rule, so it is test.fail and flips red once the rule lands.
import { expect, test } from "@playwright/test";
import { allCss, missing } from "./layout-css";

const MOBILE = { width: 390, height: 844 };

test.describe("check_mobile_pass.js: markup/structure", () => {
  missing("#filterbar exists (one filter card, U-2)", "Next Home renders no #filterbar element");
  missing("the range presets are one radiogroup", "Next has no #presets [role=radiogroup] range control");
  missing("seven presets plus Custom are radios", "Next has no #presets [role=radio] buttons (legacy expects 8)");
  missing("Custom names the popover it opens (a11y)", "Next has no #presets [data-key=custom] / #rangepop");
  missing("the date popover starts closed", "Next has no #rangepop popover");
  missing("clicking Custom opens the date popover", "Next has no Custom preset / #rangepop");
  missing("Apply closes it", "Next has no #rangeapply button");
  missing("phones get a Filters button and a bottom sheet", "Next has no #fbfilters button / #fbsheet sheet");
  missing("\"Workers\" rows carry a stable .liverow class", "Next Home has no #livelist .liverow rows");
  missing("every liverow still has its metacol", "Next has no .liverow .metacol");
  missing("every liverow still has its loecol (gauge)", "Next has no .liverow .loecol gauge");
});

test.describe("check_mobile_pass.js: CSS rules", () => {
  missing("KPI cards go 2-up at <=899px", "no Next CSS/component defines .statgrid.live/.statgrid.totals");
  missing("KPI cards stay 2-up on phones and go to 1 column only below 360px", "no Next .statgrid rule at max-width:359px");
  missing("live table scrolls sideways inside its own panel (overflow-x:auto, min-width:0)", "no Next .lvscroll element or rule");

  test("live rows no longer stack as cards at mobile width", () => {
    expect(/#livelist \.liverow\{flex-direction:column/.test(allCss())).toBe(false);
  });

  missing(".olgrid (Ollama host cards) forced to a single column at mobile width", "no Next .olgrid element or rule");

  test.describe("rendered at 390px", () => {
    test.use({ viewport: MOBILE });
    test("chips/buttons get a 44x44 minimum tap target at mobile width", async ({ page }) => {
      test.fail(true, "Next has no mobile rule `.chip, button{min-height:44px;min-width:44px}` (legacy has it)");
      await page.goto("/");
      const r = await page.locator("button, .chip").evaluateAll((els) =>
        els
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .map((e) => {
            const s = getComputedStyle(e);
            return { h: s.minHeight, w: s.minWidth };
          }),
      );
      expect(r.length, "no visible buttons/chips on / to measure").toBeGreaterThan(0);
      expect(r.every((x) => x.h === "44px" && x.w === "44px")).toBe(true);
    });
  });

  missing("phones: 44px range segments and the filters bottom sheet", "no Next .filterbar .seg-btn / .fb-sheet rule");
  missing("the mobile rules are scoped inside a single @media(max-width:640px) block", "the scoped block is keyed on .olgrid, which Next does not define");
  missing("olgrid 1-col rule lives inside the mobile block", "no Next .olgrid rule");
});
