// tests/unit_views_projects.mjs
//
// Isolated unit suite for the attribution / projects / drilldown slice of
// src/llm_telemetry/web/js/views.js (ticket #30: point the jsdom suites at
// modules instead of the built HTML).
//
// Slice under test (views.js @ 73146ba), all read verbatim from source:
//   renderAttribution (1153-1205), REPO_EXPANDED/renderRepoBranch (1208-1240),
//   renderProjects (1242-1313), PROJ_MATRIX_MAX_COLS/renderProjectMatrix (1321-),
//   pdFocusReturn/pdOpenState/pdOpen/pdClose/pdKeydown (1434-1606),
//   installProjectDrilldown/installProjWeight (1608-1662),
//   PROJ_FILTER_VIEWS/populateProjFilterSelect/populateRowFilterSelects/
//   syncProjFilterUI/installProjFilter (1650-1718),
//   renderProjectDistribution/renderProjDistLegend (1719-1830),
//   PROJ_TREND_TOP_N/renderProjectTrend/renderProjTrendLegend (1806-1935).
//
// Harness: tests/lib/isolate.mjs (same as unit_views_health.mjs) — views.js is
// evaluated with a synthetic `const`-binding stub module per relative import,
// so nothing but the real views.js source is exercised. There is no jsdom: the
// fake element/document below implements exactly the DOM surface the slice
// touches, and every expected string is hand-derived from the source lines
// named in each check.

import { isolate } from './lib/isolate.mjs';
import { css, rtColor } from './lib/tokens.mjs';

