// T-25 RUN A (LLMTELEMET-296): unit tests for apps/web/lib/detail/derive.ts.
// Pins the legacy derivations from views.js (the per-model aggregate
// 896-920, renderHeatmap 3057-3136, sesstreeNode roll-ups 2950-2999,
// renderContext 3004-3045, charts.js ctxSpark 348-368) so a later refactor
// cannot silently change the numbers the Python page computed.
import { describe, expect, it } from "vitest";

import {
  ctxSpark,
  deriveContext,
  deriveHeatmap,
  deriveModelTable,
  filterRows,
  heatCuts,
  heatLevel,
  heatSub,
  modelCostState,
  modelTableMax,
  srcBadge,
  treeRoots,
  treeRows,
  treeSub,
} from "@/lib/detail/derive";
import type { ModelTableRow } from "@/lib/detail/types";
import type { AnalyticsRow } from "@/lib/usage-cost/types";

// ---------------------------------------------------------------- helpers
function row(over: Partial<AnalyticsRow>): AnalyticsRow {
  return {
    date: "2026-12-01",
    model: "gpt-5.6-sol",
    provider: "openai-codex",
    project: "alpha",
    task: "chat",
    calls: 1,
    inp: 100,
    outp: 50,
    cread: 10,
    cwrite: 5,
    est: 0.01,
    act: 60,
    sessions: 1,
    base_url: "",
    cost_class: "billed",
    market_value_usd: 0.01,
    ...over,
  } as AnalyticsRow;
}

// ------------------------------------------------------------ per-model table
describe("deriveModelTable", () => {
  it("aggregates by shortened model + provider (views.js:897 key)", () => {
    const rows = [
      row({ model: "gpt-5.6-sol", provider: "openai-codex", calls: 2, inp: 200, outp: 100, est: 0.02, market_value_usd: 0.02 }),
      row({ model: "gpt-5.6-sol", provider: "openai-codex", calls: 3, inp: 100, outp: 50, est: 0.01, market_value_usd: 0.01 }),
    ];
    const table = deriveModelTable(rows);
    expect(table).toHaveLength(1);
    expect(table[0].calls).toBe(5);
    expect(table[0].inp).toBe(300);
    expect(table[0].outp).toBe(150);
    expect(table[0].cache).toBe(20); // cache = cread only (views.js:891)
  });

  it("keeps different providers as separate rows", () => {
    const table = deriveModelTable([
      row({ provider: "openai-codex" }),
      row({ provider: "anthropic", model: "gpt-5.6-sol" }),
    ]);
    expect(table).toHaveLength(2);
  });

  it("sorts by calls desc (views.js:919 sort)", () => {
    const table = deriveModelTable([
      row({ model: "few", calls: 1 }),
      row({ model: "many", calls: 9 }),
    ]);
    expect(table[0].calls).toBe(9);
    expect(table[0].model).toBe("many");
  });

  it("flags local rows but keeps est = market_value_usd (views.js:905)", () => {
    const table = deriveModelTable([
      row({ cost_class: "local", market_value_usd: 0.4, energy_usd: 0.25 }),
    ]);
    expect(table[0].local).toBe(true);
    expect(table[0].est).toBeCloseTo(0.4);
  });

  it("est comes from market_value_usd, not billed_usd (views.js:905)", () => {
    const table = deriveModelTable([
      row({ market_value_usd: 0.5, billed_usd: 0.4 }),
    ]);
    expect(table[0].est).toBeCloseTo(0.5);
  });

  it("flags freetier and unpriced states (modelCostState contract)", () => {
    const free = deriveModelTable([row({ cost_class: "free", market_value_usd: 0, est: 0 })]);
    expect(modelCostState(free[0])).toBe("freetier");
    const unpriced = deriveModelTable([
      row({ market_value_usd: null, billed_usd: null, est: 0, priced: false, cost_class: "billed" }),
    ]);
    expect(modelCostState(unpriced[0])).toBe("unpriced");
    const ok = deriveModelTable([row({ priced: true })]);
    expect(modelCostState(ok[0])).toBe("");
  });

  it("modelTableMax is the max calls across rows", () => {
    const rows: ModelTableRow[] = [
      { model: "a", provider: "p", calls: 3, inp: 0, outp: 0, cache: 0, up: 0, down: 0, est: 0, local: false, freetier: false, priced: true, tasks: [] },
      { model: "b", provider: "p", calls: 9, inp: 0, outp: 0, cache: 0, up: 0, down: 0, est: 0, local: false, freetier: false, priced: true, tasks: [] },
    ];
    expect(modelTableMax(rows)).toBe(9);
  });

  it("collects distinct non-empty tasks", () => {
    const table = deriveModelTable([
      row({ task: "chat" }),
      row({ task: "chat" }),
      row({ task: "research" }),
      row({ task: "" }),
    ]);
    expect(table[0].tasks).toEqual(["chat", "research", ""]); // legacy Set keeps the empty task (views.js:893)
  });
});

