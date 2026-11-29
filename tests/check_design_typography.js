// Ratchet guard: type-literal ownership (DESIGN.md hard rule).
// tokens.css owns --font-* and --fs-*; every other file reads var(--token).
// A raw font-size value or literal font stack outside tokens.css is a
// violation. The scan covers web/js, web/css (except tokens.css) and
// dashboard.html inline styles. Runtime-computed values containing ${...}
// are not literals and are skipped.
//
// Existing literals are tracked in
// tests/fixtures/design-token-typography-baseline.json, so the run fails only
// when a NEW literal appears and the debt can shrink safely. Baseline keys use
// path:line:matched, so inserting a line above a known literal moves it and
// surfaces a new violation; this matches the colour-token guard.
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
const ROOT = path.join(REPO, 'src', 'llm_telemetry', 'web');
const BASELINE = path.join(__dirname, 'fixtures', 'design-token-typography-baseline.json');

const FONT_SIZE_CSS = /font-size\s*:\s*([^;}"'`\n]+)/g;
const FONT_SIZE_JS = /fontSize\s*:\s*(\d+(?:\.\d+)?|["'`][^"'`]*["'`])/g;
const FONT_SIZE_STYLE = /\.style\.fontSize\s*=\s*(\d+(?:\.\d+)?|["'`][^"'`]*["'`])/g;
const FONT_FAMILY_CSS = /font-family\s*:\s*([^;}]+)/g;
const FONT_FAMILY_JS = /fontFamily\s*:\s*["'`]([^"'`]+)["'`]/g;
const FONT_FAMILY_STYLE = /\.style\.fontFamily\s*=\s*["'`]([^"'`]+)["'`]/g;
const ALLOWED_FAMILY = /^\s*(?:var|inherit|initial|unset|revert)\b/;
const DYNAMIC = /\$\{/;
const unquote = (v) => String(v).replace(/^["'`]|["'`]$/g, '');
const tokenValue = (v) => /^\s*(?:var|inherit|initial|unset|revert)\b/.test(v) || /\bvar\(/.test(v);
const rawSize = (v) => {
  const value = unquote(v);
  return !DYNAMIC.test(value) && !tokenValue(value);
};
const literalFamily = (v) => !DYNAMIC.test(v) && !ALLOWED_FAMILY.test(v);

const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
                                  .replace(/\/\/[^\n]*/g, m => ' '.repeat(m.length));

const collect = (line) => {
  const bits = [];
  for (const m of line.matchAll(FONT_SIZE_CSS)) {
    if (rawSize(m[1])) bits.push(m[0].trim());
  }
  for (const regex of [FONT_SIZE_JS, FONT_SIZE_STYLE]) {
    for (const m of line.matchAll(regex)) {
      if (rawSize(m[1])) bits.push(m[0].trim());
    }
  }
  for (const m of line.matchAll(FONT_FAMILY_CSS)) {
    if (literalFamily(m[1])) bits.push(m[0].trim());
  }
  for (const regex of [FONT_FAMILY_JS, FONT_FAMILY_STYLE]) {
    for (const m of line.matchAll(regex)) {
      if (literalFamily(m[1])) bits.push(m[0].trim());
    }
  }
  return bits;
};

const entries = [];
const add = (rel, i, bits) => entries.push({ path: rel, line: i + 1, matched: bits.join(', ') });

const scan = (full) => {
  const rel = path.relative(REPO, full);
  stripComments(fs.readFileSync(full, 'utf8')).split('\n').forEach((line, i) => {
    const bits = collect(line);
    if (bits.length) add(rel, i, bits);
  });
};

for (const f of fs.readdirSync(path.join(ROOT, 'js')).sort()) {
  if (!f.endsWith('.js')) continue;
  scan(path.join(ROOT, 'js', f));
}

for (const f of fs.readdirSync(path.join(ROOT, 'css')).sort()) {
  if (!f.endsWith('.css') || f === 'tokens.css') continue;
  scan(path.join(ROOT, 'css', f));
}

if (fs.existsSync(path.join(ROOT, 'dashboard.html'))) scan(path.join(ROOT, 'dashboard.html'));

entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line || (a.matched < b.matched ? -1 : 1));

let baseline = [];
if (fs.existsSync(BASELINE)) baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
const key = (e) => `${e.path}\u0000${e.line}\u0000${e.matched}`;
const baseSet = new Set(baseline.map(key));
const nowSet = new Set(entries.map(key));

const newViolations = entries.filter(e => !baseSet.has(key(e)));
const stale = baseline.filter(e => !nowSet.has(key(e)));

let pass = 0, fail = 0;
const chk = (ok, name, got) => {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && got !== undefined ? ' — ' + got : ''}`);
  ok ? pass++ : fail++;
};

console.log('design-token typography guard (ratchet; tokens.css owns --font-* and --fs-*)');

const selfCases = [
  ['.a{font-size:12px}', 1],
  ['.a{font-size:.9em}', 1],
  ['.a{font-size:0}', 1],
  ['.a{font-size:2vw}', 1],
  ['.a{font-size:clamp(18px,2vw,26px)}', 1],
  ['.a{font-size:calc(var(--px) * .5)}', 0],
  ['.a{font-size:var(--fs-sm)}', 0],
  ['.a{font-family:Inter, sans-serif}', 1],
  ['.a{font-family:"Inter", sans-serif}', 1],
  ['.a{font-family:var(--font-sans)}', 0],
  ['.a{font-family:inherit}', 0],
  ['el.style.fontSize = "13px"', 1],
  ['el.style.fontSize = `${p}px`', 0],
  ['el.style.fontFamily = "Inter, sans-serif"', 1],
  ['el.style.fontFamily = "var(--font-sans)"', 0],
  ['/* font-size:12px */', 0],
];
for (const [css, expected] of selfCases) {
  const hits = collect(stripComments(css)).length;
  chk(hits === expected, `self-test: ${css} counts ${expected}`, hits);
}

console.log(`KNOWN VIOLATIONS (${entries.length}) — baseline ${baseline.length}, clean-up target 0`);

if (newViolations.length) {
  console.log(`NEW VIOLATIONS (${newViolations.length}) not in baseline — read a token from tokens.css instead:`);
  for (const v of newViolations) console.log(`  ${v.path}:${v.line}: ${v.matched}`);
}
if (stale.length) {
  console.log(`BASELINE ENTRIES NOW GONE (${stale.length}) — shrink tests/fixtures/design-token-typography-baseline.json:`);
  for (const v of stale) console.log(`  ${v.path}:${v.line}: ${v.matched}`);
}

chk(newViolations.length === 0, `no new type literals outside tokens.css (${newViolations.length} new of ${entries.length} known)`, newViolations.length);
console.log(`\n${pass} passed, ${fail} failed`);
if (require.main === module) process.exit(fail ? 1 : 0);

module.exports = { entries };
