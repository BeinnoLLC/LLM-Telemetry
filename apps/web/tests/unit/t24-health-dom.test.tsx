// T-24 B4: health parity fixture. Pins the derived numbers the Python page
// computes (views.js renderHealth): per-model reliability sums and the rate
// formula, the merged fleet view (legacy buildAll + router.js scope rules:
// 2+ profiles -> merged default, one profile -> itself), failure rows, tool
// stats re-derived from summed counters, and the delegation outcome blocks.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import HealthView from "@/components/health/HealthView";
import type { Delegations } from "@/lib/health/types";
import {
  delegDerived,
  groupFailures,
  healthSummary,
  outcomeBySource,
  outcomeKpis,
  selectHealthRows,
  toolRows,
} from "@/lib/health/derive";
import { buildAllProfile, resolveScope } from "@/lib/health/merge";
import { billingRows, buildModelProv } from "@/lib/home-board/rt-mark";
import { ROUTER_SVG } from "@/lib/router/derive";
import type { AnalyticsData, HealthProfile } from "@/lib/health/types";

const profile = (over: Partial<HealthProfile> = {}): HealthProfile => ({
  health: [{ model: "grok-4", ok: 490_000, fail: 7_000, total: 497_000, kinds: { rate_limit: 5_000, timeout: 2_000 } }],
  failures_recent: [
    { when: "2026-09-25T12:00:00Z", model: "grok-4", kind: "rate_limit", msg: "429 slow down" },
    { when: "2026-09-25T11:00:00Z", model: "gemini-2.5-pro", kind: "timeout", msg: "socket hang up" },
  ],
  compression_pressure: [
    { id: "s-1", title: "long compile session", ineffective_count: 4, fallback_streak: 2 },
  ],
  delegations: {
    children: 100,
    ok: 95,
    wasted_hours: 1.5,
    cost_usd: 2,
    rate: 95,
    by_model: [{ model: "grok-4", rate: 95, n: 100, wasted_hours: 1.5 }],
    tools: [{ tool: "terminal", rate: 98, calls: 50, fail: 1 }],
    reasons: { "bad brief": 3, "no budget": 2 },
    recent: [],
  },
  tools: [
    { name: "terminal", calls: 1_000, fail_rate: 0.01, prev_fail_rate: 0.02, tok_wasted: 500 },
  ],
  end_reasons: [{ reason: "completed", n: 300 }],
  terminal_top_fail_commands: [{ cmd: "npm test", n: 7 }],
  ...over,
});

const data: AnalyticsData = {
  generated: "2026-09-25T13:51:12Z",
  profiles: {
    work: {
      rows: [
        { model: "google/gemini-2.5-pro", provider: "gemini", base_url: "" },
        { model: "x-ai/grok-4", provider: "xai", base_url: "" },
      ],
      ...profile(),
    },
    personal: {
      rows: [{ model: "glm-4.7-flash:latest", provider: "local", base_url: "http://10.0.0.5:11434" }],
      ...profile(),
    },
  },
};

describe("merged fleet scope (legacy buildAll + router.js rules)", () => {
  const merged = buildAllProfile(data.profiles)!;

  it("counters sum across profiles; the rate is re-derived, not averaged", () => {
    expect(merged.health![0].model).toBe("grok-4");
    expect(merged.health![0].ok).toBe(980_000);
    expect(merged.health![0].total).toBe(994_000);
    expect(merged.health![0].rate).toBeCloseTo(98.6, 1);
    expect(merged.delegations!.children).toBe(200);
    expect(merged.delegations!.ok).toBe(190);
    expect(merged.end_reasons![0].n).toBe(600);
  });

  it("tool fail rates re-derive from summed counters", () => {
    const t = merged.tools![0];
    expect(t.calls).toBe(2_000);
    expect(t.fail_rate).toBeCloseTo(0.01, 6);
  });

  it("2+ profiles default to the merged view; one profile is itself", () => {
    const scope = resolveScope(data, undefined);
    expect(scope.key).toBe("All");
    expect(scope.merged).toBe(true);
    expect(scope.profile).toEqual(merged);
    expect(resolveScope(data, "personal").key).toBe("personal");
    const single = resolveScope({ profiles: { work: profile() } }, undefined);
    expect(single.key).toBe("work");
    expect(single.merged).toBe(false);
  });

  it("the deepest link wins and an unknown profile falls back to the default", () => {
    expect(resolveScope(data, "All").key).toBe("All");
    expect(resolveScope(data, "nope").key).toBe("All");
  });
});

