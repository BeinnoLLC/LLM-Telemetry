// T-25 RUN A (LLMTELEMET-296): DOM-parity tests for the Orchestration, Kanban
// and Settings ports. renderToStaticMarkup snapshots pin the legacy markup
// contracts (views.js:3539-3580 graph, 3587-3616 kanban, dashboard.html
// 259-373 settings). The provider-brand hard rule does not apply here — these
// views show profile fallback initials, not provider marks.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import OrchestrationGraph from "@/components/orchestration/OrchestrationGraph";
import KanbanView, { kanbanSub } from "@/components/kanban/KanbanView";
import SettingsView from "@/components/settings/SettingsView";
import { ORCH_EMPTY, orchLayout, orchName, orchSub } from "@/lib/orchestration/derive";
import { LOCAL_TPS, PREFILL_SPEEDUP, CACHE_SPEEDUP, usdPerSec, outPer1M } from "@/lib/settings/power";
import { SETTINGS, SETTINGS_DEFAULTS } from "@/lib/settings/bands";

const orchData = {
  nodes: [
    { id: "brain", name: "llm-telemetry-brain", kind: "hermes" },
    { id: "coder", name: "pi-worker coder", kind: "pi" },
  ],
  edges: [{ from: "brain", to: "coder", type: "assign", count: 7 }],
};

describe("orchestration graph", () => {
  it("renders node boxes, bezier edges and count labels with legacy classes", () => {
    const html = renderToStaticMarkup(<OrchestrationGraph data={orchData} />);
    expect(html).toContain('class="orch-svg"');
    expect(html).toContain("orch-node");
    expect(html).toContain("orch-edge");
    expect(html).toContain("orch-lbl");
    // 19-char name truncates inside the box exactly as legacy (views.js:3570).
    expect(html).toContain("llm-telemetry-bra\u2026");
    expect(html).toContain("assign ×7");
  });

  it("uses the Hermes/PI lane labels from ORCH_KIND and the legacy lanes", () => {
    const layout = orchLayout(orchData);
    expect(layout.laneNodes.map((l) => l.label)).toEqual(["Hermes", "PI"]);
    const brain = layout.laneNodes.find((l) => l.node.id === "brain")!;
    const coder = layout.laneNodes.find((l) => l.node.id === "coder")!;
    // views.js:3546 — hermes lane left, pi lane right.
    expect(brain.x).toBe(20);
    expect(coder.x).toBe(640 - 20 - 150);
    expect(brain.y).toBe(20);
  });

  it("an unknown kind lands in the 'other' lane (views.js:3544)", () => {
    const layout = orchLayout({
      nodes: [...orchData.nodes, { id: "x", name: "mystery", kind: "weird" }],
      edges: [],
    });
    const mystery = layout.laneNodes.find((l) => l.node.id === "x")!;
    expect(mystery.x).toBe(640 / 2 - 150 / 2);
    expect(mystery.label).toBe("weird");
    expect(mystery.colour).toBe("var(--muted)");
  });

  it("edge stroke width scales with the count field (views.js:3555)", () => {
    const layout = orchLayout(orchData);
    expect(layout.maxc).toBe(7);
    expect(layout.paths[0].width).toBeCloseTo(1 + (3 * 7) / 7, 5);
    expect(layout.paths[0].d).toContain("C");
  });

  it("sub line, empty copy and name truncation match the legacy strings", () => {
    expect(orchSub(orchData)).toBe("1 trigger paths \u00b7 2 agents");
    expect(orchSub({ nodes: [], edges: [] })).toBe("");
    expect(ORCH_EMPTY).toContain("No orchestration detected yet");
    // views.js:3570 — only names LONGER than 18 chars truncate (18 stays whole).
    expect(orchName("0123456789abcdefgh")).toBe("0123456789abcdefgh");
    expect(orchName("0123456789abcdefghi")).toBe("0123456789abcdefg\u2026");
  });

  it("exposes the zoom controls (zoom.js parity)", () => {
    const html = renderToStaticMarkup(<OrchestrationGraph data={orchData} />);
    expect(html).toContain("Zoom in");
    expect(html).toContain("Zoom out");
    expect(html).toContain("Fit");
    expect(html).toContain("orch-arrow");
  });
});

