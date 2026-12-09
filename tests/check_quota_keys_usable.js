// Guard: the KEYS USABLE count has ONE source (W13, Donna A23).
// Before this fix the default-group strip counted status === 'ok' only and the
// fleet strip counted "not exhausted/dead", so the same keys read 1/7 in one
// strip and 2/7 in the other. Both strips must now call qvKeysUsable().
//
// Static checks read the source; the behavioural check evaluates the real
// qvKeyUsable/qvKeysUsable source text (not a copy) on a fixture, so a drift
// in the rule fails here.
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'src', 'llm_telemetry', 'web', 'js', 'quotaview.js');
const CSS = path.join(__dirname, '..', 'src', 'llm_telemetry', 'web', 'css', 'dashboard.css');
const js = fs.readFileSync(SRC, 'utf8');
const css = fs.readFileSync(CSS, 'utf8');
const errs = [];
const say = (ok, msg) => { if (!ok) errs.push(msg); };

function fnBody(src, name) {
  const i = src.indexOf(`export function ${name}(`);
  if (i < 0) return null;
  const j = src.indexOf('\n}\n', i);
  return src.slice(i, j + 3);
}

// 1. Both KPI strips use the shared helper, and neither re-derives usability.
for (const fn of ['qvKpis', 'qvFleet']) {
  const body = fnBody(js, fn);
  say(body && body.includes('qvKeysUsable('), `${fn} must count keys via qvKeysUsable()`);
  say(body && !/status\s*===\s*'ok'|SPENT|exhausted'|'dead'/.test(body),
      `${fn} still re-derives key usability inline`);
}
// 2. No second inline status rule anywhere else in the view.
const inline = js.split('\n').filter(l => /\.status\s*===\s*'ok'/.test(l) && /usable/i.test(l));
say(inline.length === 0, `usable rule duplicated inline: ${inline.join(' | ')}`);

// 3. Behaviour: evaluate the real rule source.
const ruleSrc = [
  (js.match(/const QV_SPENT = [^;]+;/) || [''])[0],
  ((js.match(/export function qvKeyUsable\([^)]*\)\{[^\n]*\}/) || [''])[0]).replace('export ', ''),
  (fnBody(js, 'qvKeysUsable') || '').replace('export ', ''),
].join('\n');
let qvKeysUsable = null;
try { qvKeysUsable = new Function(ruleSrc + '\nreturn qvKeysUsable;')(); }
catch (e) { errs.push('could not evaluate rule source: ' + e.message); }
if (qvKeysUsable) {
  const provs = [
    { accounts: [{ status: 'ok' }, { status: undefined }, { status: 'standby' }] },
    { accounts: [{ status: 'exhausted' }, { status: 'dead' }] },
    {},
  ];
  const r = qvKeysUsable(provs);
  say(r.total === 5 && r.usable === 3, `fixture expected 3/5, got ${r.usable}/${r.total}`);
  const r0 = qvKeysUsable([]);
  say(r0.total === 0 && r0.usable === 0, 'empty fleet must give 0/0');
}

// 4. CSS: each reset timestamp stays on one line (nowrap) so an ISO value is
//    never split mid-token, and the bar column yields space (minmax(0,max-content)).
const resetRule = (css.match(/(?:^|\n)\.qv-reset\{[^}]*\}/) || [''])[0];
say(/white-space:\s*nowrap/.test(resetRule), '.qv-reset must be nowrap (one line per timestamp)');
say(/grid-column:\s*1\s*\/\s*-1/.test(resetRule), '.qv-reset must span the full row (own line, nowrap)');

if (errs.length) {
  console.error('check_quota_keys_usable FAIL:\n  - ' + errs.join('\n  - '));
  process.exit(1);
}
console.log('check_quota_keys_usable  1 passed, 0 failed');
process.exit(0);
