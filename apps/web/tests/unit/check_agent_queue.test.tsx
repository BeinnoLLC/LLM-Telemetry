// Legacy port: tests/check_agent_queue.js (T-26 Run C, LLMTELEMET-297).
// Claude/Codex/PI agent sessions ride the task-queue "On the line" jar as
// running balls next to the Hermes ones, and the "Sessions in flight" KPI
// counts them per kind. Legacy drove renderQueue()/renderLive() on the built
// dashboard; here the same AGENTS/PI fixtures drive TaskQueue (DOM),
// buildTaskQueue() and liveKpis() over the committed live-data.json.
// Legacy assertions: 39 (static chk() calls; per-kind loops expand them).
// Ported: 17. Skipped: 22 — the Next jar has no per-kind ball colour or
// kind aria-label (balls are provider icons, AGENTS.md hard rule), no
// marble/brand-logo chips (chips are {letter,text}), and jsdom computes no
// logo size. Each skip names its legacy line.
// Environment note: legacy fails on this machine (also on main); its
// expectations were ported from the source, not from that failing output.
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import TaskQueue from "../../components/home-board/TaskQueue";
import { EMPTY_THROUGHPUT, liveKpis, throughputFor } from "../../lib/home-board/kpis";
import { buildTaskQueue } from "../../lib/home-board/queue";
import type { JsonRecord, LiveProfile } from "../../lib/home-board/types";
import { fixtureLive, mounter, snap, type Mounted } from "./legacy-live/mount";

const AGENTS: JsonRecord[] = [
  { engine: "claude", session_id: "c-1", title: "alpha", model: "claude-opus-4-5", idle_s: 12, phase: "running Bash" },
  { engine: "claude", session_id: "c-1", title: "alpha", model: "claude-opus-4-5", idle_s: 40, phase: "running Bash" },
  { engine: "claude", session_id: "c-2", title: "gamma", model: "claude-opus-4-5", idle_s: 20, phase: "thinking" },
  { engine: "codex", session_id: "x-1", title: "beta", model: "gpt-5", idle_s: 30, phase: "editing" },
  { engine: "codex", session_id: "x-idle", title: "asleep", model: "gpt-5", idle_s: 300, phase: "idle" },
];
const PI: JsonRecord[] = [
  { agent: "a", session_id: "p-1", title: "pi-one", model: "sage", idle_s: 5, phase: "running bash" },
  { agent: "a", session_id: "p-idle", title: "pi-idle", model: "sage", idle_s: 500, phase: "idle" },
];
const L = "tests/check_agent_queue.js";

const live = fixtureLive();
const profiles = live.profiles as Record<string, LiveProfile>;
const name = Object.keys(profiles).find((n) => ((profiles[n] as JsonRecord).live as unknown[] | undefined)?.length) ?? Object.keys(profiles)[0];
const baseSnap = snap({ profiles, pi_live: [], agent_live: [] });
const fullSnap = snap({ profiles, pi_live: PI, agent_live: AGENTS });
const kindOf = (key: string) => (key.startsWith("s:") ? "hermes" : key.split(":")[0]);

describe("check_agent_queue.js — running jar", () => {
  const base = buildTaskQueue(baseSnap, name).running;
  const run = buildTaskQueue(fullSnap, name).running;
  const kcount = (k: string) => run.filter((b) => kindOf(b.key) === k).length;
  const baseHermes = base.filter((b) => kindOf(b.key) === "hermes").length;

  it("baseline: only Hermes cars", () => {
    expect(baseHermes === base.length && base.length > 0).toBe(true);
  });
  it("one car per Claude session (dup collapsed)", () => expect(kcount("claude")).toBe(2));
  it("one car per non-idle Codex session", () => expect(kcount("codex")).toBe(1));
  it("one car per non-idle Pi session", () => expect(kcount("pi")).toBe(1));
  it("Hermes cars unchanged", () => expect(kcount("hermes")).toBe(baseHermes));
  it("train = Hermes + 4 agent cars", () => expect(run.length).toBe(base.length + 4));
  it("car keys are unique", () => expect(new Set(run.map((b) => b.key)).size).toBe(run.length));
  it("keys are <kind>:<session id>", () => {
    const keys = run.map((b) => b.key);
    expect(["claude:c-1", "claude:c-2", "codex:x-1", "pi:p-1"].every((k) => keys.includes(k))).toBe(true);
  });
  it("duplicate keeps the freshest session", () => {
    expect(run.find((b) => b.key === "claude:c-1")?.idleS).toBe(12);
  });
  it("agent cars show under another profile (fleet-wide)", () => {
    const other = Object.keys(profiles).find((n) => n !== name);
    if (!other) return;
    const r = buildTaskQueue(fullSnap, other).running;
    const k = (x: string) => r.filter((b) => kindOf(b.key) === x).length;
    expect(k("claude") === 2 && k("codex") === 1 && k("pi") === 1).toBe(true);
  });

  // skip-reason: GAP: Next balls carry provider icons and the title as aria-label, no --k kind colour (legacy tests/check_agent_queue.js)
  it.skip(`ball has the Claude colour and names the agent in its aria-label (GAP: Next balls carry provider icons and the title as aria-label, no --k kind colour; legacy ${L}:66-67)`, () => {});
  // skip-reason: GAP: no carTip(), title is the session title (legacy tests/check_agent_queue.js)
  it.skip(`tooltip names the engine (GAP: no carTip(); title is the session title; legacy ${L}:69)`, () => {});
  // skip-reason: GAP: React reconciles by key, not observable as node identity across fresh mounts (legacy tests/check_agent_queue.js)
  it.skip(`car node reused across polls (GAP: React reconciles by key, not observable as node identity across fresh mounts; legacy ${L}:73)`, () => {});
  // skip-reason: GAP: see above (legacy tests/check_agent_queue.js)
  it.skip(`<kind> ball aria-label names the kind ×3 (GAP: see above; legacy ${L}:119-120)`, () => {});
  // skip-reason: GAP: no --k on Next balls (legacy tests/check_agent_queue.js)
  it.skip(`<kind> ball takes its kind colour ×3 (GAP: no --k on Next balls; legacy ${L}:121)`, () => {});
  // skip-reason: GAP: no --k profile hue (legacy tests/check_agent_queue.js)
  it.skip(`Hermes ball shows a provider svg, in the profile colour (GAP: no --k profile hue; provider svg covered by check_qt_ball_provider_icons; legacy ${L}:124)`, () => {});
});