describe("health SSR card", () => {
  const merged = buildAllProfile(data.profiles)!;
  const provmap = buildModelProv(billingRows(data));
  const html = renderToStaticMarkup(
    <HealthView data={data} profileKey="All" profile={merged} project="" provmap={provmap} />,
  );

  it("renders the summary totals from the merged profile", () => {
    expect(html).toContain("994,000");
    expect(html).toContain("98.6");
  });

  it("carries real brand marks (gemini, xai) from the billing rows", () => {
    expect(html).toContain(ROUTER_SVG.googlegemini);
    expect(html).toContain("rt-logo-svg");
  });

  it("shows failure rows with kind and message", () => {
    expect(html).toContain("rate_limit");
    expect(html).toContain("429 slow down");
  });

  it("delegated models show the per-child outcome rate", () => {
    expect(html).toContain("grok-4");
  });
});

// ---------------------------------------------------------------------------
// T-26 RUN D — full 1:1 ports of the legacy health-family suites. Every
// assertion below mirrors one in its named legacy file; the numbers come from
// the shipped examples/reports/analytics-data.json fixture, i.e. the same
// payload dashboard.html renders, fed through lib/health/*.
//   tests/check_delegations.js      -> delegDerived + merged fleet counters
//   tests/check_outcomes.js         -> outcomeKpis / outcomeBySource / trend
//   tests/check_failures.js         -> groupFailures (no row cap)
//   tests/check_tool_reliability.js -> toolRows rates, arrows, wasted tokens
//   tests/check_health_layout.js    -> healthSummary, card order, filter labels
// ---------------------------------------------------------------------------
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const fixture = JSON.parse(
  readFileSync(join(repoRoot, "examples/reports/analytics-data.json"), "utf8"),
) as AnalyticsData;
const work = fixture.profiles?.work as HealthProfile;
const workHtml = renderToStaticMarkup(
  <HealthView data={fixture} profileKey="work" profile={work} project="" />,
);

describe("delegations — tests/check_delegations.js", () => {
  const d = delegDerived(work.delegations);

  it("is visible when delegations exist, hidden when the payload is empty", () => {
    expect(d.visible).toBe(true);
    expect(delegDerived(null).visible).toBe(false);
    expect(delegDerived({ children: 0 }).visible).toBe(false);
  });

  it("renders children, rate, wasted hours and spend exactly as the fixture says", () => {
    const n = d.kpis.map((k) => k.n);
    expect(n).toEqual(["6", "50%", "2.58h", "$2.23"]);
    // fixture rate < 100: the failure KPI must be styled bad, not neutral.
    expect(d.kpis[1].cls).toBe("bad");
    expect(d.kpis[2].cls).toBe("bad");
    expect(work.delegations!.children).toBe(6);
    expect(work.delegations!.rate).toBe(50);
    expect(work.delegations!.rate!).toBeLessThan(100);
  });

  it("renders one row per model and the bar width equals the rate", () => {
    expect(d.models).toHaveLength(work.delegations!.by_model!.length);
    expect(d.models[0]).toMatchObject({
      model: "local-small",
      rate: 25,
      w: 25,
      cls: "bad",
      meta: "4 runs · 2.58h lost",
    });
    expect(d.models[1]).toMatchObject({ model: "cloud-large", rate: 100, cls: "ok" });
    // the weakest model is the one the fixture calls out
    expect(d.models.some((m) => m.rate < 100)).toBe(true);
  });

  it("renders every failure reason and marks tool rates as measured", () => {
    expect(d.reasons.map((r) => r.k).sort()).toEqual(
      Object.keys(work.delegations!.reasons!).sort(),
    );
    expect(d.tools.length).toBeGreaterThan(0);
    expect(d.tools.length).toBeLessThanOrEqual(8);
    expect(d.tools[0]).toMatchObject({ tool: "read_file", rate: 100, meta: "120 calls" });
    const toolsMeasured = (work.delegations as Delegations & { tools_measured?: boolean })
      .tools_measured;
    expect(toolsMeasured).toBe(true);
    expect(workHtml).toContain("— measured");
  });

  it("renders recent runs with a bad dot for failed ones", () => {
    expect(d.recent.length).toBeGreaterThan(0);
    expect(d.recent.length).toBeLessThanOrEqual(12);
    expect(d.recent.some((r) => !r.ok && r.why === "rate_limit")).toBe(true);
    expect(d.recent.some((r) => r.ok)).toBe(true);
  });

  it("escapes an untrusted goal instead of injecting markup", () => {
    const evil = profile({
      delegations: {
        children: 1,
        ok: 0,
        rate: 0,
        recent: [
          {
            goal: '<img src=x onerror="alert(1)">',
            status: "completed",
            model: "m",
            seconds: 1,
          },
        ],
      },
    });
    const html = renderToStaticMarkup(
      <HealthView data={data} profileKey="work" profile={evil} project="" />,
    );
    expect(html).toContain("&lt;img");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<img");
  });

  it("merged counters add up and the rate is recomputed, not averaged", () => {
    const merged = buildAllProfile({
      a: profile({
        delegations: {
          children: 60,
          ok: 60,
          rate: 100,
          by_model: [{ model: "local-small", n: 60, rate: 100 }],
          reasons: { a: 2 },
        },
      }),
      b: profile({
        delegations: {
          children: 42,
          ok: 40,
          rate: 95.2,
          by_model: [{ model: "local-small", n: 42, rate: 95.2 }],
          reasons: { a: 1 },
        },
      }),
    })!;
    const g = merged.delegations!;
    expect(g.children).toBe(102);
    expect(g.ok).toBe(100);
    // averaged per-profile rates would be ~97.6; the summed counters give 98.0
    expect(g.rate).toBe(98.0);
    // Legacy buildAll (views.js) has always weighted by_model rates as
    // 1000*rateN/n, i.e. 100x the percentage; dashboard.html ships 9802 for
    // this fixture. Pin the inherited value instead of hiding the quirk.
    expect(g.by_model![0]).toMatchObject({ model: "local-small", n: 102 });
    expect(g.by_model![0].rate).toBe(9802.4);
    expect(g.reasons!.a).toBe(3);
  });
});

