// Legacy port: tests/check_icon_button_aria.js (T-26 Run H, LLMTELEMET-297).
// Rule kept verbatim: every button-like control (<button>, role="button",
// <input type=button|submit|reset>) has visible text or aria-label /
// aria-labelledby. `title` alone and `data-aria-label` do NOT count;
// aria-label="" is not a name. Visible text is judged on VALUES: after dropping
// <svg>, aria-hidden subtrees and tags, raw text counts when it has a letter or
// digit; a {expression} counts as glyph-only ONLY when everything it can emit is
// a non-alphanumeric string literal ({"▸"}, {open ? "▾" : "▸"}), escapes decoded.
// Re-target: the legacy scanner read template strings in src/llm_telemetry/web;
// the Next app writes controls as JSX, so the same rule runs over apps/web
// components/app .tsx with JSX braces in place of ${}. createElement('button')
// / JS role assignments do not exist in React sources (asserted below).
// Legacy assertions: 4 real-scan + per-fixture negatives/positives. Ported: real
// scan, non-empty-scan guard, and representative bad/good fixtures.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
function walk(d: string, out: string[] = []): string[] {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}
const decode = (s: string) =>
  s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_, a, b, c) =>
    String.fromCodePoint(parseInt(a ?? b ?? c, 16)));
const ALNUM = /[\p{L}\p{N}]/u;
function literal(s: string): string | null {
  const m = s.trim().match(/^(['"`])((?:\\.|(?!\1).)*)\1$/s);
  if (!m || (m[1] === "`" && m[2].includes("${"))) return null;
  return decode(m[2]);
}
/** An expression is glyph-only when every branch is a non-alnum literal. */
function exprGlyphOnly(e: string): boolean {
  const lit = literal(e);
  if (lit !== null) return !ALNUM.test(lit);
  const t = e.match(/^[^?]+\?([^:]+):(.+)$/s);
  return !!t && exprGlyphOnly(t[1]) && exprGlyphOnly(t[2]);
}
function visibleText(body: string): boolean {
  let b = body.replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<(\w+)[^>]*aria-hidden(=\{?["']?true["']?\}?)?[^>]*>[\s\S]*?<\/\1>/g, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
  const exprs: string[] = [];
  b = b.replace(/\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (_, e) => (exprs.push(e), " "));
  b = b.replace(/<[^>]*>/g, " ").replace(/&[#\w]+;/g, " ");
  if (ALNUM.test(b)) return true;
  return exprs.some((e) => !exprGlyphOnly(e));
}
const NAME = /(?:^|\s)aria-label(?:ledby)?=(?:"([^"]*)"|'([^']*)'|\{([\s\S]*?)\})/;
function hasName(attrs: string): boolean {
  const m = attrs.match(NAME);
  if (!m) return false;
  if (m[3] !== undefined) return literal(m[3]) !== "" ;
  return (m[1] ?? m[2] ?? "").trim() !== "";
}
type Finding = { kind: string; at: string };
export function scanSource(src: string, label = "src"): { findings: Finding[]; buttons: number } {
  const findings: Finding[] = [];
  let buttons = 0;
  const line = (i: number) => `${label}:${src.slice(0, i).split("\n").length}`;
  for (const m of src.matchAll(/<button\b((?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*)>([\s\S]*?)<\/button>/g)) {
    buttons++;
    if (!hasName(m[1]) && !visibleText(m[2])) findings.push({ kind: "button", at: line(m.index!) });
  }
  for (const m of src.matchAll(/<(\w+)\b((?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*?)role="button"((?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*)>([\s\S]*?)<\/\1>/g)) {
    buttons++;
    if (!hasName(m[2] + m[3]) && !visibleText(m[4])) findings.push({ kind: "role", at: line(m.index!) });
  }
  for (const m of src.matchAll(/<input\b((?:[^>{]|\{[^{}]*\})*)\/?>/g)) {
    if (!/type="(button|submit|reset)"/.test(m[1])) continue;
    buttons++;
    if (!hasName(m[1]) && !/\svalue=("[^"]*[\p{L}\p{N}][^"]*"|\{)/u.test(m[1]))
      findings.push({ kind: "input", at: line(m.index!) });
  }
  return { findings, buttons };
}

describe("check_icon_button_aria.js — real scan of apps/web", () => {
  const files = [...walk(join(web, "components")), ...walk(join(web, "app"))];
  const all = files.map((f) => scanSource(readFileSync(f, "utf8"), f.slice(web.length + 1)));
  it("scanned web tsx for button controls", () => {
    expect(files.length).toBeGreaterThan(0);
    expect(all.reduce((n, r) => n + r.buttons, 0)).toBeGreaterThan(0);
  });
  it("every button-like control has visible text or aria-label/aria-labelledby", () => {
    expect(all.flatMap((r) => r.findings)).toEqual([]);
  });
  it("no createElement('button') / JS role=button sites exist in React sources", () => {
    const js = files.filter((f) => /createElement\(\s*['"]button['"]|setAttribute\(\s*['"]role['"]\s*,\s*['"]button/.test(readFileSync(f, "utf8")));
    expect(js).toEqual([]);
  });
});

const BAD: [string, string][] = [
  ["glyph-only chevron", `<button type="button"><span>▸</span></button>`],
  ["title alone is not a name", `<button title="Close">×</button>`],
  ["data-aria-label is not ARIA", `<button data-aria-label="Close">×</button>`],
  ["empty aria-label", `<button aria-label="">×</button>`],
  ["glyph ternary", `<button>{open ? "\\u25BE" : "\\u25B8"}</button>`],
  ["svg only", `<button><svg viewBox="0 0 1 1"><path d="M0"/></svg></button>`],
  ["aria-hidden text only", `<button><span aria-hidden="true">Close</span></button>`],
  ["role=button glyph", `<div role="button" tabIndex={0}>✕</div>`],
  ["input without value", `<input type="submit" />`],
];
const GOOD: [string, string][] = [
  ["text", `<button>Close</button>`],
  ["aria-label", `<button aria-label="Close">×</button>`],
  ["aria-labelledby", `<button aria-labelledby="h1">×</button>`],
  ["expression label", `<button>{label}</button>`],
  ["glyph + text", `<button><span aria-hidden="true">▸</span> Expand</button>`],
  ["aria-label expression", `<button aria-label={\`Open \${n}\`}>×</button>`],
  ["input value", `<input type="button" value="Go" />`],
];
describe("check_icon_button_aria.js — fixtures", () => {
  for (const [n, s] of BAD) it(`negative fixture flagged: ${n}`, () => expect(scanSource(s).findings.length).toBeGreaterThan(0));
  for (const [n, s] of GOOD) it(`positive fixture passes: ${n}`, () => expect(scanSource(s).findings).toEqual([]));
});
