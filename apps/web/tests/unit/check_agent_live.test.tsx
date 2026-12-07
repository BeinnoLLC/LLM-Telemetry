// Legacy port: tests/check_agent_live.js (T-26 Run C, LLMTELEMET-297).
// Claude Code / Codex (agent-worker) sessions on the live table: badged with
// their own kind, merged into the live list keyed '<engine>:<id>', and counted
// by the live KPIs ("Sessions in flight" yes, "Agents alive" no).
// Legacy drives renderLive() on the built page; here the same fixture drives
// the Next LiveTable (DOM) and liveKpis() (the KPI derivation LiveKpis renders).
// Legacy assertions: 21. Ported: 21 (glyph checks map to the .lv-kind badge,
// the Next equivalent of [data-kindbadge]).
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import LiveTable from "../../components/home-board/LiveTable";
import { EMPTY_THROUGHPUT, liveKpis, throughputFor } from "../../lib/home-board/kpis";
import type { JsonRecord, LiveProfile } from "../../lib/home-board/types";
import { mounter, snap, type Mounted } from "./legacy-live/mount";

const AGENTS: JsonRecord[] = [
  { engine: "claude", session_id: "c-1", cwd: "/w/alpha", title: "alpha", model: "claude-opus-4-5", idle_s: 12, phase: "running Bash" },
  { engine: "codex", session_id: "x-1", cwd: "/w/beta", title: "beta", model: null, idle_s: 30, phase: "thinking" },
];
const HERMES: JsonRecord[] = [{ id: "h-1", title: "hermes one", model: "m", idle_s: 3, phase: "editing" }];
const PI: JsonRecord[] = [{ agent: "a", session_id: "p-1", title: "pi one", model: "sage", idle_s: 4, phase: "running bash" }];
const work: LiveProfile = {
  live: HERMES,
  agents: [{ state: "alive" }, { state: "dead" }],
} as unknown as LiveProfile;

let m: Mounted;
const paint = (agentLive: JsonRecord[]): HTMLElement[] => {
  m.render(snap({ profiles: { work }, pi_live: PI, agent_live: agentLive }), "work");
  return [...m.host.querySelectorAll<HTMLElement>(".lvrow")];
};
const agentRows = (): HTMLElement[] =>
  [...m.host.querySelectorAll<HTMLElement>(".lvrow")]
    .filter((r) => /^(claude|codex):/.test(r.dataset.key ?? ""));
const kpis = (agentLive: JsonRecord[]) => {
  const cards = liveKpis(work, "work", { work }, PI, agentLive, throughputFor("work", EMPTY_THROUGHPUT));
  const by = (k: string) => cards.find((c) => c.key === k)!;
  return { sessions: by("sessions"), agents: by("agents") };
};
const badge = (row: HTMLElement | undefined): string =>
  row?.querySelector(".lv-kind")?.textContent ?? "";

beforeEach(() => { m = mounter(LiveTable); });
afterEach(() => m.unmount());

describe("check_agent_live.js — agent sessions on the live table", () => {
  it("baseline has no agent rows, then one row per session", () => {
    paint([]);
    expect(agentRows().length).toBe(0);
    paint(AGENTS);
    expect(agentRows().length).toBe(2);
  });

  it("badges each engine with its own kind, distinct from PI and Hermes", () => {
    const rows = paint(AGENTS);
    const c = rows.find((r) => r.dataset.key === "claude:c-1");
    const x = rows.find((r) => r.dataset.key === "codex:x-1");
    expect(badge(c)).toBe("Claude");
    expect(badge(x)).toBe("Codex");
    expect(badge(c)).not.toBe(badge(x));
    const pi = rows.find((r) => r.dataset.key === "pi:p-1");
    const her = rows.find((r) => r.dataset.key === "h-1");
    expect([badge(pi), badge(her)]).toEqual(["PI", "Hermes"]);
    expect([badge(pi), badge(her)]).not.toContain(badge(c));
  });

  it("row shows title and phase; unknown model renders as a dash", () => {
    const rows = paint(AGENTS);
    const c = rows.find((r) => r.dataset.key === "claude:c-1")!;
    const x = rows.find((r) => r.dataset.key === "codex:x-1")!;
    expect(c.textContent).toContain("alpha");
    expect(c.textContent).toContain("running Bash");
    expect(x.textContent).toContain("—");
    expect(x.textContent).not.toMatch(/null|undefined/);
  });

  it("Sessions in flight counts agent sessions; Agents alive ignores them", () => {
    const base = kpis([]);
    const now = kpis(AGENTS);
    expect(now.sessions.value).toBe((base.sessions.value as number) + 2);
    expect(now.agents.value).toBe(base.agents.value);
    // denominator ("/2") and its wording unchanged
    expect(`${now.agents.display}${now.agents.unit}${now.agents.sub}`)
      .toBe(`${base.agents.display}${base.agents.unit}${base.agents.sub}`);
  });

  it("idle sessions are listed but not in flight; duplicates collapse to the freshest", () => {
    const withIdle = [...AGENTS, { engine: "codex", session_id: "x-2", title: "done", idle_s: 5, phase: "idle" }];
    const base = kpis([]);
    expect(kpis(withIdle).sessions.value).toBe((base.sessions.value as number) + 2);
    paint(withIdle);
    expect(agentRows().length).toBe(3);

    const dup = [AGENTS[0], { ...AGENTS[0], idle_s: 1, title: "fresh" }];
    paint(dup);
    expect(agentRows().length).toBe(1);
    expect(agentRows()[0].textContent).toContain("fresh");
    expect(kpis(dup).sessions.value).toBe((base.sessions.value as number) + 1);
  });

  it("absolute cwd never reaches the DOM", () => {
    paint(AGENTS);
    expect(m.host.innerHTML.includes("/w/alpha")).toBe(false);
  });

  it("XSS in title, phase and model stays inert text", () => {
    const XSS = '<img src=x onerror="window.__pwn=1">"\'><script>window.__pwn=1</script>';
    paint([
      { engine: "claude", session_id: "xss-1", title: XSS, model: XSS, idle_s: 1, phase: XSS },
      { engine: "codex", session_id: 'x"y', title: "t", idle_s: 1, phase: "p" },
    ]);
    expect(m.host.querySelector("img, script")).toBeNull();
    expect((window as { __pwn?: number }).__pwn).toBeUndefined();
    expect([...m.host.querySelectorAll("*")].some((e) => [...e.attributes].some((a) => /^on/i.test(a.name))))
      .toBe(false);
    expect(m.host.textContent).toContain("<img");
  });

  it("rows disappear when sessions end", () => {
    paint(AGENTS);
    paint([]);
    expect(agentRows().length).toBe(0);
  });
});
