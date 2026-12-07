// Legacy port: tests/check_legend_tables.js (T-26 Run H, LLMTELEMET-297).
// G3: legend tables under multi-series time charts + the Home "last 6h" panel.
// Ported: section (c) — the Home panel and the homeSeries bucketing (now the
// pure home6h() in lib/home-board/kpis.ts) plus its NaN/undefined guard.
// Skipped: sections (a)/(b)/(d) — the Chart.js legend-table builder (Max/Mean/
// Last cells, click/Enter/Space dataset toggling, em-dash empties) has no Next
// counterpart yet: Next charts are inline SVG without a legend-table component.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import HomeSeries from "@/components/home-board/HomeSeries";
import { home6h } from "@/lib/home-board/kpis";
import type { AnalyticsProfile } from "@/lib/home-board/types";

const now = new Date();
now.setMinutes(30, 0, 0);
const pad = (n: number) => String(n).padStart(2, "0");
// Date AND hour come from the same LOCAL instant (see tests/check_hour_range.js).
const at = (ago: number) => {
  const t = new Date(now.getTime() - ago * 3600e3);
  return { date: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`, hour: t.getHours() };
};
const profile = {
  hour_rows: [
    { ...at(0), calls: 5, inp: 100, outp: 20 },
    { ...at(0), calls: 1, inp: 10, outp: 0 },
    { ...at(2), calls: 7, inp: 1, outp: 2 },
    { ...at(9), calls: 99, inp: 9, outp: 9 },
  ],
} as unknown as AnalyticsProfile;

describe("check_legend_tables.js — (a)/(b)/(d) legend tables", () => {
  // skip-reason: no Next legend-table component under time charts yet (Max/Mean/Last, toggles, em dashes); tests/check_legend_tables.js
  it.skip("(a) legend Max/Mean/Last equal the dataset values; (b) click/Enter/Space toggles; (d) empty/partial series show em dashes", () => {});
});

describe("check_legend_tables.js — (c) Home last-6h panel", () => {
  const doc = document.implementation.createHTMLDocument("t");
  doc.body.innerHTML = renderToStaticMarkup(<HomeSeries profile={profile} now={now.getTime()} />);
  const panel = doc.querySelector(".home-series");

  it('(c) the Home time-series panel exists, titled "last 6h"', () => {
    expect(panel).not.toBeNull();
    expect(/last 6 ?h/i.test(panel!.textContent ?? "")).toBe(true);
  });
  it("(c) it holds the chart", () => expect(panel!.querySelector("#cHome6h")).not.toBeNull());
  it("(c) the chart has at least one dataset", () =>
    expect(panel!.querySelectorAll("#cHome6h polyline").length).toBeGreaterThanOrEqual(1));
  it("(c) its legend has a row per hour bucket", () =>
    expect(panel!.querySelectorAll(".series-legend-item").length).toBe(6));
  it("(c)/(d) the panel has no NaN/undefined", () => expect(panel!.textContent).not.toMatch(/NaN|undefined/));

  const hs = home6h(profile, now.getTime());
  it("(c) homeSeries sums same-hour rows, places them, drops rows older than 6h", () => {
    expect(hs.labels.length).toBe(6);
    expect(hs.calls[5]).toBe(6);
    expect(hs.calls[3]).toBe(7);
    expect(hs.calls.reduce((a, b) => a + b)).toBe(13);
  });
  it("(c) tokens = input + output per hour", () => {
    expect(hs.tokens[5]).toBe(130);
    expect(hs.tokens[3]).toBe(3);
  });
});
