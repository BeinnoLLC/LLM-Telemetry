// LLMTELEMET-293 (T-22 RUN C): Cost derivations, exercised with hand-built
// rows that use only fields the collector emits. No page or browser required.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import {
  RESEND_MIN,
  attributionPanel,
  costCell,
  deriveCost,
  localDay,
  logScaleHeight,
  modelCostRows,
  providerCostRows,
  sessionResends,
  stalePriceChip,
  taskCosts,
  unpricedModels,
} from "../../lib/usage-cost/cost";
import { analyticsTotals } from "../../lib/home-board/kpis";
import type { AnalyticsProfile } from "../../lib/home-board/types";
import type { AnalyticsRow, UsageSnapshot } from "../../lib/usage-cost/types";

const row = (values: Partial<AnalyticsRow>): AnalyticsRow => ({
  date: "2026-11-20",
  task: "chat",
  model: "claude-sonnet-4",
  provider: "anthropic",
  calls: 1,
  inp: 100,
  outp: 10,
  market_value_usd: 0,
  ...values,
});

function snapshot(rows: AnalyticsRow[], extra: Partial<UsageSnapshot> = {}): UsageSnapshot {
  return {
    analytics: {
      profiles: { default: { rows } },
    },
    costs: { models: [] },
    dir: "/artifacts",
    ...extra,
  };
}

describe("cost-by-task log axis (views.js:807-816)", () => {
  it("orders tasks by descending cost and keeps calls linear", () => {
    const points = taskCosts([
      row({ task: "cheap", market_value_usd: 0.01, calls: 900 }),
      row({ task: "main", market_value_usd: 3.2, calls: 12 }),
      row({ task: "free", market_value_usd: 0, calls: 40 }),
      row({ task: "mid", market_value_usd: 0.4, calls: 200 }),
    ]);
    expect(points.map((point) => point.label)).toEqual(["main", "mid", "cheap", "free"]);
    expect(points.map((point) => point.calls)).toEqual([12, 200, 900, 40]);
    expect(points.map((point) => point.cost)).toEqual([3.2, 0.4, 0.01, 0]);
  });

  it("raises log heights by decade and gives zero cost no bar", () => {
    expect(logScaleHeight(0)).toBe(0);
    expect(logScaleHeight(-1)).toBe(0);
    expect(logScaleHeight(0.01, 1)).toBeCloseTo(0, 5);
    expect(logScaleHeight(1, 1)).toBeCloseTo(1, 5);
    expect(logScaleHeight(0.1, 1)).toBeGreaterThan(logScaleHeight(0.01, 1));
    expect(logScaleHeight(1, 1)).toBeGreaterThan(logScaleHeight(0.1, 1));
  });
});

describe("provider cost table (views.js:844-872)", () => {
  it("sums metered plus LAN bytes and sorts by market cost", () => {
    const rows = [
      row({
        provider: "local", model: "qwen3", calls: 50,
        up_bytes: 100, down_bytes: 200, lan_up_bytes: 400, lan_down_bytes: 800,
        market_value_usd: 0,
      }),
      row({
        provider: "anthropic", model: "claude-sonnet-4", calls: 8,
        up_bytes: 1000, down_bytes: 2000,
        market_value_usd: 1.5,
      }),
    ];
    const providers = providerCostRows(rows);
    expect(providers.map((entry) => entry.key)).toEqual(["anthropic", "local"]);
    const local = providers.find((entry) => entry.key === "local")!;
    const anthropic = providers.find((entry) => entry.key === "anthropic")!;
    expect(local.up).toBe(500);
    expect(local.down).toBe(1000);
    expect(anthropic.up).toBe(1000);
    expect(anthropic.costText).toBe("$1.50");
    expect(local.models).toBe(1);
    expect(providers.every((entry) => entry.icon.startsWith("M"))).toBe(true);
  });
});

