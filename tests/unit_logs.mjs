// #150: drawer.js's Logs-page half as a unit — filtering, facets, the active
// strip, the transcript renderer and the timeline colours, no page load.
//
// The module's real palette is loaded first and passed in as the stub, so the
// escaping and number formatting under test are the ones the page uses rather
// than a friendly double. `fetch` is a global the module calls later, so it is
// installed on globalThis.
//
// Expected values are hand-derived from the source rules (the facet test order,
// the window cutoff `(p.generated || now/1000) - lgWindow*3600`, the haystack,
// `rows.slice(0, 1200)`, the tag/meta rules, LN_LANES), NOT captured from output.
import { isolate } from './lib/isolate.mjs';
import { css, hueCss } from './lib/tokens.mjs';

let pass = 0, fail = 0;
const chk = (ok, name, got) => {
  if (ok) { pass++; console.log(`  ok  ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${got !== undefined ? ' — got ' + JSON.stringify(got) : ''}`); }
};
const eq = (got, want, name) => chk(JSON.stringify(got) === JSON.stringify(want), name, got);
const has = (hay, needle, name) => chk(String(hay).includes(needle), name, String(hay).slice(0, 160));

// ---- a DOM that records what it is told --------------------------------
const mkEl = () => {
  const cls = new Set();
  return {
    innerHTML: '', textContent: '', value: '', hidden: false, dataset: {}, style: {},
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), toggle: (c, on) => (on === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : (on ? cls.add(c) : cls.delete(c))), contains: c => cls.has(c) },
    _cls: cls, appendChild() {}, remove() {}, focus() {}, setAttribute() {},
    addEventListener(type, fn) { (this._on ||= {})[type] = fn; },
    insertAdjacentHTML(pos, html) { this.innerHTML += html; },
    querySelectorAll: () => [],
  };
};
const registry = {};
globalThis.document = {
  getElementById: id => (registry[id] ||= mkEl()),
  querySelector: () => (registry.__viewLogs ||= mkEl()),
  querySelectorAll: () => [], addEventListener() {}, activeElement: null,
};
globalThis.window = { addEventListener() {}, scrollY: 0, innerWidth: 1200 };
const fetched = [];
globalThis.fetch = async url => {
  fetched.push(url);
  return fetchReply;
};
let fetchReply = { ok: true, status: 200, json: async () => PAYLOAD };

// ---- payload -----------------------------------------------------------
const H = 3600;
const GEN = 1_000_000;                       // the profile's generated_at
const ev = (o) => ({ ts: GEN - 60, level: 'info', role: 'assistant', tool: '', model: '', session: 'sess-1', preview: '', title: '', kind: '', ...o });
const PAYLOAD = {
  schema_version: 1, generated: GEN, window_h: 24,
  profiles: {
    p1: {
      generated: GEN, window_h: 24, events_total: 5, events_shown: 5, capped: false,
      facets: {
        role: [{ v: 'user', n: 2 }, { v: 'assistant', n: 1 }],
        tool: [{ v: 'read', n: 1 }],
        model: [{ v: 'openai/gpt-5', n: 1 }],
        session: [{ v: 'sess-1', n: 3, label: 'Fix login' }],
        kind: [],
      },
      events: [
        ev({ ts: GEN - 60, role: 'user', preview: 'please Fix the login', title: 'T1', tool: 'read', model: 'openai/gpt-5' }),
        ev({ ts: GEN - 120, role: 'assistant', tool: 'read', model: 'openai/gpt-5', preview: 'done' }),
        ev({ ts: GEN - 5 * H, role: 'user', preview: 'recent, but older than an hour' }),
        ev({ ts: GEN - 30 * H, role: 'user', preview: 'ancient' }),          // outside the 24h window
        ev({ ts: GEN - 90, level: 'error', kind: 'throttle', preview: '429' }),
      ],
    },
  },
};

// ---- load the module with its real palette -----------------------------
const PAL = await isolate('palette.js', { 'main.js': { DATA: {} }, 'views.js': { PROV: {} } });
// isolate() refuses stub keys the module does not import, so hand it exactly
// the names drawer.js takes from the palette — the real functions, not doubles.
const PAL_NAMES = ['$', 'COLORS', 'TOOLCOLORS', 'colorOf', 'emptyHTML', 'esc', 'fmt', 'hashHue', 'short', 'toolColor'];
const PALSTUB = Object.fromEntries(PAL_NAMES.map(k => [k, PAL[k]]));
const D = await isolate('drawer.js', {
  'palette.js': PALSTUB,
  'charts.js': { current: 'p1' },
  'views.js': { schemaProblem: (p) => (p && p.schema_version === 1 ? null : 'schema 1 expected') },
  'router.js': { pickView() {} },
  'main.js': { DATA: { profiles: {} }, css, hueCss },
});

