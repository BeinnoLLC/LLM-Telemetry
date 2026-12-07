// Legacy port: tests/check_overlay.js (T-26 Run H, LLMTELEMET-297).
// cTaskCost: translucent cost bars with a thick calls line drawn ON TOP.
// The Next chart is SVG (components/usage-cost/CostTables.tsx TaskCostChart),
// so Chart.js dataset fields map to: bar alpha -> .uc-cost-bar opacity,
// draw order -> SVG document order, borderWidth -> .uc-cost-call-line
// stroke-width, pointRadius -> circle r. Thresholds are the legacy ones.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TaskCostChart } from "../../components/usage-cost/CostTables";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "../../styles/usage-cost-charts.css"), "utf8");
const rule = (sel: string): string => {
  const m = new RegExp(`${sel.replace(/[.]/g, "\\.")}\\s*\\{([^}]*)\\}`).exec(css);
  return m ? (m[1] as string) : "";
};
const points = [
  { key: "a", label: "main", cost: 1.2, calls: 10, logHeight: 0.8 },
  { key: "b", label: "sub", cost: 0.2, calls: 4, logHeight: 0.4 },
];

describe("check_overlay: cTaskCost bars + calls line", () => {
  const html = renderToStaticMarkup(createElement(TaskCostChart, { points, empty: false }));
  const doc = new DOMParser().parseFromString(html, "text/html");

  it("both series present", () => {
    expect(doc.querySelectorAll(".uc-cost-bar").length).toBe(2);
    expect(doc.querySelector('.uc-cost-call-line[data-series="calls"]')).not.toBeNull();
  });
  it("bar alpha is faded but readable (0.25 < a < 0.6)", () => {
    const a = parseFloat(/opacity:\s*([\d.]+)/.exec(rule(".uc-cost-bar"))?.[1] ?? "NaN");
    expect(a).toBeGreaterThan(0.25);
    expect(a).toBeLessThan(0.6);
  });
  it("line draws ON TOP of bars (later in SVG paint order)", () => {
    const all = [...doc.querySelectorAll(".uc-cost-bar, .uc-cost-call-line")];
    const lastBar = all.map((e) => e.classList.contains("uc-cost-bar")).lastIndexOf(true);
    const line = all.findIndex((e) => e.classList.contains("uc-cost-call-line"));
    expect(line).toBeGreaterThan(lastBar);
  });
  it("line is thick enough to read (>= 2.5)", () => {
    const w = parseFloat(/stroke-width:\s*([\d.]+)/.exec(rule(".uc-cost-call-line"))?.[1] ?? "0");
    expect(w).toBeGreaterThanOrEqual(2.5);
  });
  it("line points visible (r >= 3)", () => {
    const rs = [...doc.querySelectorAll(".uc-cost-call-point")].map((c) => Number(c.getAttribute("r")));
    expect(rs.length).toBe(2);
    for (const r of rs) expect(r).toBeGreaterThanOrEqual(3);
  });
});
