// Legacy: tests/check_flowdrag.js (flow graph work-proportional glow +
// drag-to-reposition).
// T-26 Run I-3 (LLMTELEMET-297), playwright port, final wave.
//
// ADAPTATIONS: legacy booted dashboard.html in jsdom and opened the Flow tab;
// here the real /flow route in Chromium. "flow svg present" and "nodes
// rendered (> 3)" are real checks on svg#flow .nd. The Next FlowGraph.tsx sets
// no --heat/--glow custom property and has no pointerdown/move/up drag code
// (.dragging/.pinned are never applied; only a .nd.dragging CSS selector
// exists), so every heat and drag check is test.fixme naming the missing code.
import { expect, test } from "@playwright/test";
import { missing } from "./layout-css";

const NOHEAT = "FlowGraph.tsx sets no --heat on .nd";
const NODRAG = "FlowGraph.tsx has no pointerdown/pointermove/pointerup drag handling";

test.describe("check_flowdrag.js", () => {
  test("flow svg present", async ({ page }) => {
    await page.goto("/flow");
    await expect(page.locator("svg#flow")).toHaveCount(1);
  });
  test("nodes rendered", async ({ page }) => {
    await page.goto("/flow");
    expect(await page.locator("#flow .nd").count()).toBeGreaterThan(3);
  });
  missing("every node carries --heat", NOHEAT);
  missing("--heat is normalised 0..1", NOHEAT);
  missing("busiest node is at full heat", NOHEAT);
  missing("heat varies across nodes (not a constant)", NOHEAT);
  missing("every node carries a --glow colour", "FlowGraph.tsx sets no --glow on .nd");
  missing("within a node kind, glow rises with size", NOHEAT);
  missing("pointerdown starts a drag", `${NODRAG} (svg.drag never set)`);
  missing("dragged node marked .dragging", `${NODRAG} (.dragging never applied)`);
  missing("node moves with the pointer", NODRAG);
  missing("pointerup ends the drag", NODRAG);
  missing(".dragging cleared on release", NODRAG);
  missing("moved node marked .pinned", `${NODRAG} (.pinned never applied)`);
  missing("links re-drawn to the new position", NODRAG);
  missing("node clamped inside the canvas", NODRAG);
});