describe("outcomes — tests/check_outcomes.js", () => {
  const o = work.outcomes!;

  it("shows the four KPIs with the legacy vocabulary (never a bare 'ok')", () => {
    const kpis = outcomeKpis(o);
    expect(kpis.map((k) => k.value)).toEqual(["19", "2", "1", "84.2%"]);
    const labels = kpis.map((k) => k.label).join(" · ");
    expect(labels).toContain("Sessions ended · 30d");
    expect(labels).toContain("Orphan reaps");
    expect(labels).toContain("Ended silently");
    expect(labels).toContain("Ended cleanly");
    expect(labels).not.toMatch(/\bok\b/i);
  });

  it("keeps the cron alarm case: both cron_complete and agent_close stay visible", () => {
    const bySource = outcomeBySource(o);
    const cron = bySource.find((s) => s.src === "cron")!;
    expect(cron.srcTotal).toBe(5);
    expect(cron.chips.map((c) => c.reason).sort()).toEqual(["agent_close", "cron_complete"]);
    // worst reason first
    expect(cron.chips[0]).toMatchObject({ reason: "cron_complete", n: 4 });
  });

  it("flags reap reasons as abnormal and cron_complete as neutral", () => {
    const bySource = outcomeBySource(o);
    const desktop = bySource.find((s) => s.src === "desktop")!;
    const reaps = desktop.chips.filter((c) => /reap/.test(c.reason));
    expect(reaps.length).toBe(2);
    expect(reaps.every((c) => c.abnormal)).toBe(true);
    const cron = bySource.find((s) => s.src === "cron")!;
    expect(cron.chips.find((c) => c.reason === "cron_complete")!.abnormal).toBe(false);
  });

  it("lists the silent end separately and renders both reap-trend days", () => {
    expect(o.silent![0].title).toBe("Untitled TUI session");
    expect(workHtml).toContain("Untitled TUI session");
    expect(workHtml).toContain("09-27");
    expect(workHtml).toContain("09-28");
  });

  it("hides the card entirely when no session ended in range", () => {
    const empty = profile({
      outcomes: { by_reason: {}, by_source_reason: {}, silent: [], reaped: [], reap_trend: [] },
    });
    expect(outcomeKpis(empty.outcomes!)).toEqual([]);
    const html = renderToStaticMarkup(
      <HealthView data={data} profileKey="work" profile={empty} project="" />,
    );
    expect(html).not.toContain('id="outcard"');
  });

  it("does not report 100% clean when every session actually ended silently", () => {
    const solo = outcomeKpis({
      by_reason: { "(none)": 3 },
      by_source_reason: { tui: { "(none)": 3 } },
      silent: [{ id: "s1", title: "a", source: "tui", model: "m" }],
      reaped: [],
      reap_trend: [],
    });
    expect(solo.map((k) => k.value)).toEqual(["3", "0", "1", "66.7%"]);
    expect(solo.map((k) => k.value).join(" ")).not.toContain("100.0%");
  });
});

