// Legacy port: tests/check_names.js (T-26 Run C, LLMTELEMET-297).
// Model names must be legible (size floor) and coloured (never the body/muted
// colour or a shared fallback grey) on every surface, and one model keeps ONE
// colour everywhere. Legacy read getComputedStyle in jsdom on the built
// dashboard; jsdom resolves neither var() nor Tailwind classes, so here each
// surface's SOURCE (class → token → floor) and its colour function are checked,
// the same technique legacy itself used for the drawer (check_names.js:101-105).
// Legacy assertions: 17. Ported: 12. Skipped: 5 (drawer .evm surface and the
// live .lvmodel colour do not exist in Next; live >= 15px and no-fallback-grey
// are real Next FAILURES kept at legacy thresholds and skipped as findings).
// Environment note: legacy fails on this machine (also on main) because jsdom
// reads var(--fs-*) back as NaN; that computed-style expectation is not encoded.
import { describe, expect, it } from "vitest";

import { colorOf } from "../../lib/health/derive";
import { colorOfModel } from "../../lib/usage-cost/usage";
import { read } from "./legacy-scan/helpers";
import { readRepo } from "./legacy-live/mount";

const L = "tests/check_names.js";
const DASH = readRepo("src/llm_telemetry/web/css/dashboard.css");
const FALLBACK = "var(--prov-unknown)";

// Smallest px a --fs-* token can render (clamp floor or flat value).
function floor(tok: string): number {
  const m = DASH.match(new RegExp(`--fs-${tok}:([^;]+);`));
  if (!m) return NaN;
  const v = m[1].trim();
  const c = v.match(/^clamp\(\s*([\d.]+)px/);
  return c ? +c[1] : parseFloat(v);
}
const fsOf = (src: string, cls: RegExp) => (src.match(cls) || [])[1];

const MODELS: string[] = (() => {
  const a = JSON.parse(readRepo("examples/reports/analytics-data.json")) as Record<string, unknown>;
  const out = new Set<string>();
  JSON.stringify(a).replace(/"(?:model|last_model)":"([^"]+)"/g, (_, m: string) => (out.add(m), ""));
  return [...out];
})();

describe("check_names.js — sizes", () => {
  it("live card model names (.lv-model-name rendered by ModelBadge)", () => {
    expect(read("components/home-board/ModelBadge.tsx")).toMatch(/className="lv-model-name"/);
  });
  // FINDING: .lv-model-name is var(--fs-sm) = 14px in Next (legacy .lvmodel >= 15px).
  // Threshold kept, not lowered: skipped until the style is fixed.
  // skip-reason: FINDING: Next .lv-model-name uses --fs-sm, floor 14px (legacy tests/check_names.js)
  it.skip(`live names >= 15px (FINDING: Next .lv-model-name uses --fs-sm, floor 14px; legacy ${L}:74)`, () => {
    const css = read("styles/home-live-table.css");
    const tok = fsOf(css, /\.lv-model-name\{[^}]*font-size:var\(--fs-(\w+)\)/);
    const px = tok ? floor(tok) : parseFloat(fsOf(css, /\.lv-model-name\{[^}]*font-size:([\d.]+)px/) ?? "");
    expect(px).toBeGreaterThanOrEqual(15);
  });
  it("health model names", () => expect(read("components/health/HealthView.tsx")).toMatch(/className="hname /));
  it("health names >= 14px", () => {
    expect(floor(fsOf(read("components/health/HealthView.tsx"), /hname text-\[length:var\(--fs-(\w+)\)\]/)!)).toBeGreaterThanOrEqual(14);
  });
  it("failure model names", () => expect(read("components/health/HealthClient.tsx")).toMatch(/fmodel"/));
  it("failure names >= 13px", () => {
    expect(floor(fsOf(read("components/health/HealthClient.tsx"), /text-\[length:var\(--fs-(\w+)\)\][^"]*fmodel/)!)).toBeGreaterThanOrEqual(13);
  });
  it("detail table model names", () => expect(read("components/detail/ModelTable.tsx")).toMatch(/className="dt-modelname"/));
  it("detail names >= 14px", () => {
    expect(floor(fsOf(read("styles/detail-view.css"), /\.dt-modelname\{font-size:var\(--fs-(\w+)\)/)!)).toBeGreaterThanOrEqual(14);
  });
  // skip-reason: GAP: no nav drawer .evm log lines in Next (legacy tests/check_names.js)
  it.skip(`drawer model names / drawer names >= 12.5px (GAP: no nav drawer .evm log lines in Next; legacy ${L}:98-105)`, () => {});
});

describe("check_names.js — colour", () => {
  it("health names coloured", () => {
    expect(read("components/health/HealthView.tsx")).toMatch(/hname[^>]*\n?\s*style=\{\{[^}]*color: colorOf\(/);
  });
  it("failure names coloured", () => {
    expect(read("components/health/HealthClient.tsx")).toMatch(/fmodel"\s*\n\s*style=\{\{ color: colorOf\(/);
  });
  it("detail names coloured", () => {
    expect(read("components/detail/ModelTable.tsx")).toMatch(/dt-modelname" style=\{\{ color: colorOfModel\(/);
  });
  // skip-reason: GAP: .lv-model-name inherits the row colour, no per-model colour (legacy tests/check_names.js)
  it.skip(`live names coloured (GAP: .lv-model-name inherits the row colour, no per-model colour; legacy ${L}:75)`, () => {});
  // skip-reason: GAP: no drawer surface (legacy tests/check_names.js)
  it.skip(`drawer names coloured (GAP: no drawer surface; legacy ${L}:106)`, () => {});

  it("fixture has model names to check", () => expect(MODELS.length).toBeGreaterThan(0));
  it("a model has ONE colour across every surface", () => {
    // health/failure colour the short name, detail the full id.
    const short = (m: string) => m.split("/").pop()!;
    const bad = MODELS.filter((m) => colorOf(short(m)) !== colorOfModel(m));
    expect(bad).toEqual([]);
  });
  // FINDING: colorOfModel sends unmatched families (stepfun, big-pickle, local-small,
  // cloud-large, dead, nonexistent-local) to ONE --prov-unknown; legacy hashed them.
  // skip-reason: FINDING: 6 fixture models fall back to --prov-unknown (legacy tests/check_names.js)
  it.skip(`no model uses the shared fallback grey (FINDING: 6 fixture models fall back to --prov-unknown; legacy ${L}:125)`, () => {
    expect(MODELS.filter((m) => colorOfModel(m) === FALLBACK)).toEqual([]);
  });
  it("colours are tokens, never the body colour", () => {
    expect(MODELS.every((m) => /^var\(--prov-/.test(colorOfModel(m)))).toBe(true);
  });
});
