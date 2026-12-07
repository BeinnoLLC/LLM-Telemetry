// Legacy port: tests/check_visual_polish.js (T-26 Run H, LLMTELEMET-297).
// #22: hover states, card radii, shared empty-state pattern. Static scan
// re-targeted to the Next styles/components. Legacy assertions: 6.
// Ported: 4. Skipped: 2 (.dtab / .olcard have no Next counterpart).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p: string) => readFileSync(join(web, p), "utf8");

describe("check_visual_polish.js", () => {
  // skip-reason: no .dtab (drawer tabs) in Next; the matching .chip:hover rule is asserted below; tests/check_visual_polish.js
  it.skip(".dtab:hover matches .chip:hover", () => {});
  // skip-reason: no .olcard (Live outlook cards) in Next; panel radius covered by check_grafana_theme .card; tests/check_visual_polish.js
  it.skip(".olcard border + --radius-ctl radius (LST-278)", () => {});
  it(".chip:hover{color:var(--fg);border-color:var(--accent)} (the hover the legacy .dtab matched)", () =>
    expect(/\.chip:hover\{color:var\(--fg\);border-color:var\(--accent\)\}/.test(read("styles/detail-view.css"))).toBe(true));
  it("shared empty-state pattern: .empty is a centred flex column", () =>
    expect(/\.empty\{display:flex;flex-direction:column;align-items:center;justify-content:center/.test(read("styles/health-view.css"))).toBe(true));
  it("Live 'nothing running' uses the ○ empty state", () =>
    expect(/<span aria-hidden="true">○<\/span> Nothing running right now\./.test(read("components/home-board/LiveTable.tsx"))).toBe(true));
  it("the failures panel empty state uses the shared .empty pattern with ✓", () =>
    expect(/!groups\.length \? \(\s*<div className="empty">\s*<div className="e-ico" aria-hidden="true">✓<\/div>/.test(read("components/health/HealthClient.tsx"))).toBe(true));
});
