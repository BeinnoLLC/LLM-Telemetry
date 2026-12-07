// Legacy port: tests/check_live_fanout.js (T-26 Run C, LLMTELEMET-297).
// #89/P10-01: a parent with 2+ children running collapses into one summary
// chip, so a burst of subagents reads as one event. The legacy fixture lives in
// the built dashboard (sess_fanout_parent + 2 live children, one top-level
// session with none); it is reproduced here in collector shape.
// apps/web ships the derivation (liveFanouts in lib/home-board/live-rows.ts)
// but no fan-out strip component yet, so the DOM-only checks are skipped.
// Legacy assertions: 9. Ported: 5. Skipped: 4 (strip element, visibility,
// <button type=button>, shared .ttitlebtn wiring — no strip in apps/web).
import { describe, expect, it } from "vitest";

import { buildLiveRows, liveFanouts } from "../../lib/home-board/live-rows";
import type { LiveProfile } from "../../lib/home-board/types";
import { snap } from "./legacy-live/mount";

const work = {
  live: [
    { id: "sess_36533392", title: "Billing service", parent: "", idle_s: 5, phase: "editing" },
    { id: "sess_fanout_parent", title: "Bulk-rename the export columns", parent: "", idle_s: 3, phase: "delegating" },
    { id: "sess_fanout_child_a", title: "rename a", parent: "sess_fanout_parent", kind: "subagent", idle_s: 2, phase: "editing" },
    { id: "sess_fanout_child_b", title: "rename b", parent: "sess_fanout_parent", kind: "subagent", idle_s: 4, phase: "editing" },
    // one child only: never a fan-out
    { id: "sess_lonely_child", title: "lonely", parent: "sess_lonely_parent", kind: "subagent", idle_s: 2, phase: "x" },
  ],
} as unknown as LiveProfile;
const rows = buildLiveRows(snap({ profiles: { work } }), "work");
const fanouts = liveFanouts(rows);

describe("check_live_fanout.js — fan-out summary", () => {
  it("exactly one fan-out for the one parent with 2 live children", () => {
    expect(fanouts.length).toBe(1);
  });

  it("states the running count, names the parent title and carries its id", () => {
    const [f] = fanouts;
    expect(f.label).toContain("2 running");
    expect(f.running).toBe(2);
    expect(f.label).toContain("Bulk-rename the export columns");
    expect(f.parentId).toBe("sess_fanout_parent");
  });

  it("sanity: the top-level sample session has no children; a single child never fans out", () => {
    expect(rows.filter((r) => r.parent === "sess_36533392").length).toBe(0);
    expect(fanouts.some((f) => f.parentId === "sess_lonely_parent")).toBe(false);
  });

  // skip-reason: GAP: no fan-out strip component in apps/web (legacy tests/check_live_fanout.js)
  it.skip("the #livefanout strip element exists (GAP: no fan-out strip component in apps/web; legacy tests/check_live_fanout.js:39)", () => {});
  // skip-reason: GAP: no strip (legacy tests/check_live_fanout.js)
  it.skip("the strip is visible when a fan-out exists (GAP: no strip; legacy tests/check_live_fanout.js:40)", () => {});
  // skip-reason: GAP: no strip (legacy tests/check_live_fanout.js)
  it.skip("the chip is a real <button type=button> (GAP: no strip; legacy tests/check_live_fanout.js:46-47)", () => {});
  // skip-reason: GAP: no transcript buttons in Next live rows (legacy tests/check_live_fanout.js)
  it.skip("the chip reuses the live-row .ttitlebtn transcript wiring (GAP: no transcript buttons in Next live rows; legacy tests/check_live_fanout.js:54-55)", () => {});
});