// ------------------------------------------------------------------ filters
describe("filterRows (views.js:610-626)", () => {
  const rows = [
    row({ date: "2026-12-01", project: "alpha", provider: "anthropic", model: "claude-opus" }),
    row({ date: "2026-12-02", project: "beta", provider: "openai-codex", model: "gpt-5.6-sol" }),
  ];

  it("keeps rows inside an inclusive date range", () => {
    expect(filterRows(rows, { from: "2026-12-01", to: "2026-12-01" })).toHaveLength(1);
    expect(filterRows(rows, { from: "2026-12-01", to: "2026-12-02" })).toHaveLength(2);
  });

  it("filters by project, provider and model when given", () => {
    expect(filterRows(rows, { project: "beta" })).toHaveLength(1);
    expect(filterRows(rows, { provider: "anthropic" })).toHaveLength(1);
    expect(filterRows(rows, { model: "gpt-5.6-sol" })).toHaveLength(1);
    expect(filterRows(rows, {})).toHaveLength(2);
  });
});

// ------------------------------------------------------------------ heatmap
const cells = [
  { d: "2026-12-01", p: "anthropic", url: "", m: "claude-opus", v: 3 },
  { d: "2026-12-01", p: "anthropic", url: "", m: "claude-opus", v: 2 },
  { d: "2026-12-02", p: "openai-codex", url: "", m: "gpt-5.6-sol", v: 8 },
];

describe("deriveHeatmap (views.js:3057-3136)", () => {
  const NOW = new Date("2026-12-03T12:00:00Z");
  const model = deriveHeatmap(cells, NOW);
  const allDays = model.weeks.flat();
  const byDate = (d: string) => allDays.find((x) => x.d === d);

  it("merges cells on (day, provider, url, model) and sums the value", () => {
    expect(byDate("2026-12-01")?.v).toBe(5);
  });

  it("carries the busiest day and total", () => {
    expect(model.total).toBe(13);
    expect(model.busiest).toEqual({ d: "2026-12-02", v: 8 });
  });

  it("emits weeks of 7 with leading pads (hm-pad)", () => {
    const first = model.weeks[0];
    expect(first).toHaveLength(7);
    const pads = first.filter((x) => x.pad).length;
    expect(pads).toBe(first[0].dow);
  });

  it("cuts levels into 6 buckets (l0..l5)", () => {
    const cuts = heatCuts([0, 2, 4, 8, 16]);
    expect(cuts).toHaveLength(4);
    expect(heatLevel(0, cuts)).toBe(0);
    expect(heatLevel(1000, cuts)).toBe(5);
  });

  it("future days of the running week render as pads (views.js:3128-3134)", () => {
    const last = model.weeks[model.weeks.length - 1];
    expect(last[6].pad).toBe(true);
    expect(last[last.length - 1].d).not.toBe("2026-12-04");
  });

  it("heatSub names the busiest day and total (views.js:3148)", () => {
    expect(heatSub(model)).toContain("2026-12-02");
  });
});