describe("model table labels (views.js:875-910, palette.js:204-211)", () => {
  it("labels local, free-tier and unpriced costs without inventing a price", () => {
    expect(costCell(0.0123, true).text).toBe("~$0.012 electricity");
    expect(costCell(0, false, "freetier").text).toBe("$0 free tier");
    expect(costCell(0, false, "unpriced").text).toBe("unpriced");
    expect(costCell(1.256, false).text).toBe("$1.26");
  });

  it("keeps unpriced models and their call counts", () => {
    const rows = [
      row({ model: "frobnicator-9", calls: 7, market_value_usd: 0 }),
      row({ model: "frobnicator-9", calls: 5, market_value_usd: 0 }),
      row({ model: "qwen3", calls: 30, cost_class: "local" }),
    ];
    expect(unpricedModels(rows)).toEqual([{ label: "frobnicator-9", calls: 12 }]);
    const models = modelCostRows(rows);
    expect(models.find((entry) => entry.model === "frobnicator-9")?.costKind).toBe("unpriced");
    expect(models.find((entry) => entry.model === "qwen3")?.costKind).toBe("local");
  });
});

describe("session re-send (views.js:549-569)", () => {
  const stamp = (day: number) => new Date(2026, 10, day, 12, 0, 0).getTime() / 1000;

  it("drops sessions below RESEND_MIN and outside the range", () => {
    expect(localDay(stamp(21))).toBe("2026-11-21");
    const resend = sessionResends(
      {
        resend: [
          { id: "few", calls: RESEND_MIN - 1, last: stamp(21), resend_usd: 9 },
          { id: "old", calls: 20, last: stamp(1), resend_usd: 8 },
          { id: "keep", calls: RESEND_MIN, last: stamp(21), resend_usd: 0.5, title: "Keep" },
          { id: "undated", calls: 11, resend_usd: 0.25 },
        ],
      },
      "2026-11-20",
      "2026-11-22",
    );
    expect(resend.map((entry) => entry.id)).toEqual(["keep", "undated"]);
    expect(resend[0].costText).toBe("$0.50");
    expect(resend[0].title).toBe("Keep");
  });

  it("labels a local session as electricity, not a vendor bill", () => {
    const resend = sessionResends({
      resend: [{ id: "local", calls: 12, cost_class: "local", resend_usd: 0.003 }],
    });
    expect(resend[0].costText).toBe("~$0.0030 electricity");
    const unpriced = sessionResends({
      resend: [{ id: "u", calls: 12, priced: false, resend_usd: 0 }],
    });
    expect(unpriced[0].costText).toBe("unpriced");
  });
});