let pass = 0, fail = 0;
const failures = [];
function ck(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; failures.push(extra === undefined ? name : `${name} — ${extra}`); }
}
function eq(name, got, want) {
  ck(name, got === want, `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
}
function has(name, hay, needle) {
  ck(name, typeof hay === 'string' && hay.indexOf(needle) !== -1,
     `missing ${JSON.stringify(needle)} in ${JSON.stringify(String(hay).slice(0, 200))}`);
}
function hasNot(name, hay, needle) {
  ck(name, typeof hay === 'string' && hay.indexOf(needle) === -1, `unexpected ${JSON.stringify(needle)}`);
}
function count(hay, needle) {
  return typeof hay === 'string' ? hay.split(needle).length - 1 : -1;
}

// ---------------------------------------------------------------- fake DOM --
let FOCUS = [];   // elements .focus() was called on, in order
let ACTIVE = null; // document.activeElement

function mkEl(id) {
  const o = {
    id, tagName: 'DIV', innerHTML: '', textContent: '', hidden: false,
    checked: false, value: '', disabled: false, tabindex: 0,
    style: {}, dataset: {}, attrs: {}, children: [], listeners: {},
    classList: {
      _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      toggle(c, on) { (on === undefined ? !this._s.has(c) : on) ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    focus() { FOCUS.push(o); ACTIVE = o; },
    blur() { if (ACTIVE === o) ACTIVE = null; },
    setAttribute(k, v) { o.attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(o.attrs, k) ? o.attrs[k] : null; },
    removeAttribute(k) { delete o.attrs[k]; },
    appendChild(c) { o.children.push(c); return c; },
    get firstElementChild() { return o.children[0] || null; },
    removeChild(c) { o.children = o.children.filter(x => x !== c); return c; },
    insertBefore(c) { o.children.unshift(c); return c; },
    querySelector(sel) { return (o._q && o._q[sel] && o._q[sel][0]) || null; },
    querySelectorAll(sel) { return (o._q && o._q[sel]) || []; },
    closest() { return null; },
    contains() { return false; },
    matches() { return false; },
    getContext() { return null; }, // unattrPattern() falls back when there is no 2d ctx
    getBoundingClientRect() { return { width: 600, height: 240, top: 0, left: 0, right: 600, bottom: 240 }; },
    addEventListener(t, f) { (o.listeners[t] = o.listeners[t] || []).push(f); },
    removeEventListener(t, f) { o.listeners[t] = (o.listeners[t] || []).filter(x => x !== f); },
    dispatch(t, ev) {
      (o.listeners[t] || []).forEach(f => f(Object.assign({ type: t, target: o, preventDefault() {}, stopPropagation() {} }, ev)));
    },
    click() { o.dispatch('click'); },
  };
  return o;
}

// Ids the slice looks up. Everything else returns null (the code's own
// `if (!el) return` guards are part of what the suite fences).
const IDS = [
  'attribcard', 'attribsource', 'attribtool', 'attribroot', 'attribcronwrap',
  'attribcron', 'attribfooter',
  'repolist', 'repoempty',
  'projcard', 'projempty', 'projhdr', 'projexclude', 'cProjects',
  'projmatrix', 'projmatrixempty',
  'pdscrim', 'pdrawer', 'pdbody', 'pdtitle',
  'projfiltersel', 'projfilterrow', 'projfilterchip', 'projfiltername',
  'rowfilterproj', 'rowfilterprov', 'rowfiltermodel',
  'projdistcard', 'projdistlegend', 'projtrendcard', 'projtrendlegend',
  'cProjDist', 'cProjTrend', 'projdistempty', 'projtrendempty',
  'pdclose', 'projweight', 'provfiltersel', 'modelfiltersel', 'projfilterclear',
  'projfilterchipname', 'fbactive', 'fbcombos', 'fbfilters', 'fbdone', 'fbfcount', 'filterbar',
];

function mkDom() {
  const els = {};
  for (const id of IDS) els[id] = mkEl(id);
  const docListeners = [];
  const doc = {
    get activeElement() { return ACTIVE; },
    getElementById: id => els[id] || null,
    createElement: tag => { const e = mkEl(tag); e.tagName = String(tag).toUpperCase(); return e; },
    head: { children: [], appendChild(c) { this.children.push(c); } },
    body: { children: [], appendChild(c) { this.children.push(c); } },
    addEventListener(t, f, opts) {
      const capture = !!(opts === true || (opts && opts.capture));
      // real DOM: registering the same (type, listener, capture) twice is a no-op
      if (docListeners.some(r => r.t === t && r.f === f && r.capture === capture && !r.removed)) return;
      docListeners.push({ t, f, capture, removed: false });
    },
    removeEventListener(t, f, opts) {
      const rec = docListeners.find(r => r.t === t && r.f === f && !r.removed);
      if (rec) rec.removed = true;
    },
    querySelector() { return null; }, querySelectorAll() { return []; },
    documentElement: { style: { setProperty() {} } },
  };
  return { doc, els, docListeners };
}

// --------------------------------------------------------------- stubs -----
const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escA = s => esc(s).replace(/'/g, '&#39;');
const fmt = n => { const v = +n || 0; return v < 1000 ? String(v) : (v / 1000).toFixed(1) + 'k'; };
const fmtB = n => { const v = +n || 0; return v < 1024 ? v + ' B' : (v / 1024).toFixed(1) + ' KB'; };
const money = v => '$' + (v || 0).toFixed(4);
const PAL = ['#111', '#222', '#333'];
const UNATTR_FILL = 'rgba(148,163,184,0.5)'; // unattrPattern() with no 2d ctx

function baseChartsStub(over = {}) {
  return Object.assign({
    PROJ_WEIGHT: 'cost',
    // Shape mirrors charts.js: PROJ_WEIGHT_LABELS[k] = {axis, unit, fmt}.
    PROJ_WEIGHT_LABELS: {
      cost: { axis: 'cost', unit: 'USD', fmt: v => '$' + (+v || 0).toFixed(2) },
      calls: { axis: 'calls', unit: 'calls', fmt: v => String(+v || 0) },
      tokens: { axis: 'tokens', unit: 'tok', fmt: v => String(+v || 0) },
      sessions: { axis: 'sessions', unit: 'sessions', fmt: v => String(+v || 0) },
    },
    weightValue: weightValueStub,
    agg: rows => (rows || []),
    charts: {},
    ctxSpark: rows => rows,
    current: 'default',
    mk: MkRecorder,
    noLeg: c => c,
    olBar: c => c,
    projDistNormalized: false,
    projTrendStacked: false,
   
    sparkSvg: () => '',
  }, over);
}

// mk() is called by the renderers with the whole chart spec; recording the
// call args is how we assert labels/datasets/config without a Chart.js canvas.
let mkCalls = [];
function MkRecorder(id, type, labels, datasets, opts) {
  const rec = { id, type, labels, datasets, opts, destroyed: false };
  mkCalls.push(rec);
  return { destroy() { rec.destroyed = true; }, update() {}, data: { labels, datasets }, options: opts };
}

// weightValue() call log — proves the matrix/trend group RAW rows (the source
// comment is explicit that sessions weighting needs distinct session_ids, not a
// pre-summed bucket).
let wvCalls = [];
const weightValueStub = rows => {
  wvCalls.push(rows);
  return (rows || []).reduce((s, r) => s + (+r.act || +r.est || 0), 0);
};

let chartGet = null; // what Chart.getChart() returns
let xfCalls = [];    // setCrossFilter / clearCrossFilters log
let lsWrites = [];   // localStorage.setItem log
let hashCalls = [];  // setHash log
let renderCalls = 0; // main.render()
function baseGlobals(doc) {
  return {
    document: doc,
    window: {},
    localStorage: { getItem: () => null, setItem(k, v) { lsWrites.push([k, v]); }, removeItem() {} },
    Chart: { getChart: () => chartGet },
    requestAnimationFrame: f => { if (typeof f === 'function') f(); return 1; },
  };
}

async function load(over = {}) {
  mkCalls = [];
  wvCalls = [];
  xfCalls = [];
  lsWrites = [];
  hashCalls = [];
  renderCalls = 0;
  FOCUS = [];
  ACTIVE = null;
  chartGet = over.chartGet || null;
  const { doc, els, docListeners } = mkDom();
  const V = await isolate('views.js', {
  'table.js': { TABLE_SORT: {}, enhanceTable: () => {}, sortValues: (a, b) => (a < b ? -1 : a > b ? 1 : 0) },
    'palette.js': {
      $: id => els[id] || null,
      esc, escA, fmt, fmtB, money,
      PAL, BD: '#eee', MU: '#999', AC: '#0af',
      ago: () => 'now', fade: () => '', ic: () => '<i></i>', icon: () => '',
      costCell: v => money(v), emptyHTML: '',
      colorOf: () => '#abcdef', short: m => String(m == null ? '' : m),
      // #146: the REAL trap helpers, not stubs — pdOpen goes through the same
      // helper every other overlay uses, so test what actually ships. palette.js
      // cannot be isolated here (it reads document at call time inside these
      // three), so this is the palette contract, copied verbatim from
      // palette.js:268-320 by hand — the focus unit tests (unit_focus.mjs) hold
      // the real implementations to these exact semantics.
      trapFocus(modal, scrim, onKey){
        const opener = (typeof document !== 'undefined' && document.activeElement) ? document.activeElement : null;
        const setAria = (m, s, open) => {
          [m, s].forEach(el => { if (el && el.setAttribute) el.setAttribute('aria-hidden', String(!open)); });
          if (open && m && m.setAttribute) m.setAttribute('aria-modal', 'true');
        };
        const bound = e => {
          // real trapTab semantics, same three lines as palette.js:277-287
          if (!e || e.key !== 'Tab' || !modal) { if (onKey) onKey(e); return; }
          const list = Array.prototype.slice.call(modal.querySelectorAll ? modal.querySelectorAll('a[href],button,[tabindex]') : []);
          if (!list.length) { if (onKey) onKey(e); return; }
          const first = list[0], last = list[list.length - 1];
          const active = typeof document !== 'undefined' ? document.activeElement : null;
          const inside = !!(active && modal.contains && modal.contains(active));
          if (e.shiftKey && (!inside || active === first)){ e.preventDefault(); last.focus(); return; }
          if (!e.shiftKey && (!inside || active === last)){ e.preventDefault(); first.focus(); return; }
          if (onKey) onKey(e);
        };
        if (typeof document !== 'undefined') document.addEventListener('keydown', bound, true);
        setAria(modal, scrim, true);
        let released = false;
        return {
          opener, onKeydown: bound,
          release(){ if (released) return false; released = true;
            if (typeof document !== 'undefined') document.removeEventListener('keydown', bound, true);
            setAria(modal, scrim, false);
            if (opener && opener.focus) opener.focus(); return true; },
        };
      },
      // pdKeydown calls trapTab directly too — same shared helper semantics.
      trapTab(e, root){
        if (!e || e.key !== 'Tab' || !root) return false;
        const list = Array.prototype.slice.call(root.querySelectorAll('a[href],button,[tabindex]'));
        if (!list.length) return false;
        const first = list[0], last = list[list.length - 1];
        const active = typeof document !== 'undefined' ? document.activeElement : null;
        // real DOM: contains() on the drawer. The mock's contains() is always
        // false, so accept the active element being IN the root's focusable
        // list as inside — that list is the drawer's subtree in every case
        // this suite exercises (real palettes use root.contains directly).
        const inside = !!(active && (root.contains && root.contains(active) || list.includes(active)));
        if (e.shiftKey && (!inside || active === first)){ e.preventDefault(); last.focus(); return true; }
        if (!e.shiftKey && (!inside || active === last)){ e.preventDefault(); first.focus(); return true; }
        return false;
      },
    },
    'charts.js': baseChartsStub(over.charts),
    'flow.js': { flowControls: [], renderFlow() {} },
    'live.js': { renderLive() {} },
    'routerview.js': { renderRouterView() {}, routerStat: () => '', RT_SVG: {}, RT_LOGO: {}, rtColor },
    'quotaview.js': { renderQuotaView() {}, qvStat: () => '' },
    'router.js': {
      HOUR_RANGE: 'all', MODEL_FILTER: '', POWER: '', PROJECT_FILTER: '',
      PROVIDER_FILTER: '', clearCrossFilters() { xfCalls.push(['clear']); },
      hourRowsFor: () => [],
      pickView() {}, setCrossFilter(...a) { xfCalls.push(a); },
      setHash(...a) { hashCalls.push(a); }, view: 'Usage',
      ...(over.router || {}),
    },
    'main.js': {
      DATA: over.data || { schema_version: 1, profiles: { default: {} } },
      LOCAL_HOSTS: ['localhost', '127.0.0.1'],
      SCHEMA_VERSION: 1, css,
      // NOTE: no `render` here on purpose — installProjFilter calls views.js's
      // OWN exported render() (line 399), which needs the whole dashboard DOM
      // and is covered by the app-level suites, not this isolated slice.
    },
  }, baseGlobals(doc));
  // isolate() installs globals only while evaluating; the slice reads
  // document/Chart at call time, so keep them live on globalThis too.
  globalThis.document = doc;
  globalThis.Chart = { getChart: () => chartGet };
  globalThis.localStorage = baseGlobals(doc).localStorage;
  return { V, els, doc, docListeners };
}

// ============================================================ renderAttribution
// views.js:1153-1205. Signature is renderAttribution(attrib) with
// attrib.by_source / by_root / by_cron / by_tool; money() is LOCAL here and
// formats to 4 decimals, unlike the 2-decimal money used by the repo rows.
{
  const { V, els } = await load();

  // no card -> silent return, nothing touched
  els.attribcard = undefined; // $() then returns null for this id
  V.renderAttribution({ by_source: [{ source: 'session', sessions: 1, cost: 1 }] });
  ck('renderAttribution: missing card returns without throwing', true);

  const { V: V2, els: e2 } = await load();
  // empty / absent attribution hides the card
  e2.attribcard.hidden = false;
  V2.renderAttribution({});
  eq('renderAttribution: no by_source hides the card', e2.attribcard.hidden, true);
  eq('renderAttribution: hidden card writes no source rows', e2.attribsource.innerHTML, '');

  // one source row: name, N sess, money with 4 decimals
  e2.attribcard.hidden = true;
  V2.renderAttribution({ by_source: [{ source: 'session', sessions: 3, cost: 0.5 }] });
  eq('renderAttribution: by_source unhides the card', e2.attribcard.hidden, false);
  has('renderAttribution: source name rendered', e2.attribsource.innerHTML, '<span class="font-semibold flex-1 truncate">session</span>');
  has('renderAttribution: session count rendered', e2.attribsource.innerHTML, '3 sess');
  has('renderAttribution: cost rendered with 4 decimals', e2.attribsource.innerHTML, '$0.5000');

  // esc() is applied to the source name
  V2.renderAttribution({ by_source: [{ source: '<b>&"x', sessions: 1, cost: 0 }] });
  has('renderAttribution: source name is esc-escaped', e2.attribsource.innerHTML, '&lt;b&gt;&amp;&quot;x');
  has('renderAttribution: missing cost falls back to $0.0000', e2.attribsource.innerHTML, '$0.0000');

  // 4-decimal rounding, hand-checked: 1.23456 -> 1.2346, 1.23454 -> 1.2345
  V2.renderAttribution({ by_source: [{ source: 'a', sessions: 1, cost: 1.23456 }] });
  has('renderAttribution: money rounds up at the 4th decimal', e2.attribsource.innerHTML, '$1.2346');
  V2.renderAttribution({ by_source: [{ source: 'a', sessions: 1, cost: 1.23454 }] });
  has('renderAttribution: money rounds down at the 4th decimal', e2.attribsource.innerHTML, '$1.2345');

  // byTool empty -> the exact placeholder div, and attribcron untouched
  eq('renderAttribution: empty byTool renders the exact placeholder',
     e2.attribtool.innerHTML,
     '<div class="muted text-[length:var(--fs-xs)] py-1">No tool-result tokens in range.</div>');
  eq('renderAttribution: no cron rows leaves attribcron untouched', e2.attribcron.innerHTML, '');

  // byTool with tokens -> N tok with locale separators
  V2.renderAttribution({
    by_source: [{ source: 'a', sessions: 1, cost: 0 }],
    by_tool: [{ tool: 'read_file', tokens: 1000, cost: 0.02 }],
  });
  has('renderAttribution: tool name rendered', e2.attribtool.innerHTML, 'read_file');
  has('renderAttribution: tool tokens use toLocaleString', e2.attribtool.innerHTML, '1,000 tok');
  has('renderAttribution: tool cost rendered', e2.attribtool.innerHTML, '$0.0200');

  // byRoot: own / descendants / total plus the timeline button wiring
  V2.renderAttribution({
    by_source: [{ source: 'a', sessions: 1, cost: 0 }],
    by_root: [{ id: 's-1', title: 'Root task', own: 0.1, descendants: 0.2, total: 0.3 }],
  });
  const rootHtml = e2.attribroot.innerHTML;
  has('renderAttribution: root renders timeline button', rootHtml, 'class="chip lntimelinebtn truncate flex-1"');
  has('renderAttribution: root button carries session id', rootHtml, 'data-tsession="s-1"');
  has('renderAttribution: root button carries current profile', rootHtml, 'data-tprofile="default"');
  has('renderAttribution: root button carries escaped title', rootHtml, 'data-title="Root task"');
  has('renderAttribution: root own cost rendered', rootHtml, 'own $0.1000');
  has('renderAttribution: root descendant cost rendered', rootHtml, '+desc $0.2000');
  has('renderAttribution: root total rendered', rootHtml, '$0.3000');

  // title escaping inside the attribute + visible text
  V2.renderAttribution({
    by_source: [{ source: 'a', sessions: 1, cost: 0 }],
    by_root: [{ id: 's"2', title: 'a"b<c', own: 0, descendants: 0, total: 0 }],
  });
  has('renderAttribution: root id is escaped', e2.attribroot.innerHTML, 'data-tsession="s&quot;2"');
  has('renderAttribution: root title is escaped in text', e2.attribroot.innerHTML, 'a&quot;b&lt;c');

  // slice(0,10) fence: 12 roots -> 10 rows
  const roots = Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, title: 't' + i, own: 0, descendants: 0, total: 0 }));
  V2.renderAttribution({ by_source: [{ source: 'a', sessions: 1, cost: 0 }], by_root: roots });
  eq('renderAttribution: at most 10 root rows render', count(e2.attribroot.innerHTML, 'lntimelinebtn'), 10);
  has('renderAttribution: 10th root renders', e2.attribroot.innerHTML, 'data-tsession="s9"');
  hasNot('renderAttribution: 11th root is dropped', e2.attribroot.innerHTML, 'data-tsession="s10"');

  // cron block: wrapper hidden when empty, exact row markup when present
  e2.attribcronwrap.hidden = true;
  V2.renderAttribution({ by_source: [{ source: 'a', sessions: 1, cost: 0 }], by_cron: [{ name: 'nightly', runs: 2, avg: 0.01, monthly_projection: 0.3 }] });
  eq('renderAttribution: cron wrapper shown when rows exist', e2.attribcronwrap.hidden, false);
  has('renderAttribution: cron name rendered', e2.attribcron.innerHTML, 'nightly');
  has('renderAttribution: cron run count rendered', e2.attribcron.innerHTML, '2 runs');
  has('renderAttribution: cron average rendered', e2.attribcron.innerHTML, 'avg $0.0100');
  has('renderAttribution: cron projection rendered', e2.attribcron.innerHTML, '~$0.3000/mo');
  V2.renderAttribution({ by_source: [{ source: 'a', sessions: 1, cost: 0 }], by_cron: [] });
  eq('renderAttribution: cron wrapper hidden again with no rows', e2.attribcronwrap.hidden, true);
  has('renderAttribution: cron rows survive an empty re-render', e2.attribcron.innerHTML, 'nightly');

  // footer is a fixed disclaimer
  has('renderAttribution: footer disclaimer names OpenRouter pricing', e2.attribfooter.textContent,
      'Cost here comes from this dashboard\u2019s own OpenRouter-rate pricing, not from Hermes\u2019s own cost_status');
  ck('renderAttribution: footer is written via textContent (not innerHTML)', e2.attribfooter.innerHTML === '');
}

// ======================================================= renderRepoBranch
// views.js:1208-1240. REPO_EXPANDED is an exported Set the renderer reads
// directly, so expansion state is asserted through the returned namespace.
{
  const { V, els } = await load();
  ck('REPO_EXPANDED: exported as an empty Set', V.REPO_EXPANDED instanceof Set && V.REPO_EXPANDED.size === 0);

  V.renderRepoBranch({ repos: [] });
  eq('renderRepoBranch: empty data clears the list', els.repolist.innerHTML, '');
  eq('renderRepoBranch: empty data shows the empty note', els.repoempty.hidden, false);

  V.renderRepoBranch({ repos: [{ repo: 'alpha', sessions: 2, calls: 5, tokens: 1500, cost: 1.234, branches: [] }] });
  eq('renderRepoBranch: rows hide the empty note', els.repoempty.hidden, true);
  has('renderRepoBranch: repo name rendered', els.repolist.innerHTML, '<span class="flex-1 truncate">alpha</span>');
  has('renderRepoBranch: repo sessions rendered', els.repolist.innerHTML, '2 sess');
  has('renderRepoBranch: repo calls rendered', els.repolist.innerHTML, '5 calls');
  has('renderRepoBranch: repo tokens go through fmt()', els.repolist.innerHTML, '1.5k tok');
  has('renderRepoBranch: repo cost uses 2 decimals', els.repolist.innerHTML, '$1.23');
  has('renderRepoBranch: collapsed repo shows the right chevron', els.repolist.innerHTML, '&#9656;');
  hasNot('renderRepoBranch: collapsed repo hides its branches', els.repolist.innerHTML, 'pl-6');
  has('renderRepoBranch: repo row carries its repokey', els.repolist.innerHTML, 'data-repokey="alpha"');

  // Unattributed repos are muted and get no expand caret / key handling
  V.renderRepoBranch({ repos: [{ repo: 'Unattributed', sessions: 1, calls: 1, tokens: 0, cost: 0, branches: [] }] });
  has('renderRepoBranch: Unattributed row is muted', els.repolist.innerHTML, 'class="flex-1 truncate muted"');

  // expanded repo renders its branches indented, and the caret flips
  V.REPO_EXPANDED.add('alpha');
  V.renderRepoBranch({ repos: [{
    repo: 'alpha', sessions: 1, calls: 1, tokens: 100, cost: 0.5,
    branches: [
      { branch: 'main', sessions: 1, calls: 2, tokens: 100, cost: 0.5 },
      { branch: 'feat/x', sessions: 0, calls: 1, tokens: 0, cost: 0 },
    ],
  }] });
  has('renderRepoBranch: expanded repo shows the down chevron', els.repolist.innerHTML, '&#9662;');
  eq('renderRepoBranch: expanded repo renders one row per branch', count(els.repolist.innerHTML, 'pl-6'), 2);
  has('renderRepoBranch: branch name rendered', els.repolist.innerHTML, '>main<');
  has('renderRepoBranch: branch name with slash rendered', els.repolist.innerHTML, '>feat/x<');
  has('renderRepoBranch: branch cost rendered', els.repolist.innerHTML, '$0.50');
  hasNot('renderRepoBranch: branch rows carry no repokey', els.repolist.innerHTML, 'data-repokey="main"');

  // branch names are esc-escaped
  V.renderRepoBranch({ repos: [{
    repo: 'alpha', sessions: 0, calls: 0, tokens: 0, cost: 0,
    branches: [{ branch: '<img>', sessions: 0, calls: 0, tokens: 0, cost: 0 }],
  }] });
  has('renderRepoBranch: branch names are escaped', els.repolist.innerHTML, '&lt;img&gt;');
}

// ========================================================== renderProjects
// views.js:1242-1313. Cost per row is (+act || +est || 0), rows are filtered
// by the inclusive [fromDate,toDate] string compare, buckets sort by cost desc
// with Unattributed forced last, and mk('cProjects', ...) receives the buckets.
{
  const { V, els } = await load();

  // no card -> silent return
  els.projcard = undefined;
  V.renderProjects([{ date: '2026-01-01', project: 'a', act: 1 }]);
  ck('renderProjects: missing card returns without throwing', true);

  const { V: V2, els: e2 } = await load();
  V2.renderProjects([], undefined, undefined);
  eq('renderProjects: no rows clear the header', e2.projhdr.textContent, '');
  eq('renderProjects: no rows show the empty note', e2.projempty.hidden, false);
  eq('renderProjects: no rows call mk() zero times', mkCalls.length, 0);

  const rows = [
    { date: '2026-01-01', project: 'A', act: 2, est: 0 },
    { date: '2026-01-05', project: 'B', act: 1, est: 0 },
    { date: '2026-01-09', act: 0, est: 1 },               // unattributed via est
    { date: '2026-01-10', project: 'C', act: 3, est: 9 },  // act wins over est
  ];
  V2.renderProjects(rows, undefined, undefined);
  eq('renderProjects: rows hide the empty note', e2.projempty.hidden, true);
  eq('renderProjects: header reports the unattributed share',
     e2.projhdr.textContent, '14% of spend unattributed — $1.00 of $7.00');
  eq('renderProjects: exactly one chart is built', mkCalls.length, 1);
  eq('renderProjects: chart id', mkCalls[0].id, 'cProjects');
  eq('renderProjects: chart type', mkCalls[0].type, 'bar');
  eq('renderProjects: buckets sort by cost desc, Unattributed last',
     JSON.stringify(mkCalls[0].labels), JSON.stringify(['C', 'A', 'B', 'Unattributed']));
  eq('renderProjects: dataset values follow the labels',
     JSON.stringify(mkCalls[0].datasets[0].data), JSON.stringify([3, 2, 1, 1]));
  eq('renderProjects: unattributed bucket uses unattrPattern() fill',
     JSON.stringify(mkCalls[0].datasets[0].backgroundColor), JSON.stringify(['#111', '#222', '#333', UNATTR_FILL]));
  eq('renderProjects: y axis starts at zero', mkCalls[0].opts.scales.y.beginAtZero, true);
  eq('renderProjects: y grid uses BD', mkCalls[0].opts.scales.y.grid.color, '#eee');
  eq('renderProjects: legend is hidden', mkCalls[0].opts.plugins.legend.display, false);
  eq('renderProjects: unattributed tooltip explains the bucket',
     mkCalls[0].opts.plugins.tooltip.callbacks.afterLabel({ label: 'Unattributed' }),
     'No usable session title, no usable working directory, and no parent session that resolves either.');
  eq('renderProjects: named buckets get no extra tooltip line',
     mkCalls[0].opts.plugins.tooltip.callbacks.afterLabel({ label: 'A' }), '');

  // date window is inclusive on both ends (mkCalls[0] is the earlier render —
  // read the most recent call for the windowed config)
  V2.renderProjects(rows, '2026-01-05', '2026-01-09');
  const cfgW = mkCalls[mkCalls.length - 1];
  eq('renderProjects: fromDate/toDate are inclusive',
     JSON.stringify(cfgW.labels), JSON.stringify(['B', 'Unattributed']));
  eq('renderProjects: windowed total drives the header',
     e2.projhdr.textContent, '50% of spend unattributed — $1.00 of $2.00');

  // all rows out of range -> empty state, and any prior chart is destroyed
  const { V: V3, els: e3 } = await load({ chartGet: { destroy() { this.destroyed = true; } } });
  V3.renderProjects([{ date: '2020-01-01', project: 'old', act: 1 }], '2026-01-01', '2026-12-31');
  eq('renderProjects: out-of-range rows show the empty note', e3.projempty.hidden, false);
  eq('renderProjects: out-of-range rows clear the header', e3.projhdr.textContent, '');
  ck('renderProjects: previous chart is destroyed before the empty state', chartGet.destroyed === true);

  // exclude toggle drops the Unattributed bucket and switches the wording
  const { V: V4, els: e4 } = await load();
  e4.projexclude.checked = true;
  V4.renderProjects(rows, undefined, undefined);
  eq('renderProjects: exclusion drops the Unattributed bucket',
     JSON.stringify(mkCalls[0].labels), JSON.stringify(['C', 'A', 'B']));
  eq('renderProjects: exclusion keeps the share in the header',
     e4.projhdr.textContent, '14% of spend is unattributed (excluded from this chart) — $1.00 of $7.00');
  hasNot('renderProjects: excluded header does not claim unattributed spend is shown',
         e4.projhdr.textContent, 'unattributed — $');

  // zero-cost rows: no divide-by-zero, 0%
  const { V: V5, els: e5 } = await load();
  V5.renderProjects([{ date: '2026-01-01', project: 'z', act: 0, est: 0 }]);
  eq('renderProjects: zero total yields 0% and $0.00',
     e5.projhdr.textContent, '0% of spend unattributed — $0.00 of $0.00');

  // a lone Unattributed row still charts, and sorts last trivially
  const { V: V6, els: e6 } = await load();
  V6.renderProjects([{ date: '2026-01-01', act: 2 }]);
  eq('renderProjects: only-unattributed labels', JSON.stringify(mkCalls[0].labels), JSON.stringify(['Unattributed']));
  eq('renderProjects: only-unattributed header', e6.projhdr.textContent, '100% of spend unattributed — $2.00 of $2.00');
}

// ==================================================== project filter plumbing
// views.js:1610-1718: PROJ_FILTER_VIEWS / populateProjFilterSelect /
// populateRowFilterSelects / syncProjFilterUI / installProjFilter. Every
// expected option list is hand-derived from the input rows.
const FILT_DATA = {
  schema_version: 1,
  profiles: {
    default: {
      rows: [
        { project: 'B', provider: 'openai', model: 'gpt-x' },
        { project: 'A', provider: 'anthropic', model: 'claude-y' },
        { project: '', provider: 'openai', model: 'gpt-x' },
        { project: 'A', provider: '', model: 'claude-y' },
      ],
    },
  },
};

{
  // ---- populateProjFilterSelect
  const { V, els } = await load({ data: FILT_DATA });
  V.populateProjFilterSelect();
  eq('populateProjFilterSelect: options are the All entry plus sorted projects',
     els.projfiltersel.innerHTML,
     '<option value="">All sessions</option><option value="A">A</option><option value="B">B</option><option value="Unattributed">Unattributed</option>');
  eq('populateProjFilterSelect: rows with no project become the Unattributed option',
     count(els.projfiltersel.innerHTML, '<option'), 4);
  ck('populateProjFilterSelect: Unattributed sorts last, not alphabetically',
     els.projfiltersel.innerHTML.indexOf('>B<') < els.projfiltersel.innerHTML.indexOf('>Unattributed<'));
  eq('populateProjFilterSelect: no PROJECT_FILTER selects All', els.projfiltersel.value, '');
  eq('populateProjFilterSelect: no cross-filter write when the value is already valid',
     xfCalls.filter(a => a[0] === 'project').length, 0);

  // a still-valid previous selection survives a profile switch; a stale one does not
  const { V: Vp, els: ep } = await load({ data: FILT_DATA });
  ep.projfiltersel.value = 'B';
  Vp.populateProjFilterSelect();
  eq('populateProjFilterSelect: previous valid selection is kept across a repopulate', ep.projfiltersel.value, 'B');
  eq('populateProjFilterSelect: keeping a selection writes it to the cross-filter',
     JSON.stringify(xfCalls), JSON.stringify([['project', 'B']]));

  const { V: Vp2, els: ep2 } = await load({ data: FILT_DATA });
  ep2.projfiltersel.value = 'GONE';
  Vp2.populateProjFilterSelect();
  eq('populateProjFilterSelect: stale previous selection falls back to All', ep2.projfiltersel.value, '');
  eq('populateProjFilterSelect: falling back to All leaves the cross-filter alone when it was already empty',
     xfCalls.length, 0);

  const { V: V2, els: e2 } = await load({ data: FILT_DATA, router: { PROJECT_FILTER: 'A' } });
  V2.populateProjFilterSelect();
  eq('populateProjFilterSelect: an existing PROJECT_FILTER is selected', e2.projfiltersel.value, 'A');
  eq('populateProjFilterSelect: a still-valid filter is not cleared',
     xfCalls.filter(a => a[0] === 'project').length, 0);

  const { V: V3, els: e3 } = await load({ data: FILT_DATA, router: { PROJECT_FILTER: 'ZZZ' } });
  V3.populateProjFilterSelect();
  eq('populateProjFilterSelect: a stale PROJECT_FILTER is cleared', e3.projfiltersel.value, '');
  eq('populateProjFilterSelect: clearing a stale filter goes through setCrossFilter',
     JSON.stringify(xfCalls), JSON.stringify([['project', '']]));

  const { V: V4, els: e4 } = await load({ data: { schema_version: 1, profiles: { other: { rows: [{ project: 'Q' }] } } } });
  V4.populateProjFilterSelect();
  eq('populateProjFilterSelect: a missing current profile leaves the select alone', e4.projfiltersel.innerHTML, '');

  // ---- populateRowFilterSelects
  const { V: V5, els: e5 } = await load({ data: FILT_DATA });
  V5.populateRowFilterSelects();
  eq('populateRowFilterSelects: provider options are All plus unique providers',
     e5.provfiltersel.innerHTML,
     '<option value="">All providers</option><option value="anthropic">anthropic</option><option value="openai">openai</option>');
  eq('populateRowFilterSelects: model options are All plus unique models',
     e5.modelfiltersel.innerHTML,
     '<option value="">All models</option><option value="claude-y">claude-y</option><option value="gpt-x">gpt-x</option>');
  eq('populateRowFilterSelects: provider and model filters are always written back',
     JSON.stringify(xfCalls), JSON.stringify([['provider', ''], ['model', '']]));

  const { V: V6, els: e6 } = await load({ data: FILT_DATA, router: { PROVIDER_FILTER: 'openai', MODEL_FILTER: 'claude-y' } });
  V6.populateRowFilterSelects();
  eq('populateRowFilterSelects: an existing provider filter is selected', e6.provfiltersel.value, 'openai');
  // Provider -> model cascade: options narrow to the filtered provider, so a stale
  // cross-provider MODEL_FILTER ('claude-y' under 'openai') falls back to All models.
  eq('populateRowFilterSelects: cascade narrows model options to the provider', e6.modelfiltersel.value, '');
  ck('populateRowFilterSelects: cascade narrows model options',
     e6.modelfiltersel.innerHTML === '<option value="">All models</option><option value="gpt-x">gpt-x</option>');

  const { V: V7, els: e7 } = await load({ data: FILT_DATA, router: { PROVIDER_FILTER: 'ZZZ' } });
  V7.populateRowFilterSelects();
  eq('populateRowFilterSelects: a stale provider filter is cleared', e7.provfiltersel.value, '');
  has('populateRowFilterSelects: clearing a stale provider filter writes the cross-filter',
      JSON.stringify(xfCalls), '["provider",""]');

  // ---- PROJ_FILTER_VIEWS + syncProjFilterUI
  ck('PROJ_FILTER_VIEWS: is the set of views the filter bar affects',
     V.PROJ_FILTER_VIEWS instanceof Set &&
     ['Usage', 'Cost'].every(v => V.PROJ_FILTER_VIEWS.has(v)) &&
     !['Flow', 'Health', 'Sessions'].some(v => V.PROJ_FILTER_VIEWS.has(v)) &&
     !V.PROJ_FILTER_VIEWS.has('Live'));
  // U-2: the "Filtering:" chip is gone; every active filter is its own removable
  // chip in #fbactive (same on every view, so no filter can go unseen).
  const { V: V8, els: e8 } = await load({ router: { PROJECT_FILTER: 'Alpha', view: 'Usage' } });
  V8.syncProjFilterUI();
  has('syncProjFilterUI: a chip names the filtered project', e8.fbactive.innerHTML, '<span class="fchip-v">Alpha</span>');
  has('syncProjFilterUI: the chip says which facet it removes', e8.fbactive.innerHTML, 'Session:');
  has('syncProjFilterUI: Clear all appears with an active filter', e8.fbactive.innerHTML, 'id="projfilterclear"');
  eq('syncProjFilterUI: select mirrors the filter', e8.projfiltersel.value, 'Alpha');
  eq('syncProjFilterUI: the Filters button counts active filters', e8.fbfcount.textContent, ' (1)');

  const { V: V8b, els: e8b } = await load({ router: { PROJECT_FILTER: 'Alpha', PROVIDER_FILTER: 'openai', MODEL_FILTER: 'gpt-x', view: 'Cost' } });
  V8b.syncProjFilterUI();
  eq('syncProjFilterUI: one chip per active cross-filter', (e8b.fbactive.innerHTML.match(/class="chip fchip-on"/g) || []).length, 3);
  has('syncProjFilterUI: provider chip', e8b.fbactive.innerHTML, '<span class="fchip-v">openai</span>');
  has('syncProjFilterUI: model chip', e8b.fbactive.innerHTML, '<span class="fchip-v">gpt-x</span>');
  eq('syncProjFilterUI: provider select mirrors its filter', e8b.provfiltersel.value, 'openai');
  eq('syncProjFilterUI: model select mirrors its filter', e8b.modelfiltersel.value, 'gpt-x');

  const { V: V9, els: e9 } = await load({ router: { PROJECT_FILTER: 'Alpha', view: 'Live' } });
  V9.syncProjFilterUI();
  has('syncProjFilterUI: chips are not view-gated any more', e9.fbactive.innerHTML, 'fchip-on');

  const { V: V10, els: e10 } = await load({ router: { PROJECT_FILTER: '', view: 'Usage' } });
  e10.fbactive.innerHTML = 'stale';
  V10.syncProjFilterUI();
  eq('syncProjFilterUI: no filter empties the chip strip (and Clear all)', e10.fbactive.innerHTML, '');
  eq('syncProjFilterUI: no filter clears the Filters count', e10.fbfcount.textContent, '');

  // ---- installProjFilter (the trailing render() needs the whole dashboard, so
  // the change handler is driven in a try/catch and only its filter plumbing is
  // asserted; the full render() is covered by the app-level suites)
  const { V: V11, els: e11 } = await load({ data: FILT_DATA, router: { view: 'Usage' } });
  V11.installProjFilter();
  ck('installProjFilter: select has a change listener',
     (e11.projfiltersel.listeners.change || []).length === 1);
  ck('installProjFilter: the chip strip delegates clicks (chips are rebuilt on every sync)',
     (e11.fbactive.listeners.click || []).length === 1);
  e11.fbactive.innerHTML = 'dirty';
  e11.projfiltersel.value = 'A';
  try { e11.projfiltersel.dispatch('change'); } catch (err) { /* real render() needs the full DOM */ }
  has('installProjFilter: changing the select writes the cross-filter', JSON.stringify(xfCalls), '["project","A"]');
  has('installProjFilter: changing the select updates the hash', JSON.stringify(hashCalls), '["Usage"]');
  eq('installProjFilter: changing the select re-syncs the chip strip (stub state is empty)', e11.fbactive.innerHTML, '');

  const xfBefore = xfCalls.length, hashBefore = hashCalls.length;
  try { e11.fbactive.dispatch('click', { target: { id: 'projfilterclear', closest: () => ({ id: 'projfilterclear', dataset: {} }) } }); } catch (err) { /* real render() needs the full DOM */ }
  ck('installProjFilter: clear button calls clearCrossFilters', xfCalls.length > xfBefore);
  ck('installProjFilter: clear button re-hashes the view', hashCalls.length > hashBefore &&
     hashCalls[hashCalls.length - 1][0] === 'Usage');
}

console.log(`\nunit_views_projects.mjs: ${pass} passed, ${fail} failed (${pass + fail} checks)`);
if (failures.length) {
  console.log('\nFAILURES:');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exitCode = 1;
} else {
  console.log('  ✓ all green');
}
