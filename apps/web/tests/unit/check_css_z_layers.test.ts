// Port of tests/check_css_z_layers.js (T-26 Run B, LLMTELEMET-297).
// LLMTELEMET-319: every stacking layer routes through --layer-* in tokens.css;
// raw numeric z-index / zIndex >= 10 forbidden, undefined --layer-* forbidden.
// Legacy scanned dashboard/hive/utilities.css + web/js/*.js; the port scans
// every apps/web CSS file + app/components/lib TS(X).
import { describe, expect, it } from "vitest";

import { read, rel, tokensCss, webCodeFiles, webCssFiles } from "./legacy-scan/helpers";

const EXPECTED: Record<string, number> = {
  "--layer-appbar": 30,
  "--layer-pop": 40,
  "--layer-pop-raised": 41,
  "--layer-boot": 50,
  "--layer-hive-tip": 50,
  "--layer-notice": 60,
  "--layer-nav-scrim": 63,
  "--layer-nav": 64,
  "--layer-scrim": 65,
  "--layer-drawer": 70,
  "--layer-modal-scrim": 75,
  "--layer-modal": 80,
  "--layer-drop-scrim": 85,
  "--layer-modal-drop": 90,
  "--layer-tip": 90,
  "--layer-alert": 100,
  "--layer-skip": 200,
  "--layer-ball-hover": 900,
  "--layer-ghost": 950,
  "--layer-overflow": 1000,
};

const stripComments = (text: string): string =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p1: string) => p1);

function scan(file: string, text: string): string[] {
  const src = stripComments(text);
  const bad: string[] = [];
  const at = (idx: number): number => src.slice(0, idx).split("\n").length;
  for (const m of src.matchAll(/z-?[iI]ndex\s*[:=]\s*['"]?(-?\d+(?:\.\d+)?)['"]?/g)) {
    if (Number(m[1]) >= 10) bad.push(`${file}:${at(m.index ?? 0)} raw z-index ${m[1]}`);
  }
  for (const m of src.matchAll(/var\((--layer-[\w-]+)\)/g)) {
    if (!(m[1] in EXPECTED)) bad.push(`${file}:${at(m.index ?? 0)} undefined token var(${m[1]})`);
  }
  return bad;
}

describe("check_css_z_layers (legacy port)", () => {
  for (const f of webCssFiles()) {
    it(`${rel(f)}: no raw z-index >= 10, no undefined --layer-*`, () => {
      expect(scan(rel(f), read(f))).toEqual([]);
    });
  }
  it("apps/web TS/TSX: no raw zIndex >= 10, no undefined --layer-*", () => {
    expect(webCodeFiles().flatMap((f) => scan(rel(f), read(f)))).toEqual([]);
  });
  // skip-reason: blocked-for-cutover, Next.js sets layers in CSS not via inline JS styles (legacy tests/check_css_z_layers.js)
  it.skip("tests/check_css_z_layers.js '--layer-* tokens are used in js': blocked-for-cutover, Next.js sets layers in CSS not via inline JS styles", () => {});
  it("--layer-* tokens are used in apps/web CSS", () => {
    const hits = webCssFiles().reduce(
      (a, f) => a + (read(f).match(/var\(--layer-[\w-]+\)/g) || []).length,
      0,
    );
    expect(hits).toBeGreaterThan(0);
  });
  const defined: Record<string, string> = {};
  for (const m of tokensCss().matchAll(/(--layer-[\w-]+)\s*:\s*([^;]+);/g)) defined[m[1]] = m[2].trim();
  for (const [name, want] of Object.entries(EXPECTED)) {
    it(`tokens.css ${name}:${want}`, () => expect(defined[name]).toBe(String(want)));
  }
  it("tokens.css declares no extra --layer-*", () => {
    expect(Object.keys(defined).filter((n) => !(n in EXPECTED))).toEqual([]);
  });
  it("negative controls: scanner catches raw values and accepts the scale", () => {
    expect(scan("x.css", "a{z-index:500}").length).toBe(1);
    expect(scan("x.css", "a{z-index:9;z-index:calc(2 + var(--zr,0))}").length).toBe(0);
    expect(scan("x.css", "a{z-index:var(--layer-modal)}").length).toBe(0);
    expect(scan("x.css", "a{z-index:var(--layer-nope)}").length).toBe(1);
    expect(scan("x.js", "el.style.cssText='z-index:100'").length).toBe(1);
    expect(scan("x.js", "el.style.zIndex = 950").length).toBe(1);
    expect(scan("x.js", "el.style.cssText='z-index:var(--layer-alert)'").length).toBe(0);
  });
});
