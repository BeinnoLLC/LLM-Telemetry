// Port of tests/check_breakpoint_scale.js (T-26 Run B, LLMTELEMET-297).
// Every @media / matchMedia (max|min)-width and innerWidth comparison must sit
// on the breakpoint scale {360,480,640,900,1024,1280,1600} (max may be n-1,
// min may be n+1, innerWidth either side). Legacy walked web/**/*.{css,js}
// minus hive.*; the port walks apps/web CSS + app/components/lib TS(X).
import { describe, expect, it } from "vitest";

import { read, rel, webCodeFiles, webCssFiles } from "./legacy-scan/helpers";

const SCALE = new Set([360, 480, 640, 900, 1024, 1280, 1600]);
const okW = (kind: string, n: number): boolean =>
  kind === "max" ? SCALE.has(n) || SCALE.has(n + 1) : SCALE.has(n) || SCALE.has(n - 1);

function scan(file: string, text: string): string[] {
  const src = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const bad: string[] = [];
  for (const m of src.matchAll(/@media[^{]*/g)) {
    for (const mm of m[0].matchAll(/(max|min)-width:\s*(\d+)px/g)) {
      if (!okW(mm[1], +mm[2])) bad.push(`${file}: ${m[0].trim()}`);
    }
  }
  for (const im of src.matchAll(/innerWidth\s*(<=|>=|<|>)\s*(\d+)/g)) {
    const n = +im[2];
    if (!(SCALE.has(n) || SCALE.has(n - 1) || SCALE.has(n + 1))) {
      bad.push(`${file}: innerWidth ${im[1]} ${n}`);
    }
  }
  for (const mmm of src.matchAll(/matchMedia\(\s*['"][^'"]*['"]\s*\)/g)) {
    for (const w of mmm[0].matchAll(/(max|min)-width:\s*(\d+)px/g)) {
      if (!okW(w[1], +w[2])) bad.push(`${file}: ${mmm[0]}`);
    }
  }
  return bad;
}

describe("check_breakpoint_scale (legacy port)", () => {
  it("scanner self-check: off-scale widths are caught", () => {
    expect(scan("x.css", "@media (max-width:899px){}").length).toBe(0);
    expect(scan("x.css", "@media (max-width:800px){}").length).toBe(1);
    expect(scan("x.js", "if (innerWidth < 700) {}").length).toBe(1);
  });
  // Real apps/web violations found by the T-26 Run B port (reported, not
  // fixed in this run). Exact pin: a new off-scale width fails, and fixing one
  // of these fails until it is removed here, so the list can only shrink.
  const KNOWN_VIOLATIONS = [
    "styles/logs-view.css: @media (max-width: 720px)",
    "styles/project-charts.css: @media (max-width: 720px)",
  ];
  it("every width breakpoint in apps/web is on the scale (minus pinned known violations)", () => {
    const files = [...webCssFiles({ includeTokens: true }), ...webCodeFiles()];
    expect(files.flatMap((f) => scan(rel(f), read(f)))).toEqual(KNOWN_VIOLATIONS);
  });
});
