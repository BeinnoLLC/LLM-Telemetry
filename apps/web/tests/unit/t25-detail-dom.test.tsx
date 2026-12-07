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
import ContextCards from "@/components/detail/ContextCards";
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

  it("labels a childless root and shows the count line", () => {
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
});

describe("ContextCards (views.js:3004-3045)", () => {
  const ctx = deriveContext({
    sessions: [
      {
        id: "s1",
        title: "Long run",
        source: "chat",
        series: [[100, 200], [120, 400]],
        compactions: [{ ts: 110, ineffective: false, yield_tok: 5 }],
      },
    ],
    reasoning_by_model: [
      { model: "gpt-5.6-sol", reasoning_tokens: 200, output_tokens: 800, share: 0.25 },
    ],
    cooldowns: [{ id: "c1", title: "s1", cooldown_until: 5, error_head: "boom" }],
  });
  const html = renderToStaticMarkup(<ContextCards ctx={ctx} />);

  it("renders the three legacy card ids", () => {
    expect(html).toContain('id="ctxsessions"');
    expect(html).toContain("ctxgrid");
    expect(html).toContain("ctxrow");
  });

  it("draws spark polylines and compaction markers as SVG", () => {
    expect(html).toContain("<svg");
    expect(html).toContain("<polyline");
    expect(html).toContain("<line");
  });

  it("renders the reasoning share bar (ctxbar + inner i)", () => {
    expect(html).toContain("ctxbar");
  });

  it("keeps empty state wording", () => {
    const empty = renderToStaticMarkup(
      <ContextCards
        ctx={deriveContext({ sessions: [], reasoning_by_model: [], cooldowns: [] })}
      />,
    );
    expect(empty).toContain("no data"); // each legacy card shows its own no-data line
  });
});
