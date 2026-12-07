// T-25 RUN A (LLMTELEMET-296): DOM parity fixtures for the Detail port.
// Pins the legacy markup contracts: heatmap grid/legend classes
// (views.js:3122-3146), provider brand SVGs (never letters — AGENTS.md hard
// rule, enforced by tests/check_qt_ball_provider_icons.js), the CSV button +
// empty-state row, the sessions-tree toggle/rows, and the context cards.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import Heatmap from "@/components/detail/Heatmap";
import ModelTable, { csvLines, csvFilename } from "@/components/detail/ModelTable";
import SessionsTree from "@/components/detail/SessionsTree";
import ContextCards, { ctxHasData } from "@/components/detail/ContextCards";
import { deriveContext, deriveHeatmap, deriveModelTable } from "@/lib/detail/derive";
import type { AnalyticsRow } from "@/lib/usage-cost/types";

const NOW = new Date("2026-12-03T12:00:00Z");

function row(over: Partial<AnalyticsRow>): AnalyticsRow {
  return {
    date: "2026-12-01",
    model: "gpt-5.6-sol",
    provider: "openai-codex",
    project: "alpha",
    task: "chat",
    calls: 2,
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

const heat = deriveHeatmap(
  [
    { d: "2026-12-01", p: "anthropic", url: "", m: "claude-opus", v: 3 },
    { d: "2026-12-02", p: "openai-codex", url: "", m: "gpt-5.6-sol", v: 9 },
  ],
  NOW,
);

describe("Heatmap (views.js:3122-3146)", () => {
  const html = renderToStaticMarkup(<Heatmap model={heat} />);

  it("renders the hm-scroll / hm-months / hm-grid skeleton", () => {
    expect(html).toContain("hm-scroll");
    expect(html).toContain("hm-months");
    expect(html).toContain("hm-grid");
    expect(html).toContain("hm-w");
  });

  it("renders day cells with level classes l0..l5", () => {
    expect(html).toMatch(/hm-d l[0-5]/);
    expect(html).toContain("hm-pad");
  });

  it("renders the legend with key, count and colour swatch", () => {
    expect(html).toContain("hm-key");
    expect(html).toContain("hm-lg");
    expect(html).toContain("hm-sw");
    expect(html).toContain("less");
  });
});

describe("ModelTable (views.js:896-934)", () => {
  const rows = deriveModelTable([row({}), row({ model: "claude-opus", provider: "anthropic", calls: 1 })]);
  const html = renderToStaticMarkup(
    <ModelTable rows={rows} from="2026-12-01" to="2026-12-02" />,
  );

  it("keeps tbody#tbl, the CSV button and the row count", () => {
    expect(html).toContain('id="tbl"');
    expect(html).toContain('id="csvbtn"');
    expect(html).toContain("CSV");
    expect(html).toContain('data-rows="2"');
  });

  it("renders provider marks as brand SVG paths, never letters", () => {
    expect(html).toContain("<svg");
    expect(html).toContain("<path");
    expect(html).not.toMatch(/>A<|>C<|>O<|>X<|>G<|>P</); // no single-letter provider glyphs
  });

  it("carries data-model / data-cost row attributes (legacy hooks)", () => {
    expect(html).toContain('data-model="gpt-5.6-sol"');
    expect(html).toContain('data-cost="other"');
  });

  it("renders the bandwidth accent columns", () => {
    expect(html).toContain("bwup");
    expect(html).toContain("bwdown");
  });

  it("shows the empty state when no rows", () => {
    const empty = renderToStaticMarkup(<ModelTable rows={[]} from="" to="" />);
    expect(empty).toContain('id="tblempty"');
  });

  it("csvLines quotes like tblCsv (views.js:927-934)", () => {
    const out = csvLines(["a", "b"], [["x,y", 'say "hi"']]);
    expect(out).toBe('a,b\r\n"x,y","say ""hi"""\r\n');
  });

  it("csvFilename sanitises the range", () => {
    expect(csvFilename("2026-12-01", "2026-12-02")).toBe("llm-telemetry-models-2026-12-01_2026-12-02.csv");
    expect(csvFilename("", "")).toBe("llm-telemetry-models-all_all.csv");
  });
});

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
    child_count: 1,
    failed_child_count: 1,
    children: [{ id: "c1", title: "kid", tok: 10, cost: 0.1, end_reason: "error" }],
  },
];

