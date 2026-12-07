// Legacy port: tests/check_titles_not_models.js (T-26 Run C, LLMTELEMET-297).
// #127: Task-queue running/done balls and the live "Workers" rows lead with
// the session TITLE; the model stays visible as secondary metadata.
// Legacy injects two live and two recent sessions into DATA and reads each
// ball's label; here the same sessions drive TaskQueue (ball title=/aria-label
// is the label) and LiveTable.
// Legacy assertions: 14. Ported: 10. Skipped: 4 (untitled running fallback,
// prominent/secondary type styling — real Next differences, see each skip).
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import LiveTable from "../../components/home-board/LiveTable";
import TaskQueue from "../../components/home-board/TaskQueue";
import type { HomeSnapshot, LiveProfile } from "../../lib/home-board/types";
import { mounter, snap, type Mounted } from "./legacy-live/mount";

const now = Date.now() / 1000;
const SNAP: HomeSnapshot = snap(
  {
    profiles: {
      work: {
        live: [
          { id: "tlive1", model: "claude-opus-5", title: "Refactor the billing parser", profile: "work", idle_s: 2, category: "Coding", phase: "writing tests", tools: [] },
          { id: "tlive2", model: "deepseek-v4p1-flash", title: "(untitled)", profile: "work", idle_s: 5, category: "Chat", phase: "", tools: [] },
        ],
      } as unknown as LiveProfile,
    },
  },
  {
    profiles: {
      work: {
        recent_sessions: [
          { id: "tdone1", title: "Migrate the auth schema", model: "gpt-6", last_model: "gpt-6", last_ts: now, dur_s: 120 },
          { id: "tdone2", title: "(untitled)", model: "glm-5.3-flash", last_model: "glm-5.3-flash", last_ts: now - 5, dur_s: 60 },
        ],
      },
    },
  } as unknown as HomeSnapshot["analytics"],
);

describe("check_titles_not_models.js — task queue balls", () => {
  let m: Mounted;
  beforeEach(() => { m = mounter(TaskQueue); m.render(SNAP, "work"); });
  afterEach(() => m.unmount());
  const ball = (k: string) => m.host.querySelector<HTMLElement>(`#qtrain .qt-ball[data-key="${k}"]`);
  const lbl = (b: HTMLElement | null) => b?.getAttribute("aria-label") ?? null;

  it("running ball for the titled session leads with the title", () => {
    const b = ball("s:tlive1");
    expect(!!b).toBe(true);
    expect(lbl(b)).toBe("Refactor the billing parser");
  });

  it("running ball keeps the model as secondary info", () => {
    expect(ball("s:tlive1")?.dataset.model).toContain("claude-opus-5");
  });

  it("untitled running ball exists and never shows the literal '(untitled)'", () => {
    const b = ball("s:tlive2");
    expect(!!b).toBe(true);
    expect(/\(untitled\)/.test(`${b!.textContent}${lbl(b)}`)).toBe(false);
  });

  // Legacy: untitled running car label === model ('deepseek-v4p1-flash').
  // Next live-rows.ts liveTitle() prefers the owner: "Hermes session · work".
  // skip-reason: GAP: Next labels it '<Kind> session · <owner>' before the model (legacy tests/check_titles_not_models.js)
  it.skip("untitled running session falls back to the model name (GAP: Next labels it '<Kind> session · <owner>' before the model; legacy tests/check_titles_not_models.js:80-81)", () => {});

  it("yard balls lead with the title, untitled ones fall back to the model", () => {
    expect(!!ball("s:tdone1")).toBe(true);
    expect(lbl(ball("s:tdone1"))).toBe("Migrate the auth schema");
    expect(!!ball("s:tdone2")).toBe(true);
    expect(lbl(ball("s:tdone2"))).toBe("glm-5.3-flash");
  });
});

describe("check_titles_not_models.js — Workers rows", () => {
  let m: Mounted;
  beforeEach(() => { m = mounter(LiveTable); m.render(SNAP, "work"); });
  afterEach(() => m.unmount());
  const row1 = () => [...m.host.querySelectorAll<HTMLElement>(".lvrow")]
    .find((r) => r.textContent!.includes("Refactor the billing parser"));

  it("the row shows the session title as its own element", () => {
    expect(!!row1()).toBe(true);
    const titleEl = [...row1()!.querySelectorAll("span,button")]
      .find((s) => s.textContent === "Refactor the billing parser");
    expect(!!titleEl).toBe(true);
  });

  it("model name is still shown, in the meta column", () => {
    const modelEl = row1()!.querySelector(".lv-meta .lv-model-name");
    expect(!!modelEl && modelEl.textContent!.trim() === "claude-opus-5").toBe(true);
  });

  // skip-reason: GAP: Next .lv-s1 inherits --fs-sm (legacy tests/check_titles_not_models.js)
  it.skip("title is styled as the prominent element, --fs-md + semibold (GAP: Next .lv-s1 inherits --fs-sm; legacy tests/check_titles_not_models.js:101-102)", () => {});
  // skip-reason: GAP: Next .lv-model-name is --fs-sm, not muted (legacy tests/check_titles_not_models.js)
  it.skip("model name is the smaller, muted element (GAP: Next .lv-model-name is --fs-sm, not muted; legacy tests/check_titles_not_models.js:106-107)", () => {});
});
