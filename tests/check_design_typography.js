// Ratchet guard: type-literal ownership (DESIGN.md hard rule).
// tokens.css owns --font-* and --fs-*; every other file reads var(--token).
// A raw font-size number or a literal font stack outside tokens.css is a
// violation. Existing literals are tracked in
// tests/fixtures/design-token-typography-baseline.json, so the run fails only
// when a NEW literal appears and the debt can shrink safely.
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
const ROOT = path.join(REPO, 'src', 'llm_telemetry', 'web');
const BASELINE = path.join(__dirname, 'fixtures', 'design-token-typography-baseline.json');

const FONT_SIZE = /font-size\s*:\s*\d+(?:\.\d+)?(?:px|rem|em|pt|%)|fontSize\s*:\s*(?:\d+(?:\.\d+)?|["'`]\d+(?:\.\d+)?(?:px|rem|em)["'`])/g;
const FONT_FAMILY = /font-family\s*:\s*([^;}]+)|fontFamily\s*:\s*["'`]([^"'`]+)["'`]/g;
const ALLOWED_FAMILY = /^\s*(?:var|inherit|initial|unset|revert)\b/;
const ALLOWED_FAMILY_WORD = ALLOWED_FAMILY;

const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
                                  .replace(/\/\/[^\n]*/g, m => ' '.repeat(m.length));

const entries = [];
const add = (rel, i, bits) => entries.push({ path: rel, line: i + 1, matched: bits });

const scan = (full, skip) => {
  const rel = path.relative(REPO, full);
  stripComments(fs.readFileSync(full, 'utf8')).split('\n').forEach((line, i) => {
    if (skip && skip(line)) return;
    const bits = [];
    for (const m of line.matchAll(FONT_SIZE)) bits.push(m[0].trim());
    for (const m of line.matchAll(FONT_FAMILY)) {
      const value = (m[1] !== undefined ? m[1] : m[2]) || '';
      if (ALLOWED_FAMILY.test(value) || ALLOWED_FAMILY_WORD.test(value)) continue;
      bits.push(m[0].trim());
    }
    if (bits.length) add(rel, i, bits.join(', '));
  });
};

for (const f of fs.readdirSync(path.join(ROOT, 'js')).sort()) {
  if (!f.endsWith('.js')) continue;
  scan(path.join(ROOT, 'js', f), null);
}

for (const f of fs.readdirSync(path.join(ROOT, 'css')).sort()) {
  if (!f.endsWith('.css') || f === 'tokens.css') continue;
  scan(path.join(ROOT, 'css', f), null);
}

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

const selfCases = [
  ['.a{font-size:12px}', 1],
  ['.a{font-size:var(--fs-sm)}', 0],
  ['.a{font-family:Inter, sans-serif}', 1],
  ['.a{font-family:"Inter", sans-serif}', 1],
  ['.a{font-family:var(--font-sans)}', 0],
  ['.a{font-family:inherit}', 0],
  ['/* font-size:12px */', 0],
];
for (const [css, expected] of selfCases) {
  const lineHits = (() => {
    const clean = stripComments(css);
    let n = 0;
    for (const m of clean.matchAll(FONT_SIZE)) { m; n++; }
    for (const m of clean.matchAll(FONT_FAMILY)) {
      const value = (m[1] !== undefined ? m[1] : m[2]) || '';
      if (ALLOWED_FAMILY.test(value) || ALLOWED_FAMILY_WORD.test(value)) continue;
      n++;
    }
    return n;
  })();
  chk(lineHits === expected, `self-test: ${css} counts ${expected}`, lineHits);
}

console.log('design-token typography guard (ratchet; tokens.css owns --font-* and --fs-*)');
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
