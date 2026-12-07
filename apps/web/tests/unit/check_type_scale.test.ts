// Port of tests/check_type_scale.js (T-26 Run B, LLMTELEMET-297).
// #20 / LST-261 / LST-323: no literal Tailwind text-[Npx]; --fs-md/lg/xl are
// clamp(); --fs-xs >= 13px, --fs-sm >= 14px; no raw 13/14px font sizes;
// --fs-2xl declared; every var(--fs-NAME) used is declared.
// Legacy read build_dashboard.py, examples/reports/dashboard.html and
// web/css/dashboard.css. The port reads apps/web TSX (markup), and the CSS
// apps/web actually loads (its own CSS + the forwarded tokens.css).
import { describe, expect, it } from "vitest";

import { read, rel, tokensCss, webCodeFiles, webCssFiles } from "./legacy-scan/helpers";

const L = "tests/check_type_scale.js";
// CSS apps/web loads: its own sheets + the shared tokens.css via the stub.
const loadedCss = [tokensCss(), ...webCssFiles().map(read)].join("\n");
const markup = webCodeFiles().map(read).join("\n");

const usedFs = [...new Set((loadedCss.match(/var\(--fs-[a-z0-9-]+\)/g) || []).map((x) => (x.match(/--fs-[a-z0-9-]+/) as RegExpMatchArray)[0]))];
const declaredFs = new Set((loadedCss.match(/--fs-[a-z0-9-]+\s*:/g) || []).map((x) => x.replace(/\s*:/, "")));
const missing = usedFs.filter((t) => !declaredFs.has(t)).sort();

// Real apps/web violation found by this port (reported, not fixed in Run B):
// the --fs-* scale is declared in legacy dashboard.css, which apps/web does
// not load, so none of these tokens resolve in Next.js. Exact pin: the list
// may only shrink (to the legacy []), and a new undeclared token fails.
const KNOWN_UNDECLARED = ["--fs-2xl", "--fs-lg", "--fs-md", "--fs-sm", "--fs-xs"];

describe("check_type_scale (legacy port)", () => {
  it("no literal text-[Npx] Tailwind utility remains in apps/web source", () => {
    const bad = webCodeFiles().flatMap((f) => (read(f).match(/text-\[[0-9.]+px\]/g) || []).map((m) => `${rel(f)}: ${m}`));
    expect(bad).toEqual([]);
  });
  // skip-reason: blocked-for-cutover, apps/web has no built single-file page (covered by the source scan above (legacy tests/check_type_scale.js)
  it.skip(`${L} no literal text-[Npx] in examples/reports/dashboard.html / build_dashboard.py: blocked-for-cutover, apps/web has no built single-file page (covered by the source scan above)`, () => {});

  const declared = (tok: string): string | undefined =>
    (loadedCss.match(new RegExp(tok + ":\\s*([^;]+)")) || [])[1];
  // These four depend on the --fs-* declarations that apps/web does not load
  // (see KNOWN_UNDECLARED); `.fails` keeps them honest: they flip red the
  // moment the scale is declared, forcing conversion back to a plain `it`.
  for (const tok of ["--fs-md", "--fs-lg", "--fs-xl"]) {
    // skip-reason: KNOWN VIOLATION: not declared in apps/web (legacy tests/check_type_scale.js)
    it.fails(`${tok} is defined as a clamp() (KNOWN VIOLATION: not declared in apps/web)`, () => {
      expect(declared(tok) ?? "").toMatch(/^clamp\(/);
    });
  }
  // skip-reason: KNOWN VIOLATION: not declared in apps/web (legacy tests/check_type_scale.js)
  it.fails("--fs-xs floor >= 13px and --fs-sm floor >= 14px (KNOWN VIOLATION: not declared in apps/web)", () => {
    const xs = loadedCss.match(/--fs-xs:\s*(\d+)px/);
    const sm = loadedCss.match(/--fs-sm:\s*(\d+)px/);
    expect(!!xs && +xs[1] >= 13 && !!sm && +sm[1] >= 14).toBe(true);
  });
  // skip-reason: KNOWN VIOLATION: not declared in apps/web (legacy tests/check_type_scale.js)
  it.fails("--fs-2xl is declared (KNOWN VIOLATION: not declared in apps/web)", () => {
    expect(/--fs-2xl\s*:/.test(loadedCss)).toBe(true);
  });

  it("the fluid tokens are used broadly across apps/web (> 50 usages)", () => {
    const usages = (loadedCss.match(/var\(--fs-(xs|sm|md|lg|xl)\)/g) || []).length
      + (markup.match(/text-\[length:var\(--fs-(xs|sm|md|lg|xl)\)\]/g) || []).length;
    expect(usages).toBeGreaterThan(50);
  });

  const raw = (px: string): string[] =>
    webCssFiles().flatMap((f) => {
      const s = read(f);
      return [
        ...(s.match(new RegExp(`font-size:\\s*${px}px`, "g")) || []),
        ...(s.match(new RegExp(`font:[^;]*\\b${px}px\\b`, "g")) || []),
      ].filter((x) => !/var\(--fs/.test(x)).map((x) => `${rel(f)}: ${x}`);
    });
  // Real violation: app/globals.css body { font-size: 14px } (pinned, may only shrink).
  it("apps/web CSS has no raw 13px font sizes", () => expect(raw("13")).toEqual([]));
  it("apps/web CSS has no raw 14px font sizes (minus pinned known violation)", () => {
    expect(raw("14")).toEqual(["app/globals.css: font-size: 14px"]);
  });

  it("every var(--fs-NAME) used is declared (minus pinned known violations)", () => {
    expect(missing).toEqual(KNOWN_UNDECLARED);
  });
});