const boards = [
  {
    name: "llm-telemetry",
    total: 3,
    counts: { Todo: 1, "In Progress": 1, Done: 1 },
    columns: [
      { status: "Todo", count: 1, tasks: [{ id: "T1", title: "Port detail view", assignee: "hazem", priority: 2 }] },
      { status: "In Progress", count: 1, tasks: [{ id: "T2", title: "Port settings", assignee: null, priority: 1 }] },
      { status: "Done", count: 5, tasks: [{ id: "T3", title: "Port health", assignee: "hazem", priority: null }] },
    ],
  },
];

describe("kanban view", () => {
  it("renders one swimlane per status with the legacy count chip", () => {
    const html = renderToStaticMarkup(<KanbanView boards={boards} />);
    expect(html).toContain("kanban-lane");
    expect(html).toContain("Port detail view");
    expect(html).toContain("hazem");
    expect(html).toContain("P2");
  });

  it("shows unassigned for a missing assignee (views.js:3600)", () => {
    const html = renderToStaticMarkup(<KanbanView boards={boards} />);
    expect(html).toContain("unassigned");
  });

  it("shows +N more when the collector truncated tasks (views.js:3604)", () => {
    const html = renderToStaticMarkup(<KanbanView boards={boards} />);
    expect(html).toContain("+4 more");
  });

  it("renders the legacy no-boards empty line", () => {
    const html = renderToStaticMarkup(<KanbanView boards={[]} />);
    expect(html).toContain("No kanban boards found");
  });

  it("kanbanSub mirrors the legacy header line", () => {
    expect(kanbanSub(boards)).toBe("1 boards · 3 tasks");
    expect(kanbanSub([])).toBe("");
  });
});

describe("settings view", () => {
  const props = {
    values: { ...SETTINGS_DEFAULTS },
    configFile: "config.json",
    profiles: ["work", "personal"],
  };

  it("renders the five legacy cards with the setnav anchors", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    for (const id of ["setcard", "setpricecard", "setintervalscard", "setcolorcard", "setlogocard"]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain("Electricity &amp; hardware");
  });

  it("prefills the power inputs from the config values (serve.py current())", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain(`value="${SETTINGS_DEFAULTS.electricity_rate_kwh}"`);
    expect(html).toContain(`value="${SETTINGS_DEFAULTS.gpu_draw_watts}"`);
    expect(html).toContain(`value="${SETTINGS_DEFAULTS.host_overhead_watts}"`);
  });

  it("shows the live derivation for the defaults (charts.js:368)", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain("per second of inference");
    const usd = usdPerSec(SETTINGS_DEFAULTS);
    expect(html).toContain(`$${usd.toPrecision(2)}`);
    expect(html).toContain("per 1M output tokens");
  });

  it("flags out-of-range input as an error, not a derivation", () => {
    const html = renderToStaticMarkup(
      <SettingsView {...props} values={{ ...SETTINGS_DEFAULTS, gpu_draw_watts: SETTINGS.gpu_draw_watts[1] + 5 }} />,
    );
    expect(html).toContain("out of range");
  });

  it("facts table lists every LOCAL_TPS band plus the unknown-size row", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    for (const [band] of LOCAL_TPS) expect(html).toContain(`<td>${band}</td>`);
    expect(html).toContain("unknown size");
    expect(html).toContain(`Prefill ×${PREFILL_SPEEDUP}`);
    expect(html).toContain(`Cache read ×${CACHE_SPEEDUP}`);
  });

  it("profile colour rows carry the name-derived default hue", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain('data-scname="work"');
    expect(html).toContain('data-scname="personal"');
    expect(html).toContain('type="range"');
  });

  it("profile logo rows show a colour-matched initial fallback (router.js:1088)", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain('data-slname="work"');
    expect(html).toContain(">W</span>");
  });

  it("outPer1M matches the legacy formula at the 30 tok/s band", () => {
    expect(outPer1M(SETTINGS_DEFAULTS, 30)).toBeCloseTo((usdPerSec(SETTINGS_DEFAULTS) * 1e6) / 30, 9);
  });
});