describe("SessionsTree (views.js:2950-2999)", () => {
  const html = renderToStaticMarkup(<SessionsTree roots={tree} profile="work" />);

  it("renders the parent row with the legacy data hooks", () => {
    expect(html).toContain("data-sesstree-toggle");
    expect(html).toContain('data-tprofile="work"');
    expect(html).toContain("data-tsession");
    expect(html).toContain("parent");
  });

  it("shows the legacy empty line for childless roots and an empty forest", () => {
    const one = renderToStaticMarkup(
      <SessionsTree roots={[{ id: "x", title: "leaf", tok: 1, cost: 0, end_reason: "stop" }]} profile="" />,
    );
    expect(one).toContain("No parent/child sessions in this range."); // childless roots render the legacy empty line
    const empty = renderToStaticMarkup(<SessionsTree roots={[]} profile="" />);
    expect(empty).toContain("No parent/child sessions in this range.");
  });

  it("marks failing sessions (end_reason error)", () => {
    expect(html).toContain("sesstree-row-failed");
  });

  it("formats the duration column with ago() like views.js:2953", () => {
    // 2000 - 1000 = 1000 s -> ago() = Math.round(1000/60) = "17m" (fmt would give "1.0K").
    expect(html).toContain('<span class="muted sesstree-dur">17m</span>');
    // the child has no started/ended -> em dash
    expect(html).toContain('<span class="muted sesstree-dur">\u2014</span>');
    const running = renderToStaticMarkup(
      <SessionsTree
        roots={[{ ...tree[0], ended: undefined, children: [{ id: "k", title: "k", started: 5, ended: 50 }] }]}
        profile=""
      />,
    );
    expect(running).toContain('<span class="muted sesstree-dur">running</span>');
    expect(running).toContain('<span class="muted sesstree-dur">45s</span>');
  });
});

describe("ContextCards (views.js:3004-3045)", () => {
  const ctx = deriveContext({
    sessions: [
      {
        id: "s1",
        title: "Long run",
        source: "chat",
        series: [[100, 200], [120, 400]],
        compactions: [
          { ts: 110, ineffective: false, yield_tok: 5 },
          { ts: 115, ineffective: true, yield_tok: 1200 },
        ],
      },
    ],
    reasoning_by_model: [
      { model: "gpt-5.6-sol", reasoning_tokens: 2000, output_tokens: 8000, share: 0.25 },
    ],
    cooldowns: [{ id: "c1", title: "s1", cooldown_until: 5, error_head: "boom" }],
  });
  const html = renderToStaticMarkup(<ContextCards ctx={ctx} />);

  it("renders the legacy ids in legacy order (reasoning, cooldowns, sessions)", () => {
    const a = html.indexOf('id="ctxreasoning"');
    const b = html.indexOf('id="ctxcooldowns"');
    const c = html.indexOf('id="ctxsessions"');
    expect(html).toContain('id="ctxcard"');
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });

  it("draws spark polylines and token-coloured compaction markers (charts.js:359-362)", () => {
    expect(html).toContain('<polyline points="2.0,20.0 258.0,2.0" fill="none" stroke="var(--accent)" stroke-width="1.5">');
    expect(html).toContain('stroke="var(--z-ok)" stroke-width="1.5" stroke-dasharray="2,2"><title>effective compaction: -5 tok</title>');
    expect(html).toContain('stroke="var(--z-bad)" stroke-width="1.5" stroke-dasharray="2,2"><title>ineffective compaction: -1,200 tok</title>');
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  it("renders the reasoning row text exactly (views.js:3015-3018)", () => {
    expect(html).toContain('<span class="font-semibold flex-1 truncate">gpt-5.6-sol</span>');
    expect(html).toContain('<span class="muted">2,000 tok</span>');
    expect(html).toContain('<span style="min-width:3.5rem;text-align:right">25.0%</span>');
    expect(html).not.toContain("ctxbar");
  });

  it("renders session meta and cooldown rows exactly", () => {
    expect(html).toContain('<span class="muted" style="min-width:5rem">2 compactions</span>');
    expect(html).toContain('title="compactions that recovered under 10% of context">1 ineffective</span>');
    expect(html).toContain('<div class="muted truncate" title="boom">boom</div>');
  });

  it("keeps each legacy empty-state line when only one list has data", () => {
    const onlyCool = renderToStaticMarkup(
      <ContextCards
        ctx={deriveContext({ sessions: [], reasoning_by_model: [], cooldowns: [{ title: "x", error_head: "e" }] })}
      />,
    );
    expect(onlyCool).toContain('<div class="muted text-[length:var(--fs-xs)] py-1">No reasoning tokens in range.</div>');
    expect(onlyCool).toContain('<div class="muted text-[length:var(--fs-xs)] py-1">No session context data in range.</div>');
    const onlyReason = renderToStaticMarkup(
      <ContextCards ctx={deriveContext({ reasoning_by_model: [{ model: "m", reasoning_tokens: 1, share: 0.1 }] })} />,
    );
    expect(onlyReason).toContain(
      '<div class="muted text-[length:var(--fs-xs)] py-1">No sessions currently in a compaction-failure cooldown.</div>',
    );
  });

  it("hides the whole card when all three lists are empty (views.js:3010)", () => {
    const empty = deriveContext({ sessions: [], reasoning_by_model: [], cooldowns: [] });
    expect(ctxHasData(empty)).toBe(false);
    expect(renderToStaticMarkup(<ContextCards ctx={empty} />)).toBe("");
    expect(ctxHasData(ctx)).toBe(true);
  });
});