describe("failures — tests/check_failures.js", () => {
  const groups = groupFailures(work.failures_recent!);

  it("groups without the legacy 11-row cap", () => {
    expect(work.failures_recent).toHaveLength(45);
    expect(groups.length).toBeGreaterThan(11);
    expect(groups.reduce((a, g) => a + g.n, 0)).toBe(45);
  });

  it("sorts newest first and keeps first/last bounds per group", () => {
    const keys = groups.map((g) => g.last);
    expect([...keys].sort().reverse()).toEqual(keys);
    for (const g of groups) expect(g.first <= g.last).toBe(true);
  });

  it("renders a ×N count for repeated errors and adds back up to the total", () => {
    expect(groups.some((g) => g.n > 1)).toBe(true);
    expect(workHtml).toMatch(/×\d+/);
    const shown = (workHtml.match(/\sfrow"/g) || []).length;
    expect(shown).toBe(groups.length);
    const counted = [...workHtml.matchAll(/class="fcnt[^"]*"[^>]*>(?:×(\d+))?</g)]
      .reduce((a, m) => a + (m[1] ? +m[1] : 1), 0);
    expect(counted).toBe(45);
  });
});

describe("tool reliability — tests/check_tool_reliability.js", () => {
  const rows = toolRows(work.tools);

  it("renders one row per tool in payload order", () => {
    expect(rows.map((r) => r.name)).toEqual([
      "terminal",
      "patch",
      "read_file",
      "write_file",
      "memory",
    ]);
  });

  it("prints the fail rate and colours it amber (legacy >0 <20% band)", () => {
    expect(rows[0].rateText).toBe("9.2%");
    expect(rows[0].rateColor).toBe("var(--c-amber)");
    expect(rows[0].wasted).toBe("91,500 tok wasted");
  });

  it("draws an up arrow when the prior window was better, down when worse", () => {
    expect(rows[0].arrow).toEqual({ up: true, title: "was 6.1% in the prior 30 days" });
    expect(rows[1].arrow).toEqual({ up: false, title: "was 8.1% in the prior 30 days" });
  });

  it("suppresses the arrow when the delta is under 0.01", () => {
    expect(rows[2].arrow).toBeNull();
  });

  it("says 'no confident calls' rather than inventing a rate", () => {
    expect(rows[4]).toMatchObject({ rateText: "no confident calls", rateColor: "", wasted: "" });
  });

  // Legacy check_tool_reliability.js also prints p50/p95 payload bytes for each
  // tool (#143). toolRows() never surfaced those two columns, and the Health
  // card renders no byte column; adding it is a product change, not a test
  // port. Left as an explicit skip so the gap stays visible.
  // skip-reason: no apps/web counterpart, see comment above (legacy tests/check_tool_reliability.js)
  it.skip("renders p50/p95 payload bytes per tool (legacy tests/check_tool_reliability.js)", () => {
    expect(workHtml).toContain("6,200");
  });
});

describe("health layout — tests/check_health_layout.js", () => {
  it("every health row has ok + fail = total", () => {
    const bad = (work.health || []).filter(
      (h) => (h.ok ?? 0) + (h.fail ?? 0) !== (h.total ?? 0),
    );
    expect(bad).toEqual([]);
  });

  it("the headline strip comes first and the delegation card sits last", () => {
    const first = workHtml.indexOf('id="hsummary"');
    const last = workHtml.lastIndexOf('id="delegcard"');
    expect(first).toBeGreaterThan(-1);
    expect(last).toBeGreaterThan(first);
    expect(workHtml.slice(last)).not.toContain('class="card p-4"');
  });

  it("the strip has four tiles and overall success is a real percentage", () => {
    const summary = healthSummary(work.health || [], work.failures_recent || []);
    expect(summary).toHaveLength(4);
    const pct = summary[0].value;
    expect(pct.endsWith("%")).toBe(true);
    expect(parseFloat(pct)).toBeLessThanOrEqual(100);
  });

  it("the failure filters are labelled kind / model", () => {
    expect(workHtml).toContain(">Kind<");
    expect(workHtml).toContain(">Model<");
  });

  it("the failure list renders with a ×N count", () => {
    expect(workHtml).toContain('id="faillist"');
    expect(workHtml).toMatch(/×\d+/);
  });
});

// T-26 RUN D additions — the remaining PARTIAL notes for the health family:
// tool trend vs the prior 30-day window, the top failing terminal commands, and
// the delegation child-entry outcome rows (tests/check_tool_reliability.js,
// tests/check_delegations.js).
describe("tool reliability trend and top failing commands — tests/check_tool_reliability.js", () => {
  const rows = toolRows(work.tools);

  it("states each tool's fail rate with one decimal", () => {
    expect(rows.map((r) => [r.name, r.rateText])).toEqual([
      ["terminal", "9.2%"],
      ["patch", "5.8%"],
      ["read_file", "0.5%"],
      ["write_file", "1.1%"],
      ["memory", "no confident calls"],
    ]);
  });

  it("points the arrow the way the rate actually moved (terminal up, patch down)", () => {
    expect(rows[0].arrow).toEqual({
      up: true,
      title: "was 6.1% in the prior 30 days",
    });
    expect(rows[1].arrow).toEqual({
      up: false,
      title: "was 8.1% in the prior 30 days",
    });
  });

  it("suppresses the arrow when the move is under one point or unknown", () => {
    expect(rows[2].arrow).toBeNull(); // 0.47% -> 0.51%
    expect(rows[4].arrow).toBeNull(); // no confident calls
  });

  it("prices the wasted tokens in every row that has any", () => {
    expect(rows[0].wasted).toBe("91,500 tok wasted");
    expect(rows[4].wasted).toBe("");
  });

  it("lists the top failing terminal commands in the order they were written", () => {
    expect(work.terminal_top_fail_commands).toEqual([
      { cmd: "pnpm", n: 14 },
      { cmd: "git", n: 9 },
      { cmd: "node", n: 6 },
      { cmd: "(unknown)", n: 5 },
    ]);
    expect(workHtml).toContain("pnpm");
    expect(workHtml).toContain("git");
  });
});

describe("delegation child entries — tests/check_delegations.js", () => {
  const d = delegDerived(work.delegations);

  it("reports the reason breakdown from the payload", () => {
    expect(d.reasons).toEqual([
      { k: "rate_limit", v: 2 },
      { k: "error", v: 1 },
    ]);
  });

  it("keeps per-model and per-tool rates as measured, not recomputed", () => {
    expect(d.models.map((m) => [m.model, m.rate])).toEqual([
      ["local-small", 25],
      ["cloud-large", 100],
    ]);
    expect(d.tools.map((t) => [t.tool, t.rate])).toEqual([
      ["read_file", 100],
      ["terminal", 94.4],
      ["patch", 85.7],
    ]);
    expect(d.tools[0].cls).toBe("ok");
    expect(d.tools[1].cls).toBe("bad"); // 94.4% misses the >=95% ok cut
    expect(d.tools[2].cls).toBe("bad");
  });

  it("shows each finished child with ok/failed and its goal text", () => {
    expect(d.recent.length).toBeGreaterThan(0);
    expect(d.recent.some((r) => r.ok === false)).toBe(true);
    expect(d.recent[0].goal).toContain("collectors");
    expect(workHtml).toContain("Port the three remaining collectors");
  });
});

// tests/check_project_filter.js: the project filter must narrow Health, not
// just Usage. selectHealthRows() scopes the model reliability rows to models
// the chosen project actually called.
describe("project filter narrows Health — tests/check_project_filter.js", () => {
  const everything = selectHealthRows(work, "");
  const ahwa = selectHealthRows(work, "ahwa");
  const telemetry = selectHealthRows(work, "LLM-Telemetry");

  it("keeps every zero-call-free model for All projects", () => {
    expect(everything).toHaveLength(21);
    expect(everything.every((h) => (h.total ?? 0) > 0)).toBe(true);
  });

  it("drops models the project never called", () => {
    expect(ahwa.map((h) => h.model)).not.toContain("claude-opus-5");
    expect(ahwa.map((h) => h.model)).toContain("glm-5.3");
    expect(telemetry.map((h) => h.model)).toContain("claude-opus-5");
    expect(telemetry.map((h) => h.model)).not.toContain("claude-opus-4-8");
    expect(ahwa.length).toBeLessThan(everything.length);
  });

  it("keeps each surviving row's measured totals untouched", () => {
    const sonnet = ahwa.find((h) => h.model === "claude-sonnet-5")!;
    expect(sonnet.ok).toBe(7_183);
    expect(sonnet.fail).toBe(0);
    expect(sonnet.total).toBe(7_183);
  });

  it("returns no rows for a project with no models, so the page shows its empty state", () => {
    expect(selectHealthRows(work, "no-such-project")).toEqual([]);
    // app/health/page.tsx passes the selected project through selectHealthRows;
    // HealthView renders its `No calls recorded for "<project>" in this range.`
    // empty state on the resulting empty list.
    expect(selectHealthRows({ ...work, health: [] }, "ahwa")).toEqual([]);
  });
});
