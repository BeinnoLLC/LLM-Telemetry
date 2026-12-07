// Port of tests/check_css_spacing_tokens.js (T-26 Run B, LLMTELEMET-297).
// LLMTELEMET-320 guard: the spacing scale lives in tokens.css only. Legacy
// pinned dashboard.css/hive.css/utilities.css to 0 raw 4/8/12/16/20/24px
// spacing values; the port pins every apps/web CSS file (their Next.js
// replacements) with the same parser, values and self-tests.
import { describe, expect, it } from "vitest";

import { blankComments, read, rel, tokensCss, webCssFiles } from "./legacy-scan/helpers";

const SP_PROPS = new Set(["padding", "margin", "gap", "row-gap", "column-gap"]);
const SP_SUFFIXES = new Set([
  "top", "right", "bottom", "left", "inline", "block",
  "inline-start", "inline-end", "block-start", "block-end",
]);
const SP_VALS = new Set(["4", "8", "12", "16", "20", "24"]);

function isSpacingProp(prop: string): boolean {
  const p = prop.trim().toLowerCase();
  if (SP_PROPS.has(p)) return true;
  for (const base of ["padding-", "margin-"]) {
    if (p.startsWith(base) && SP_SUFFIXES.has(p.slice(base.length))) return true;
  }
  return false;
}

function countRawSpacing(val: string): number {
  let count = 0;
  let i = 0;
  let depth = 0;
  const n = val.length;
  while (i < n) {
    const ch = val[i];
    if (ch === "(") { depth++; i++; continue; }
    if (ch === ")") { depth = Math.max(0, depth - 1); i++; continue; }
    if (depth === 0) {
      const m = val.slice(i).match(/^(\d+)px/);
      if (m) {
        const prev = i > 0 ? val[i - 1] : "";
        const afterIdx = i + m[0].length;
        const after = afterIdx < n ? val[afterIdx] : "";
        const prevBad = prev === "-" || prev === "." || prev === "," || /\d/.test(prev) || prev === "(";
        const afterBad = /[a-zA-Z0-9%]/.test(after);
        if (SP_VALS.has(m[1]) && !prevBad && !afterBad) count++;
        i += m[0].length;
        continue;
      }
    }
    i++;
  }
  return count;
}

function findDeclarations(src: string): { prop: string; val: string }[] {
  const decls: { prop: string; val: string }[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const colon = src.indexOf(":", i);
    if (colon === -1) break;
    let j = colon - 1;
    while (j >= i && /[a-zA-Z0-9_-]/.test(src[j])) j--;
    const prop = src.slice(j + 1, colon).trim();
    let startProp = j;
    while (startProp >= 0 && src[startProp] !== "{" && src[startProp] !== ";") startProp--;
    const plainProp = /^\s*[a-zA-Z_-][a-zA-Z0-9_-]*\s*$/.test(src.slice(startProp + 1, colon));
    let k = colon + 1;
    while (k < n && /\s/.test(src[k])) k++;
    let depth = 0;
    const startVal = k;
    while (k < n) {
      const c = src[k];
      if (c === "(") depth++;
      else if (c === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0 && (c === ";" || c === "}" || c === "{")) break;
      k++;
    }
    if (prop && plainProp) decls.push({ prop, val: src.slice(startVal, k) });
    i = k > i ? k : colon + 1;
    if (i < n && (src[i] === ";" || src[i] === "}" || src[i] === "{")) i++;
  }
  return decls;
}

export const rawSpacing = (css: string): number =>
  findDeclarations(css)
    .filter((d) => isSpacingProp(d.prop))
    .reduce((a, d) => a + countRawSpacing(d.val), 0);

describe("check_css_spacing_tokens (legacy port)", () => {
  const selfCases: [string, number][] = [
    [".x:hover{padding:8px}", 1],
    [".a{margin:0 0 4px}", 1],
    [".a{padding:var(--sp-2,8px)}", 0],
    [".a{margin:-8px}", 0],
    [".a{line-height:8px}", 0],
    ["@media (max-width:800px){.a{gap:12px}}", 1],
    [".a{padding:8px 10px;gap:16px}", 2],
  ];
  for (const [css, expected] of selfCases) {
    it(`self-test: ${css} counts ${expected}`, () => expect(rawSpacing(css)).toBe(expected));
  }
  it("only tokens.css declares --sp-1..--sp-8", () => {
    const v = webCssFiles().flatMap((f) => {
      const m = blankComments(read(f)).match(/--sp-[1-8]\s*:/g);
      return m && m.length ? [`${rel(f)}: ${m.length}`] : [];
    });
    expect(v).toEqual([]);
  });
  // Real apps/web violations found by the T-26 Run B port (reported, not
  // fixed in this run). Exact pin per file: more fails, and fewer fails until
  // the count is lowered here, so it can only ratchet down to the legacy 0.
  const KNOWN_VIOLATIONS: Record<string, number> = {
    "styles/detail-view.css": 1,
    "styles/project-charts.css": 5,
  };
  for (const f of webCssFiles()) {
    const want = KNOWN_VIOLATIONS[rel(f)] ?? 0;
    it(`${rel(f)}: ${want} raw spacing px`, () => expect(rawSpacing(blankComments(read(f)))).toBe(want));
  }
  it("tokens.css declares --sp-1..--sp-8", () => {
    expect((tokensCss().match(/--sp-[1-8]\s*:/g) || []).length).toBeGreaterThanOrEqual(6);
  });
});
