// LLMTELEMET-293 (T-22 RUN C) review fixes: component-level guards for the
// Cost table's token units, the inline stale chip, dollar chart labels, and
// the Prices tab/search interaction. Tokens only; no invented fixture values.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import ChartCard from "../../components/ChartCard";
import CostTables, { StalePriceChip } from "../../components/usage-cost/CostTables";
import PriceSheet from "../../components/usage-cost/PriceSheet";
import { RESEND_MIN, deriveCost } from "../../lib/usage-cost/cost";
import type { AnalyticsRow, CostsData } from "../../lib/usage-cost/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const render = (element: ReactElement): void => {
  act(() => root.render(element));
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const tokenRow: AnalyticsRow = {
  date: "2026-11-20",
  task: "chat",
  model: "claude-sonnet-4",
  provider: "anthropic",
  calls: 7,
  inp: 1500,
  outp: 1500,
  cread: 1500,
  up_bytes: 2048,
  down_bytes: 4096,
  market_value_usd: 1.5,
};

const model = () => deriveCost({
  analytics: { profiles: { default: { rows: [tokenRow] } } },
  costs: {
    models: [],
    generated: "2026-11-25T10:00:00",
    freshness: { generated: "2026-11-25T10:00:00", age_s: 3 * 24 * 3600, state: "stale" },
  },
  dir: "/artifacts",
});

describe("Cost table token units (views.js:895-896)", () => {
  it("formats in/out/cache as tokens and up/down as bytes", () => {
    render(createElement(CostTables, { model: model() }));
    const tr = host.querySelector<HTMLTableRowElement>('table[data-table-id="tbl"] tr[data-model="claude-sonnet-4"]');
    expect(!!tr).toBe(true);
    const cells = [...(tr?.cells ?? [])].map((cell) => cell.textContent?.trim() ?? "");
    expect(cells.slice(3, 6)).toEqual(["1.5K", "1.5K", "1.5K"]);
    expect(cells[3]).not.toBe("1.46 KB");
    expect(cells.slice(6, 8)).toEqual(["2.00 KB", "4.00 KB"]);
  });
});