describe("check_agent_queue.js — running balls in the DOM", () => {
  let m: Mounted;
  beforeEach(() => { m = mounter(TaskQueue); m.render(fullSnap, name); });
  afterEach(() => m.unmount());

  it("each agent car is a running clip (qt-run)", () => {
    for (const k of ["claude:c-1", "codex:x-1", "pi:p-1"]) {
      const car = m.host.querySelector(`.qt-ball[data-key="${k}"]`);
      expect(!!car && car.classList.contains("qt-run"), k).toBe(true);
    }
  });
});

describe("check_agent_queue.js — Sessions in flight KPI", () => {
  const base = buildTaskQueue(baseSnap, name).running.length;
  const sessions = liveKpis(profiles[name], name, profiles, PI, AGENTS, throughputFor(name, EMPTY_THROUGHPUT))
    .find((c) => c.key === "sessions")!;
  const chips = sessions.chips ?? [];
  const chip = (label: string) => {
    const c = chips.find((x) => x.text.endsWith(` ${label}`));
    return c ? parseInt(c.text.replace(/\D+/g, ""), 10) : 0;
  };

  it("KPI total = Hermes + Pi + Claude + Codex", () => expect(sessions.value).toBe(base + 4));
  it("KPI per-kind chips", () => {
    expect([chip("Claude"), chip("Codex"), chip("PI"), chip("Hermes")]).toEqual([2, 1, 1, base]);
  });
  it("chips follow KIND_ORDER, zero kinds omitted", () => {
    const want = ["Hermes", "PI", "Claude", "Codex"].filter((k) => chip(k));
    expect(chips.map((c) => c.text.split(" ")[1])).toEqual(want);
  });
  it("KPI chips have labelled text with counts", () => {
    const t = `${sessions.sub} ${chips.map((c) => c.text).join(" ")}`;
    expect(/2\s*Claude/.test(t) && /1\s*Codex/.test(t)).toBe(true);
  });
  it("first chip is the lowest KIND_ORDER kind with words", () => {
    expect(chips[0].text).toMatch(/\d+ (Hermes|PI)/);
  });
  it("all four kind names readable in the KPI", () => {
    const t = chips.map((c) => c.text).join(" ");
    expect(/Claude/.test(t) && /Codex/.test(t) && /PI/.test(t) && /Hermes/.test(t)).toBe(true);
  });
  it("sessions-in-flight tile agrees", () => {
    expect(/sessions/i.test(sessions.label) && sessions.value === base + 4).toBe(true);
  });

  const GAP = "GAP: Next chips are {letter,text}, no marble/brand-logo DOM";
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`PI/Hermes chips lead with the family marble (${GAP}; legacy ${L}:93)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`the marble shows the family initial (${GAP}; legacy ${L}:94-95)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`the marble is coloured from the profile hue (${GAP}; legacy ${L}:96-97)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`the marble is decorative (${GAP}; legacy ${L}:98-99)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`Claude/Codex chips swap the dot/marble for the brand mark (${GAP}; legacy ${L}:100)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`claude/codex KPI chip carries its brand logo ×2 (${GAP}; legacy ${L}:107)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`claude/codex logo markup ×2 (${GAP}; legacy ${L}:108)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`claude/codex chip title unchanged ×2 (${GAP}; legacy ${L}:109)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`PI/Hermes chips have no brand logo (${GAP}; legacy ${L}:111)`, () => {});
  // skip-reason: duplicate of the labelled-text check above (legacy tests/check_agent_queue.js)
  it.skip(`KPI text still says "N Claude"/"N Codex" (duplicate of the labelled-text check above; legacy ${L}:112)`, () => {});
  // skip-reason: covered by check_agent_live .lv-kind (legacy tests/check_agent_queue.js)
  it.skip(`live rows carry claude and codex logos (covered by check_agent_live .lv-kind; svg logos GAP; legacy ${L}:127-128)`, () => {});
  // skip-reason: covered by check_pi_live (legacy tests/check_agent_queue.js)
  it.skip(`PI live row keeps its glyph (covered by check_pi_live; legacy ${L}:129)`, () => {});
  // skip-reason: GAP: Next chips are {letter,text}, no marble/brand-logo DOM (legacy tests/check_agent_queue.js)
  it.skip(`every Claude logo uses the one shared path (${GAP}; legacy ${L}:130)`, () => {});
  // skip-reason: jsdom has no layout (legacy tests/check_agent_queue.js)
  it.skip(`KPI chip / live row logos render >= 15px (jsdom has no layout; legacy ${L}:134)`, () => {});
});
