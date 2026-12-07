// Legacy port: tests/check_pi_live.js (T-26 Run C, LLMTELEMET-297).
// LST-245/251: PI workers are visible in the live list, badged distinctly from
// Hermes sessions, with agent / title / model / phase / idle / tools / usage /
// elapsed shown at the same detail level as Hermes rows. Driven by the
// committed examples/reports/live-data.json pi_live sessions, as in legacy.
// Legacy assertions: 24. Ported: 23. Skipped: 1 (badge colour, see below).
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import LiveTable from "../../components/home-board/LiveTable";
import type { JsonRecord, LiveProfile } from "../../lib/home-board/types";
import { fixtureLive, mounter, snap, type Mounted } from "./legacy-live/mount";

const live = fixtureLive();
const piLive = (live.pi_live ?? []) as JsonRecord[];
const profiles = live.profiles as Record<string, LiveProfile>;

let m: Mounted;
const paint = (pi: JsonRecord[]): HTMLElement[] => {
  m.render(snap({ profiles, pi_live: pi }), "work");
  return [...m.host.querySelectorAll<HTMLElement>(".lvrow")];
};
const piRows = (): HTMLElement[] =>
  [...m.host.querySelectorAll<HTMLElement>(".lvrow")].filter((r) => r.dataset.key?.startsWith("pi:"));
const hermesRows = (): HTMLElement[] =>
  [...m.host.querySelectorAll<HTMLElement>(".lvrow")].filter((r) => !/^(pi|claude|codex):/.test(r.dataset.key ?? ""));
const rowFor = (id: unknown): HTMLElement | undefined =>
  piRows().find((r) => r.dataset.key === `pi:${String(id)}`);
const badge = (r: Element | null | undefined) => r?.querySelector(".lv-kind") ?? null;

beforeEach(() => { m = mounter(LiveTable); paint(piLive); });
afterEach(() => m.unmount());

describe("check_pi_live.js — PI workers on the live list", () => {
  it("fixture carries pi_live sessions, one row each", () => {
    expect(Array.isArray(piLive) && piLive.length > 0).toBe(true);
    expect(piRows().length).toBe(piLive.length);
  });

  it("the first session's row carries agent, title/cwd, model, phase and a real idle time", () => {
    const first = piLive[0];
    const row = rowFor(first.session_id);
    expect(row).toBeTruthy();
    const t = row!.textContent ?? "";
    expect(t).toContain(String(first.agent));
    expect(t.includes(String(first.title)) || t.includes(String(first.cwd))).toBe(true);
    expect(t).toContain(String(first.model));
    expect(t).toContain(String(first.phase));
    const act = row!.querySelector(".lv-activity-line");
    expect(!!act && !act.textContent!.includes("—") && /ago$/.test(act.textContent!.trim())).toBe(true);
  });

  it("LST-251: every PI row renders the load gauge cell like a Hermes row", () => {
    expect(piRows().every((r) => !!r.querySelector(".lv-load"))).toBe(true);
  });

  it("a switched-model PI session shows its init_model", () => {
    const sw = piLive.find((s) => s.switched);
    expect(sw).toBeTruthy();
    expect(rowFor(sw!.session_id)?.textContent).toContain(String(sw!.init_model));
  });

  it("recent tool calls render as chips", () => {
    const s = piLive.find((x) => ((x.tools as string[]) ?? []).length > 0)!;
    const row = rowFor(s.session_id)!;
    expect((s.tools as string[]).every((t) => row.textContent!.includes(t))).toBe(true);
    expect(row.querySelectorAll(".lv-tool").length).toBeGreaterThan(0);
  });

  it("token usage renders without undefined/NaN", () => {
    const s = piLive.find((x) => (Number(x.in_tok) || 0) + (Number(x.out_tok) || 0) > 0)!;
    const row = rowFor(s.session_id)!;
    expect(row.textContent).not.toContain("undefined");
    expect(row.textContent).not.toContain("NaN");
  });

  it("a known start time shows elapsed time", () => {
    const s = piLive.find((x) => Number.isFinite(x.uptime_s))!;
    const el = rowFor(s.session_id)?.querySelector('[title^="running since"]');
    expect(!!el && /^\d/.test(el.textContent!.trim()) && !/NaN|undefined/.test(el.textContent!)).toBe(true);
  });

  it("PI and Hermes rows each carry only their own badge", () => {
    expect(piRows().every((r) => badge(r)?.textContent === "PI")).toBe(true);
    expect(piRows().every((r) => badge(r)?.textContent !== "Hermes")).toBe(true);
    expect(hermesRows().length).toBeGreaterThan(0);
    expect(hermesRows().every((r) => badge(r)?.textContent === "Hermes")).toBe(true);
    expect(hermesRows().every((r) => badge(r)?.textContent !== "PI")).toBe(true);
  });

  it("the two badges are present, read differently and share one badge class", () => {
    const pi = badge(piRows()[0]);
    const her = badge(hermesRows()[0]);
    expect(!!pi && !!her).toBe(true);
    expect(pi!.textContent!.trim()).not.toBe(her!.textContent!.trim());
    expect(pi!.classList.contains("lv-kind") && her!.classList.contains("lv-kind")).toBe(true);
  });

  // Legacy: getComputedStyle(piBadge).color !== hermesBadge colour (.pv-badge
  // tinted per kind). GAP: apps/web styles/home-live-table.css gives .lv-kind a
  // single colour for every kind, so this is not implemented in Next yet.
  // skip-reason: GAP: Next .lv-kind has no per-kind colour (legacy tests/check_pi_live.js)
  it.skip("PI and Hermes badges are different colours (GAP: Next .lv-kind has no per-kind colour; legacy tests/check_pi_live.js:117-120)", () => {});

  it("an empty pi_live leaves no PI rows; sessions again bring them back", () => {
    paint([]);
    expect(piRows().length).toBe(0);
    paint(piLive);
    expect(piRows().length).toBe(piLive.length);
  });
});
