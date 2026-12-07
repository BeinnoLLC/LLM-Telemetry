// Port of tests/check_css_elevation_tokens.js (T-26 Run B, LLMTELEMET-297).
// Raised (y >= 6 or blur >= 12) non-inset box-shadows must use --elev-*
// tokens (toast/fb-sheet exempt), and the popover/dialog selectors must use
// their elevation token. Legacy scanned dashboard/hive/utilities.css; the port
// scans every apps/web CSS file. Of the pinned selectors only .flowtip exists
// in apps/web (life-flow-graph.css); the rest are skip-with-reason.
import { describe, expect, it } from "vitest";

import { read, rel, webCssFiles } from "./legacy-scan/helpers";

function stripKeyframes(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const idx = src.indexOf("@keyframes", i);
    if (idx === -1) { out += src.slice(i); break; }
    out += src.slice(i, idx);
    const j = src.indexOf("{", idx);
    if (j === -1) { out += src.slice(idx); break; }
    let depth = 0;
    for (let k = j; k < src.length; k++) {
      if (src[k] === "{") depth++;
      else if (src[k] === "}") { depth--; if (depth === 0) { i = k + 1; break; } }
    }
  }
  return out;
}
function parseRules(src: string): { selector: string; decls: string }[] {
  const text = stripKeyframes(src).replace(/\/\*[\s\S]*?\*\//g, "");
  return [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), decls: m[2] }));
}
function splitTopCommas(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}
function parseElevation(part: string): { n: number; y: number; blur: number } {
  const toks = part.split(/\s+/).filter((t) => /^-?[\d.]+px$/.test(t) || t === "0");
  return {
    n: toks.length,
    y: toks.length >= 2 ? parseFloat(toks[1]) : 0,
    blur: toks.length >= 3 ? parseFloat(toks[2]) : 0,
  };
}

const L = "tests/check_css_elevation_tokens.js";

describe("check_css_elevation_tokens (legacy port)", () => {
  it("no raised raw box-shadow outside --elev-* in apps/web CSS", () => {
    const offenders: string[] = [];
    for (const f of webCssFiles()) {
      for (const r of parseRules(read(f))) {
        for (const m of r.decls.match(/box-shadow\s*:\s*[^;]+/g) || []) {
          for (const p of splitTopCommas(m.replace(/box-shadow\s*:\s*/, ""))) {
            const part = p.trim();
            if (part.includes("inset") || part.startsWith("var(")) continue;
            const pe = parseElevation(part);
            if (pe.n < 2) continue;
            if ((pe.y >= 6 || pe.blur >= 12) && !r.selector.includes(".toast") && !r.selector.includes(".fb-sheet")) {
              offenders.push(`${rel(f)} ${r.selector} ${part}`);
            }
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  const allRules = webCssFiles().flatMap((f) => parseRules(read(f)));
  const present: [string, string][] = [[".flowtip", "--elev-3"]];
  for (const [sel, tok] of present) {
    it(`${sel} uses ${tok}`, () => {
      const rule = allRules.find((r) => r.selector.split(",").map((s) => s.trim()).includes(sel));
      const bs = rule ? (rule.decls.match(/box-shadow\s*:\s*[^;]+/) || [])[0] : undefined;
      expect(bs ?? "no rule").toContain(`var(${tok})`);
    });
  }
  for (const [sel, tok] of [[".fb-pop", "--elev-2"], [".respop", "--elev-2"], [".combo-pop", "--elev-2"], [".fbdlg", "--elev-3"], ["#helppanel", "--elev-3"], [".qtip", "--elev-3"]]) {
    // skip-reason: blocked-for-cutover, selector not in apps/web CSS (legacy tests/check_css_elevation_tokens.js)
    it.skip(`${L} ${sel} uses ${tok}: blocked-for-cutover, selector not in apps/web CSS`, () => {});
  }

  it("found box-shadow declarations", () => {
    const total = webCssFiles().reduce((a, f) => a + (read(f).match(/box-shadow:/g) || []).length, 0);
    expect(total).toBeGreaterThan(0);
  });
  it("parser unitless zero: 0 5px 8px -2px -> y 5 blur 8", () => {
    expect(parseElevation("0 5px 8px -2px")).toMatchObject({ y: 5, blur: 8 });
  });
  it("parser unitless zero: 0 12px 32px var(--s35) -> y 12 blur 32", () => {
    expect(parseElevation("0 12px 32px var(--s35)")).toMatchObject({ y: 12, blur: 32 });
  });
});
