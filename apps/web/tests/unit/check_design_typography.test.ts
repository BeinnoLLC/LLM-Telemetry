// Port of tests/check_design_typography.js (T-26 Run B, LLMTELEMET-297).
// Ratchet guard: type-literal ownership (DESIGN.md hard rule). tokens.css owns
// --font-* and --fs-*; a raw font-size or literal font stack anywhere else is
// a violation. Legacy scanned web/js, web/css (minus tokens.css) and
// dashboard.html against tests/fixtures/design-token-typography-baseline.json.
// The port scans apps/web app/components/lib TS(X) + apps/web CSS (minus the
// tokens.css stub) against its own baseline,
// apps/web/tests/unit/fixtures/design-token-typography-baseline.json, keyed
// path:line:matched exactly like the legacy file. Same semantics: fail only on
// a NEW literal. Regenerate the baseline (shrink only) with
//   WRITE_TYPO_BASELINE=1 npx vitest run tests/unit/check_design_typography
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { WEB, read, rel, webCodeFiles, webCssFiles } from "./legacy-scan/helpers";

const BASELINE = join(WEB, "tests/unit/fixtures/design-token-typography-baseline.json");

const FONT_SIZE_CSS = /font-size\s*:\s*([^;}"'`\n]+)/g;
const FONT_SIZE_JS = /fontSize\s*:\s*(\d+(?:\.\d+)?|["'`][^"'`]*["'`])/g;
const FONT_SIZE_STYLE = /\.style\.fontSize\s*=\s*(\d+(?:\.\d+)?|["'`][^"'`]*["'`])/g;
const FONT_FAMILY_CSS = /font-family\s*:\s*([^;}]+)/g;
const FONT_FAMILY_JS = /fontFamily\s*:\s*["'`]([^"'`]+)["'`]/g;
const FONT_FAMILY_STYLE = /\.style\.fontFamily\s*=\s*["'`]([^"'`]+)["'`]/g;
const ALLOWED_FAMILY = /^\s*(?:var|inherit|initial|unset|revert)\b/;
const DYNAMIC = /\$\{/;
const unquote = (v: string): string => String(v).replace(/^["'`]|["'`]$/g, "");
const tokenValue = (v: string): boolean =>
  /^\s*(?:var|inherit|initial|unset|revert)\b/.test(v) || /\bvar\(/.test(v);
const rawSize = (v: string): boolean => {
  const value = unquote(v);
  return !DYNAMIC.test(value) && !tokenValue(value);
};
const literalFamily = (v: string): boolean => !DYNAMIC.test(v) && !ALLOWED_FAMILY.test(v);
const stripComments = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/[^\n]*/g, (m) => " ".repeat(m.length));

function collect(line: string): string[] {
  const bits: string[] = [];
  for (const m of line.matchAll(FONT_SIZE_CSS)) if (rawSize(m[1])) bits.push(m[0].trim());
  for (const re of [FONT_SIZE_JS, FONT_SIZE_STYLE]) {
    for (const m of line.matchAll(re)) if (rawSize(m[1])) bits.push(m[0].trim());
  }
  for (const m of line.matchAll(FONT_FAMILY_CSS)) if (literalFamily(m[1])) bits.push(m[0].trim());
  for (const re of [FONT_FAMILY_JS, FONT_FAMILY_STYLE]) {
    for (const m of line.matchAll(re)) if (literalFamily(m[1])) bits.push(m[0].trim());
  }
  return bits;
}

type Entry = { path: string; line: number; matched: string };
const entries: Entry[] = [];
for (const f of [...webCodeFiles(), ...webCssFiles()]) {
  stripComments(read(f)).split("\n").forEach((line, i) => {
    const bits = collect(line);
    if (bits.length) entries.push({ path: "apps/web/" + rel(f), line: i + 1, matched: bits.join(", ") });
  });
}
entries.sort((a, b) =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line || (a.matched < b.matched ? -1 : 1));

if (process.env.WRITE_TYPO_BASELINE === "1") writeFileSync(BASELINE, JSON.stringify(entries, null, 2) + "\n");
const baseline: Entry[] = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : [];
const key = (e: Entry): string => `${e.path}\u0000${e.line}\u0000${e.matched}`;
const baseSet = new Set(baseline.map(key));

describe("check_design_typography (legacy port)", () => {
  const selfCases: [string, number][] = [
    [".a{font-size:12px}", 1],
    [".a{font-size:.9em}", 1],
    [".a{font-size:0}", 1],
    [".a{font-size:2vw}", 1],
    [".a{font-size:clamp(18px,2vw,26px)}", 1],
    [".a{font-size:calc(var(--px) * .5)}", 0],
    [".a{font-size:var(--fs-sm)}", 0],
    [".a{font-family:Inter, sans-serif}", 1],
    ['.a{font-family:"Inter", sans-serif}', 1],
    [".a{font-family:var(--font-sans)}", 0],
    [".a{font-family:inherit}", 0],
    ['el.style.fontSize = "13px"', 1],
    ["el.style.fontSize = `${p}px`", 0],
    ['el.style.fontFamily = "Inter, sans-serif"', 1],
    ['el.style.fontFamily = "var(--font-sans)"', 0],
    ["/* font-size:12px */", 0],
  ];
  for (const [css, expected] of selfCases) {
    it(`self-test: ${css} counts ${expected}`, () => expect(collect(stripComments(css)).length).toBe(expected));
  }
  it("baseline fixture exists", () => expect(existsSync(BASELINE)).toBe(true));
  it("no new type literals outside tokens.css", () => {
    expect(entries.filter((e) => !baseSet.has(key(e))).map((e) => `${e.path}:${e.line}: ${e.matched}`)).toEqual([]);
  });
});