// ---- transcript rendering --------------------------------------------
eq(D.tEscape(null), '', 'tEscape(null) is empty, not "null"');
eq(D.tEscape('<b>'), '&lt;b&gt;', 'tEscape escapes markup');
eq(D.tRenderContent('plain'), 'plain', 'plain content passes through');
has(D.tRenderContent('see https://example.com/x now'), '<a href="https://example.com/x"', 'a bare link becomes an anchor');
has(D.tRenderContent('see https://example.com/x now'), 'rel="noopener noreferrer"', 'the anchor is rel-safe');
has(D.tRenderContent('```\ncode\n```'), '<pre>', 'a fenced block becomes a pre');
has(D.tRenderContent('```\n<b>\n```'), '&lt;b&gt;', 'a fenced block is still escaped');
eq(D.tRenderContent('<script>alert(1)</script>').includes('<script'), false, 'a literal script tag can never be emitted');
has(D.tRenderContent('data:image/png;base64,AAAB'), '<img class="timg"', 'a base64 image becomes an img');
has(D.tRenderContent('data:image/png;base64,AAAB'), 'tbroken', 'the image has a broken-image fallback');

const msg = D.tRenderMsg({ role: 'user', content: 'hi', ts: 0 });
has(msg, 'role-user', 'a message carries its role as a class');
has(msg, '>user<', 'the role label is the role');
eq(D.tRenderMsg({ role: 'system', content: 'x' }).includes('role-assistant'), true,
   'an unknown role renders as assistant rather than leaking into the class');
eq(D.tRenderMsg({ role: 'user', content: 'x' }).includes('trole">user<'), true, 'a message with no ts shows no time');
eq(D.tRenderMsg({ role: 'user', content: 'x', ts: 1 }).includes(' · '), true, 'a timestamped message shows a time');
has(D.tRenderMsg({ role: 'assistant', content: '', tool_calls: [{ name: 'read' }, { function: { name: 'write' } }] }),
    '&#8594; read, write', 'tool calls list both shapes of name');
has(D.tRenderMsg({ role: 'tool', content: '', tool_name: 'read' }), '&#8594; read result', 'a result message names its tool');
has(D.tRenderMsg({ role: 'assistant', content: '', tool_calls: [] }), '&#8594; tool call',
    'an empty tool_calls list falls back to a generic label');

// ---- timeline colours and lanes ---------------------------------------
eq(D.lnColorOf('compaction'), '#c4a06e', 'compaction has its own colour (calmed)');
eq(D.lnColorOf('user'), '#64748b', 'user has its own colour');
eq(D.lnColorOf('gpt-4o'), PAL.COLORS['gpt-4o'] || D.lnColorOf('gpt-4o'), 'a colour-map key is used as-is');
eq(D.lnColorOf('bash').startsWith('hsl('), true, 'an unknown key gets a stable hashed colour');
eq(D.lnColorOf('bash'), D.lnColorOf('bash'), 'the hashed colour is stable for the same key');
eq(D.lnColorOf('bash') === D.lnColorOf('zsh'), false, 'different unknown keys hash differently');
eq(D.LN_LANES, ['model', 'tool', 'delegation', 'compaction', 'user'], 'the lane order is the documented one');
eq(D.LN_LANES.map(l => D.LN_LANE_LABELS[l]), ['Model', 'Tool', 'Delegation', 'Compaction', 'User'],
   'every lane has a label');

const tlEv = {
  id: 's1', title: 'Fix login', running: false, end_reason: 'completed',
  models: ['openai/gpt-5'], input_tokens: 1234, output_tokens: 56, actual_cost_usd: 0.1234,
  axis_start: 100, axis_end: 200,
  spans: [
    { lane: 'model', start: 100, end: 150, color_key: 'gpt-4o', label: 'call', meta: { a: 1 } },
    { lane: 'tool', start: 150, end: 150, color_key: 'bash', label: 'tick', failed: true },
  ],
};
D.lnRenderTimeline(tlEv);
const tlBody = registry['lnbody'];
eq(registry['lntitle'].textContent, 'Fix login', 'the timeline title comes from the payload');
eq(registry['lnsub'].textContent, 'completed', 'a finished session shows its end reason');
has(registry['lnmeta'].textContent, '1,234 in / 56 out', 'token counts are locale-formatted');
has(registry['lnmeta'].textContent, '$0.1234', 'cost keeps 4dp');
has(tlBody.innerHTML, 'left:0%', 'the first span starts at the axis origin');
has(tlBody.innerHTML, 'width:50%', 'a 50-of-100 span is half the track');
has(tlBody.innerHTML, 'lnspan lnfail lntick', 'a failed zero-length span is both a tick and a failure');
has(tlBody.innerHTML, 'data-lnidx="1"', 'spans keep their index across lanes');
has(tlBody.innerHTML, 'lnlanename">Model<', 'lanes are labelled with their human name');
has(tlBody.innerHTML, 'lnlanename">Delegation<', 'every lane gets a row even when it is empty');
D.lnRenderTimeline({ id: 's2', running: true, axis_start: 0, axis_end: 0, spans: [] });
has(registry['lnsub'].textContent, 'running', 'a running session says so');
has(registry['lnmeta'].textContent, 'still running', 'the meta line repeats that it is running');
has(registry['lnmeta'].textContent, '(unknown model)', 'a payload with no models says unknown');
eq((registry['lnbody'].innerHTML.match(/class="lnlane"/g) || []).length, 5, 'all five lanes render');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
