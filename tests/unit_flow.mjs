/**
 * unit_flow.mjs — #30: isolated unit tests for src/llm_telemetry/web/js/flow.js.
 *
 * flow.js is loaded ON ITS OWN through tests/lib/isolate.mjs, so every sibling
 * import ($ / ago / esc / short / colorOf / hashHue, DATA / css, provOf /
 * render / PROV, current, profileHue) is a stub and only
 * flow.js's own code runs. That is what lets the aggregation, the formatting
 * and the queue reconciliation be checked directly, with hand-built inputs and
 * exact expected values, instead of through the built dashboard page.
 *
 * The stubs in `harness()` are faithful copies of palette.js's helpers (lines
 * 160-163 and 239) — this suite exercises how flow.js USES them, so they have
 * to behave like the real thing. DOM is a hand-rolled fake element: enough
 * surface for the modules (className, classList, dataset, createElement,
 * querySelector, addEventListener) and nothing more.
 *
 * Negative controls: set FLOW_UNIT_FILE to the ABSOLUTE path of a mutated copy
 * of flow.js and the whole suite runs against that copy instead. Every check
 * below must then fail on the deliberate bug it covers.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { isolate, JS_DIR } from './lib/isolate.mjs';
// The zoom maths under test below (exact viewBox values) lives in zoom.js now
// (LLMTELEMET-279): flow.js calls the shared helper, so the suite pins the
// REAL helper here instead of a fake — zoom.js is dependency-free by design.
import { attachZoom } from '../src/llm_telemetry/web/js/zoom.js';
import { hueCss } from './lib/tokens.mjs';

const TARGET = process.env.FLOW_UNIT_FILE
  ? (path.isAbsolute(process.env.FLOW_UNIT_FILE)
    ? path.relative(JS_DIR, process.env.FLOW_UNIT_FILE)
    : process.env.FLOW_UNIT_FILE)
  : 'flow.js';

let pass = 0, fail = 0;
function show(v){
  try { return JSON.stringify(v, (k, x) => (k === 'parentNode' ? undefined : x)); }
  catch { return String(v); }
}
function eq(actual, expected, msg){
  try { assert.deepEqual(actual, expected); pass++; }
  catch {
    fail++;
    console.error(`FAIL ${msg}\n  expected: ${show(expected)}\n  actual:   ${show(actual)}`);
  }
}
const ok = (cond, msg) => eq(!!cond, true, msg);
function throws(fn, msg){
  try { fn(); eq('no throw', 'throw', msg); } catch { pass++; }
}

// ── faithful copies of palette.js's helpers (not under test here) ───────────
const short = m => m == null ? '' : String(m).split('/').pop();
const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// attribute names of every tag, parsed with quoted values skipped — an
// injected handler shows up as a real attribute name, encoded text does not.
const attrNames = html => [...String(html).matchAll(/<[a-z][^\s>]*((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*\/?>/gi)]
  .flatMap(m => [...m[1].matchAll(/\s+([^\s=>]+)(?:="[^"]*")?/g)].map(a => a[1].toLowerCase()));
const noHandler = html => !attrNames(html).some(n => n.startsWith('on'));
const escA = s => esc(s).replace(/"/g, '&quot;');
const ago = s => s < 60 ? s + 's' : s < 3600 ? Math.round(s / 60) + 'm' : Math.round(s / 3600) + 'h';

// ── a fake element with just enough DOM surface ─────────────────────────────
function matches(c, sel){
  const m = /^([a-zA-Z]*)(\.[\w-]+)?(?:\[([\w-]+)\])?$/.exec(sel);
  if (!m) return false;
  const [, tag, cls, attr] = m;
  if (tag && c.tagName !== tag) return false;
  if (cls && !String(c.className).split(/\s+/).includes(cls.slice(1))) return false;
  if (attr){
    const key = attr.replace(/^data-/, '').replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
    if (c.dataset[key] === undefined) return false;
  }
  return true;
}
function fakeEl(tag = 'div'){
  const el = {
    tagName: tag, children: [], parentNode: null, isConnected: true,
    textContent: '', innerHTML: '', className: '', dataset: {}, attrs: {},
    _ls: {}, _rect: null,
    get firstChild(){ return el.children[0] || null; },
    appendChild(c){ c.parentNode = el; c.isConnected = true; el.children.push(c); return c; },
    insertBefore(c, ref){
      c.parentNode = el; c.isConnected = true;
      const i = ref ? el.children.indexOf(ref) : -1;
      if (i < 0) el.children.unshift(c); else el.children.splice(i, 0, c);
      return c;
    },
    remove(){
      const p = el.parentNode;
      if (p){ const i = p.children.indexOf(el); if (i >= 0) p.children.splice(i, 1); }
      el.parentNode = null; el.isConnected = false;
    },
    setAttribute(k, v){ el.attrs[k] = String(v); },
    getAttribute(k){ return k in el.attrs ? el.attrs[k] : null; },
    addEventListener(t, f){ (el._ls[t] ||= []).push(f); },
    removeEventListener(t, f){
      const l = el._ls[t];
      const i = l ? l.indexOf(f) : -1;
      if (i >= 0) l.splice(i, 1);
    },
    fire(t, ev){ (el._ls[t] || []).slice().forEach(f => f(ev || {})); },
    getBoundingClientRect(){ return el._rect || { left: 0, top: 0, width: 0, height: 0 }; },
    setPointerCapture(){}, releasePointerCapture(){},
    querySelector(sel){ return el.children.find(c => matches(c, sel)) || null; },
    querySelectorAll(sel){ return el.children.filter(c => matches(c, sel)); },
  };
  el.style = { setProperty(k, v){ el.style[k] = v; } };
  const cls = new Set();
  el.classList = {
    add: (...c) => { c.forEach(x => cls.add(x)); },
    remove: (...c) => { c.forEach(x => cls.delete(x)); },
    contains: c => cls.has(c),
    toggle: (c, f) => { const on = f === undefined ? !cls.has(c) : !!f; if (on) cls.add(c); else cls.delete(c); return on; },
  };
  return el;
}
globalThis.document = {
  createElement: t => fakeEl(t),
  createElementNS: (_ns, t) => fakeEl(t),
  getElementById: () => null,
};

// ── stubs + recorders, one set per isolate() ───────────────────────────────
function harness(els = {}){
  const ids = new Map(Object.entries(els));
  const rec = { render: 0 };
  const DATA = { profiles: {}, ollama: { hosts: [] } };
  const stubs = {
    'palette.js': {
      Z: { ok: 'var(--z-ok)', warn: 'var(--z-warn)', bad: 'var(--z-bad)' },
      $: id => ids.get(id) || null,
      ago, esc, escA, short,
      colorOf: m => 'col:' + m,
      hashHue: m => 'mh:' + m,
      MU: 'var(--muted)',
    },
    'charts.js': { current: 'p1' },
    'views.js': {
      PROV: { fireworks: { fg: '#ff8a3d' }, nous: { fg: '#7c9cff' } },
      provOf: (p, _m, u) => String(u || '').includes('fireworks') ? 'fireworks' : (p || 'local'),
      provLogoSvg: () => '<svg></svg>',
      render: () => { rec.render++; },
    },
    'main.js': { DATA, css: v => `var(${v})`, hueCss },
    // Hermes-only copy of live.js's inFlight (Pi/agent cars: check_agent_queue.js).
    'live.js': {
      inFlight: p => { const seen = new Set(); return ((p && p.live) || []).filter(L => L && !seen.has(L.id) && seen.add(L.id)).map(S => ({ kind: 'hermes', S })); },
      kindMeta: k => ({ sig: '*', label: k, color: 'kc:' + k }),
    },
    'router.js': {
      profileHue: m => 'ph:' + (m || ''),
    },
    'zoom.js': { attachZoom },
  };
  return { ids, rec, DATA, stubs };
}

// Canonical traffic: 3 providers, 3 models, 5 tasks, 2410 calls, $15.26.
const ROWS = () => ([
  { provider: 'fireworks', model: 'accounts/fireworks/models/kimi-k3-very-long-names', base_url: 'https://api.fireworks.ai/v1', task: 'main', calls: 2000, market_value_usd: 12 },
  { provider: 'fireworks', model: 'accounts/fireworks/models/kimi-k3-very-long-names', base_url: 'https://api.fireworks.ai/v1', task: 'patch', calls: 100, market_value_usd: 0.25 },
  { provider: 'anthropic', model: 'claude-sonnet-5', base_url: 'https://api.anthropic.com', task: 'main', calls: 300, market_value_usd: 3 },
  { provider: 'anthropic', model: 'claude-sonnet-5', base_url: 'https://api.anthropic.com', task: 'idle', calls: 0, market_value_usd: 0 },
  { provider: 'tiny', model: 'tiny-model', base_url: '', calls: 10, market_value_usd: 0.01 },
]);

// ═══ renderQueue / paintTrain — three jars of tiles (depot / line / yard) ═══════════════════════════════════
const railEls = () => ({
  qtrain: fakeEl(), 'qt-queued': fakeEl(), 'qt-running': fakeEl(), 'qt-done': fakeEl(),
  qsub: fakeEl(), 'qt-n-queued': fakeEl(), 'qt-n-running': fakeEl(), 'qt-n-done': fakeEl(),
});
const cars = box => box.children.filter(c => c.dataset && c.dataset.key && !c.classList.contains('qt-leaving'));
const allCars = box => box.children.filter(c => c.dataset && c.dataset.key);
const consistOf = h => h.ids.get('qt-running');
const esc2 = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const lblOf = c => c._qt.label;
{
  const h = harness();
  const D = await isolate(TARGET, h.stubs);
  D.renderQueue();
  eq(h.ids.size, 0, 'queue: returns quietly when the jars are not on the page');
}
{
  const h = harness(railEls());
  const D = await isolate(TARGET, h.stubs);
  h.DATA.profiles.p1 = { live: [], recent_sessions: [] };
  h.DATA.ollama.hosts = [{ label: 'gpu-a', queue: 3 }, { label: 'gpu-b', queue: 0 }];
  D.renderQueue();
  const qb = h.ids.get('qt-queued');
  eq(cars(qb).map(c => c.dataset.key), ['q:gpu-a:0', 'q:gpu-a:1', 'q:gpu-a:2'], 'depot: one car per waiting slot, keyed by host and index');
  eq(cars(qb).map(lblOf), ['gpu-a', 'gpu-a', 'gpu-a'], 'depot: car label is the host');
    eq(h.ids.get('qt-n-queued').textContent, '3', 'depot: count shows the real depth');
  eq(h.ids.get('qsub').textContent, 'backed up on gpu-a · 2 hosts', 'depot: subtitle names the busy host');
  ok(h.ids.get('qtrain').classList.contains('backed'), 'depot: the train is flagged backed up');
  eq(D.carTip(cars(qb)[1]._qt), '<div class="ft-h">Waiting on gpu-a</div><div class="ft-r"><span>position</span><b>2 of 3</b></div><div class="ft-r"><span>state</span><b>queued at the Ollama host</b></div>',
    'depot: hover card gives host and position');
  eq(cars(qb).map(c => c.tabIndex), [0, 0, 0], 'depot: balls are focusable');

  h.DATA.ollama.hosts = [{ label: 'h', queue: '2' }];
  D.renderQueue();
  eq(cars(qb).length, 2, 'depot: numeric string depth');
  h.DATA.ollama.hosts = [{ label: 'h', queue: '-2' }, { label: 'j', queue: 'abc' }, { label: 'k' }];
  D.renderQueue();
  eq(cars(qb).filter(c => !c.classList.contains('qt-leaving')).length, 0, 'depot: negative/garbage/missing depths clamp to zero');
  eq(h.ids.get('qt-n-queued').textContent, '0', 'depot: clamped count is zero');
  ok(!h.ids.get('qtrain').classList.contains('backed'), 'depot: no longer backed up');

  // No cap: every task is drawn as a ball; the lid keeps the true total.
  h.DATA.ollama.hosts = [{ label: 'big', queue: 70 }];
  D.renderQueue();
  eq(cars(qb).length, 70, 'depot: 70 waiting -> 70 balls drawn');
  eq(h.ids.get('qt-n-queued').textContent, '70', 'depot: the lid shows the true count');
  ok(!qb._qtChip, 'depot: no chip when all are drawn');
  h.DATA.ollama.hosts = [{ label: 'big', queue: 40 }];
  D.renderQueue();
  eq(cars(qb).length, 40, 'depot: exactly 40 -> all drawn');
  ok(!qb._qtChip, 'depot: and no chip');

  h.DATA.ollama.hosts = [{ label: 'a', queue: 0 }, { label: 'b', queue: 0 }];
  D.renderQueue();
  eq(h.ids.get('qsub').textContent, 'fleet clear · 2 hosts', 'subtitle: clear fleet, plural');
  h.DATA.ollama.hosts = [{ label: 'a', queue: 0 }];
  D.renderQueue();
  eq(h.ids.get('qsub').textContent, 'fleet clear · 1 host', 'subtitle: clear fleet, singular');
  h.DATA.ollama.hosts = [];
  D.renderQueue();
  eq(h.ids.get('qsub').textContent, '', 'subtitle: no hosts -> none');
  ok(h.ids.get('qtrain').classList.contains('clear'), 'nothing waiting or running -> clear');
  h.DATA.ollama.hosts = [{ label: 'a', queue: 1 }, { label: 'b', queue: 2 }];
  D.renderQueue();
  eq(h.ids.get('qsub').textContent, 'backed up on a, b · 2 hosts', 'subtitle: every busy host is named');
}

// ═══ the line (running) and the yard (done) ═════════════════════════════════
{
  const h = harness(railEls());
  const D = await isolate(TARGET, h.stubs);
  h.DATA.profiles.p1 = {
    live: [
      { id: 'a', title: '(untitled)', model: 'accounts/fireworks/models/kimi-k3', idle_s: 30, profile: 'work',
        phase: 'receiving stream response', tools: ['t1', 't2'], nmodels: 3 },
      { id: 'b', title: 'Fix parser', model: 'm2', idle_s: 1 },
      { id: 'a', title: 'duplicate', model: 'other', idle_s: 0 },
    ],
    recent_sessions: [
      { id: 'd1', title: 'Old run', model: 'm', last_ts: 100, dur_s: 125, tokens: 1530, api_calls: 7 },
      { id: 'd2', title: '(untitled)', last_model: 'accounts/nous/x/y', last_ts: 300, dur_s: null },
      { id: 'd3', title: 'No duration', model: 'z', last_ts: 200, dur_s: -5 },
    ],
  };
  D.renderQueue();
  const run = cars(consistOf(h));
  eq(run.map(c => c.dataset.key), ['s:b', 's:a'], 'line: most recently active first, duplicate ids dropped');
  eq(run.map(lblOf), ['Fix parser', 'kimi-k3'], 'line: title as-is; (untitled) falls back to the short model');
  eq(run.map(c => c.dataset.state), ['running', 'running'], 'line: balls carry a live state');
  eq(run[1].style['--k'], 'hsl(ph:work 65% 52%)', 'line: ball colour comes from the profile');
  ok(run.every(c => c.classList.contains('qt-run')), 'line: running balls are clips');
  eq(run[0].attrs['aria-label'], 'running: Fix parser · m2 · 1s ago · #b', 'line: ball has an accessible label');
  eq(h.ids.get('qt-n-running').textContent, '2', 'line: count');
  ok(h.ids.get('qtrain').classList.contains('moving'), 'line: flagged as moving');
  eq(D.carTip(run[1]._qt),
    '<div class="ft-h">kimi-k3</div><div class="ft-r"><span>state</span><b>running</b></div><div class="ft-r"><span>engine</span><b>hermes</b></div><div class="ft-r"><span>model</span><b><svg></svg> kimi-k3</b></div>'
    + '<div class="ft-r"><span>profile</span><b>work</b></div><div class="ft-r"><span>doing</span><b>receiving stream response</b></div>'
    + '<div class="ft-r"><span>last activity</span><b>30s ago</b></div><div class="ft-r"><span>tools used</span><b>2</b></div>'
    + '<div class="ft-r"><span>models seen</span><b>3</b></div>', 'line: hover card for a running session');

  const yard = cars(h.ids.get('qt-done'));
  eq(yard.map(c => c.dataset.key), ['s:d2', 's:d3', 's:d1'], 'yard: newest first');
  eq(yard.map(lblOf), ['y', 'No duration', 'Old run'], 'yard: (untitled) falls back to the short last_model');
  eq(h.ids.get('qt-n-done').textContent, '3', 'yard: count');
  ok(D.carTip(yard[2]._qt).includes('<span>ran for</span><b>2m</b>'), 'yard: hover card has the duration');
  ok(D.carTip(yard[2]._qt).includes('<span>tokens</span><b>1.5k</b>'), 'yard: hover card has tokens');
  ok(D.carTip(yard[2]._qt).includes('<span>API calls</span><b>7</b>'), 'yard: hover card has API calls');
  ok(yard.every(c => c.tabIndex === 0), 'yard: balls are focusable');
  ok(yard.every(c => D.carTip(c._qt).includes(esc2(c._qt.label))), 'yard: every tooltip carries the full title');
  ok(!D.carTip(yard[0]._qt).includes('ran for'), 'yard: no duration -> no "ran for" row');
  ok(D.carTip(yard[1]._qt).includes('<span>ran for</span><b>0s</b>'), 'yard: negative duration clamps to zero');

  // Many finished tasks: all drawn, honest lid.
  h.DATA.profiles.p1 = { live: [], recent_sessions: Array.from({ length: 120 }, (_, i) => ({ id: 'x' + i, title: 'Task number ' + i + ' with a long wrapped title', model: 'm', last_ts: 1000 + i })) };
  D.renderQueue();
  ok(cars(h.ids.get('qt-done')).length > 40, 'yard: 120 done -> more than 40 balls (no artificial cap)');
  eq(h.ids.get('qt-n-done').textContent, '120', 'yard: the lid count is honest');

  // No model at all: 'session', never "undefined" (#138).
  h.DATA.profiles.p1 = { live: [{ id: 'n', title: '(untitled)', idle_s: 0 }], recent_sessions: [] };
  D.renderQueue();
  const lone = cars(consistOf(h)).filter(c => !c.classList.contains('qt-leaving'));
  eq(lone.map(lblOf), ['session'], "line: no model at all falls back to 'session' (#138)");
  ok(!D.carTip(lone[0]._qt).includes('undefined'), 'line: and the hover card never says "undefined" (#138)');

  // Titles are escaped in the hover card.
  ok(!D.carTip({ kind: 'd', label: '<img src=x onerror=alert(1)>' }).includes('<img'), 'tip: titles are HTML-escaped');
}

// ═══ reuse across polls, departures, line -> yard ═══════════════════════════
{
  const h = harness(railEls());
  const D = await isolate(TARGET, h.stubs);
  h.DATA.profiles.p1 = { live: [], recent_sessions: [] };
  h.DATA.ollama.hosts = [{ label: 'g', queue: 3 }];
  D.renderQueue();
  const qb = h.ids.get('qt-queued');
  const first = cars(qb);
  eq(first.length, 3, 'reconcile: three depot cars on the first render');

  h.DATA.ollama.hosts = [{ label: 'g', queue: 1 }];
  h.DATA.profiles.p1 = { live: [{ id: 's1', title: 'Started', model: 'm', idle_s: 0 }], recent_sessions: [] };
  D.renderQueue();
  eq(cars(qb)[0], first[0], 'reconcile: the surviving depot car keeps its element identity');
  ok(first[1].classList.contains('qt-leaving') && first[2].classList.contains('qt-leaving'), 'reconcile: cars that vanished play the departure');
  ok(allCars(qb).includes(first[1]), 'reconcile: a departing car stays in the DOM until its animation ends');
  const runCar = cars(consistOf(h))[0];
  eq(runCar.dataset.key, 's:s1', 'reconcile: the started session is on the line');

  // An identical poll creates nothing and keeps every element.
  D.renderQueue();
  eq(cars(consistOf(h))[0], runCar, 'poll: an identical poll keeps the running car');
  eq(cars(qb)[0], first[0], 'poll: and the depot car');

  // Session ends: it leaves the line and parks in the yard under the same key.
  h.DATA.profiles.p1 = { live: [], recent_sessions: [{ id: 's1', title: 'Started', model: 'm', last_ts: 5, dur_s: 9 }] };
  D.renderQueue();
  ok(!allCars(consistOf(h)).includes(runCar), 'line -> yard: the running ball leaves the line at once (a ghost flies in its place)');
  const parked = cars(h.ids.get('qt-done'));
  eq(parked.map(c => c.dataset.key), ['s:s1'], 'line -> yard: the same session is parked in the yard');
  eq(h.ids.get('qt-n-running').textContent, '0', 'line -> yard: running count drops to zero');
  const parkedEl = parked[0];
  D.renderQueue();
  eq(cars(h.ids.get('qt-done'))[0], parkedEl, 'poll: the parked car survives an identical poll');

  // A newer arrival is added to the pile; the older ball is kept, not recreated.
  h.DATA.profiles.p1 = { live: [], recent_sessions: [
    { id: 'n2', title: 'Newer', model: 'm', last_ts: 9, dur_s: 1 },
    { id: 's1', title: 'Started', model: 'm', last_ts: 5, dur_s: 9 }] };
  D.renderQueue();
  eq(cars(h.ids.get('qt-done')).map(c => c.dataset.key).sort(), ['s:n2', 's:s1'], 'yard: a newer arrival joins the pile');
  eq(cars(h.ids.get('qt-done')).find(c => c.dataset.key === 's:s1'), parkedEl, 'yard: the older ball is kept, not recreated');
  const posBefore = [parkedEl.style.left, parkedEl.style.top];
  D.renderQueue();
  eq([parkedEl.style.left, parkedEl.style.top], posBefore, 'yard: an identical poll leaves every ball where it sat (deterministic pile)');
}
{
  // qtFly is a no-op without the Web Animations API / layout (and never throws).
  const h = harness(railEls());
  const D = await isolate(TARGET, h.stubs);
  eq(D.qtFly(null, null, null, 'x'), false, 'fly: nothing to fly -> false');
  eq(D.qtFly(fakeEl(), { left: 0, top: 0, width: 10, height: 10 }, fakeEl(), 'x'), false, 'fly: no element.animate -> false');
}

// ═══ the pile: seeded packing, sizes, popover, overflow chip ═══════════════════════════════════
{
  const h = harness(railEls());
  const D = await isolate(TARGET, h.stubs);
  const keys = Array.from({ length: 40 }, (_, i) => 's:k' + i);
  const a = D.qtPack(keys, 380, 260, 20), b = D.qtPack(keys, 380, 260, 20);
  eq(a, b, 'pack: the same keys and size always give the same pile');
  eq(D.qtPack(keys.slice(0, 20), 380, 260, 20).balls, a.balls.slice(0, 20), 'pack: appending a task never moves the balls already poured');
  ok(a.balls.every(p => p.x >= 10 && p.x <= 370 && p.y >= 10 && p.y <= 250), 'pack: every ball stays inside the jar');
  const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  let tight = 0;
  a.balls.forEach((p, i) => a.balls.slice(i + 1).forEach(q => { if (gap(p, q) < 20 * 0.85) tight++; }));
  eq(tight, 0, 'pack: balls rest on each other, with at most a slight overlap');
  ok(a.top > 100, 'pack: forty balls are a layer on the floor, not a column to the roof');
  ok(new Set(a.balls.map(p => Math.round(p.rz))).size > 10, 'pack: balls are rotated at random');
  ok(D.qtSeed('x') !== D.qtSeed('y') && D.qtSeed('x') === D.qtSeed('x'), 'seed: stable per key, different between keys');
  // sizes step down so the pile fits in half the jar, and never below 18px
  const box = fakeEl(); box.clientWidth = 200; box.clientHeight = 120;
  const els = Array.from({ length: 60 }, (_, i) => { const c = D.trainBall({ kind: 'd', key: 's:' + i }); c.dataset.key = 's:' + i; return c; });
  D.qtLayout(box, els);
  const sz = +els[0].style['--sz'].replace('px', '');
  ok(sz >= 18 && sz < 28, 'layout: a crowded small jar steps the balls down (' + sz + 'px)');
  ok(els.every(c => parseFloat(c.style.top) < 120 && parseFloat(c.style.left) < 200), 'layout: nothing is placed outside the box');
  const few = els.slice(0, 5); D.qtLayout(box, few);
  eq(few[0].style['--sz'], '28px', 'layout: a few balls stay at 28px');
  // no ball is ever clipped by the roof or covered by the +N chip: what does not fit joins the count
  const keys39 = Array.from({ length: 39 }, (_, i) => 's:fit' + i);
  for (const [fw, fh] of [[304, 92], [251, 152], [382, 202]]) {
    for (const more of [false, true]) {
      const n = D.qtFit(keys39, fw, fh, more), pk = D.qtPack(keys39.slice(39 - n), fw, fh, 18, more || n < 39);
      ok(pk.ok && pk.balls.every(p => p.y - 18 * 0.57 >= 2 && p.x - 9 >= 0 && p.x + 9 <= fw), `fit: ${n} of 39 balls sit whole in ${fw}x${fh}${more ? ' with the chip' : ''}`);
      ok(!pk.balls.some(p => (more || n < 39) && p.x + 9 > fw - 56 && p.y - 9 < 50), `fit: no ball sits under the +N chip in ${fw}x${fh}`);
    }
  }
  eq(D.qtFit(keys39.slice(0, 3), 304, 92, false), 3, 'fit: a few balls all fit');
  eq(D.qtFit(keys39, 40, 20, true), 0, 'fit: a box too small for any ball draws none');
  // popover: carPop adds cost, session and the way into the session
  const pop = D.carPop({ kind: 'd', sid: 'abcdefghij', label: '<b>t</b>', profile: 'p', cost: 0.5, last_ts: 1 });
  ok(pop.includes('<span>cost</span><b>$0.5000</b>') && pop.includes('#cdefghij') && pop.includes('class="pp-open"'), 'popover: cost, session id and the Open session button');
  ok(!pop.includes('<b>t</b>') && pop.includes('&lt;b&gt;t&lt;/b&gt;'), 'popover: the title is escaped');
  ok(!D.carPop({ kind: 'q', host: 'h', pos: 1, depth: 1 }).includes('pp-open'), 'popover: a queued request has no session to open');
  ok(D.carPop({ kind: 'r', sid: 's', label: 'x', eng: 'claude', cost: 2, covered: true }).includes('covered by subscription'), 'popover: subscription cost is labelled as covered');
}

// ═══ renderAgents — escaping of collector-supplied strings ═════════════════
{
  const h = harness();
  const D = await isolate(TARGET, h.stubs);
  D.renderAgents([{ state: 'alive', backend: 'llama.cpp', host: 'gpu-a', pid: 1, profile: 'w', age_s: 1, leases: 1 }]);
  eq(h.ids.size, 0, 'agents: returns silently when the card is absent');
}
{
  const card = fakeEl('div'), list = fakeEl('div');
  const h = harness({ agentscard: card, agentslist: list });
  const D = await isolate(TARGET, h.stubs);

  card.hidden = false;
  D.renderAgents([]);
  eq(card.hidden, true, 'agents: an empty fleet hides the card');
  eq(list.innerHTML, '', 'agents: an empty fleet paints nothing');

  card.hidden = true;
  D.renderAgents([{ state: 'alive', backend: 'llama.cpp', host: 'gpu-a', pid: 4242, profile: 'work', age_s: 3600, leases: 2, kill_hint: 'pkill -f llama' }]);
  let html = list.innerHTML;
  eq(card.hidden, false, 'agents: a live fleet shows the card');
  ok(html.includes('background:var(--z-ok)'), 'agents: alive dot colour from --z-ok');
  ok(html.includes('>alive<'), 'agents: state text');
  ok(html.includes('gpu-a · pid 4242 · work'), 'agents: host, pid and profile line');
  ok(html.includes('>1h ago<'), 'agents: age formatted by ago()');
  ok(html.includes('>2 leases<'), 'agents: lease count plural');
  ok(html.includes('<code') && html.includes('pkill -f llama'), 'agents: kill hint rendered when present');

  D.renderAgents([{ state: 'stale', backend: 'b', host: 'h', pid: 2, profile: 'p', age_s: 61, leases: 1 }]);
  html = list.innerHTML;
  ok(html.includes('background:var(--z-warn)'), 'agents: stale dot colour from --z-warn');
  ok(html.includes('>1 lease<'), 'agents: singular lease');
  ok(!html.includes('1 leases'), 'agents: no double plural');
  ok(html.includes('1m ago'), 'agents: 61s rounds to 1m');
  ok(!html.includes('<code'), 'agents: no kill hint element when there is none');

  D.renderAgents([{ state: 'dead', backend: 'b', host: 'h', pid: 3, profile: 'p', age_s: 5, leases: 0 }]);
  html = list.innerHTML;
  ok(html.includes('background:var(--z-bad)'), 'agents: dead dot colour from --z-bad');
  D.renderAgents([{ state: 'zombie', backend: 'b', host: 'h', pid: 4, profile: 'p', age_s: 5, leases: 0 }]);
  ok(list.innerHTML.includes('background:var(--muted)'), 'agents: an unknown state gets the neutral colour');

  // Host / backend / profile / kill_hint are escaped.
  D.renderAgents([{
    state: '<st>', backend: '<img src=x onerror=alert(1)>', host: '<b>h</b>',
    pid: 5, profile: '</span>', age_s: 1, leases: 1, kill_hint: '<script>',
  }]);
  html = list.innerHTML;
  ok(!html.includes('<img'), 'agents: a scripty backend cannot become a tag');
  ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'agents: backend HTML-escaped');
  ok(html.includes('&lt;b&gt;h&lt;/b&gt;'), 'agents: host HTML-escaped');
  ok(html.includes('&lt;/span&gt;'), 'agents: profile HTML-escaped');
  ok(html.includes('&lt;script&gt;'), 'agents: kill hint HTML-escaped');
  ok(html.includes('&lt;st&gt;'), 'agents: state HTML-escaped');

  // The backend goes into a title="..." attribute, so it is escaped with
  // escA: a quote in the data cannot break out of the attribute (#137).
  D.renderAgents([{ state: 'alive', backend: 'x" onmouseover="alert(1)', host: 'h', pid: 6, profile: 'p', age_s: 1, leases: 0 }]);
  ok(noHandler(list.innerHTML), 'agents: a quote in the backend cannot inject an attribute (#137)');
  ok(list.innerHTML.includes('x&quot; onmouseover=&quot;alert(1)'), 'agents: the quote in the backend is encoded as &quot; (#137)');

  const noList = harness({ agentscard: fakeEl('div') });
  const D2 = await isolate(TARGET, noList.stubs);
  throws(() => D2.renderAgents([{ state: 'alive', backend: 'b', host: 'h', pid: 7, profile: 'p', age_s: 1, leases: 0 }]),
    'agents: a missing agentslist throws (no guard)');
}

console.log(`unit_flow: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
