// Port of tests/check_css_radius_tokens.js (T-26 Run B, LLMTELEMET-297).
// LLMTELEMET-321 guard: border-radius raw values live in tokens.css only.
// Legacy scanned dashboard.css/hive.css/utilities.css; the port scans every
// apps/web CSS file with the same allow-list, plus the tokens.css values.
import { describe, expect, it } from "vitest";

import { blankComments, read, rel, tokensCss, webCssFiles } from "./legacy-scan/helpers";

const ALLOWED_RAW = new Set(["0", "0 0 30px 30px", "50%", "999px"]);

function isAllowed(val: string): boolean {
  const v = val.trim();
  if (v === "") return true;
  if (ALLOWED_RAW.has(v)) return true;
  if (v.includes("calc(") || v.includes("var(")) return true;
  if (/\d/.test(v)) return false;
  return true;
}

// Real apps/web violations found by the T-26 Run B port (reported, not fixed
// in this run). Exact pin per file: may only shrink to the legacy [].
const KNOWN_VIOLATIONS: Record<string, string[]> = {
  "styles/detail-view.css": ["2px"],
  "styles/usage-cost-charts.css": ["2px", "2px"],
};

describe("check_css_radius_tokens (legacy port)", () => {
  for (const f of webCssFiles()) {
    const want = KNOWN_VIOLATIONS[rel(f)] ?? [];
    it(`${rel(f)}: no raw border-radius${want.length ? " (minus pinned known violations)" : ""}`, () => {
      const bad = [...blankComments(read(f)).matchAll(/border-radius\s*:\s*([^;}]*)/g)]
        .map((m) => m[1].trim())
        .filter((v) => !isAllowed(v));
      expect(bad).toEqual(want);
    });
  }
  const expected: Record<string, string> = {
    "--r-sm": "4px",
    "--r-md": "8px",
    "--r-lg": "12px",
    "--r-pill": "999px",
    "--r-full": "50%",
  };
  for (const [k, v] of Object.entries(expected)) {
    it(`tokens.css defines ${k}: ${v}`, () => {
      expect(new RegExp(k + "\\s*:\\s*" + v.replace(/%/, "\\%")).test(tokensCss())).toBe(true);
    });
  }
});