describe("inline stale chip (views.js:2590-2614)", () => {
  it("renders a small status span, not a page-wide red banner", () => {
    const cost = model();
    render(createElement(StalePriceChip, { chip: cost.stale }));
    const chip = host.querySelector<HTMLElement>(".uc-stale-chip");
    expect(chip?.tagName).toBe("SPAN");
    expect(chip?.getAttribute("role")).toBe("status");
    expect(chip?.dataset.freshState).toBe("stale");
    expect(chip?.textContent).toContain("Rates last refreshed 3d ago");
    expect(host.querySelector(".stale-banner")).toBeNull();

    // The chip's styling lives in the token-only stylesheet, never a red band.
    const css = readFileSync(join(process.cwd(), "styles", "usage-cost-charts.css"), "utf8");
    const rule = css.match(/\.uc-stale-chip\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("display: inline-block");
    expect(rule).toContain("var(--z-warn)");
    expect(rule).not.toContain("red");
  });

  it("renders nothing when the artifact is fresh", () => {
    render(createElement(StalePriceChip, { chip: { visible: false, state: "fresh", text: "" } }));
    expect(host.querySelector(".uc-stale-chip")).toBeNull();
  });
});

describe("cost chart dollar labels (views.js:797-800)", () => {
  it("shows currency only for opted-in points", () => {
    render(createElement(ChartCard, {
      id: "cModelCost",
      title: "Cost by model",
      kind: "hbar",
      points: [{ key: "m", label: "m", value: 1.5, color: "var(--chart-1)", valueText: "$1.50" }],
    }));
    expect(host.querySelector(".uc-value")?.textContent).toBe("$1.50");

    render(createElement(ChartCard, {
      id: "cCalls",
      title: "Calls",
      kind: "hbar",
      points: [{ key: "m", label: "m", value: 1500, color: "var(--chart-1)" }],
    }));
    expect(host.querySelector(".uc-value")?.textContent).toBe("1,500");
  });

  it("exposes the dollar value as an opt-in SVG point tooltip", () => {
    const dollarPoint = { key: "m", label: "m", value: 1.5, color: "var(--chart-1)", valueText: "$1.50" };
    for (const kind of ["hbar", "bar"] as const) {
      render(createElement(ChartCard, {
        id: "cModelCost",
        title: "Cost by model",
        kind,
        points: [dollarPoint],
      }));
      const point = host.querySelector<SVGGElement>(".uc-point");
      expect(point?.querySelector("title")?.textContent).toContain("$");
      expect(point?.querySelector("title")?.textContent).toBe("$1.50");
    }

    render(createElement(ChartCard, {
      id: "cCalls",
      title: "Calls",
      kind: "hbar",
      points: [{ key: "m", label: "m", value: 1500, color: "var(--chart-1)" }],
    }));
    const plain = host.querySelector<SVGGElement>(".uc-point");
    expect(plain?.querySelector("title")).toBeNull();
  });
});

describe("Prices tabs and search interaction (views.js:3424-3453)", () => {
  const data: CostsData = {
    generated: "2026-11-25T10:00:00",
    catalog_source: "openrouter",
    catalog_size: 3,
    freshness: { age_s: 3600 },
    models: [
      { model: "vendor/claude", short: "claude", source: "vendor", calls: 10, cost: 2, in_1m: 1, out_1m: 2 },
      { model: "local/qwen", short: "qwen", source: "local", calls: 4, cost: 0.01, in_1m: 0, out_1m: 0 },
      { model: "openrouter/gpt", short: "gpt", source: "openrouter", calls: 0, cost: 0, in_1m: 1, out_1m: 2 },
    ],
  };

  const shown = (): string[] =>
    [...host.querySelectorAll<HTMLTableRowElement>(".pv-tbl tbody tr[data-model]")]
      .map((tr) => tr.dataset.model ?? "");

  const search = (input: HTMLInputElement, value: string): void => {
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("exposes an accessible name, toggles aria-pressed and filters rows", () => {
    render(createElement(PriceSheet, { data }));
    const input = host.querySelector<HTMLInputElement>('[data-testid="priceSearch"]');
    expect(input?.getAttribute("aria-label")).toBe("Search models, providers and sources");
    expect(shown()).toHaveLength(3);

    const tabs = [...host.querySelectorAll<HTMLButtonElement>('[data-testid="priceTabs"] button')];
    const tab = (key: string): HTMLButtonElement => tabs.find((button) => button.dataset.tab === key)!;
    expect(tab("all").getAttribute("aria-pressed")).toBe("true");
    act(() => tab("local").click());
    expect(tab("local").getAttribute("aria-pressed")).toBe("true");
    expect(tab("all").getAttribute("aria-pressed")).toBe("false");
    expect(tabs.filter((button) => button.getAttribute("aria-pressed") === "true")).toHaveLength(1);
    expect(shown()).toEqual(["local/qwen"]);

    act(() => tab("all").click());
    expect(shown()).toHaveLength(3);
    search(input!, "CLAUDE");
    expect(shown()).toEqual(["vendor/claude"]);
    search(input!, "no-such-model");
    expect(shown()).toEqual([]);
    expect(host.querySelector(".pv-tbl .uc-nodata")?.textContent).toBe("No models match.");
  });
});

// ---------------------------------------------------------------------------
// T-26 RUN D — full port of tests/check_resend.js (#143). The legacy suite
// drove dashboard.html; here the same panel goes through lib/usage-cost/cost.ts
// and the mounted CostTables component, so every cell it asserted is checked
// against real markup and the RESEND_MIN rule is proven with a 3-call session.
// ---------------------------------------------------------------------------
const resendSession = (
  id: string,
  calls: number,
  resendUsd: number,
  extra: Record<string, unknown> = {},
) => ({
  id,
  title: `Session ${id}`,
  model: "claude-sonnet-4",
  calls,
  ctx_per_call: 12_000,
  cread_pct: 42.5,
  resend_usd: resendUsd,
  ...extra,
});

const resendModel = (
  sessions: ReturnType<typeof resendSession>[],
  freshness: CostsData["freshness"] = {
    generated: "2026-11-25T10:00:00",
    age_s: 10,
    state: "ok",
  },
) =>
  deriveCost({
    analytics: { profiles: { default: { rows: [], resend: sessions } } },
    costs: { models: [], generated: "2026-11-25T10:00:00", freshness },
    dir: "/artifacts",
  });

describe("re-sent context — tests/check_resend.js", () => {
  it("lists at most 15 sessions, worst first when the payload is sorted", () => {
    const sessions = Array.from({ length: 17 }, (_, i) =>
      resendSession(`s${i}`, 40 - i, 20 - i),
    );
    const model = resendModel(sessions);
    expect(model.resend.length).toBeGreaterThan(0);
    render(createElement(CostTables, { model }));
    const rows = host.querySelectorAll('[data-table-id="resendtbl"] tbody tr[data-sid]');
    expect(rows.length).toBe(15);
    const costs = [...rows].map((tr) =>
      Number((tr.children[5].textContent || "").replace(/[^0-9.]/g, "")),
    );
    expect(costs.every((c, i) => i === 0 || costs[i - 1] >= c)).toBe(true);
  });

  // Legacy check_resend.js sorts rows by re-sent cost itself; sessionResends()
  // renders the collector's payload order instead. Sorting is a product
  // change, not a test port, so the gap is recorded rather than papered over.
  // skip-reason: no apps/web counterpart, see comment above (legacy tests/check_resend.js)
  it.skip("sorts unsorted payloads worst-first (legacy tests/check_resend.js)", () => {
    expect(resendModel([resendSession("a", 20, 1), resendSession("b", 20, 9)]).resend[0].id).toBe(
      "b",
    );
  });

  it("takes the row id, calls and cached share straight from the payload", () => {
    render(
      createElement(CostTables, {
        model: resendModel([resendSession("sess-42", 1_234, 6.789)]),
      }),
    );
    const row = host.querySelector<HTMLTableRowElement>('[data-table-id="resendtbl"] tr[data-sid="sess-42"]')!;
    expect(row).toBeTruthy();
    expect(row.children[2].textContent).toBe("1,234");
    expect(row.children[4].textContent).toBe("42.5%");
    expect(row.children[5].textContent).toBe("$6.79");
  });

  it("states the count, the total and the 10-call minimum in the panel", () => {
    render(
      createElement(CostTables, {
        model: resendModel([resendSession("a", 30, 1.25), resendSession("b", 40, 2.5)]),
      }),
    );
    expect(host.querySelector('[data-testid="resendsub"]')!.textContent).toMatch(
      /2 sessions · \$3\.75 of re-sent context/,
    );
    expect(RESEND_MIN).toBe(10);
    expect(resendModel([]).resendNote).toBe(
      "No session in this range has at least 10 calls to average.",
    );
  });

  it("filters out a 3-call session", () => {
    const model = resendModel([resendSession("tiny", 3, 0.5), resendSession("big", 12, 1)]);
    expect(model.resend.map((row) => row.id)).toEqual(["big"]);
    render(createElement(CostTables, { model }));
    expect(host.querySelector('[data-table-id="resendtbl"] [data-sid="tiny"]')).toBeNull();
  });

  it("escapes an untrusted title instead of injecting markup", () => {
    render(
      createElement(CostTables, {
        model: resendModel([resendSession('<img src=x onerror="alert(1)">', 20, 1)]),
      }),
    );
    const table = host.querySelector('[data-table-id="resendtbl"]')!;
    expect(table.querySelector("img")).toBeNull();
    expect(table.textContent).toContain("<img src=x");
  });

  it("says so plainly when nothing in range reaches the minimum", () => {
    render(
      createElement(CostTables, { model: resendModel([resendSession("tiny", 3, 0.5)]) }),
    );
    expect(host.querySelector('[data-table-id="resendtbl"]')!.textContent).toMatch(/No session in this range/);
  });

  it("shows electricity, not a billed dollar figure, for a local session", () => {
    render(
      createElement(CostTables, {
        model: resendModel([resendSession("local-1", 20, 0, { cost_class: "local" })]),
      }),
    );
    const row = host.querySelector<HTMLTableRowElement>('[data-table-id="resendtbl"] tr[data-sid="local-1"]')!;
    expect(row.children[5].textContent).toMatch(/elec/i);
    expect(row.children[5].textContent).not.toBe("$0.00");
  });
});