describe("attribution and the stale-price chip", () => {
  it("hides collector-only attribution without by_source", () => {
    expect(attributionPanel(undefined).hidden).toBe(true);
    const model = attributionPanel({
      by_source: [{ source: "sessions", cost: 0.1234, sessions: 4 }],
      by_tool: [{ tool: "read", cost: 0.0001, tokens: 1200 }],
      by_root: [{ id: "a", title: "A", own: 1, descendants: 2, total: 3 }],
    });
    expect(model.hidden).toBe(false);
    expect(model.bySource[0].costText).toBe("$0.1234");
    expect(model.byTool[0].tokensText).toBe("1,200 tok");
    expect(model.byRoot[0].totalText).toBe("$3.0000");
  });

  it("uses artifact costs.freshness with the 72h cut and keeps the chip inline", () => {
    const chip = stalePriceChip({
      generated: "2026-11-25T10:00:00",
      age_s: 100,
      state: "fresh",
    });
    expect(chip.visible).toBe(false);
    expect(chip.state).toBe("fresh");
    expect(chip.text).toBe("");
    expect(stalePriceChip({ state: "pinned" }).visible).toBe(false);
  });

  it("derives the chip from costs.freshness/generated with the 72h policy", () => {
    const old = stalePriceChip({
      generated: "2026-11-25T10:00:00",
      age_s: 3 * 24 * 3600,
      state: "stale",
    });
    expect(old.visible).toBe(true);
    expect(old.state).toBe("stale");
    expect(old.text).toBe("Rates last refreshed 3d ago (policy 3d); costs use the last good price sheet.");
    const model = deriveCost(snapshot(
      [row({ market_value_usd: 2 })],
      {
        costs: {
          models: [],
          generated: "2026-11-25T10:00:00",
          freshness: { generated: "2026-11-25T10:00:00", age_s: 3 * 24 * 3600, state: "stale" },
        },
      },
    ));
    expect(model.stale.state).toBe("stale");
    expect(model.stale.text).toBe(old.text);
  });

  it("composes one cost model from a snapshot", () => {
    const model = deriveCost(
      snapshot(
        [row({ task: "main", market_value_usd: 2 })],
        { analytics: { profiles: { default: { rows: [row({ market_value_usd: 2 })], resend: [{ id: "session", calls: 12, resend_usd: 1 }] } } } },
      ),
      { profile: "default" },
    );
    expect(model.profile).toBe("default");
    expect(model.rowCount).toBe(1);
    expect(model.taskCosts[0].cost).toBe(2);
    expect(model.resend).toHaveLength(1);
    expect(model.stale.visible).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// T-26 RUN D — full port of tests/check_cost_attribution.js (#95/P10-07).
// The legacy suite drives dashboard.html; here the same shipped fixture
// (examples/reports/analytics-data.json) goes through attributionPanel(), so
// the by-source / by-root / by-cron / by-tool breakdown and both negative
// controls are asserted without a browser.
// ---------------------------------------------------------------------------
const reports = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../../examples/reports/analytics-data.json"), "utf8"),
) as { profiles: Record<string, { attribution?: Parameters<typeof attributionPanel>[0] }> };

describe("cost attribution — tests/check_cost_attribution.js", () => {
  const sample = reports.profiles.work.attribution;
  const model = attributionPanel(sample);

  it("shows the card when by_source has data", () => {
    expect(model.hidden).toBe(false);
  });

  it("lists desktop/tui/cron by source and keeps real precision", () => {
    const sources = model.bySource.map((row) => row.source);
    expect(sources).toEqual(expect.arrayContaining(["desktop", "tui", "cron"]));
    expect(model.bySource.find((row) => row.source === "desktop")!.costText).toBe("$409.2000");
  });

  it("preserves the collector's cost-descending order (tui first)", () => {
    expect(model.bySource[0].source).toBe("tui");
    expect(model.bySource.map((row) => row.costText)).toEqual([
      "$573.4000",
      "$409.2000",
      "$61.1500",
      "$4.0200",
    ]);
  });

  it("shows the real session title and root id for by-root", () => {
    expect(model.byRoot[0].title).toBe("Migrate billing to the new pricing table");
    expect(model.byRoot[0].id).toBe("sess_parent01");
    expect(model.byRoot[0].ownText).toMatch(/^own \$/);
    expect(model.byRoot[0].descendantsText).toMatch(/^\+desc \$/);
  });

  it("groups the 30 nightly-backup runs under one job name", () => {
    const cron = model.byCron.find((row) => row.name === "nightly-backup")!;
    expect(cron.runsText).toBe("30 runs");
    expect(model.byCron.length).toBeGreaterThan(0);
  });

  it("lists read_file by tool", () => {
    expect(model.byTool.map((row) => row.tool)).toContain("read_file");
    expect(model.byTool[0].tokensText).toMatch(/ tok$/);
  });

  it("states the own-pricing caveat in the footer", () => {
    expect(model.footer).toMatch(/own.*pricing/i);
  });

  it("cron section disappears when the fixture has no cron sessions", () => {
    const noCron = attributionPanel({
      by_source: [{ source: "desktop", cost: 1, tokens: 100, sessions: 1 }],
      by_root: [],
      by_cron: [],
      by_tool: [],
    });
    expect(noCron.hidden).toBe(false);
    expect(noCron.byCron).toHaveLength(0);
  });

  it("hides the whole card when by_source is empty", () => {
    const empty = attributionPanel({ by_source: [], by_root: [], by_cron: [], by_tool: [] });
    expect(empty.hidden).toBe(true);
    expect(empty.bySource).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// tests/check_project_filter.js on the Cost view: ?project= narrows the rows
// deriveCost() prices, and clearing it restores the full set. The legacy
// dashboard drove the same narrowing through #projfiltersel; here the filter
// arrives as a UsageFilters object from app/cost/page.tsx.
// ---------------------------------------------------------------------------
describe("project filter narrows Cost — tests/check_project_filter.js", () => {
  const snap = {
    analytics: reports,
    costs: { models: [] as never[], generated: "2026-11-25T10:00:00" },
    dir: "/artifacts",
  } as unknown as UsageSnapshot;

  it("prices only the chosen project's rows", () => {
    const all = deriveCost(snap, {});
    const ahwa = deriveCost(snap, { project: "ahwa" });
    expect(ahwa.rowCount).toBe(15);
    expect(ahwa.rowCount).toBeLessThan(all.rowCount);
    expect(ahwa.modelCosts.reduce((s, p) => s + Number(p.value ?? 0), 0)).toBeLessThan(
      all.modelCosts.reduce((s, p) => s + Number(p.value ?? 0), 0),
    );
  });

  it("returns the full set again when the project is cleared", () => {
    const all = deriveCost(snap, {});
    expect(deriveCost(snap, { project: "" }).rowCount).toBe(all.rowCount);
    expect(deriveCost(snap, {}).rowCount).toBe(all.rowCount);
  });

  it("treats an unknown project as an empty view, not as no filter", () => {
    const none = deriveCost(snap, { project: "no-such-project" });
    expect(none.rowCount).toBe(0);
    expect(none.empty).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// T-26 RUN D — full port of tests/check_local_cost.js (#94/P10-06). Local
// models are billed at $0 but do consume electricity; the payload and the
// model table must show that rather than a bare "$0.00". Asserted against the
// shipped fixture through modelCostRows(), which is what the Cost table maps.
// ---------------------------------------------------------------------------
describe("local electricity cost — tests/check_local_cost.js", () => {
  const work = (reports as { profiles: Record<string, { rows: AnalyticsRow[] }> }).profiles.work;
  const rows = work.rows;
  const local = rows.filter((row) => row.cost_class === "local");
  const modelRows = modelCostRows(rows);

  it("carries local rows, bills nothing, and reports real electricity", () => {
    expect(local.length).toBe(41);
    expect(local.every((row) => Number(row.billed_usd ?? 0) === 0)).toBe(true);
    expect(local.every((row) => Number(row.energy_usd ?? 0) >= 0)).toBe(true);
    expect(local.some((row) => Number(row.energy_usd ?? 0) > 0)).toBe(true);
    expect(
      local.every(
        (row) => Math.abs(Number(row.market_value_usd ?? 0) - Number(row.energy_usd ?? 0)) < 1e-9,
      ),
    ).toBe(true);
  });

  it("only tags :free models as the free tier, and prices them at $0", () => {
    expect(rows.some((row) => row.cost_class === "free" && !/:free$/i.test(String(row.model)))).toBe(false);
    const free = rows.filter((row) => row.cost_class === "free");
    expect(free.length).toBeGreaterThan(0);
    expect(free.every((row) => Number(row.market_value_usd ?? 0) === 0)).toBe(true);
  });

  it("marks every local model row as local in the model table", () => {
    const localRows = modelRows.filter((row) => row.costKind === "local");
    expect(localRows.length).toBeGreaterThanOrEqual(1);
    expect(localRows.map((row) => row.model)).toContain("gpt-oss:20b");
  });

  it("shows an electricity figure for every local row, never a bare $0.00", () => {
    const localRows = modelRows.filter((row) => row.costKind === "local");
    expect(localRows.every((row) => /electricity/.test(row.costText))).toBe(true);
    expect(localRows.every((row) => row.costText !== "$0.00")).toBe(true);
    expect(localRows.some((row) => /\$0\.0[1-9]/.test(row.costText))).toBe(true);
  });

  it("keeps the electricity marker off billed and subscription rows", () => {
    const others = modelRows.filter((row) => row.costKind === "billed");
    expect(others.length).toBeGreaterThan(0);
    expect(others.some((row) => /electricity/.test(row.costText))).toBe(false);
  });

  it("matches the payload's electricity figure to the cent", () => {
    const gptOss = modelRows.find((row) => row.model === "gpt-oss:20b")!;
    const payload = local
      .filter((row) => row.model === "gpt-oss:20b")
      .reduce((sum, row) => sum + Number(row.energy_usd ?? 0), 0);
    expect(gptOss.costKind).toBe("local");
    expect(Number(gptOss.costText.replace(/[^0-9.]/g, ""))).toBeCloseTo(Number(payload.toFixed(4)), 2);
    expect(gptOss.costTitle).toMatch(/electric/i);
  });

  // legacy tests/check_local_cost.js:73 asserted the KPI strip text matches
  // /incl\. ~\$[\d,.]+ electricity/ ("Est. cost KPI states how much of it is
  // electricity"). analyticsTotals() is what renders that strip; kpis.ts:393
  // emits the subline for the estCost card.
  it("prints the KPI subline incl. ~$ electricity (legacy tests/check_local_cost.js:73)", () => {
    const workProfile = (reports as { profiles: Record<string, AnalyticsProfile> }).profiles.work;
    const estCost = analyticsTotals(workProfile).find((card) => card.key === "estCost")!;
    expect(estCost.sub).toMatch(/incl\. ~\$[\d,.]+ electricity/);
  });
});