// ------------------------------------------------------------- sessions tree
const tree = [
  {
    id: "t1",
    title: "parent",
    source: "chat",
    model: "gpt-5.6-sol",
    started: 1000,
    ended: 2000,
    tok: 100,
    cost: 0.5,
    cost_is_actual: true,
    end_reason: "stop",
    child_count: 2,
    failed_child_count: 1,
    children: [
      { id: "c1", title: "kid", tok: 10, cost: 0.1, end_reason: "error" },
    ],
  },
  { id: "t2", title: "childless", tok: 1, cost: 0, end_reason: "stop" },
];

describe("sessions tree (views.js:2950-2999)", () => {
  it("treeRoots keeps only roots with children (2979-2982)", () => {
    const roots = treeRoots(tree);
    expect(roots.map((r) => r.id)).toEqual(["t1"]);
  });

  it("treeSub words the parent count (2986)", () => {
    expect(treeSub(treeRoots(tree))).toBe("1 parent with children");
  });

  it("treeRows flattens depth-first with depth + failing + rollup", () => {
    const rows = treeRows(treeRoots(tree)[0], 0, new Set());
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ depth: 1, failing: true });
    expect(rows[1].node.id).toBe("c1");
    expect(rows[0].rollup).toBe("own + 2 descendants, 1 failed");
  });

  it("nodeDur computes started→ended", () => {
    expect(treeRows(treeRoots(tree)[0], 0, new Set())[0].dur).not.toBe("—");
  });
});

// ------------------------------------------------------------------- context
describe("deriveContext (views.js:3004-3045)", () => {
  it("builds sparkline geometry via ctxSpark (charts.js 348-368)", () => {
    const spec = ctxSpark(
      [
        [100, 10],
        [110, 15],
        [120, 8],
      ],
      [{ ts: 110, ineffective: false, yield_tok: 3 }],
    );
    expect(spec).not.toBeNull();
    expect(spec!.points.split(" ")).toHaveLength(3);
    expect(spec!.markers).toHaveLength(1);
    expect(spec!.markers[0].yieldTok).toBe(3);
  });

  it("returns null spark for an empty series", () => {
    expect(ctxSpark(undefined, undefined)).toBeNull();
    expect(ctxSpark([[0, 0]], undefined)).not.toBeNull();
  });

  it("maps collector payload into rows (collector keys)", () => {
    const ctx = deriveContext({
      sessions: [
        {
          id: "s1",
          series: [[0, 1], [1, 2]],
          compactions: [{ ts: 0, ineffective: true, yield_tok: 0 }],
        },
      ],
      reasoning_by_model: [
        { model: "gpt-5.6-sol", reasoning_tokens: 200, output_tokens: 800, share: 0.25 },
      ],
      cooldowns: [{ id: "c", title: "s1", cooldown_until: 5, error_head: "boom" }],
    });
    expect(ctx.sessions).toHaveLength(1);
    expect(ctx.sessions[0].compactions).toBe(1);
    expect(ctx.sessions[0].ineffective).toBe(1);
    expect(ctx.reasoning).toHaveLength(1);
    expect(ctx.reasoning[0].share).toBeCloseTo(0.25);
    expect(ctx.cooldowns[0].title).toBe("s1");
    expect(ctx.cooldowns[0].errorHead).toBe("boom");
  });
});

// ------------------------------------------------------------------- misc
describe("srcBadge (views.js 2961 SRC_BADGE)", () => {
  it("maps known sources and falls back to the raw value", () => {
    expect(srcBadge("tui")).toBe("TUI");
    expect(srcBadge("chat")).toBe("chat"); // unknown source falls back to the raw value
    expect(srcBadge("")).toBe("\u2014");
    expect(srcBadge("weird-source")).toBe("weird-source");
  });
});
