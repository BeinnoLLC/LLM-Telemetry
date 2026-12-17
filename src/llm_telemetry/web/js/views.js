/**
 * Views: the analytics renderers (Home, Projects, Delegation, Health,
 * Ollama, Latency, Bandwidth, Unpriced, Re-send, Transfer). Each paints into its
 * own container and reads the profile payload.
 */
import {
  $, AC, AGE_CUTS, buildCuts, BD, MU, PAL, ago, colorOf, costCell, esc, escA, fade, fmt, fmtB, ic, icon, money, short, stampFreshness, trapFocus, trapTab,
} from './palette.js';
import { enhanceTable } from './table.js';
import { renderSkeleton, renderEmpty } from './state.js';
import { agg, charts, ctxSpark, current, mk, noLeg, olBar, sparkSvg } from './charts.js';
import { kindLogo, meterStat, renderLive, statHtml } from './live.js';
import { RT_SVG, RT_LOGO, rtColor } from './routerview.js';
import { renderLifeQuota } from './quotaview.js';
import {
  HOUR_RANGE, MODEL_FILTER, POWER, PROJECT_FILTER, PROVIDER_FILTER, clearCrossFilters, hourRowsFor, pickView, setCrossFilter, setHash, view,
} from './router.js';
import { COSTS_DATA, DATA, LOCAL_HOSTS, SCHEMA_VERSION, css } from './main.js';

export function schemaProblem(payload, name){
  if (!payload || typeof payload !== 'object') return `${name}: not a JSON object`;
  if (!('schema_version' in payload))
    return `${name} is a stale payload (no schema_version) — re-run \`llm-telemetry dashboard\``;
  if (payload.schema_version !== SCHEMA_VERSION)
    return `${name} has schema_version ${JSON.stringify(payload.schema_version)}, this page expects ${SCHEMA_VERSION} — re-run \`llm-telemetry dashboard\``;
  return '';
}
export function showSchemaError(msg){
  let el = document.getElementById('schemaerr');
  if (!el) {
    el = document.createElement('div');
    el.id = 'schemaerr';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;inset:0;z-index:var(--layer-alert);display:flex;align-items:center;'
      + 'justify-content:center;background:var(--bg);padding:24px';
    document.body.appendChild(el);
  }
  el.innerHTML = '<div class="card" style="max-width:640px;padding:24px;border-color:var(--z-bad)">'
    + '<div style="color:var(--z-bad);font-weight:600;font-size:var(--fs-lg);margin-bottom:8px">Payload version mismatch</div>'
    + '<div class="schemamsg" style="font-size:var(--fs-md);line-height:1.5"></div>'
    + '<div class="muted" style="font-size:var(--fs-xs);margin-top:12px">The dashboard refused to render rather than show '
    + 'numbers it cannot interpret.</div></div>';
  el.querySelector('.schemamsg').textContent = msg;
}
{
  const bad = schemaProblem(DATA, 'analytics-data.json');
  if (bad) {
    const go = () => { showSchemaError(bad); const b = document.getElementById('boot'); if (b) b.remove(); };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    throw new Error('schema mismatch: ' + bad);   // stop this script: nothing below may render
  }
}
{
  // COSTS_DATA (#192): collected separately from DATA, so it
  // carries its own schema_version and needs its own guard — a stale
  // pricing cache must not silently render as empty/wrong-shaped rows. An empty {}
  // (collector never ran / file missing) is NOT a schema mismatch: build_dashboard.py
  // falls back to {} on a missing file and the views' own "unavailable" states
  // already handle that gracefully — only a non-empty payload lacking/mismatching
  // schema_version is a real stale-payload error here.
  const isEmpty = (p) => !p || typeof p !== 'object' || Object.keys(p).length === 0;
  const bad = isEmpty(COSTS_DATA) ? '' : schemaProblem(COSTS_DATA, 'costs-data.json');
  if (bad) {
    const go = () => { showSchemaError(bad); const b = document.getElementById('boot'); if (b) b.remove(); };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    throw new Error('schema mismatch: ' + bad);
  }
}
// ---- Profile resolution (P5-04, #53) -------------------------------------
// Zero profiles is an actionable state, not a blank page: say which agent
// home was searched and how to point the tool elsewhere.
// flash(): one-line transient notice for guarded actions (#119 uses it when
// the last visible profile is protected from being switched off).
export function flash(msg){
  let f = document.getElementById('flash');
  if (!f){
    f = document.createElement('div');
    f.id = 'flash';
    f.setAttribute('role', 'status');
    f.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);'
      + 'z-index:var(--layer-modal);padding:8px 14px;border-radius:8px;border:1px solid var(--border);'
      + 'background:var(--card);color:var(--fg);font-size:var(--fs-sm);box-shadow:var(--lt-pop);'
      + 'opacity:0;transition:opacity .2s';
    document.body.appendChild(f);
  }
  f.textContent = msg;
  requestAnimationFrame(() => { f.style.opacity = '1'; });
  clearTimeout(flash._t);
  flash._t = setTimeout(() => { f.style.opacity = '0'; }, 2600);
}
{
  const res = DATA.resolution || {};
  if (!DATA.profiles || !Object.keys(DATA.profiles).length) {
    const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
    const why = res.mode === 'explicit-empty'
      ? `The config file${res.config_file ? ` (${esc(res.config_file)})` : ''} sets <code>"profiles": []</code>, which means read no profiles.`
      : `No profile with a state.db was found under <code>${esc(res.agent_home || '~/.hermes')}</code>.`;
    const failed = (res.failed || []).map(f =>
      `<li><b>${esc(f.name)}</b>: ${esc(f.reason)}</li>`).join('');
    const go = () => {
      const el = document.createElement('div');
      el.id = 'noprofiles';
      el.className = 'card';
      el.style.cssText = 'max-width:640px;margin:15vh auto;padding:24px;line-height:1.55';
      el.innerHTML = `<div style="font-size:var(--fs-lg);font-weight:650;margin-bottom:8px">No profiles to show</div>
        <div class="muted" style="font-size:var(--fs-md)">${why}</div>
        ${failed ? `<div style="margin-top:10px;font-size:var(--fs-md)">Unreadable:<ul style="margin:4px 0 0 18px;list-style:disc">${failed}</ul></div>` : ''}
        <div class="muted" style="font-size:var(--fs-sm);margin-top:12px">Point the tool at your agent with
        <code>LLM_TELEMETRY_AGENT_HOME=/path</code> or <code>"agent_home"</code> in the config, then re-run
        <code>llm-telemetry dashboard</code>.</div>`;
      document.body.appendChild(el);
      const b = document.getElementById('boot'); if (b) b.remove();
    };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
    throw new Error('no profiles');   // nothing below can render without one
  }
}
// Header summary: "3 profiles · 1 excluded · 1 unreadable", detail on click.
export function renderResolution(){
  const el = $('resinfo'); if (!el) return;
  const res = DATA.resolution || {};
  const n = Object.keys(DATA.profiles).filter(k => k !== 'All').length;
  const ex = res.excluded || [], bad = res.failed || [];
  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  const bits = [`${n} profile${n === 1 ? '' : 's'}`];
  if (ex.length) bits.push(`${ex.length} excluded`);
  if (bad.length) bits.push(`<span class="resbad">${bad.length} unreadable</span>`);
  el.innerHTML = `<button type="button" id="resbtn" class="resbtn${bad.length ? ' warn' : ''}"
      aria-expanded="false" title="How the profile list was built">${bad.length ? '&#9888; ' : ''}${bits.join(' · ')}</button>
    <div id="respop" class="respop card" hidden>
      <div class="lbl mb-1">Profiles</div>
      <div class="muted text-[length:var(--fs-xs)] mb-2">Agent home <code>${esc(res.agent_home || '—')}</code>${res.mode ? ` · ${esc(res.mode)}` : ''}</div>
      ${(res.discovered || []).length ? `<div class="text-[length:var(--fs-sm)]"><b>Discovered:</b> ${res.discovered.map(esc).join(', ')}</div>` : ''}
      ${(res.configured || []).length ? `<div class="text-[length:var(--fs-sm)]"><b>From config:</b> ${res.configured.map(esc).join(', ')}</div>` : ''}
      ${ex.length ? `<div class="text-[length:var(--fs-sm)]"><b>Excluded:</b> ${ex.map(e => `${esc(e.name)} <span class="muted">(${esc(e.reason)})</span>`).join(', ')}</div>` : ''}
      ${bad.length ? `<div class="text-[length:var(--fs-sm)] resbad mt-1"><b>Unreadable:</b><ul style="margin:2px 0 0 16px;list-style:disc">${bad.map(f => `<li>${esc(f.name)}: ${esc(f.reason)}</li>`).join('')}</ul></div>` : ''}
    </div>`;
  const btn = $('resbtn'), pop = $('respop');
  btn.onclick = e => { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); };
  document.addEventListener('click', e => { if (!el.contains(e.target)) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
}
export const PROV = {
  'anthropic':{icon:'✳'},
  'opencode-go':{icon:'◈'},
  'fireworks':{icon:'✦'},
  'openai-codex':{icon:'◉'},
  'local':{icon:'▣'},
  'moa':{icon:'⬡'},
  'cloud':{icon:'☁'},
  'ollama-cloud':{icon:'☁'},
  'nous':{icon:'◆'},
  'xai':{icon:'✕'}
};
// bg/fg resolve through the tokens at read time, so a theme switch is picked up.
for (const k in PROV){
  Object.defineProperties(PROV[k], {
    bg: {get(){return css(`--prov-${k}-bg`)}},
    fg: {get(){return css(`--prov-${k}-fg`)}},
  });
}
// Provider resolution order, strongest evidence first:
//   1. billing_base_url — the endpoint the call actually hit. Authoritative.
//   2. billing_provider — the config slot name ("custom" just means
//      OpenAI-compatible, so it is only trustworthy once the URL says nothing).
//   3. model-name shape — last resort for old rows with neither recorded.
// Guessing from the model name alone mislabelled Fireworks kimi-k3 as local,
// because it was routed through a custom-named slot.
export const LOCAL_RE = /^(qwen|gpt-oss|deepseek-r1|nemotron|llama|mistral|phi|gemma)/i;
// Ollama Cloud tags carry an explicit cloud marker ("kimi-k3:cloud",
// "qwen3-coder:480b-cloud", "gpt-oss:120b-cloud"). The marker is authoritative
// and must be tested BEFORE LOCAL_RE, because those same names match local hints
// and were rendering a LOCAL badge on hosted traffic.
export const CLOUD_SUFFIX = /(:|-|\.)cloud$/i;
export function provOf(p, model, url){
  const u=(url||'').toLowerCase();
  if(u){
    if(u.includes('fireworks.ai'))      return 'fireworks';
    if(u.includes('opencode.ai'))       return 'opencode-go';
    if(u.includes('api.anthropic.com')) return 'anthropic';
    if(u.includes('openai.com')||u.includes('chatgpt.com')) return 'openai-codex';
    if(u.includes('openrouter.ai'))     return 'openrouter';
    if(u.includes('nousresearch'))      return 'nous';
    // xAI's direct API (https://api.x.ai/v1) and Grok bots hitting grok.com.
    if(u.includes('api.x.ai')||u.includes('grok.com')) return 'xai';
    // Ollama Cloud (https://ollama.com/v1) is hosted, not LAN: match it before
    // the local patterns so it can never be mistaken for a self-hosted host.
    if(u.includes('ollama.com'))        return 'ollama-cloud';
    // LOCAL_HOSTS is injected from config.local_host_patterns, so self-hosted
    // URLs are recognised on any LAN instead of only the author's.
    if(LOCAL_HOSTS.some(h => u.includes(h))) return 'local';
  }
  const key=(p||'').toLowerCase().trim();
  if(key){
    // xAI name variants collapse to one provider key: 'xai', the OpenRouter
    // vendor slug 'x-ai', the domain 'x.ai' and bare 'grok' all mean Grok.
    if(key==='xai'||key==='x-ai'||key==='x.ai'||key==='grok') return 'xai';
    if(key!=='custom') return key;
  }
  const m=(model||'').toLowerCase();
  if(m.includes('fireworks')) return 'fireworks';
  if(CLOUD_SUFFIX.test(m)) return 'ollama-cloud';
  const isSlug = m.includes('/');
  if(!isSlug && LOCAL_RE.test(m)) return 'local';
  // Grok model names ('grok-4', 'grok-code-fast-1' after the x-ai/ vendor is
  // stripped, or the full 'x-ai/grok-…' slug) resolve to xAI.
  if(m.startsWith('grok')||m.includes('/grok')) return 'xai';
  if(m.includes('claude')) return 'anthropic';
  if(m.includes('glm')||m.includes('kimi')||m.includes('minimax')) return 'opencode-go';
  // Nous portal model families (Hermes, stepfun/step-*) — old rows recorded
  // neither provider nor base_url, so match the model name as a last resort.
  if(m.startsWith('stepfun/')||m.startsWith('step-')||m.includes('hermes-')) return 'nous';
  if(m.startsWith('gpt-')) return 'openai-codex';
  if(key==='custom') return 'local';
  // Nothing identified it, so it is remote — not local hardware. Defaulting to
  // 'local' here is what put a LOCAL badge on every unrecognised hosted model.
  return 'cloud';
}
export function provBadge(p){
  const key=(p||'').toLowerCase().trim();
  const s=PROV[key]||{icon:'○',bg:css('--lt-s14'),fg:MU};
  const fg=rtColor(s.fg);
  const bg=rtColor(s.bg);
  const rt = RT_LOGO[key] || {svg:'', mono:(key||'?').slice(0,2).toUpperCase(), c:s.fg || css('--prov-unknown'), name:key||'unknown'};
  const d = rt.svg && RT_SVG[rt.svg];
  const mark = d ? `<svg class="lvprovlogo" viewBox="0 0 24 24" aria-hidden="true" style="width:12px;height:12px;vertical-align:-2px;fill:${rtColor(rt.c)}"><path d="${d}"/></svg>` : `<span style="font-size:var(--fs-xs)">${s.icon}</span>`;
  return `<span class="text-[length:var(--fs-xs)] px-1.5 py-0.5 rounded inline-flex items-center gap-1"
    style="background:${bg};color:${fg};border:1px solid ${fg}33">
    ${mark}${key}</span>`;
}
// Chart-axis labels are plain strings, so a provider is shown as its unicode
// glyph prefixed to the model name: "◆ step-3.7-flash". rowsForModel lets a
// short model name resolve back to the provider that served it.
export let MODEL_PROV = {};
export function buildModelProv(rows){
  MODEL_PROV = {};
  (rows||[]).forEach(r=>{
    const sm = short(r.model);
    if(!MODEL_PROV[sm]) MODEL_PROV[sm] = provOf(r.provider, r.model, r.base_url);
  });
}
export function provIcon(sm){
  const key = MODEL_PROV[sm] || provOf('', sm, '');
  return (PROV[key]||{icon:'○'}).icon;
}
// Provider brand mark as an inline SVG (from routerview's RT_SVG), falling back
// to the unicode glyph when no brand mark exists. provKey overrides resolution:
// the jar balls need it because a depot/queue slot carries no model at all and
// must still show the Ollama logo (flow.js qtBallIcon).
export function provLogoSvg(sm, px, provKey){
  px = px || 14;
  const key = provKey || MODEL_PROV[sm] || provOf('', sm, '');
  const s = RT_LOGO[key] || {svg:'', mono:(key||'?').slice(0,2).toUpperCase(), c:'--prov-unknown', name:key||'unknown'};
  const d = s.svg && RT_SVG[s.svg];
  if (d) return `<svg class="lvprovlogo" viewBox="0 0 24 24" aria-hidden="true" style="width:${px}px;height:${px}px;vertical-align:-2px;fill:${rtColor(s.c)}"><path d="${d}"/></svg>`;
  return `<span style="color:${rtColor(s.c)};font-size:${Math.round(px*0.42)}px">${esc(s.mono)}</span>`;
}
// Prefix a provider glyph to a model label for chart axes/legends.
export function resendOf(r){
  const fresh = (+r.input_tokens||0) + (+r.cache_write_tokens||0);
  const sent  = fresh + (+r.cache_read_tokens||0);
  return {fresh, sent, x: fresh ? sent / fresh : null};
}
export function renderBandwidthPanel(p, inR){
  const card = $('bwpanel'); if (!card) return;
  const all = (p.bandwidth_daily || []);
  const S = all.filter(r => inR(r.date));
  if (!S.length){
    card.hidden = !all.length ? true : false;
    if (!all.length) return;
    $('bwpkpi').innerHTML = '<span class="muted text-[length:var(--fs-sm)]">No bandwidth recorded in this range.</span>';
    $('bwresend').innerHTML = ''; $('bwpsub').textContent = ''; $('bwpnote').textContent = '';
    return;
  }
  card.hidden = false;
  const days = [...new Set(S.map(r => r.date))].sort();
  const sum = (k, rs=S) => rs.reduce((a, r) => a + (+r[k]||0), 0);
  const up = sum('up_bytes'), down = sum('down_bytes');
  const lan = sum('lan_up_bytes') + sum('lan_down_bytes');
  const tot = resendOf({input_tokens:sum('input_tokens'), cache_read_tokens:sum('cache_read_tokens'),
                        cache_write_tokens:sum('cache_write_tokens')});
  const ratio = down ? up / down : null;
  const frozen = S.filter(r => r.frozen).length;
  const bpts = [...new Set(S.map(r => r.bytes_per_token))].sort();

  $('bwpsub').textContent = `${days.length} day${days.length===1?'':'s'} · estimated, not measured`;
  const tile = (v, l, sub) => `<div class="bwpt"><div class="bwpv">${v}</div><div class="bwpl">${l}</div>${sub?`<div class="muted bwps">${sub}</div>`:''}</div>`;
  $('bwpkpi').innerHTML = [
    tile(tot.x == null ? '—' : `${tot.x.toFixed(1)}&times;`, 'context re-send',
         'each fresh prompt token is sent this many times'),
    tile(ratio == null ? '—' : `${Math.round(ratio).toLocaleString()}:1`, 'upload : download',
         'a whole conversation goes up to get a reply back'),
    tile(`&uarr; ${fmtB(up)}`, 'internet upload', `&darr; ${fmtB(down)} download`),
    tile(fmtB(lan), 'LAN', 'local models · not metered'),
  ].join('');

  // Daily trend: internet up/down on the left axis, LAN as its own line so a
  // local-heavy day cannot inflate the metered picture.
  const by = d => S.filter(r => r.date === d);
  // Upload dwarfs download ~190:1, so on one axis download is an invisible
  // sliver. Upload gets the bars and the left axis; download and LAN get lines
  // on their own right axis, so each is legible and none is misread as zero.
  mk('cBwTrend', 'bar', days.map(d => d.slice(5)), [
    {label:'upload', data:days.map(d => sum('up_bytes', by(d))), backgroundColor:css('--c-amber'),
     borderRadius:2, yAxisID:'y', order:2},
    {label:'download', type:'line', data:days.map(d => sum('down_bytes', by(d))),
     borderColor:css('--c-sky'), backgroundColor:css('--c-sky'), pointRadius:3, tension:.3, yAxisID:'y1', order:1},
    {label:'LAN', type:'line', data:days.map(d => sum('lan_up_bytes', by(d)) + sum('lan_down_bytes', by(d))),
     borderColor:MU, backgroundColor:MU, borderDash:[4,3], pointRadius:2, tension:.3, yAxisID:'y1', order:1},
  ], {lgt:fmtB, plugins:{legend:{labels:{boxWidth:8}},
       tooltip:{callbacks:{title:c => days[c[0].dataIndex],
                           label:c => `${c.dataset.label}: ${fmtB(c.parsed.y)}`}}},
      scales:{x:{grid:{display:false}},
              y:{position:'left', grid:{color:BD}, title:{display:true, text:'upload', color:css('--c-amber'), font:{size:10}},
                 ticks:{maxTicksLimit:5, callback:v => fmtB(v)}},
              y1:{position:'right', grid:{display:false}, title:{display:true, text:'download · LAN', color:css('--c-sky'), font:{size:10}},
                  ticks:{maxTicksLimit:5, callback:v => fmtB(v)}}}});

  // Re-send per model, worst first. Flag anything well above the fleet median:
  // those are the candidates for shorter contexts or earlier compaction.
  const M = {};
  S.forEach(r => {
    const o = M[r.model] || (M[r.model] = {model:r.model, input_tokens:0, cache_read_tokens:0,
                                          cache_write_tokens:0, up:0, calls:0});
    o.input_tokens += +r.input_tokens||0; o.cache_read_tokens += +r.cache_read_tokens||0;
    o.cache_write_tokens += +r.cache_write_tokens||0; o.up += +r.up_bytes||0; o.calls += +r.calls||0;
  });
  const rows = Object.values(M).map(o => ({...o, ...resendOf(o)}))
    .filter(o => o.x != null && o.sent > 0).sort((a, b) => b.x - a.x);
  const xs = rows.map(o => o.x).sort((a, b) => a - b);
  const med = xs.length ? (xs.length % 2 ? xs[(xs.length-1)/2] : (xs[xs.length/2-1] + xs[xs.length/2]) / 2) : 0;
  const max = rows.length ? rows[0].x : 1;
  const TOP = 12;
  $('bwresend').innerHTML = !rows.length
    ? '<div class="muted text-[length:var(--fs-sm)]">No prompt tokens in range.</div>'
    : rows.slice(0, TOP).map(o => {
        const hot = med && o.x >= 2 * med;
        return `<div class="bwrrow${hot ? ' hot' : ''}" data-model="${short(o.model)}" data-x="${o.x.toFixed(2)}"
                  title="${o.sent.toLocaleString()} prompt tokens sent · ${o.fresh.toLocaleString()} fresh · ${o.calls.toLocaleString()} calls">
          <span class="bwrm truncate" style="color:${colorOf(short(o.model))}">${provLogoSvg(short(o.model))} ${short(o.model)}</span>
          <span class="bwrbar"><i style="width:${Math.max(2, 100 * o.x / max).toFixed(1)}%"></i></span>
          <span class="bwrx">${o.x.toFixed(1)}&times;</span>
          ${hot ? '<span class="bwrflag" title="At least 2x the fleet median">&#9650; high</span>' : '<span class="bwrflag"></span>'}
        </div>`;
      }).join('')
      + `<div class="muted text-[length:var(--fs-xs)] mt-1">fleet median ${med.toFixed(1)}&times;${rows.length > TOP ? ` · top ${TOP} of ${rows.length} models` : ''}</div>`;

  $('bwpnote').textContent =
    `Estimated from token counts × ${bpts.map(b => (+b).toFixed(2)).join(' / ')} bytes/token, ` +
    `not measured on the wire. ${frozen} of ${S.length} rows are frozen history: each keeps the ` +
    `constant it was computed with, so recalibrating never restates past days. ` +
    `Re-send = (input + cache read + cache write) ÷ (input + cache write).`;
}

// Local rows are electricity, not billing (P7-04, #68): a real figure with a
// visible "elec" marker, never "$0" or "free". Cents matter here — a local run
// is often a fraction of a dollar — so small values keep enough digits to be
// non-zero.
// Three states used to render identically as "$0.00" (P9-05, #82):
//   unpriced  -> no rate found, the real cost is unknown and NOT counted
//   local     -> electricity at your tariff, marked "elec" (P7)
//   free tier -> a published $0 SKU (OpenRouter ":free", OpenCode Zen free)
export function unpricedModels(rows){
  const by = {};
  rows.forEach(r => {
    const k = short(r.model);
    const o = by[k] || (by[k] = {calls: 0, priced: false});
    o.calls += r.calls || 0;
    if (r.priced || r.cost_class === 'local' || r.cost_class === 'free' || r.cost_class === 'preset') o.priced = true;
  });
  return Object.entries(by).filter(([, o]) => !o.priced && o.calls > 0)
    .sort((a, b) => b[1].calls - a[1].calls);
}
// ---- Notices: one toast + app-bar chip component ----------------------------
// A condition that needs a human glance but must not move the page (stale
// source, unpriced models, a failed refresh) is raised with notify(). The toast
// overlays the page once per condition signature; the chip stays in the app bar
// for as long as the condition holds, and clicking it reopens the toast.
const NOTICE_MS = {info: 6000, ok: 6000, warn: 10000};
const NOTICE_MAX = 3;
const NOTICES = {};   // id -> {n, seen, el, timer}
// LLMTELEMET-312: ONE positioning helper for every .qtip tooltip instance —
// the task-queue ball cards, the timeline #lntip and the Hive .hv-tip all
// place through here, so placement has exactly one code path.
//   opts.mode 'fit'    (default): search the spots around the anchor rect —
//              below the jar first, never covering its lid (opts.jar);
//   opts.mode 'above': bottom-aligned above the anchor's left edge (labels);
//   opts.mode 'follow': track a point (e.g. the cursor) opts.gap px down-right.
// The result always stays inside the viewport. Sets data-side + --ax/--ay for
// the .qtip arrow unless opts.arrow === false — arrow-less instances never get
// a data-side attribute, which is what keeps the arrow off them in CSS.
export function tipPlace(el, r, opts){
  opts = opts || {};
  const mode = opts.mode || 'fit', gap = opts.gap != null ? opts.gap : 8;
  const vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
  const w = el.offsetWidth || 240, hgt = el.offsetHeight || 80;
  let x, y, side = 'top';
  if (mode === 'follow'){
    x = Math.max(6, Math.min(r.left + gap, vw - w - 6));
    y = Math.max(6, Math.min(r.top + gap, vh - hgt - 6));
  } else if (mode === 'above'){
    x = Math.max(6, Math.min(r.left, vw - w - 6));
    y = Math.max(6, r.top - hgt - gap);
  } else {
    const jar = opts.jar;
    const lid = jar && jar.querySelector('.qt-lid');
    const lr = lid ? lid.getBoundingClientRect() : null;
    const cx = Math.max(6, Math.min(r.left + r.width / 2 - w / 2, vw - w - 6));
    const cy = Math.max(6, Math.min(r.top + r.height / 2 - hgt / 2, vh - hgt - 6));
    const jr = jar ? jar.getBoundingClientRect() : r;
    const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const spots = [[cx, jr.bottom + gap], [cx, jr.top - hgt - gap], [jr.right + gap, cy], [jr.left - w - gap, cy], [cx, r.bottom + gap], [cx, r.top - hgt - gap], [r.right + gap, cy], [r.left - w - gap, cy]];
    const fits = ([fx, fy]) => fx >= 6 && fy >= 6 && fx + w <= vw - 6 && fy + hgt <= vh - 6
      && !(lr && hits({ left: fx, top: fy, right: fx + w, bottom: fy + hgt }, lr));
    const at = Math.max(0, spots.findIndex(fits));
    const spot = spots.find(fits) || [cx, Math.max(6, Math.min(r.bottom + gap, vh - hgt - 6))];
    x = spot[0]; y = spot[1];
    side = ['bottom', 'top', 'right', 'left', 'bottom', 'top', 'right', 'left'][at];
  }
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  if (opts.arrow !== false){
    el.dataset.side = side;
    el.style.setProperty('--ax', Math.max(14, Math.min(w - 14, r.left + r.width / 2 - x)) + 'px');
    el.style.setProperty('--ay', Math.max(14, Math.min(hgt - 14, r.top + r.height / 2 - y)) + 'px');
  }
}
function noticeKey(id){ return 'lt.notice.' + id; }
function noticeGet(id){ try { return localStorage.getItem(noticeKey(id)); } catch (e) { return null; } }
function noticeSet(id, v){
  try { if (v == null) localStorage.removeItem(noticeKey(id)); else localStorage.setItem(noticeKey(id), v); } catch (e) { /* storage blocked */ }
}
function noticeEl(tag, cls, text){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function noticeClose(id, persist){
  const st = NOTICES[id];
  if (!st || !st.el) return;
  clearTimeout(st.timer);
  st.el.remove();
  st.el = null;
  if (persist) noticeSet(id, st.n.sig);
}
function noticeArm(id){
  const st = NOTICES[id];
  const ms = st && st.el ? NOTICE_MS[st.n.sev] : 0;
  clearTimeout(st && st.timer);
  if (ms) st.timer = setTimeout(() => noticeClose(id, false), ms);
}
// The stack sits 12px under the page header (title row + controls), so it never
// covers the header buttons; it follows the header as the page scrolls. On phones
// the CSS docks it to the bottom instead.
function noticePlace(){
  const box = document.getElementById('notices'), head = document.querySelector('.pagehead');
  if (!box || !head || !head.getBoundingClientRect) return;
  if (!box.dataset.placed){
    box.dataset.placed = '1';
    window.addEventListener('scroll', noticePlace, {passive: true});
    window.addEventListener('resize', noticePlace);
  }
  box.style.top = window.innerWidth <= 639 ? '' : (Math.max(head.getBoundingClientRect().bottom, 0) + 12) + 'px';
}
function noticeShow(id){
  const st = NOTICES[id], box = document.getElementById('notices');
  if (!st || !box) return;
  const n = st.n;
  noticeClose(id, false);
  const el = noticeEl('div', 'toast');
  el.dataset.sev = n.sev; el.dataset.notice = id;
  el.setAttribute('role', n.sev === 'error' ? 'alert' : 'status');
  const body = noticeEl('div', 'toast-body');
  body.append(noticeEl('p', 'toast-title', n.title), noticeEl('p', 'toast-text', n.text));
  if (n.action){
    const a = noticeEl('a', 'btn btn-sm', n.action.label);
    a.href = n.action.href;
    const acts = noticeEl('div', 'toast-actions');
    acts.append(a);
    body.append(acts);
  }
  const x = noticeEl('button', 'toast-x chip', '\u00d7');
  x.type = 'button'; x.setAttribute('aria-label', 'Dismiss');
  x.addEventListener('click', () => noticeClose(id, true));
  const ico = noticeEl('span', 'toast-ico', n.sev === 'ok' ? '\u2713' : n.sev === 'info' ? '\u24d8' : '\u26a0');
  ico.setAttribute('aria-hidden', 'true');
  el.append(ico, body, x);
  el.addEventListener('keydown', e => { if (e.key === 'Escape') noticeClose(id, true); });
  el.addEventListener('mouseenter', () => clearTimeout(st.timer));
  el.addEventListener('focusin', () => clearTimeout(st.timer));
  el.addEventListener('mouseleave', () => noticeArm(id));
  el.addEventListener('focusout', () => noticeArm(id));
  st.el = el;
  noticePlace();
  box.prepend(el);
  while (box.children.length > NOTICE_MAX) box.lastElementChild.remove();
  noticeArm(id);
}
function noticeChip(id){
  const st = NOTICES[id], bar = document.getElementById('noticechips');
  if (!st || !bar) return;
  let c = bar.querySelector(`[data-notice-chip="${id}"]`);
  if (!st.n.chip){ if (c) c.remove(); return; }
  if (!c){
    c = noticeEl('button', 'chip notice-chip');
    c.type = 'button'; c.dataset.noticeChip = id;
    c.addEventListener('click', () => noticeShow(id));
    bar.append(c);
  }
  c.dataset.sev = st.n.sev;
  c.textContent = '\u26a0 ' + st.n.chip;
  c.title = st.n.title;
}
// n: {id, sev: info|ok|warn|error, title, text, action?: {label, href}, sig, chip?}
// Re-raising the same id with the same sig only refreshes the chip; the toast
// pops again when sig changes, unless the user dismissed that exact sig.
export function notify(n){
  const st = NOTICES[n.id] || (NOTICES[n.id] = {seen: null, el: null, timer: 0});
  st.n = n;
  noticeChip(n.id);
  if (st.seen === n.sig) return;
  st.seen = n.sig;
  if (noticeGet(n.id) === n.sig) return;
  noticeShow(n.id);
}
export function clearNotice(id){
  const st = NOTICES[id];
  if (!st) return;
  noticeClose(id, false);
  const bar = document.getElementById('noticechips');
  const c = bar && bar.querySelector(`[data-notice-chip="${id}"]`);
  if (c) c.remove();
  noticeSet(id, null);
  delete NOTICES[id];
}
export function renderUnpriced(rows){
  const un = unpricedModels(rows);
  if (!un.length){ clearNotice('unpriced'); return 0; }
  const calls = un.reduce((s, [, o]) => s + o.calls, 0);
  const names = un.slice(0, 3).map(([m]) => m).join(', ') + (un.length > 3 ? ` +${un.length - 3} more` : '');
  notify({id: 'unpriced', sev: 'warn',
    title: `${un.length} model${un.length === 1 ? '' : 's'} ${un.length === 1 ? 'has' : 'have'} no price`,
    text: `Est. cost leaves out ${calls.toLocaleString()} calls (${names}), so it is too low.`,
    action: {label: 'Open Prices', href: '#/Prices'},
    sig: un.map(([m]) => m).sort().join(','), chip: `${un.length} unpriced`});
  return un.length;
}
// ---- Context re-send per session (P9-03, #80) ------------------------------
// Rows come from the collector (p.resend): calls, average prompt context per
// call, cache-read share, and re-sent cost priced by the same price_row() as
// the Cost view. Filtered by the date range on the session's last activity.
export const RESEND_MIN = 10;   // mirrors RESEND_MIN_CALLS in collect_analytics.py
export function renderResend(p, inR){
  const tbl = $('resendtbl'); if (!tbl) return;
  $('resendmin').textContent = RESEND_MIN;
  const day = ts => { const d = new Date(ts * 1000);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
  const rows = (p.resend || []).filter(r => r.calls >= RESEND_MIN && (!r.last || inR(day(r.last))));
  if (!rows.length){
    tbl.innerHTML = '<tr><td class="muted py-2">No session in this range has enough calls to average.</td></tr>';
    $('resendsub').textContent = '';
    return;
  }
  const total = rows.reduce((s, r) => s + (r.resend_usd || 0), 0);
  $('resendsub').textContent = `${rows.length} sessions · $${total.toFixed(2)} of re-sent context`;
  const mx = Math.max(...rows.map(r => r.resend_usd || 0), 0.01);
  const head = `<tr class="muted text-[length:var(--fs-xs)] uppercase tracking-wide">
    <th class="text-left py-1">Session</th><th class="text-left rsx">Model</th>
    <th class="text-right">Calls</th><th class="text-right rsx" title="Average prompt tokens per call: fresh input + cache write + cache read">Avg context</th>
    <th class="text-right" title="Share of prompt tokens served from cache">Cached</th>
    <th class="text-right">Re-sent cost</th><th class="rsx"></th></tr>`;
  tbl.innerHTML = head + rows.slice(0, 15).map(r => {
    const cost = r.cost_class === 'local' ? costCell(r.resend_usd, true) : '$' + (r.resend_usd || 0).toFixed(2);
    const name = esc(r.title || r.id);
    return `<tr class="resendrow" data-sid="${escA(r.id)}" style="border-top:1px solid var(--border)">
      <td class="py-1 pr-2 resendname" title="${escA(r.id)}">${name}</td>
      <td class="pr-2 rsx" style="white-space:nowrap">${provLogoSvg(short(r.model))} ${esc(short(r.model))}</td>
      <td class="text-right">${r.calls.toLocaleString()}</td>
      <td class="text-right rsx">${fmt(r.ctx_per_call)}</td>
      <td class="text-right">${r.cread_pct.toFixed(1)}%</td>
      <td class="text-right font-semibold">${cost}</td>
      <td class="pl-3 rsx" style="width:18%"><div style="height:4px;border-radius:2px;background:var(--accent);width:${Math.max(2, (r.resend_usd||0) / mx * 100)}%"></div></td>
    </tr>`;
  }).join('');
  enhanceTable(tbl, 'resendtbl');
}

export const ALERT_ICON = { critical: '&#9888;', warning: '&#9679;', info: '&#8505;' };
export const ALERT_COLOR = { get critical(){return css('--c-red')}, get warning(){return css('--c-gold')}, info: 'var(--accent)' };

// P10-10 (#98): renders exactly what the collector's alerts.build_alerts()
// already evaluated -- never recomputes a threshold client-side, so the
// card can't drift from the Python rule table.
export function renderAlerts(alerts){
  const card = $('alertscard');
  if (!alerts || !alerts.length){ card.hidden = true; return; }
  card.hidden = false;
  $('alertscount').textContent = `${alerts.length} item${alerts.length===1?'':'s'} need attention`;
  $('alertslist').innerHTML = alerts.map(a => `
    <div class="flex items-start gap-2 text-[length:var(--fs-sm)] py-1.5" style="border-bottom:1px solid var(--border)">
      <span style="color:${ALERT_COLOR[a.severity]||'var(--fg)'};flex:none" title="${esc(a.severity)}">${ALERT_ICON[a.severity]||'&#8226;'}</span>
      <span class="flex-1" title="${esc(a.why||'')}">${esc(a.message)}</span>
      ${a.target_view ? `<button class="chip" style="flex:none" onclick="pickView('${a.target_view}')">${esc(a.target_view)} &rarr;</button>` : ''}
    </div>`).join('');
}

// P10-12 (#100): Session finder. Pure matching logic (testable without a
// DOM), then a thin command-palette UI on top. Reads `session_index`
// exactly as the collector shipped it -- no client-side re-query, no
// full-text over message content (explicitly out of scope; see the
// modal's own footer note).


export function render(){
  const p = DATA.profiles[current];
  renderAlerts(p.alerts);
  populateProjFilterSelect();
  populateRowFilterSelects();
  syncProjFilterUI();
  const from = $('from').value, to = $('to').value;
  const inR = d => d && (!from || d>=from) && (!to || d<=to);
  // #129: an hour preset (1h/6h/12h) takes over row selection entirely —
  // real hour-grain data from p.hour_rows, filtered by wall-clock cutoff
  // rather than the date-string range the day presets use. The project
  // filter still composes on top, same as the day-range path below.
  const dateRows = HOUR_RANGE ? hourRowsFor(p, HOUR_RANGE) : p.rows.filter(r=>inR(r.date));
  // Cross-filters compose, in a fixed order (project -> provider -> model), so
  // the same three choices always select the same rows whichever order they
  // were picked in.
  const rows = dateRows.filter(r =>
    (!PROJECT_FILTER || (r.project || 'Unattributed') === PROJECT_FILTER) &&
    (!PROVIDER_FILTER || (r.provider || '') === PROVIDER_FILTER) &&
    (!MODEL_FILTER || r.model === MODEL_FILTER));
  // p.hours/p.sessions have no hour grain (day-only, like p.rows normally
  // is) — under an hour preset they're approximated by whichever CALENDAR
  // DAYS the cutoff touches, so the KPI cards (which read `rows` directly)
  // stay hour-precise while these secondary widgets stay close rather than
  // going blank.
  const hourTouchedDates = HOUR_RANGE ? new Set(dateRows.map(r=>r.date)) : null;
  const hours = HOUR_RANGE ? p.hours.filter(h=>hourTouchedDates.has(h.date)) : p.hours.filter(h=>inR(h.date));
  const sess  = HOUR_RANGE ? p.sessions.filter(s=>hourTouchedDates.has(s.date)) : p.sessions.filter(s=>inR(s.date));
  charts.forEach(c=>c.destroy()); charts=[];
  // Profile chip styling (size, hue) is owned entirely by tabs() (#121) — it
  // sets the on/off style inline per-profile. Re-styling [data-tab] here with
  // a flat tabon/taboff class used to stomp that on every render() call,
  // which fires on every tab click via pick() — the chip would flash from its
  // real 16px/hue treatment to a generic 12px on/off pair and back. #126.

  const calls=rows.reduce((s,r)=>s+r.calls,0), tok=rows.reduce((s,r)=>s+r.inp+r.outp,0);
  const cache=rows.reduce((s,r)=>s+r.cread,0);
  const market=rows.reduce((s,r)=>s+(r.market_value_usd||0),0);
  const elec=rows.reduce((s,r)=>s+(r.cost_class==='local'?(r.energy_usd||0):0),0);
  const nUnpriced = renderUnpriced(rows);
  const nsess=sess.reduce((s,r)=>s+r.sessions,0);
  const nd=new Set(rows.map(r=>r.date)).size;
  $('meta').textContent=`updated ${DATA.generated.replace('T',' ')}`;
  // #149: the header stamp ages the analytics payload itself, so a frozen
  // dashboard.html says so; amber/red only past the build-interval cuts.
  AGE_CUTS.dashboard = buildCuts(DATA.build_interval_s);
  const hf = stampFreshness($('meta'), DATA.generated, 'dashboard');
  if (hf && hf.age != null) $('meta').textContent = `updated ${ago(hf.age)} ago${hf.state === 'stale' ? ' \u00b7 stale' : ''}`;
  $('rangeinfo').textContent = HOUR_RANGE
    ? `last ${HOUR_RANGE}h · ${rows.length.toLocaleString('en-US')} rows`
    : `${nd} day${nd===1?'':'s'} · ${rows.length.toLocaleString('en-US')} rows`;
  // Success rate: successes + failures come from p.health (DB successes,
  // errors.log failures). One number over every model in this profile.
  const H = DATA.profiles[current].health || [];
  let okN=0, failN=0;
  H.forEach(h=>{ okN+=(h.ok||0); failN+=(h.fail||0); });
  const totCalls = okN+failN;
  const srate = totCalls ? (okN/totCalls*100) : null;

  // #11: cache hit rate — real data (cache_read vs. total prompt tokens
  // actually sent), a genuinely bounded 0-100% metric, so it earns a ring
  // like success rate.
  const promptIn = rows.reduce((s,r)=>s+r.inp,0);
  const cacheDenom = promptIn + cache;
  const cacheRate = cacheDenom ? (cache/cacheDenom*100) : null;

  // #11: 7-day trend for the unbounded counters, computed from the same
  // rows already loaded for this range (last 7 distinct dates present).
  const kdays=[...new Set(rows.map(r=>r.date))].sort().slice(-7);
  const callsSeries = kdays.map(d=>rows.filter(r=>r.date===d).reduce((s,r)=>s+r.calls,0));
  const tokSeries = kdays.map(d=>rows.filter(r=>r.date===d).reduce((s,r)=>s+r.inp+r.outp,0));
  // Sessions and Est. cost get the same real 7-day trend treatment as
  // calls/tokens: both are unbounded counters over the same date grain, so
  // they earn a sparkline for the same reason (a ring would fake a bound).
  const sessSeries = kdays.map(d=>sess.filter(r=>r.date===d).reduce((s,r)=>s+r.sessions,0));
  const costSeries = kdays.map(d=>rows.filter(r=>r.date===d).reduce((s,r)=>s+(r.market_value_usd||0),0));

  // The six totals share the live row's card anatomy (statHtml): no icons, one
  // sparkline colour, bounded percentages as a thin meter instead of a ring.
  const spark = v => sparkSvg(v, AC, {w: 160, h: 28});
  const range = `${nd} day${nd === 1 ? '' : 's'} in range`;
  const meterCard = (label, pct, warnAt, badAt) => {
    const m = meterStat(pct, {label, warnAt, badAt});
    return statHtml({label, value: pct == null ? '\u2014' : String(Math.round(pct)), unit: pct == null ? '' : '%',
      sub: m.word, subState: m.state || '', viz: m.viz});
  };
  const costSub = nUnpriced
    ? `excludes ${nUnpriced} unpriced model${nUnpriced === 1 ? '' : 's'}`
    : (elec > 0 ? `incl. ~${money(elec)} electricity` : 'market value');
  $('kpis').innerHTML=[
    statHtml({label:'API calls', value:calls.toLocaleString(), sub:range, viz:spark(callsSeries)}),
    statHtml({label:'Tokens', value:fmt(tok), sub:'input + output', viz:spark(tokSeries)}),
    meterCard('Cache hit rate', cacheRate, 60, 30),
    statHtml({label:'Sessions', value:nsess.toLocaleString(), sub:range, viz:spark(sessSeries)}),
    meterCard('Success rate', srate, 95, 80),
    statHtml({label:'Est. cost', value:'<span class="costpulse">'+(market?money(market):'$0.00')+'</span>', sub:costSub,
      subState:nUnpriced?'warn':'', viz:spark(costSeries)}),
  ].join('');

  // Live data is independent of the date filter — render it before the early
  // return, so an empty range never blanks the Live tab.
  renderLive();
  renderHome(inR);
  renderXfer(rows);
  renderHeatmap(p.heatmap);
  renderSessionsTree(p.sessions_tree);
  renderContext(p.context);
  // Live keeps its provider-headroom strip (DATA.quota), not the ledger.
  if (view === 'Life') renderLifeQuota();
  if (view === 'Prices') renderPrices();

  // Before the empty-range return: a range with no ledger rows must say so,
  // not keep showing the previous range's numbers.
  renderBandwidthPanel(p, inR);
  renderResend(p, inR);
  renderConcurrency(p.concurrency, from, to);
  renderLatency(p.latency);
  renderAttribution(p.attribution);
  renderProjects(dateRows, null, null);
  renderRepoBranch(p.repo_branch);

  if(!rows.length){
    // P4-09 (#46): an explicit empty state when a filter is why there are no
    // rows — not the generic "no data" a truly empty date range shows, so it is
    // obvious which of the three (or the range) to relax. Naming only the
    // project filter here meant a provider or model filter that matched nothing
    // blamed the date range instead (#130).
    const active = [
      PROJECT_FILTER && `project "${PROJECT_FILTER}"`,
      PROVIDER_FILTER && `provider "${PROVIDER_FILTER}"`,
      MODEL_FILTER && `model "${MODEL_FILTER}"`,
    ].filter(Boolean);
    $('tbl').innerHTML = active.length
      ? `<tr><td class="muted py-3">No data for ${esc(active.join(' + '))} in this range.</td></tr>`
      : '<tr><td class="muted py-3">No data in this range.</td></tr>';
    return;
  }

  buildModelProv(rows);

  const byM=agg(rows,r=>short(r.model),r=>r.calls).slice(0,10);
  mk('cModels','bar',byM.map(x=>ic(x[0])),[{data:byM.map(x=>x[1]),backgroundColor:byM.map(x=>colorOf(x[0])),borderRadius:3}],
    {indexAxis:'y',...noLeg,scales:{x:{grid:{color:BD}},y:{grid:{display:false}}}});

  const byT=agg(rows,r=>short(r.model),r=>r.inp+r.outp).slice(0,8);
  mk('cShare','doughnut',byT.map(x=>ic(x[0])),[{data:byT.map(x=>x[1]),backgroundColor:byT.map(x=>colorOf(x[0])),borderWidth:0}],
    {plugins:{legend:{position:'right',labels:{boxWidth:8,padding:6}}},cutout:'55%'});

  const days=[...new Set(rows.map(r=>r.date))].sort();
  mk('cDaily','line',days,[
    {label:'calls',data:days.map(d=>rows.filter(r=>r.date===d).reduce((s,r)=>s+r.calls,0)),
     borderColor:AC,backgroundColor:AC+'22',fill:true,tension:.3,yAxisID:'y'},
    {label:'tokens',data:days.map(d=>rows.filter(r=>r.date===d).reduce((s,r)=>s+r.inp+r.outp,0)),
     borderColor:PAL[1],tension:.3,yAxisID:'y1'}],
    {lgt:[v=>Math.round(v).toLocaleString(), fmt],plugins:{legend:{labels:{boxWidth:8}}},scales:{y:{position:'left',grid:{color:BD}},
     y1:{position:'right',grid:{display:false},ticks:{callback:v=>fmt(v)}}}});

  const bt=agg(rows,r=>r.task,r=>r.calls);
  mk('cTasks','bar',bt.map(x=>x[0]),[{data:bt.map(x=>x[1]),backgroundColor:PAL[2],borderRadius:3}],
    {...noLeg,indexAxis:'y',scales:{x:{grid:{color:BD}},y:{grid:{display:false}}}});

  // Cost by model — horizontal so long model names stay readable.
  const mc=agg(rows,r=>short(r.model),r=>r.market_value_usd||0).slice(0,8);
  mk('cModelCost','bar',mc.map(x=>ic(x[0])),[{data:mc.map(x=>+x[1].toFixed(4)),backgroundColor:mc.map(x=>colorOf(x[0])),borderRadius:3}],
    {...noLeg,indexAxis:'y',
     plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>' $'+(+c.raw).toFixed(2)}}},
     scales:{x:{grid:{color:BD},ticks:{callback:v=>'$'+v}},y:{grid:{display:false}}}});

  // Cost per category. `main` dwarfs the rest, so cost uses a log scale while
  // calls stay linear on the right axis — cheap-but-frequent work stays visible.
  const tcost=agg(rows,r=>r.task,r=>r.market_value_usd||0);
  const tcalls=Object.fromEntries(agg(rows,r=>r.task,r=>r.calls));
  const tl=tcost.map(x=>x[0]);
  mk('cTaskCost','bar',tl,[
     // Bars are translucent and explicitly ordered BEHIND the line: Chart.js
     // paints higher `order` first, so without this the opaque bars bury the
     // calls series wherever the two overlap.
     {label:'Est. cost',data:tcost.map(x=>+x[1].toFixed(4)),
      backgroundColor:fade(PAL[1],.42),
      borderColor:fade(PAL[1],.85),borderWidth:1,borderRadius:3,yAxisID:'y',order:2},
     {label:'Calls',type:'line',data:tl.map(t=>tcalls[t]||0),borderColor:PAL[4],backgroundColor:'transparent',
      borderWidth:2.5,pointRadius:3,pointBackgroundColor:PAL[4],
      pointBorderColor:css('--card'),pointBorderWidth:1.5,tension:.3,yAxisID:'y1',order:1}],
    {plugins:{legend:{labels:{boxWidth:8,padding:6}},
      tooltip:{callbacks:{label:c=>c.datasetIndex===0
        ? ' $'+(+c.raw).toFixed(2) : ' '+(+c.raw).toLocaleString()+' calls'}}},
     scales:{x:{grid:{display:false}},
       y:{type:'logarithmic',position:'left',grid:{color:BD},
          ticks:{callback:v=>'$'+(v>=1?v:(+v).toFixed(2))}},
       y1:{position:'right',grid:{display:false},ticks:{callback:v=>fmt(v)}}}});

  const hv=Array.from({length:24},(_,h)=>hours.filter(x=>x.hour===h).reduce((s,x)=>s+x.calls,0));
  mk('cHours','bar',Array.from({length:24},(_,h)=>String(h).padStart(2,'0')),
    [{data:hv,backgroundColor:PAL[4],borderRadius:2}],
    {...noLeg,scales:{x:{grid:{display:false}},y:{grid:{color:BD}}}});
  const bp=agg(rows,r=>provOf(r.provider,r.model,r.base_url),r=>r.calls);
  mk('cProv','doughnut',bp.map(x=>{const s=PROV[x[0]]||{icon:'○'};return s.icon+' '+x[0];}),[{data:bp.map(x=>x[1]),
      backgroundColor:bp.map(x=>(PROV[x[0]]||{fg:MU}).fg),borderWidth:0}],
    {plugins:{legend:{position:'right',labels:{boxWidth:8,padding:6}}},cutout:'55%'});

  // Provider distribution full-width chart (Usage tab top row)
  const bpd=agg(rows,r=>provOf(r.provider,r.model,r.base_url),r=>r.calls);
  mk('cProvDist','bar',bpd.map(x=>{const s=PROV[x[0]]||{icon:'○'};return s.icon+' '+x[0];}),[{
    data:bpd.map(x=>x[1]),
    backgroundColor:bpd.map(x=>(PROV[x[0]]||{fg:MU}).fg),
    borderRadius:4}],
    {...noLeg,indexAxis:'y',scales:{x:{grid:{color:BD},ticks:{callback:v=>v.toLocaleString()}},y:{grid:{display:false}}}});

  // Provider cost table (Cost tab)
  const ptbl=$('tblProv'); if(ptbl){
    const pCost={};
    rows.forEach(r=>{
      const k=provOf(r.provider,r.model,r.base_url);
      const o=pCost[k]||(pCost[k]={calls:0,tok:0,inp:0,outp:0,mkt:0,up:0,down:0,models:new Set()});
      o.calls+=r.calls;o.tok+=r.inp+r.outp;o.inp+=r.inp;o.outp+=r.outp;
      o.mkt+=(r.market_value_usd||0);o.models.add(short(r.model));
      // LAN and metered bytes are summed together here: this column answers
      // 'how much did this provider move', not 'what did it cost'.
      o.up+=(r.up_bytes||0)+(r.lan_up_bytes||0);
      o.down+=(r.down_bytes||0)+(r.lan_down_bytes||0);
    });
    const pmx=Math.max(...Object.values(pCost).map(v=>v.mkt),0.01);
    ptbl.innerHTML=`<tr class="muted text-[length:var(--fs-xs)] uppercase tracking-wide">
      <th class="text-left py-1.5">Provider</th><th class="text-right">Calls</th>
      <th class="text-right">Tokens</th>
      <th class="text-right" title="Estimated bytes sent to this provider. Derived from tokens, not measured.">&#8593; Up (est)</th>
      <th class="text-right" title="Estimated bytes received from this provider. Derived from tokens, not measured.">&#8595; Down (est)</th>
      <th class="text-right">Est. cost</th>
      <th class="text-right">Models</th><th class="text-left pl-3">Breakdown</th></tr>`+
    Object.entries(pCost).sort((a,b)=>b[1].mkt-a[1].mkt).map(([pr,v])=>{
      const s=PROV[pr]||{icon:'○',fg:MU};
      const barW=Math.max(2,v.mkt/pmx*100);
      return `<tr data-provider="${esc(pr)}" style="border-top:1px solid ${BD}">
        <td class="py-1.5">${provBadge(pr)}</td>
        <td class="text-right text-[length:var(--fs-xs)]">${v.calls.toLocaleString()}</td>
        <td class="text-right text-[length:var(--fs-xs)]">${fmt(v.tok)}</td>
        <td class="text-right text-[length:var(--fs-xs)] bwup">${fmtB(v.up)}</td>
        <td class="text-right text-[length:var(--fs-xs)] bwdown">${fmtB(v.down)}</td>
        <td class="text-right text-[length:var(--fs-xs)] font-semibold" style="color:${s.fg}">$${v.mkt.toFixed(2)}</td>
        <td class="text-right text-[length:var(--fs-xs)]">${v.models.size}</td>
        <td class="pl-3"><div style="height:5px;border-radius:2px;background:${s.fg};width:${barW}%;opacity:.7"></div></td>
      </tr>`;}).join('');
    enhanceTable(ptbl,'tblProv');
  }

  const t={};
  rows.forEach(r=>{const k=short(r.model)+'|'+provOf(r.provider,r.model,r.base_url);
    const o=t[k]||(t[k]={calls:0,tok:0,inp:0,outp:0,cache:0,cost:0,mkt:0,elec:0,up:0,down:0,local:false,priced:false,freetier:false,tasks:new Set()});
    o.calls+=r.calls;o.tok+=r.inp+r.outp;o.inp+=r.inp;o.outp+=r.outp;o.cache+=r.cread;o.cost+=(r.billed_usd||0);o.mkt+=(r.market_value_usd||0);o.up+=(r.up_bytes||0)+(r.lan_up_bytes||0);o.down+=(r.down_bytes||0)+(r.lan_down_bytes||0);if(r.cost_class==='local'){o.local=true;o.elec+=(r.energy_usd||0);}if(r.priced||r.cost_class==='local'||r.cost_class==='preset')o.priced=true;if(r.cost_class==='free')o.freetier=true;o.tasks.add(r.task);});
  const mx=Math.max(...Object.values(t).map(r=>r.calls),1);
  $('tbl').innerHTML=`<tr class="muted text-[length:var(--fs-xs)] uppercase tracking-wide">
    <th class="text-left py-1.5">Model</th><th class="text-left">Provider</th>
    <th class="text-right">Calls</th><th class="text-right">In</th><th class="text-right">Out</th>
    <th class="text-right">Cache</th>
    <th class="text-right" title="Estimated bytes uploaded. Tokens x 4.68, not measured. Includes cache reads: prefix caching re-sends the prompt.">&#8593; Up (est)</th>
    <th class="text-right" title="Estimated bytes downloaded. Tokens x 4.68, not measured.">&#8595; Down (est)</th>
    <th class="text-right">Est. cost</th>
    <th class="text-left pl-3">Tasks</th></tr>`+
    Object.entries(t).sort((a,b)=>b[1].calls-a[1].calls).map(([k,v])=>{const [m,pr]=k.split('|');
      return `<tr data-model="${esc(m)}" data-cost="${v.local?'local':'other'}" style="border-top:1px solid ${BD}"><td class="py-1.5"><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${colorOf(m)};margin-right:6px"></span>${provLogoSvg(short(m))}<span class="text-[length:var(--fs-md)] font-semibold" style="color:${colorOf(m)}">${m}</span></td>
        <td>${provBadge(pr)}</td>
        <td class="text-right">${v.calls.toLocaleString()}</td><td class="text-right">${fmt(v.inp)}</td><td class="text-right">${fmt(v.outp)}</td>
        <td class="text-right">${fmt(v.cache)}</td>
        <td class="text-right bwup">${fmtB(v.up)}</td>
        <td class="text-right bwdown">${fmtB(v.down)}</td>
        <td class="text-right">${costCell(v.mkt, v.local, v.freetier ? 'freetier' : (!v.priced && !v.local) ? 'unpriced' : '')}</td>
        <td class="pl-3"><div style="height:4px;border-radius:2px;background:${colorOf(m)};width:${Math.max(3,v.calls/mx*100)}%"></div>
        <span class="text-[length:var(--fs-xs)] muted">${[...v.tasks].join(', ')}</span></td></tr>`;}).join('');
  enhanceTable($('tbl'),'tbl');
}

export let XF_SEEN = false;

// ---- Export CSV (#148) ---------------------------------------------------
// The per-model table could only leave the page as a screenshot. This exports
// what is on screen, read back from the rendered table, so the file can never
// contain a row the user cannot see or miss one they can — the row count is the
// rendered row count by construction, not by a second copy of the filter logic.
//
// RFC 4180: a value containing a comma, a quote or a newline is wrapped in
// quotes with its own quotes doubled; CRLF between records; the header row is
// always written, so an empty range still produces a valid file.
export function tblCsv(header, rows){
  const cell = v => {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const line = a => (a || []).map(cell).join(',');
  return [line(header)].concat((rows || []).map(line)).join('\r\n') + '\r\n';
}

// A table may declare <thead>/<tbody>, or be flat like #tbl where the first row
// is the header. Both shapes read the same way: visible cell text, whitespace
// collapsed, so a wrapped cell does not smuggle newlines into the CSV.
export function tableToRows(tbl){
  const txt = el => ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  if (!tbl || !tbl.querySelectorAll) return {header: [], rows: []};
  let head = Array.from(tbl.querySelectorAll('thead tr:first-child th, thead tr:first-child td'));
  let body = Array.from(tbl.querySelectorAll('tbody tr'));
  if (!head.length){
    const all = Array.from(tbl.querySelectorAll('tr'));
    head = all.length ? Array.from(all[0].querySelectorAll('th,td')) : [];
    body = all.slice(1);
  }
  return {header: head.map(txt),
          rows: body.map(tr => Array.from(tr.querySelectorAll('th,td')).map(txt))};
}

export function csvFilename(from, to){
  const clean = v => String(v == null || v === '' ? 'all' : v).replace(/[^\w.-]+/g, '-');
  return `llm-telemetry-models-${clean(from)}_${clean(to)}.csv`;
}

// Returns the number of data rows written, so the count is assertable without a
// browser. No fetch: the rows are already in the page.
export function exportTableCsv(tbl, from, to){
  const T = tableToRows(tbl === undefined ? $('tbl') : tbl);
  const csv = tblCsv(T.header, T.rows);
  const range = {
    from: from === undefined ? (($('from') || {}).value || '') : from,
    to: to === undefined ? (($('to') || {}).value || '') : to,
  };
  const name = csvFilename(range.from, range.to);
  if (typeof Blob !== 'undefined' && typeof document !== 'undefined' && document.createElement){
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    (document.body || document.body === null) && document.body.appendChild(a);
    a.click();
    a.remove && a.remove();
    URL.revokeObjectURL(url);
  }
  return {rows: T.rows.length, columns: T.header.length, filename: name, csv};
}

document.addEventListener('click', e => {
  if (e.target && e.target.id === 'csvexport') exportTableCsv();
});

export function renderXfer(rows){
  const card = $('xfercard'); if (!card) return;
  const R = rows || [];
  let up = 0, down = 0, lanUp = 0, lanDown = 0;
  R.forEach(r => {
    up += +r.up_bytes || 0;
    down += +r.down_bytes || 0;
    lanUp += +r.lan_up_bytes || 0;
    lanDown += +r.lan_down_bytes || 0;
  });
  // #114 (same class as the host card): a refresh that momentarily carries no
  // byte rows must not blank this card — the numbers from the previous round
  // are still true. Only hide it while nothing has EVER been seen; keep the
  // totals on screen through a transient empty payload.
  if (!(up + down + lanUp + lanDown)){
    if (!XF_SEEN){ card.hidden = true; }
    return;
  }
  XF_SEEN = true;
  card.hidden = false;

  // Ratio is the headline finding: upload dwarfs download because prompts are
  // re-sent in full on every call while completions are small.
  const ratio = down > 0 ? (up / down) : null;
  $('xfertot').innerHTML =
    `<span class="bwleg"><span class="bwarrow bwup">&uarr;</span>
       <span class="text-[length:var(--fs-lg)] font-semibold">${fmtB(up)}</span>
       <span class="muted text-[length:var(--fs-xs)] uppercase tracking-wide">up</span></span>
     <span class="bwleg"><span class="bwarrow bwdown">&darr;</span>
       <span class="text-[length:var(--fs-lg)] font-semibold">${fmtB(down)}</span>
       <span class="muted text-[length:var(--fs-xs)] uppercase tracking-wide">down</span></span>`
    + (ratio ? `<span class="muted text-[length:var(--fs-xs)]">${ratio.toFixed(0)}:1</span>` : '');

  // LAN disclosed separately and never folded into the metered total: bytes to
  // a box on your own network cost nothing, so mixing them would overstate
  // what you actually paid to move.
  const bits = [];
  if (lanUp || lanDown) bits.push(`LAN ${fmtB(lanUp + lanDown)} (not metered)`);
  $('xfernote').textContent = bits.join(' \u00b7 ');
}

// Home cards. Each stat is DERIVED from the loaded payload — a hardcoded
// number on a landing page is a lie with a long shelf life. Cards are anchors
// so middle-click and keyboard both work; the click handler routes in-page.
export function renderHome(inR){
  const box = $('homecards'); if (!box) return;
  if (!DATA.profiles || !DATA.profiles[current]) {
    renderEmpty(box, {icon: '\u2205', message: 'No telemetry for this profile yet.'});
    return;
  }
  const p = DATA.profiles[current] || {};
  // inR is render()'s date-range predicate, passed in rather than reached for:
  // it is a local of render(), so calling it from here failed with a
  // ReferenceError and silently left the card grid empty.
  const pass = typeof inR === 'function' ? inR : () => true;
  const rows = (p.rows || []).filter(r => pass(r.date));

  const sum = (f) => rows.reduce((a, r) => a + (+f(r) || 0), 0);
  const models = new Set(rows.map(r => short(r.model)));
  const cost = sum(r => r.market_value_usd);
  const calls = sum(r => r.calls);
  const upB = sum(r => (+r.up_bytes || 0) + (+r.lan_up_bytes || 0));
  const downB = sum(r => (+r.down_bytes || 0) + (+r.lan_down_bytes || 0));

  // LST-179: single data table of homecards (title/value/blurb/route) instead
  // of positional tuples. Each row carries the derived stat it already used.
  const cards = [
    {title:'Live', icon:icon('swap'), color:AC, blurb:'Task queue, workers and provider headroom right now',
      value:models.size + (models.size === 1 ? ' model' : ' models'), route:'Life', href:'life'},
    {title:'Usage', icon:icon('layers'), color:PAL[1], blurb:'Calls and tokens over time',
      value:fmt(calls) + ' calls', route:'Usage'},
    {title:'Cost', icon:icon('dollar'), color:PAL[4], blurb:'What the traffic is worth at public rates',
      value:'$' + cost.toFixed(2), route:'Cost'},
    {title:'Activity', icon:icon('grid'), color:PAL[2], blurb:'Per-model table and the activity calendar',
      value:rows.length + ' rows', route:'Detail'},
    {title:'Settings', icon:icon('cog'), color:MU, blurb:'Electricity tariff and hardware behind local cost',
      value:'$' + (+POWER.tariff.electricity_rate_kwh) + ' / kWh', route:'Settings'},
  ];

  // LST-178: each strip card is one compact row (icon, title, headline value,
  // one-line blurb) with the same derived stats as before. rel on every link.
  // LST-179: render from the single data table above (title/value/blurb/route).
  const xc = (c) => `
    <a class="card xcard homecard" href="#/${c.href || c.route.toLowerCase()}" rel="noopener noreferrer" data-gohome="${c.route}"${c.sec ? ` data-sec="${c.sec}"` : ''} title="${escA(c.blurb)}">
      <span class="kpi-badge" style="background:color-mix(in srgb,${c.color} 14%,var(--card));color:${c.color};box-shadow:inset 0 0 0 1px color-mix(in srgb,${c.color} 30%,transparent)">
        <span class="hc-ico" aria-hidden="true">${c.icon}</span></span>
      <span class="xp-body">
        <span class="xp-row"><span class="xp-title">${c.title}</span><span class="hc-stat">${c.value}</span></span>
        <span class="xp-blurb">${c.blurb}</span>
      </span>
    </a>`;
  let html = cards.map(xc).join('');

  // Bandwidth: both directions together, labelled "est." — a derived number
  // that looks measured is the failure this project guards against.
  html += xc({title:'Bandwidth (est.)', icon:icon('updown'), color:PAL[0],
    blurb:'Estimated from tokens, not measured',
    value:`<span class="bwup">\u2191 ${fmtB(upB)}</span><span class="muted" style="font-weight:400"> / </span><span class="bwdown">\u2193 ${fmtB(downB)}</span>`,
    route:'Usage', href:'usage?s=bandwidth', sec:'bwpanel'});

  // Models: the OpenRouter-sourced price list (the in-app Prices view).
  html += xc({title:'Models', icon:icon('scale'), color:PAL[8],
    blurb:'Per-million-token rates &amp; spend, refreshed from OpenRouter', value:'per 1M tokens', route:'Prices', href:'prices'});

  box.innerHTML = html;
  // Route in-page instead of relying on the hash alone, so a card works even
  // before the router has attached.
  box.querySelectorAll('[data-gohome]').forEach(a => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      pickView(a.dataset.gohome);
      if (a.dataset.sec) document.getElementById(a.dataset.sec)?.scrollIntoView?.({block: 'start'});
    });
  });
}

// Which models a live session used (#107). The row used to say "4 models used"
// with no names, and that count ignored helper tasks (compression, approval,
// title generation) that also spend tokens. L.models comes from collect_live.
export const liveModelsOpen = new Set();   // survives the 5s re-render
export function modelsOf(L){ return Array.isArray(L.models) ? L.models : []; }
export function modelsBadge(L){
  const ms = modelsOf(L);
  if (ms.length < 2) return (L.nmodels||0) > 1
    ? `<div class="muted text-[length:var(--fs-xs)]">${L.nmodels} models used</div>` : '';
  const main = ms.filter(m => m.main).length;
  const tip = ms.map(m => `${short(m.model)} (${m.tasks.join(', ')})`).join('\n');
  const open = liveModelsOpen.has(L.id);
  return `<button type="button" class="lmbtn muted text-[length:var(--fs-xs)]" data-lm="${esc(L.id)}"
     aria-expanded="${open}" title="${esc(tip)}">${ms.length} models used`
    + (main < ms.length ? ` (${main} main, ${ms.length - main} helper)` : '')
    + ` ${open ? '\u25B4' : '\u25BE'}</button>`;
}
// Which metric the share bar divides up. Tokens is the default because one
// call is not one unit of work: in a real session claude-opus-5 had 1,003 calls
// but 150M tokens, while a helper had 26 calls and 341k. Calls alone would make
// those look comparable.
export let lmMetric = 'tokens';
export const LM_METRIC = {
  tokens: {label: 'tokens', of: m => (+m.in_tok||0) + (+m.out_tok||0), fmt: v => fmt(v)},
  calls:  {label: 'calls',  of: m => (+m.calls||0),                     fmt: v => fmt(v)},
};

// Proportional share of the session, one segment per model, coloured with the
// same palette as the model name so the bar and the row read as one thing.
export function modelsShare(ms, cur){
  const M = LM_METRIC[lmMetric] || LM_METRIC.tokens;
  const vals = ms.map(M.of);
  const tot = vals.reduce((a, b) => a + b, 0);
  if (!tot) return '';
  const segs = ms.map((m, i) => {
    const pct = vals[i] / tot * 100;
    if (pct <= 0) return '';
    const nm = short(m.model);
    // A model with real usage must stay visible even at 0.2%: min-width keeps
    // a sliver on screen rather than silently dropping it from the picture.
    return `<span class="lmseg" style="width:${pct.toFixed(3)}%;background:${colorOf(nm)}"
       title="${esc(nm)} — ${M.fmt(vals[i])} ${M.label} (${pct.toFixed(1)}%)"></span>`;
  }).join('');
  const legend = ms.map((m, i) => {
    const nm = short(m.model), pct = vals[i] / tot * 100;
    const icon = provLogoSvg(nm);
    return `<span class="lmkey${nm === cur ? ' cur' : ''}">`
      + `<span class="lmdot" style="background:${colorOf(nm)}"></span>${icon ? icon + ' ' : ''}${esc(nm)}`
      + `<span class="muted"> ${pct < 0.1 && pct > 0 ? '<0.1' : pct.toFixed(1)}%</span></span>`;
  }).join('');
  return `<div class="lmbar" role="img"
      aria-label="share of ${M.label} per model">${segs}</div>
    <div class="lmlegend">${legend}</div>`;
}

export function modelsPanel(L){
  const ms = modelsOf(L);
  if (ms.length < 2 || !liveModelsOpen.has(L.id)) return '';
  const cur = short(L.model);
  const M = LM_METRIC[lmMetric] || LM_METRIC.tokens;
  const vals = ms.map(M.of);
  const max = Math.max(...vals, 1);
  const rows = ms.map((m, i) => {
    const nm = short(m.model);
    // Per-row bar scaled to the BIGGEST model, not to the total: it answers
    // "how does this one compare with the heaviest", which is what the eye is
    // doing when it scans a column of numbers.
    const w = vals[i] / max * 100;
    return `<tr><td><span style="color:${colorOf(nm)}">\u25CF</span> ${esc(nm)}`
      + (nm === cur ? ' <span class="muted">(now)</span>' : '') + `</td>`
      + `<td>${provBadge(provOf('', m.model, m.base_url))}</td>`
      + `<td class="muted">${m.tasks.map(esc).join(', ')}</td>`
      + `<td class="lmcell"><span class="lmrowbar" style="width:${w.toFixed(2)}%;`
      + `background:${colorOf(nm)}"></span></td>`
      + `<td class="num">${fmt(m.calls)}</td>`
      + `<td class="num">${fmt(m.in_tok)} / ${fmt(m.out_tok)}</td>`
      + `<td class="num muted">${m.last ? ago(Math.max(0, Date.now()/1000 - m.last)) + ' ago' : ''}</td></tr>`;
  }).join('');
  const toggle = Object.keys(LM_METRIC).map(k =>
    `<button type="button" class="lmmet${k === lmMetric ? ' on' : ''}" data-lmmet="${k}">`
    + `${LM_METRIC[k].label}</button>`).join('');
  return `<div class="lmpanel" data-lmp="${esc(L.id)}">
    <div class="lmhead"><span class="muted">share of</span>${toggle}</div>
    ${modelsShare(ms, cur)}
    <table>
    <thead><tr><th>Model</th><th>Provider</th><th>Used for</th><th>Share</th><th class="num">Calls</th>
    <th class="num">Tokens in / out</th><th class="num">Last used</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}
document.addEventListener('click', e => {
  const mt = e.target.closest && e.target.closest('[data-lmmet]');
  if (mt) { lmMetric = mt.dataset.lmmet; renderLive(); return; }
  const b = e.target.closest && e.target.closest('[data-lm]');
  if (!b) return;
  const id = b.dataset.lm;
  liveModelsOpen.has(id) ? liveModelsOpen.delete(id) : liveModelsOpen.add(id);
  renderLive();
});

// P9-06 (#83): concurrency band. `hours` here is DATA.profiles[current]'s
// hour-keyed concurrency list, already scoped to the selected date range by
// render() (matching how cDaily/cHours are filtered) — this function does
// no range filtering of its own.
export function renderConcurrency(concurrency, fromDate, toDate){
  const card = $('conccard'), empty = $('concempty'), peakEl = $('concpeak');
  if (!card) return;
  const inR = h => {
    const d = h.hour.slice(0, 10);
    return (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
  };
  const rows = (concurrency || []).filter(inR).sort((a, b) => a.hour < b.hour ? -1 : 1);

  if (!rows.length){
    // "Empty range renders an empty state, not a broken axis" — destroy any
    // stale chart bound to the canvas rather than leaving Chart.js holding
    // axes for zero data points.
    const el = $('cConcurrency');
    const prev = el && (typeof Chart.getChart === 'function') ? Chart.getChart(el) : null;
    if (prev) { try { prev.destroy(); } catch(_){} }
    empty.hidden = false;
    peakEl.textContent = '';
    return;
  }
  empty.hidden = true;

  let peak = {total: -1, hour: null, top: 0, sub: 0};
  rows.forEach(r => {
    const total = r.top + r.sub;
    if (total > peak.total) peak = {total, hour: r.hour, top: r.top, sub: r.sub};
  });
  peakEl.innerHTML = `Peak: <b>${peak.total}</b> concurrent session${peak.total===1?'':'s'} ` +
    `(${peak.top} top-level, ${peak.sub} subagent) at <b>${esc(peak.hour)}</b>`;

  // Queue depth has no stored history (the Ollama poller only ever samples
  // "right now"), so it renders as a single dashed reference line at the
  // CURRENT total across hosts rather than a fabricated series — labelling
  // it "now" makes that scope explicit instead of implying a real trend.
  const hosts = (DATA.ollama && DATA.ollama.hosts) || [];
  const queueNow = hosts.reduce((s, h) => s + Math.max(0, (+h.queue || 0)), 0);

  mk('cConcurrency', 'bar', rows.map(r => r.hour.slice(5)),
    [
      {label: 'top-level', data: rows.map(r => r.top), backgroundColor: AC, stack: 's'},
      {label: 'subagent', data: rows.map(r => r.sub), backgroundColor: PAL[2], stack: 's'},
      {label: 'queue depth (now)', data: rows.map(() => queueNow), type: 'line',
       borderColor: css('--c-red'), borderDash: [4, 3], pointRadius: 0, fill: false, yAxisID: 'y'},
    ],
    {lgt: v => Math.round(v).toLocaleString(), plugins: {legend: {labels: {boxWidth: 8}}},
     scales: {x: {grid: {color: BD}}, y: {grid: {color: BD}, beginAtZero: true}}});
}

// P4-04 (#41): a small diagonal-hatch canvas pattern, used as the
// Unattributed bar's fill instead of a plain color. This is the a11y
// requirement from the ticket ("visually distinguishable without relying
// on colour alone") — a colorblind reader or a grayscale printout still
// sees the hatch texture even if the color itself is indistinguishable
// from a real project's bar.
export let _unattrPattern = null;
export function resetUnattrPattern(){
  _unattrPattern = null;
}
export function unattrPattern(){
  if (_unattrPattern) return _unattrPattern;
  const c = document.createElement('canvas');
  c.width = 8; c.height = 8;
  const ctx = c.getContext('2d');
  // jsdom's test environment has no real canvas backend — getContext()
  // returns null there. Fall back to a flat muted color so tests exercise
  // the rest of renderProjects() instead of crashing on a null context;
  // check_projects_card.js still asserts the Unattributed bar uses a
  // DIFFERENT fill style than any real project's PAL color.
  if (!ctx) return css('--lt-s50');
  ctx.fillStyle = css('--lt-s35');
  ctx.fillRect(0, 0, 8, 8);
  ctx.strokeStyle = css('--lt-s90');
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 8); ctx.lineTo(8, 0);
  ctx.moveTo(-2, 2); ctx.lineTo(2, -2);
  ctx.moveTo(6, 10); ctx.lineTo(10, 6);
  ctx.stroke();
  _unattrPattern = ctx.createPattern(c, 'repeat');
  return _unattrPattern;
}

export const UNATTR_LABEL = 'Unattributed';

// P10-05 (#93): latency — model-response time as the user experiences it.
// Renders the payload the collector already computed (percentiles are
// computed server-side in latency.py, independently unit-tested there);
// this function is presentation only.
export function renderLatency(lat){
  const card = $('latcard');
  if (!card) return;
  const byModel = (lat && lat.by_model) || {};
  const byEndpoint = (lat && lat.by_endpoint) || {};
  if (!Object.keys(byModel).length){ card.hidden = true; return; }
  card.hidden = false;

  const row = (name, b, isModel) => {
    const tokS = b.tok_s != null ? `${b.tok_s.toFixed(1)} tok/s` : '';
    const logo = isModel ? provLogoSvg(short(name)) : '';
    return `<div class="flex items-center gap-2 text-[length:var(--fs-xs)] py-1" style="border-bottom:1px solid var(--border)">
      <span class="font-semibold flex-1 truncate" title="${esc(name)}">${logo}${esc(name)}</span>
      <span class="muted" title="sample size">n=${b.n}</span>
      <span title="p50 / p90 / p99 seconds">${b.p50}s / ${b.p90}s / ${b.p99}s</span>
      <span class="muted" style="min-width:5.5rem;text-align:right">${tokS}</span>
    </div>`;
  };

  $('latbymodel').innerHTML = Object.entries(byModel)
    .sort((a, b) => b[1].p90 - a[1].p90)
    .map(([name, b]) => row(name, b, true)).join('');
  $('latbyendpoint').innerHTML = Object.entries(byEndpoint)
    .sort((a, b) => b[1].p90 - a[1].p90)
    .map(([name, b]) => row(name, b, false)).join('');

  const slowest = (lat && lat.slowest) || [];
  $('latslowest').innerHTML = slowest.length
    ? `<div class="muted text-[length:var(--fs-xs)] mb-1 mt-1">Slowest turns</div>` +
      slowest.map(s => `<div class="flex items-center gap-2 text-[length:var(--fs-xs)] py-0.5">
        <button type="button" class="chip ttitlebtn" data-tsession="${esc(s.session)}" data-tprofile="${esc(current)}">${provLogoSvg(short(s.model))}${esc(s.model || '(unknown)')}</button>
        <span class="muted">${s.s}s</span>
      </div>`).join('')
    : '';
}

// P10-07 (#95): cost attribution — who spent it, not just how much.
// Renders the collector's own already-priced aggregates; never recomputes
// a dollar figure client-side.
export function renderAttribution(attrib){
  const card = $('attribcard');
  if (!card) return;
  const bySource = (attrib && attrib.by_source) || [];
  const byRoot = (attrib && attrib.by_root) || [];
  const byCron = (attrib && attrib.by_cron) || [];
  const byTool = (attrib && attrib.by_tool) || [];
  if (!bySource.length){ card.hidden = true; return; }
  card.hidden = false;

  const money = v => `$${(v || 0).toFixed(4)}`;

  $('attribsource').innerHTML = bySource.map(b => `
    <div class="flex items-center gap-2 text-[length:var(--fs-xs)] py-1" style="border-bottom:1px solid var(--border)">
      <span class="font-semibold flex-1 truncate">${esc(b.source)}</span>
      <span class="muted">${b.sessions} sess</span>
      <span style="min-width:5.5rem;text-align:right">${money(b.cost)}</span>
    </div>`).join('');

  $('attribtool').innerHTML = byTool.length
    ? byTool.map(b => `
      <div class="flex items-center gap-2 text-[length:var(--fs-xs)] py-1" style="border-bottom:1px solid var(--border)">
        <span class="font-semibold flex-1 truncate">${esc(b.tool)}</span>
        <span class="muted">${(b.tokens||0).toLocaleString()} tok</span>
        <span style="min-width:5.5rem;text-align:right">${money(b.cost)}</span>
      </div>`).join('')
    : `<div class="muted text-[length:var(--fs-xs)] py-1">No tool-result tokens in range.</div>`;

  $('attribroot').innerHTML = byRoot.slice(0, 10).map(b => `
    <div class="flex items-center gap-2 text-[length:var(--fs-xs)] py-1" style="border-bottom:1px solid var(--border)">
      <button type="button" class="chip lntimelinebtn truncate flex-1" style="text-align:left"
        data-tsession="${esc(b.id)}" data-tprofile="${esc(current)}" data-title="${esc(b.title)}"
        title="${esc(b.title)} — view timeline">${esc(b.title)}</button>
      <span class="muted" title="own cost, excluding descendants">own ${money(b.own)}</span>
      <span class="muted" title="cost of all descendant sessions">+desc ${money(b.descendants)}</span>
      <span style="min-width:5.5rem;text-align:right">${money(b.total)}</span>
    </div>`).join('');

  const cronWrap = $('attribcronwrap');
  if (cronWrap) cronWrap.hidden = !byCron.length;
  if (byCron.length){
    $('attribcron').innerHTML = byCron.map(b => `
      <div class="flex items-center gap-2 text-[length:var(--fs-xs)] py-1" style="border-bottom:1px solid var(--border)">
        <span class="font-semibold flex-1 truncate">${esc(b.name)}</span>
        <span class="muted">${b.runs} runs</span>
        <span class="muted" title="average cost per run">avg ${money(b.avg)}</span>
        <span style="min-width:5.5rem;text-align:right" title="naive 30-day-window projection, not a schedule-derived forecast">~${money(b.monthly_projection)}/mo</span>
      </div>`).join('');
  }

  $('attribfooter').textContent =
    'Cost here comes from this dashboard\u2019s own OpenRouter-rate pricing, not from Hermes\u2019s own cost_status (which is unknown on a large share of sessions).';
}


// P4-05 (#101), part 2: repo & branch cost card. Expandable rows: click a
// repo row to reveal/hide its own branch rows, indented underneath.
export let REPO_EXPANDED = new Set();

export function renderRepoBranch(data){
  const list = $('repolist'), empty = $('repoempty');
  if (!list) return;
  const repos = (data && data.repos) || [];
  if (!repos.length){
    list.innerHTML = '';
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  const fmtN = n => n.toLocaleString();
  const rowHtml = (name, sessions, calls, tokens, cost, indent, isRepo, key) => `
    <div class="flex items-center gap-2 py-1.5${indent?' pl-6':''}${isRepo?' cursor-pointer':''}" style="border-bottom:1px solid var(--border)"
         ${isRepo ? `data-repokey="${esc(key)}"` : ''}>
     ${isRepo ? `<span class="muted" style="width:1em;display:inline-block">${REPO_EXPANDED.has(key)?'&#9662;':'&#9656;'}</span>` : ''}
     <span class="flex-1 truncate${name==='Unattributed'?' muted':''}">${esc(name)}</span>
     <span class="muted text-[length:var(--fs-xs)]" style="width:70px;text-align:right">${fmtN(sessions)} sess</span>
     <span class="muted text-[length:var(--fs-xs)]" style="width:80px;text-align:right">${fmtN(calls)} calls</span>
     <span class="muted text-[length:var(--fs-xs)]" style="width:80px;text-align:right">${fmt(tokens)} tok</span>
     <span class="font-semibold text-[length:var(--fs-sm)]" style="width:80px;text-align:right">$${cost.toFixed(2)}</span>
    </div>`;
  list.innerHTML = repos.map(r => {
    const repoRow = rowHtml(r.repo, r.sessions, r.calls, r.tokens, r.cost, false, true, r.repo);
    const branchRows = REPO_EXPANDED.has(r.repo)
      ? r.branches.map(b => rowHtml(b.branch, b.sessions, b.calls, b.tokens, b.cost, true, false, null)).join('')
      : '';
    return repoRow + branchRows;
  }).join('');
}

export function renderProjects(rows, fromDate, toDate){
  const card = $('projcard'), empty = $('projempty'), hdr = $('projhdr');
  if (!card) return;
  const excludeToggle = $('projexclude');
  const exclude = !!(excludeToggle && excludeToggle.checked);

  const inR = r => {
    const d = r.date;
    return (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
  };
  const inRange = (rows || []).filter(inR);

  if (!inRange.length){
    const el = $('cProjects');
    const prev = el && (typeof Chart.getChart === 'function') ? Chart.getChart(el) : null;
    if (prev) { try { prev.destroy(); } catch(_){} }
    empty.hidden = false;
    hdr.textContent = '';
    return;
  }
  empty.hidden = true;

  // Acceptance: "sum of all buckets including Unattributed equals the
  // ungrouped total" — computed from the SAME inRange array both ways, so
  // there is no way for the two numbers to silently diverge.
  const totalCost = inRange.reduce((s, r) => s + (+r.act || +r.est || 0), 0);

  const byProject = new Map();
  inRange.forEach(r => {
    const key = r.project || UNATTR_LABEL;
    const cost = +r.act || +r.est || 0;
    byProject.set(key, (byProject.get(key) || 0) + cost);
  });

  const unattrCost = byProject.get(UNATTR_LABEL) || 0;
  const unattrPct = totalCost > 0 ? (100 * unattrCost / totalCost) : 0;

  let labels = [...byProject.keys()].sort((a, b) => {
    // Unattributed always sorts last — it's a catch-all bucket, not a
    // project competing for rank.
    if (a === UNATTR_LABEL) return 1;
    if (b === UNATTR_LABEL) return -1;
    return byProject.get(b) - byProject.get(a);
  });

  if (exclude) {
    labels = labels.filter(l => l !== UNATTR_LABEL);
  }

  hdr.textContent = exclude
    ? `${unattrPct.toFixed(0)}% of spend is unattributed (excluded from this chart) — $${unattrCost.toFixed(2)} of $${totalCost.toFixed(2)}`
    : `${unattrPct.toFixed(0)}% of spend unattributed — $${unattrCost.toFixed(2)} of $${totalCost.toFixed(2)}`;

  const colors = labels.map((l, i) => l === UNATTR_LABEL ? unattrPattern() : PAL[i % PAL.length]);

  mk('cProjects', 'bar', labels, [
    {data: labels.map(l => byProject.get(l) || 0), backgroundColor: colors, borderRadius: 2},
  ], {
    plugins: {
      legend: {display: false},
      tooltip: {callbacks: {
        // The ticket's own requirement: a tooltip explaining WHY a session
        // is unattributed, as the reader's cue that naming a session
        // improves the report.
        afterLabel: (ctx) => ctx.label === UNATTR_LABEL
          ? 'No usable session title, no usable working directory, and no parent session that resolves either.'
          : '',
      }},
    },
    scales: {x: {grid: {display: false}}, y: {grid: {color: BD}, beginAtZero: true}},
  });
}

export let pdFocusReturn = null, pdTrap = null;
export let pdOpenState = false;

// P4-07 (#44): project drill-down panel. `rows` is the SAME date-filtered
// row set the matrix/distribution charts were built from, so panel numbers
// reconcile with whatever cell opened it by construction — there is no
// second query or recomputation that could silently disagree.
export function pdOpen(project, rows, _highlightModel){
  // _highlightModel: callers pass the model the user clicked, but the drawer
  // renders the whole project. Kept in the signature (named, not silently
  // dropped) so the intent is visible; used once the drawer scrolls to a row.
  const scrim = $('pdscrim'), drawer = $('pdrawer'), body = $('pdbody'), title = $('pdtitle');
  if (!scrim || !drawer || !body) return;

  const projRows = (rows || []).filter(r => (r.project || 'Unattributed') === project);
  title.textContent = project;

  const totalCalls = projRows.reduce((s, r) => s + (+r.calls || 0), 0);
  const totalInp = projRows.reduce((s, r) => s + (+r.inp || 0), 0);
  const totalOutp = projRows.reduce((s, r) => s + (+r.outp || 0), 0);
  const totalCread = projRows.reduce((s, r) => s + (+r.cread || 0), 0);
  const totalCwrite = projRows.reduce((s, r) => s + (+r.cwrite || 0), 0);
  const totalEst = projRows.reduce((s, r) => s + (+r.est || 0), 0);
  const totalAct = projRows.reduce((s, r) => s + (+r.act || 0), 0);
  // Estimated vs actual are NEVER conflated into one number (explicit
  // acceptance criterion — cost_status/cost_source exist precisely
  // because some rows are estimates). Both render, separately labelled.
  const sessionIds = new Set(projRows.map(r => r.session_id).filter(Boolean));
  const dates = projRows.map(r => r.date).filter(Boolean).sort();
  const firstSeen = dates[0] || '\u2014';
  const lastSeen = dates[dates.length - 1] || '\u2014';

  const byModel = new Map();
  const byProvider = new Map();
  const byTask = new Map();
  projRows.forEach(r => {
    const cost = +r.act || +r.est || 0;
    byModel.set(r.model, (byModel.get(r.model) || 0) + cost);
    const prov = provOf(r.provider, r.model, r.base_url);
    byProvider.set(prov, (byProvider.get(prov) || 0) + cost);
    const task = r.task || 'unspecified';
    byTask.set(task, (byTask.get(task) || 0) + cost);
  });
  const topModels = [...byModel.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topProviders = [...byProvider.entries()].sort((a, b) => b[1] - a[1]);
  const topTasks = [...byTask.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

  const statRow = (k, v) => `<div class="pdstat"><span class="k">${esc(k)}</span><span>${v}</span></div>`;
  const bar = (label, icon, cost, total) => {
    const pct = total > 0 ? (100 * cost / total) : 0;
    return `<div class="pdstat"><span class="k">${icon ? icon + ' ' : ''}${esc(label)}</span>` +
      `<span>$${cost.toFixed(2)} <span class="muted">(${pct.toFixed(0)}%)</span></span></div>`;
  };

  body.innerHTML = `
    <div class="pdsection">
      <div class="lbl">Totals</div>
      ${statRow('Sessions', sessionIds.size || '\u2014')}
      ${statRow('Calls', totalCalls.toLocaleString())}
      ${statRow('Tokens in / out', `${totalInp.toLocaleString()} / ${totalOutp.toLocaleString()}`)}
      ${statRow('Cache read / write', `${totalCread.toLocaleString()} / ${totalCwrite.toLocaleString()}`)}
      <div class="pdstat"><span class="k">Cost — actual</span><span class="pdcost-actual">$${totalAct.toFixed(2)}</span></div>
      <div class="pdstat"><span class="k">Cost — estimated</span><span class="pdcost-est">$${totalEst.toFixed(2)} (est.)</span></div>
      ${statRow('First seen', firstSeen)}
      ${statRow('Last seen', lastSeen)}
    </div>
    <div class="pdsection">
      <div class="lbl">Model breakdown</div>
      ${topModels.map(([m, c]) => bar(short(m), provLogoSvg(short(m)), c, totalAct || totalEst)).join('')}
    </div>
    <div class="pdsection">
      <div class="lbl">Provider breakdown</div>
      ${topProviders.map(([p, c]) => bar(p, provLogoSvg(p), c, totalAct || totalEst)).join('')}
    </div>
    <div class="pdsection">
      <div class="lbl">Task / tool mix</div>
      ${topTasks.map(([t, c]) => bar(t, '', c, totalAct || totalEst)).join('')}
    </div>
    <div class="pdsection">
      <div class="lbl">Recent sessions</div>
      ${[...sessionIds].slice(0, 12).map(sid => {
        const sr = projRows.find(r => r.session_id === sid);
        return `<div class="pdsessrow">${esc(sid)}${sr && sr.date ? ` <span class="muted">· ${esc(sr.date)}</span>` : ''}</div>`;
      }).join('') || '<div class="muted">No individual session ids in this range.</div>'}
    </div>`;

  scrim.classList.add('open'); drawer.classList.add('open');
  pdOpenState = true;
  // #146: one trap for the Tab wrap; pdKeydown keeps Escape, the opener gets
  // focus back (matrix cell / project row) when the panel closes. Release an
  // existing trap first — pdOpen on an already-open panel (re-render, unknown
  // project) would otherwise overwrite pdTrap and leak the old keydown.
  if (pdTrap){ pdTrap.release(); pdTrap = null; }
  pdTrap = trapFocus(drawer, scrim, pdKeydown);
  pdFocusReturn = pdTrap.opener;
  drawer.focus();
}

export function pdClose(){
  if (!pdOpenState) return;
  pdOpenState = false;
  $('pdscrim')?.classList.remove('open');
  $('pdrawer')?.classList.remove('open');
  pdTrap?.release();
  pdTrap = null;
  // Focus returns to the trigger — the matrix cell or project row label
  // that opened the panel — not lost to <body> (explicit acceptance
  // criterion, same discipline as the transcript modal).
  pdFocusReturn?.focus?.();
  pdFocusReturn = null;
}

export function pdKeydown(e){
  if (e.key === 'Escape'){ e.preventDefault(); pdClose(); return; }
  // #146: Tab/Shift+Tab wrap, through the one shared helper.
  trapTab(e, $('pdrawer'));
}

export function installProjectDrilldown(){
  $('pdclose')?.addEventListener('click', pdClose);
  $('pdscrim')?.addEventListener('click', pdClose);
}

// P4-09 (#46): project cross-filter. Populates the <select> from whatever
// projects actually exist in the CURRENT profile's rows (no hardcoded
// list — same discipline as the matrix's axes), syncs the visible chip on
// every view the filter affects, and drives the hash so the filter is
// deep-linkable and survives reload.
export const PROJ_FILTER_VIEWS = new Set(['Usage', 'Cost']);

export function populateProjFilterSelect(){
  const sel = $('projfiltersel');
  if (!sel) return;
  const p = DATA.profiles[current];
  if (!p) return;
  const projects = [...new Set(p.rows.map(r => r.project || 'Unattributed'))]
    .sort((a, b) => a === 'Unattributed' ? 1 : b === 'Unattributed' ? -1 : a.localeCompare(b));
  const prevValue = sel.value;
  sel.innerHTML = '<option value="">All sessions</option>' +
    projects.map(pr => `<option value="${esc(pr)}">${esc(pr)}</option>`).join('');
  // Keep the current filter selected across a profile switch when that
  // project also exists in the new profile; otherwise fall back cleanly to
  // "All projects" rather than pointing at an option that no longer exists.
  sel.value = projects.includes(PROJECT_FILTER) ? PROJECT_FILTER : (projects.includes(prevValue) ? prevValue : '');
  if (sel.value !== PROJECT_FILTER) setCrossFilter('project', sel.value);
}

// Provider + model selects (#130): options come from the CURRENT profile's row
// values, so the list can never offer a slot or model that matches nothing —
// the same reason the project list is derived rather than hardcoded.
export function populateRowFilterSelects(){
  const p = DATA.profiles[current];
  if (!p) return;
  const fill = (id, vals, all, keep) => {
    const sel = $(id);
    if (!sel) return '';
    sel.innerHTML = `<option value="">${all}</option>` +
      vals.map(v => `<option value="${escA(v)}">${esc(v)}</option>`).join('');
    // The FILTER STATE decides, never the widget's own previous value. Falling
    // back to the stale select resurrected a filter that had just been cleared:
    // press Back to an unfiltered URL and hashchange resets the state, but the
    // select still held the old value, so the next render put the filter back on
    // while the URL said otherwise. Keeping a choice across a profile switch is
    // the state's job — it survives, and it is what `keep` already is.
    sel.value = vals.includes(keep) ? keep : '';
    return sel.value;
  };
  const rows = p.rows || [];
  // Through the setter: these names are imported bindings, and assigning to one
  // throws outside the inlined page (see router.js setCrossFilter).
  setCrossFilter('provider', fill('provfiltersel',
    [...new Set(rows.map(r => r.provider || ''))].filter(Boolean).sort(), 'All providers', PROVIDER_FILTER));
  // Provider -> model cascade: "All models" means all models OF THE SELECTED
  // provider, not of the whole profile. With no provider chosen it falls back
  // to every row so the selector stays honest about what it can filter to.
  const modelRows = PROVIDER_FILTER
    ? rows.filter(r => (r.provider || '') === PROVIDER_FILTER)
    : rows;
  setCrossFilter('model', fill('modelfiltersel',
    [...new Set(modelRows.map(r => r.model).filter(Boolean))].sort(), 'All models', MODEL_FILTER));
}

// U-2: Session / Provider / Model as searchable comboboxes. The three native
// <select>s stay in the DOM (hidden) as the single source of truth: populate*
// still fills them, the change handlers below still drive the filter state, and
// the combobox is only the widget in front. SINGLE-select: PROJECT_FILTER,
// PROVIDER_FILTER and MODEL_FILTER (router.js) each hold one string and every
// row filter compares with ===, so a multi-select would be a data-layer change.
export const FB_FACETS = [
  ['projfiltersel', 'Session', r => r.project || 'Unattributed'],
  ['provfiltersel', 'Provider', r => r.provider || ''],
  ['modelfiltersel', 'Model', r => r.model],
];
export const comboState = { open: -1, active: 0, q: '' };

// Calls per option value inside the CURRENT range, so the list can sort by
// traffic and dim the options the range leaves empty.
export function comboCounts(i){
  const p = DATA.profiles[current]; if (!p) return new Map();
  const from = ($('from') || {}).value, to = ($('to') || {}).value;
  const rows = HOUR_RANGE ? hourRowsFor(p, HOUR_RANGE)
    : (p.rows || []).filter(r => r.date && (!from || r.date >= from) && (!to || r.date <= to));
  const key = FB_FACETS[i][2], m = new Map();
  rows.forEach(r => m.set(key(r), (m.get(key(r)) || 0) + (+r.calls || 0)));
  return m;
}
export function comboOptions(i){
  const sel = $(FB_FACETS[i][0]); if (!sel) return [];
  const counts = comboCounts(i), cur = sel.value;
  return [...sel.options].filter(o => o.value !== '').map(o => ({ v: o.value, n: counts.get(o.value) || 0 }))
    .sort((a, b) => (b.v === cur) - (a.v === cur) || b.n - a.n || a.v.localeCompare(b.v));
}
export function comboHits(i){
  const q = comboState.q.trim().toLowerCase();
  return comboOptions(i).filter(o => !q || o.v.toLowerCase().includes(q));
}
export function comboMark(v, q){
  const at = q ? v.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return at < 0 ? esc(v) : esc(v.slice(0, at)) + '<mark>' + esc(v.slice(at, at + q.length)) + '</mark>' + esc(v.slice(at + q.length));
}
export function renderComboList(i){
  const box = document.querySelector(`.combo[data-i="${i}"] .combo-list`), sel = $(FB_FACETS[i][0]);
  if (!box || !sel) return;
  const hits = comboHits(i), q = comboState.q.trim();
  comboState.active = Math.max(0, Math.min(comboState.active, hits.length - 1));
  box.innerHTML = hits.length ? hits.map((o, k) =>
    `<div class="combo-opt${k === comboState.active ? ' act' : ''}${o.n ? '' : ' dim'}" role="option" id="combo${i}o${k}" data-v="${escA(o.v)}" aria-selected="${o.v === sel.value}">` +
    `<span class="combo-tick" aria-hidden="true">${o.v === sel.value ? '✓' : ''}</span><span class="combo-name">${comboMark(o.v, q)}</span>` +
    `<span class="combo-n">${o.n.toLocaleString()}</span></div>`).join('')
    : '<div class="combo-none muted">No match</div>';
  const inp = document.querySelector(`.combo[data-i="${i}"] .combo-q`);
  if (inp) inp.setAttribute('aria-activedescendant', hits.length ? `combo${i}o${comboState.active}` : '');
  const act = box.querySelector('.act'); if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest' });
}
export function closeCombo(restore){
  const i = comboState.open; if (i < 0) return;
  const c = document.querySelector(`.combo[data-i="${i}"]`);
  comboState.open = -1;
  if (!c) return;
  c.querySelector('.combo-pop').hidden = true;
  const b = c.querySelector('.combo-btn'); b.setAttribute('aria-expanded', 'false');
  if (restore) b.focus();
}
export function openCombo(i){
  if (comboState.open === i) return;
  closeCombo(false);
  comboState.open = i; comboState.q = ''; comboState.active = 0;
  const c = document.querySelector(`.combo[data-i="${i}"]`); if (!c) return;
  c.querySelector('.combo-btn').setAttribute('aria-expanded', 'true');
  c.querySelector('.combo-pop').hidden = false;
  const inp = c.querySelector('.combo-q'); inp.value = '';
  renderComboList(i);
  inp.focus();
}
// Writing through the hidden <select> + a change event keeps ONE code path: the
// listeners in installProjFilter set the state, the hash, and re-render.
export function pickCombo(i, value){
  const sel = $(FB_FACETS[i][0]); if (!sel) return;
  if (sel.value !== value){ sel.value = value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  closeCombo(true);
}
export function buildFilterCombos(){
  const host = $('fbcombos'); if (!host || host.firstChild) return;
  host.innerHTML = FB_FACETS.map(([, label], i) =>
    `<div class="combo" data-i="${i}"><button type="button" class="chip combo-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="Filter by ${label.toLowerCase()}">` +
    `<span class="combo-l">${label}</span><span class="combo-v"></span><span class="combo-chev" aria-hidden="true"></span></button>` +
    `<div class="combo-pop" hidden><input type="text" class="combo-q" role="combobox" aria-expanded="true" aria-controls="combo${i}l" aria-autocomplete="list" ` +
    `aria-label="Search ${label.toLowerCase()}s" placeholder="Search ${label.toLowerCase()}s…" autocomplete="off" spellcheck="false">` +
    `<div class="combo-list" id="combo${i}l" role="listbox" aria-label="${label}"></div>` +
    `<div class="combo-foot"><button type="button" class="combo-clear">Clear</button></div></div></div>`).join('');
  host.querySelectorAll('.combo').forEach(c => {
    const i = +c.dataset.i, btn = c.querySelector('.combo-btn'), inp = c.querySelector('.combo-q');
    btn.onclick = () => comboState.open === i ? closeCombo(true) : openCombo(i);
    btn.onkeydown = e => { if (e.key === 'ArrowDown'){ e.preventDefault(); openCombo(i); } };
    inp.oninput = () => { comboState.q = inp.value; comboState.active = 0; renderComboList(i); };
    inp.onkeydown = e => {
      const n = comboHits(i).length;
      if (e.key === 'ArrowDown'){ e.preventDefault(); comboState.active = Math.min(n - 1, comboState.active + 1); renderComboList(i); }
      else if (e.key === 'ArrowUp'){ e.preventDefault(); comboState.active = Math.max(0, comboState.active - 1); renderComboList(i); }
      else if (e.key === 'Home'){ e.preventDefault(); comboState.active = 0; renderComboList(i); }
      else if (e.key === 'End'){ e.preventDefault(); comboState.active = Math.max(0, n - 1); renderComboList(i); }
      else if (e.key === 'Enter'){ e.preventDefault(); const h = comboHits(i)[comboState.active]; if (h) pickCombo(i, h.v); }
      else if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); closeCombo(true); }
      else if (e.key === 'Tab') closeCombo(false);
    };
    c.querySelector('.combo-list').onmousedown = e => {
      const o = e.target.closest && e.target.closest('.combo-opt');
      if (o){ e.preventDefault(); pickCombo(i, o.dataset.v); }
    };
    c.querySelector('.combo-clear').onclick = () => pickCombo(i, '');
  });
  document.addEventListener('mousedown', e => {
    if (comboState.open >= 0 && !(e.target.closest && e.target.closest('.combo'))) closeCombo(false);
  });
}
// Trigger label ("Provider" idle, "Provider: openrouter" when set) + active chips.
export function refreshFilterCombos(){
  FB_FACETS.forEach(([id], i) => {
    const sel = $(id), c = document.querySelector(`.combo[data-i="${i}"]`);
    if (!sel || !c) return;
    const on = sel.value !== '';
    c.querySelector('.combo-btn').classList.toggle('has', on);
    c.querySelector('.combo-v').textContent = on ? sel.value : '';
  });
  const n = FB_FACETS.filter(([id]) => $(id) && $(id).value !== '').length, fc = $('fbfcount');
  if (fc) fc.textContent = n ? ` (${n})` : '';
  const box = $('fbactive'); if (!box) return;
  const chips = FB_FACETS.map(([id, label], i) => { const sel = $(id); return sel && sel.value
    ? `<button type="button" class="chip fchip-on" data-i="${i}" aria-label="Remove ${label.toLowerCase()} filter ${escA(sel.value)}"><span class="fchip-k">${label}:</span> <span class="fchip-v">${esc(sel.value)}</span><span aria-hidden="true" class="fchip-x">×</span></button>` : ''; }).join('');
  box.innerHTML = chips ? chips + '<button type="button" class="fb-clearall" id="projfilterclear">Clear all</button>' : '';
}

// Reflects the cross-filter state into the hidden selects and the visible
// combobox triggers / active chips.
export function syncProjFilterUI(){
  const sel = $('projfiltersel');
  if (sel && sel.value !== PROJECT_FILTER) sel.value = PROJECT_FILTER;
  const psel = $('provfiltersel'), msel = $('modelfiltersel');
  if (psel && psel.value !== PROVIDER_FILTER) psel.value = PROVIDER_FILTER;
  if (msel && msel.value !== MODEL_FILTER) msel.value = MODEL_FILTER;
  refreshFilterCombos();
}

export function installProjFilter(){
  buildFilterCombos();
  const sel = $('projfiltersel');
  if (sel) sel.addEventListener('change', () => {
    setCrossFilter('project', sel.value);
    setHash(view);
    syncProjFilterUI();
    render();
  });
  // Provider and model behave identically to project: write the state, push it
  // into the hash so the view stays shareable, re-sync the bar, re-render.
  const prov = $('provfiltersel');
  if (prov) prov.addEventListener('change', () => {
    setCrossFilter('provider', prov.value);
    setHash(view);
    syncProjFilterUI();
    render();
  });
  const mdl = $('modelfiltersel');
  if (mdl) mdl.addEventListener('change', () => {
    setCrossFilter('model', mdl.value);
    setHash(view);
    syncProjFilterUI();
    render();
  });
  // Phones: the three comboboxes live in a bottom sheet behind one button.
  const fbar = $('filterbar'), fbtn = $('fbfilters');
  const sheet = open => { if (!fbar || !fbtn) return; fbar.classList.toggle('sheet-open', open); fbtn.setAttribute('aria-expanded', open ? 'true' : 'false'); };
  if (fbtn) fbtn.onclick = () => sheet(!fbar.classList.contains('sheet-open'));
  if ($('fbdone')) $('fbdone').onclick = () => { closeCombo(false); sheet(false); };
  const clearAll = () => {
    clearCrossFilters();
    if (sel) sel.value = '';
    if (prov) prov.value = '';
    if (mdl) mdl.value = '';
    setHash(view);
    syncProjFilterUI();
    render();
  };
  // The active-chip strip is rebuilt on every sync, so it is delegated: a chip
  // removes its own facet, "Clear all" removes everything.
  const strip = $('fbactive');
  if (strip) strip.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('button'); if (!t) return;
    if (t.id === 'projfilterclear'){ clearAll(); return; }
    if (t.dataset.i != null) pickCombo(+t.dataset.i, '');
  });
}

export const FKIND = {
  rate_limit:  {get c(){return css('--c-amber')}, t:'throttled'},
  overloaded:  {get c(){return css('--c-orange')}, t:'overloaded'},
  timeout:     {get c(){return css('--c-slate')}, t:'timeout'},
  auth:        {get c(){return css('--c-red')}, t:'auth'},
  server_error:{get c(){return css('--c-violet')}, t:'5xx'},
  // Slate-blue, NOT grey: grey sat on top of the empty-track colour and made a
  // fully-unavailable model look like a model with no data at all. Also kept
  // clear of server_error's purple.
  unavailable: {get c(){return css('--c-teal')}, t:'unavailable'},
  tool:        {get c(){return css('--c-indigo')}, t:'tool'}
};

// Emit the .k-* chip rules from FKIND so the drawer cannot drift from the
// Health tab again. Runs once at boot, before the first drawer render. The
// colour is the token's resolved value (tokens.css owns the literal), with the
// 2e alpha suffix the chip tests pin.
export function installKindCSS(){
  const st = document.createElement('style');
  st.textContent = Object.entries(FKIND).map(([k, v]) =>
    `.k-${k}{background:${v.c}2e;color:${v.c}}`).join('\n');
  document.head.appendChild(st);
}
// Called HERE, not at the top of the script: FKIND is a const, so calling this
// before its declaration would throw a temporal-dead-zone ReferenceError and
// kill the whole page script.
installKindCSS();
export const fk = k => FKIND[k] || {c:MU, t:k||'—'};
// One readable line for the Failures and Lifecycle rows. The raw text (error_type=…
// base_url=… key=value runs, JSON payloads) stays in the row's title; this only
// keeps the part a person acts on: what happened, which status, which host.
export const HTTP_WORDS = {400:'Bad request', 401:'Not authorised', 403:'Forbidden', 404:'Not found', 408:'Request timed out',
  413:'Request too large', 429:'Rate limited', 500:'Provider server error', 502:'Bad gateway', 503:'Provider unavailable',
  504:'Gateway timeout', 524:'Provider timed out'};
export function failMsgHuman(m){
  const s = String(m || '').trim();
  const json = s.match(/"(?:message|detail|title)"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const kv = s.match(/\b\w+=\S/g) || [];
  const et = s.match(/\berror_type=([A-Za-z_.]+)/);
  const host = s.match(/\bbase_url=(?:https?:\/\/)?([^\s\/,'")]+)/);
  const code = s.match(/\b(?:HTTP|status(?:_code)?[= :]+)\s*(\d{3})\b/i);
  if (!json && !et && !host && kv.length < 2) return s;
  const words = code && HTTP_WORDS[code[1]];
  let why = json ? json[1].replace(/\\"/g, '"').replace(/\\n/g, ' ')
    : et ? et[1].split('.').pop().replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase()) : '';
  if (!why && !words) why = s.replace(/\b\w+=\S+/g, '').replace(/\s{2,}/g, ' ').trim();
  const out = [words ? `${words} (HTTP ${code[1]})` : code ? `HTTP ${code[1]}` : '', why, host ? `via ${host[1]}` : '']
    .filter(Boolean).join(' · ');
  return out.length > 160 ? out.slice(0, 157) + '…' : out;
}
// ---- Ollama fleet panel -------------------------------------------------
// Three load signals per host, because no single number answers "is this box
// in trouble":
//   queue     — requests waiting. The only true saturation signal.
//   vram      — how full the GPU is. Explains WHY a queue is forming.
//   residency — share of the loaded model actually on GPU. A model at 46%
//               residency is half on CPU and will be ~10x slower; VRAM can
//               look fine while throughput quietly collapses, so this is the
//               signal that catches the failure the other two miss.
export const GB = n => (n/1e9).toFixed(1) + 'G';

// #114: the section is STICKY once discovery has shown it. A refresh that
// momentarily carries no ollama payload (the export timer and the poll are
// not in lockstep) used to hide the card, then the next poll brought it back —
// which read as the whole panel blinking in and out. Once seen, it stays:
// an empty refresh keeps the last known hosts instead of blanking the card.
export let OL_SEEN = false;
// Ollama itself keeps no history once a model unloads (see probe_hosts.py),
// and the payload only ever carries the CURRENT snapshot — so any trend line
// for cpu/gpu/gpu mem/vram/queue has to be built client-side, from whatever
// renderOllama() has actually seen this page session. Keyed by
// "hostLabel\tmetric" so two hosts never share a series. Capped at 20 points
// (~100s of history at the 5s live-poll cadence) — enough to show direction
// without the array growing unbounded over a long-open tab.
export const OL_HIST = new Map();
export const OL_HIST_CAP = 20;
// Idle host body: nothing is resident in VRAM (Ollama unloads after
// keep_alive), but the host is up and has models on disk. Say so, and list
// what is installed, instead of looking like detection failed.
export function olIdle(h){
  const cat = Array.isArray(h.catalog) ? h.catalog : [];
  const n = cat.length || h.installed || 0;
  if (!n) return '<div class="olidle">idle — no models installed</div>';
  const gb = b => (b/1e9).toFixed(1) + ' GB';
  const chips = cat.slice(0, 6).map(m =>
    `<span class="olinst" title="${escA(m.name + ' · ' + (m.par||'?') + ' · ' + (m.quant||'?') + ' · ' + gb(m.size||0) + ' on disk')}">${esc(m.name)}</span>`).join('');
  const more = cat.length > 6 ? `<span class="olinst olmore">+${cat.length - 6}</span>` : '';
  return `<div class="olidle">idle — ${n} installed, none loaded in VRAM (loads on first request)</div>` +
         (chips ? `<div class="olinstl">${chips}${more}</div>` : '');
}

export function olTrack(host, metric, val){
  if (val == null) return null;
  const key = host + '\t' + metric;
  const arr = OL_HIST.get(key) || [];
  arr.push(val);
  if (arr.length > OL_HIST_CAP) arr.shift();
  OL_HIST.set(key, arr);
  return arr;
}

// #34 (decision): "really under pressure" fire icon. GPU >=85% AND queue
// depth >=2, sustained across three consecutive 5s probes (~15s) — a single
// spike lighting the icon trains the operator to ignore it, which is worse
// than no icon. Down hosts never qualify; down is a separate state already
// shown by the dashed border + red dot (per #34's sub-question).
export const OL_PRESSURE = new Map();
export function olPressureTick(host, underPressure){
  const n = underPressure ? (OL_PRESSURE.get(host) || 0) + 1 : 0;
  OL_PRESSURE.set(host, n);
  return n >= 3; // 3 consecutive 5s probes ≈ 15s sustained, per #34
}
export function renderOllama(ol){
  const wrap = $('ollama'), card = $('olcard'), sub = $('olsub');
  if (!wrap || !card) return;
  const hosts = (ol && ol.hosts) || [];
  if (!hosts.length){
    // No data this round. Before the first sighting, stay hidden (nothing to
    // show). After it, keep the existing card and content: a transient gap in
    // the payload is not news, and blanking it is the blink this fixes.
    if (!OL_SEEN){ card.hidden = true; }
    return;
  }
  OL_SEEN = true;
  card.hidden = false;

  wrap.innerHTML = hosts.map(h => {
    const urls = (h.urls||[]).map(u => u.base);
    // Several URLs can front ONE box; say so explicitly rather than listing
    // them as separate hosts and overstating the fleet.
    const alias = urls.length > 1
      ? `<details class="olurls"><summary>${urls.length} endpoints → this box: ${urls[0]}${urls.length > 1 ? ` <b>+${urls.length - 1} more</b>` : ''}</summary>${urls.slice(1).join(' · ')}</details>` : '';
    if (!h.up){
      // Down resets the pressure streak — the icon never follows a host
      // back up carrying a stale count from before it dropped.
      OL_PRESSURE.set(h.label, 0);
      return `<div class="olcard down"><div class="olhead">` +
        `<i class="oldot down"></i><span class="olname">${h.label}</span>` +
        `<span class="olbadge">local</span>` +
        `<span class="olver">unreachable</span></div>` +
        `<div class="olidle">${h.err ? String(h.err).slice(0,90) : 'no response'}</div></div>`;
    }
    const loaded = h.loaded || [];
    const vramUsed = loaded.reduce((a,m) => a + (m.vram||0), 0);
    // No VRAM total is exposed by Ollama, so scale against what is loaded and
    // fall back to the largest loaded model rather than inventing a capacity.
    const vramPct = h.vram_total ? (vramUsed / h.vram_total) * 100 : (loaded.length ? 100 : 0);
    const q = h.queue || 0;
    // Queue depth is real now (in-flight requests Hermes dispatched to this
    // host). Scale: 1 request is mild, 4+ saturates the bar.
    const L = h.load || null;
    // CPU/GPU only exist for the box we run on; a remote Ollama exposes no
    // telemetry, so its bars are omitted rather than shown as a fake zero.
    const loadBars = L ? (
      (L.cpu != null ? olBar(L.cpu, 'cpu', L.cpu.toFixed(0) + '%', false, olTrack(h.label,'cpu',L.cpu)) : '') +
      (L.gpu != null ? olBar(L.gpu, 'gpu', L.gpu.toFixed(0) + '%', false, olTrack(h.label,'gpu',L.gpu)) : '') +
      (L.gpu_mem != null ? olBar(L.gpu_mem, 'gpu mem', L.gpu_mem.toFixed(0) + '%', false, olTrack(h.label,'gpu_mem',L.gpu_mem)) : '')
    ) : '';
    const gpuNames = L && L.gpus && L.gpus.length
      ? `<div class="olgpus">${L.gpus.map(g =>
          `<span class="olgpu" title="${g.name}">GPU${g.i} ${g.util.toFixed(0)}% · ${(g.used/1024).toFixed(1)}/${(g.total/1024).toFixed(1)}G · ${g.temp.toFixed(0)}&deg;C</span>`
        ).join('')}</div>`
      : '';
    const models = loaded.length ? loaded.map(m => {
      const caps = (m.caps||[]).filter(c => c !== 'completion')
        .map(c => `<span class="olcap ${c}">${c}</span>`).join('');
      const res = m.res == null ? '' : olBar(m.res, 'on GPU', m.res + '%', true);
      return `<div class="olmod"><span class="olmn" style="color:${colorOf(m.name)}">${m.name}</span>${caps}</div>` +
             `<div class="olrow"><span class="ollbl">ctx</span>` +
             `<span class="olval" style="width:auto">${(m.ctx||0).toLocaleString()} tok · ${GB(m.vram||0)} vram</span></div>` +
             res;
    }).join('') : olIdle(h);

    const w = h.work || {};
    const tasks = Object.entries(w.tasks||{}).sort((a,b)=>b[1]-a[1])
      .map(([k,n]) => `${k} <b>${n}</b>`).join(' · ');

    const instantPressure = (L && L.gpu != null && L.gpu >= 85) && q >= 2;
    const onFire = olPressureTick(h.label, instantPressure);
    const fireIcon = onFire
      ? `<i class="olfire" title="Under sustained pressure: GPU \u226585% and queue \u22652 for ~15s">\ud83d\udd25</i>` : '';

    return `<div class="olcard${onFire ? ' olcard-pressure' : ''}"><div class="olhead">` +
      `<i class="oldot up"></i><span class="olname">${h.label}</span>${fireIcon}` +
      `<span class="olbadge">▣ local</span>` +
      `<span class="olver">v${h.version||'?'} · ${h.ms}ms · ${h.installed} models</span></div>` +
      alias +
      olBar(q ? Math.min(100, q*25) : 0, 'queue', q ? `${q} waiting` : 'clear', false, olTrack(h.label,'queue',Math.min(100, q*25))) +
      olBar(vramPct, 'vram', GB(vramUsed), false, olTrack(h.label,'vram',vramPct)) +
      loadBars + gpuNames +
      models +
      `<div class="olwork"><span>24h: <b>${(w.calls||0).toLocaleString()}</b> calls</span>` +
      `<span><b>${((w.tokens||0)/1e6).toFixed(1)}M</b> tok</span>` +
      (tasks ? `<span>${tasks}</span>` : '') + `</div></div>`;
  }).join('');

  const up = hosts.filter(h => h.up).length;
  const stale = ol.age != null && ol.age > 90;
  if (sub) sub.innerHTML =
    `${up}/${hosts.length} up · ${hosts.reduce((a,h)=>a+(h.loaded||[]).length,0)} models resident` +
    (stale ? ` · <span class="olstale">stale ${Math.round(ol.age/60)}m</span>` : '');
}

// ---- Flow graph: provider -> model -> task ---------------------------------
// A force-directed tree of where work actually goes. Three ring levels:
//   root (all calls) -> provider -> model -> task
//
// Implemented directly rather than with d3-force: the graph is ~100 nodes, and
// the whole simulation below is smaller than the d3 bundle it would replace.
// Colours are NOT new: providers use PROV[], models use colorOf() — the same
// palette as every other widget, so a model is one colour dashboard-wide.
export const SRC_BADGE = { desktop: 'Desktop', subagent: 'Subagent', cron: 'Cron',
  tui: 'TUI', oneshot: 'One-shot', cli: 'CLI', gateway: 'Gateway' };
export let sesstreeCollapsed = new Set(); // node ids explicitly collapsed by the user

export function sesstreeNode(node, depth){
  const hasKids = node.children && node.children.length > 0;
  const collapsed = sesstreeCollapsed.has(node.id);
  const dur = (node.started && node.ended) ? ago(Math.max(0, node.ended - node.started)) : (node.started ? 'running' : '\u2014');
  const srcLabel = SRC_BADGE[node.source] || (node.source ? esc(node.source) : '\u2014');
  const failing = /error|fail/i.test(node.end_reason || '') && node.end_reason !== '(running)';
  const rollup = hasKids
    ? ` <span class="muted" style="font-size:var(--fs-xs)">(own + ${node.child_count} descendant${node.child_count===1?'':'s'}${node.failed_child_count ? `, ${node.failed_child_count} failed` : ''})</span>`
    : '';
  const toggle = hasKids
    ? `<button type="button" class="sesstree-toggle" data-sesstree-toggle="${esc(node.id)}" aria-expanded="${collapsed ? 'false' : 'true'}" aria-label="${collapsed ? 'Expand' : 'Collapse'} children of ${esc(node.title)}">${collapsed ? '\u25B8' : '\u25BE'}</button>`
    : '<span class="sesstree-toggle-spacer"></span>';
  let html = `<div class="sesstree-row${failing ? ' sesstree-row-failed' : ''}" style="padding-left:${depth * 1.25}rem">
    ${toggle}
    <span class="sesstree-title" title="${esc(node.id)}">${esc(node.title)}</span>
    <span class="chip sesstree-chip">${srcLabel}</span>
    <span class="muted sesstree-model">${esc(node.model || '\u2014')}</span>
    <span class="muted sesstree-dur">${dur}</span>
    <span class="muted sesstree-tok">${fmt(node.tok)} tok</span>
    <span class="sesstree-cost">$${(+node.cost || 0).toFixed(4)}${node.cost_is_actual === false ? ' <span class="muted" style="font-size:var(--fs-xs)">(est.)</span>' : ''}${rollup}</span>
    <span class="chip sesstree-endreason${failing ? ' sesstree-endreason-failed' : ''}">${esc(node.end_reason || '(none)')}</span>
    <button type="button" class="chip lntimelinebtn" data-tsession="${esc(node.id)}" data-tprofile="${esc(current)}" data-title="${esc(node.title)}" title="${esc(node.title)} — view timeline">Timeline</button>
  </div>`;
  if (hasKids && !collapsed) {
    html += `<div class="sesstree-children">` + node.children.map(c => sesstreeNode(c, depth + 1)).join('') + `</div>`;
  }
  return html;
}

export function renderSessionsTree(tree){
  const wrap = $('sesstree'), empty = $('sesstreeempty'), sub = $('sesstreesub');
  if (!wrap) return;
  const forest = tree || [];
  // Only roots that actually have children are interesting here — a root
  // with zero children is just an ordinary session and belongs in the
  // per-model table above, not a second copy of the whole session list.
  const withKids = forest.filter(n => n.children && n.children.length > 0);
  if (sub) sub.textContent = withKids.length
    ? `${withKids.length} parent${withKids.length===1?'':'s'} with children`
    : '';
  if (!withKids.length) {
    wrap.innerHTML = '';
    if (empty) empty.hidden = false;
    return;
  }
  if (empty) empty.hidden = true;
  wrap.innerHTML = withKids
    .sort((a, b) => (b.cost || 0) - (a.cost || 0))
    .map(n => sesstreeNode(n, 0)).join('');
}

// P10-09 (#97): context & compaction. Renders the collector's own
// already-computed series/compactions/reasoning/cooldowns; never
// recomputes a token estimate client-side.
export function renderContext(ctx){
  const card = $('ctxcard');
  if (!card) return;
  const sessions = (ctx && ctx.sessions) || [];
  const reasoning = (ctx && ctx.reasoning_by_model) || [];
  const cooldowns = (ctx && ctx.cooldowns) || [];
  if (!sessions.length && !reasoning.length && !cooldowns.length){ card.hidden = true; return; }
  card.hidden = false;

  $('ctxreasoning').innerHTML = reasoning.length
    ? reasoning.map(r => `
      <div class="flex items-center gap-2 text-[length:var(--fs-xs)] py-1" style="border-bottom:1px solid var(--border)">
        <span class="font-semibold flex-1 truncate">${esc(r.model)}</span>
        <span class="muted">${(r.reasoning_tokens||0).toLocaleString()} tok</span>
        <span style="min-width:3.5rem;text-align:right">${(r.share*100).toFixed(1)}%</span>
      </div>`).join('')
    : `<div class="muted text-[length:var(--fs-xs)] py-1">No reasoning tokens in range.</div>`;

  $('ctxcooldowns').innerHTML = cooldowns.length
    ? cooldowns.map(c => `
      <div class="text-[length:var(--fs-xs)] py-1" style="border-bottom:1px solid var(--border)">
        <div class="flex items-center gap-2"><span class="font-semibold truncate flex-1">${esc(c.title)}</span></div>
        <div class="muted truncate" title="${esc(c.error_head)}">${esc(c.error_head)}</div>
      </div>`).join('')
    : `<div class="muted text-[length:var(--fs-xs)] py-1">No sessions currently in a compaction-failure cooldown.</div>`;

  $('ctxsessions').innerHTML = sessions.length
    ? sessions.map(s => {
        const ineffCount = (s.compactions||[]).filter(c => c.ineffective).length;
        return `
      <div class="flex items-center gap-3 text-[length:var(--fs-xs)] py-2" style="border-bottom:1px solid var(--border)">
        <span class="font-semibold truncate" style="min-width:8rem;max-width:12rem">${esc(s.id)}</span>
        ${ctxSpark(s.series, s.compactions)}
        <span class="muted" style="min-width:5rem">${(s.compactions||[]).length} compaction${(s.compactions||[]).length===1?'':'s'}</span>
        ${ineffCount ? `<span style="color:var(--z-bad)" title="compactions that recovered under 10% of context">${ineffCount} ineffective</span>` : ''}
      </div>`;
      }).join('')
    : `<div class="muted text-[length:var(--fs-xs)] py-1">No session context data in range.</div>`;
}

export function installSesstree(){
  const wrap = $('sesstree');
  if (!wrap) return;
  wrap.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sesstree-toggle]');
    if (!btn) return;
    const id = btn.dataset.sesstreeToggle;
    if (sesstreeCollapsed.has(id)) sesstreeCollapsed.delete(id);
    else sesstreeCollapsed.add(id);
    render();
  });
}

export function renderHeatmap(hm){
  const wrap = $('heatmap'), sub = $('heatsub'), card = $('heatcard');
  if (!wrap) return;
  const data = (hm||[]).filter(x => x && x.d);
  if (!data.length){ if (card) card.hidden = true; return; }
  if (card) card.hidden = false;

  // Per day: total calls + a per-provider breakdown. Provider identity comes
  // from the shared provOf() so a cell's colours match the provider badges,
  // the provider-distribution chart and the cost table exactly.
  const by = {};
  data.forEach(x => {
    const day = (by[x.d] ||= {v:0, prov:{}});
    const n = x.v || 0;
    day.v += n;
    // Pre-split rows (no provider fields) still work: they fall into '?' and
    // render with the neutral accent, so an old payload degrades rather than
    // throwing.
    const key = (x.p === undefined && x.url === undefined) ? '?' : provOf(x.p, x.m, x.url);
    day.prov[key] = (day.prov[key] || 0) + n;
  });

  const vals = Object.values(by).map(o => o.v).filter(v => v > 0).sort((a,b)=>a-b);
  const q = p => vals.length ? vals[Math.min(vals.length-1, Math.floor(vals.length*p))] : 0;
  const cuts = [q(.25), q(.5), q(.75), q(.92)];
  const level = v => !v ? 0 : v<=cuts[0] ? 1 : v<=cuts[1] ? 2 : v<=cuts[2] ? 3 : v<=cuts[3] ? 4 : 5;

  // A day's cell is a hard-stop linear-gradient: one band per provider, sized
  // by that provider's share of the day. Opacity still encodes volume (the
  // quartile level), so colour answers "who" and brightness answers "how much".
  const OPA = [0, .34, .52, .70, .86, 1];
  function cellStyle(day){
    const lv = level(day.v);
    if (!lv) return '';
    const parts = Object.entries(day.prov).sort((a,b)=>b[1]-a[1]);
    const alpha = OPA[lv];
    const col = k => {
      const c = (PROV[k]||{}).fg || 'var(--accent)';
      return `color-mix(in srgb, ${c} ${Math.round(alpha*100)}%, var(--border))`;
    };
    if (parts.length === 1) return `background:${col(parts[0][0])}`;
    let acc = 0;
    const stops = parts.map(([k, n]) => {
      const from = (acc / day.v) * 100; acc += n;
      return `${col(k)} ${from.toFixed(2)}% ${((acc / day.v) * 100).toFixed(2)}%`;
    });
    return `background:linear-gradient(135deg, ${stops.join(',')})`;
  }
  const provTip = day => Object.entries(day.prov).sort((a,b)=>b[1]-a[1])
    .map(([k,n]) => `${k} ${Math.round(n/day.v*100)}%`).join(' · ');

  // Always end on today and start on a Sunday, so columns are whole weeks.
  const end = new Date(); end.setHours(12,0,0,0);
  // A full year of columns: at full card width 26 weeks would blow each cell up
  // to ~56px, so a year both fills the space and keeps cells a sane size.
  const start = new Date(end); start.setDate(start.getDate() - 7*52);
  start.setDate(start.getDate() - start.getDay());
  const iso = d => d.toISOString().slice(0,10);

  const weeks = []; let col = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate()+1)){
    const k = iso(d);
    col.push({d:k, day: by[k] || null, v: (by[k]||{}).v || 0, dow: d.getDay()});
    if (d.getDay() === 6){ weeks.push(col); col = []; }
  }
  if (col.length) weeks.push(col);

  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let lastMon = -1;
  const heads = weeks.map(w => {
    const m = new Date(w[0].d + 'T12:00:00').getMonth();
    if (m !== lastMon){ lastMon = m; return `<span class="hm-mon">${MON[m]}</span>`; }
    return '<span class="hm-mon"></span>';
  }).join('');

  const cols = weeks.map(w => {
    const cells = [];
    for (let r = 0; r < 7; r++){
      const c = w.find(x => x.dow === r);
      cells.push(c
        ? `<i class="hm-d l${level(c.v)}"${c.day ? ` style="${cellStyle(c.day)}"` : ''}` +
          ` title="${c.d} · ${c.v.toLocaleString()} calls${c.day ? ' · ' + provTip(c.day) : ''}"></i>`
        : '<i class="hm-d hm-pad"></i>');
    }
    return `<div class="hm-w">${cells.join('')}</div>`;
  }).join('');

  // Legend: which providers appear in this range (colour = who), plus the
  // intensity ramp (brightness = how much). The old ramp alone no longer
  // explained the cells once they became multi-coloured.
  const seen = {};
  Object.values(by).forEach(day => Object.entries(day.prov)
    .forEach(([k,n]) => seen[k] = (seen[k]||0) + n));
  const provKeys = Object.entries(seen).sort((a,b)=>b[1]-a[1]).map(e=>e[0]);
  const provLegend = provKeys.map(k =>
    `<span class="hm-lg"><i class="hm-sw" style="background:${(PROV[k]||{}).fg||'var(--accent)'}"></i>` +
    `<span class="muted">${k}</span></span>`).join('');

  wrap.innerHTML =
    `<div class="hm-scroll"><div class="hm-months">${heads}</div>
      <div class="hm-grid">${cols}</div>
      <div class="hm-key">${provLegend}
        <span class="hm-sep"></span>
        <span class="muted">less</span>
        ${[0,1,2,3,4,5].map(l=>`<i class="hm-d l${l}"></i>`).join('')}
        <span class="muted">more</span></div></div>`;

  const total = vals.reduce((a,b)=>a+b,0);
  // by[] values are objects now: sort on .v, not the entry itself.
  const busiest = Object.entries(by).sort((a,b)=>b[1].v-a[1].v)[0];
  if (sub) sub.textContent =
    `${vals.length} active days · ${total.toLocaleString()} calls` +
    (busiest ? ` · busiest ${busiest[0]} (${busiest[1].v.toLocaleString()})` : '');
}

// ---- Hash routing (#5) --------------------------------------------------
// The hash is the single source of truth for which view is showing, so a
// deep link, a refresh, and the back button all agree. Without this the tab
// lived only in localStorage: a shared URL always opened on someone else's
// last-used tab.

// ── Prices view (2026-10-10): the per-1M rate sheet, previously the standalone
// costs.html, now an in-app view so there is exactly ONE dashboard surface.
// Data: window.COSTS_DATA, the JSON build_costs.write_costs_data emits and
// build_dashboard embeds — one source of truth.
// Served-by cell: provider badges where rates/traffic come from. Unused
// catalogue models legitimately have none (nothing was served) — shown as a
// muted dash, not an error.
const PRICE_SRC = {
  vendor:    {label: 'Vendor page', cls: 'pv-src-vendor'},
  openrouter:{label: 'OpenRouter', cls: 'pv-src-openrouter'},
  local:     {label: 'Local (electricity)', cls: 'pv-src-local'},
  web:       {label: 'Vendor page', cls: 'pv-src-vendor'},
  'free-tier': {label: 'Free tier', cls: 'pv-src-free'},
  unpriced:  {label: 'Unpriced on record', cls: 'pv-src-unpriced'},
  pinned:    {label: 'Pinned catalogue', cls: 'pv-src-pinned'},
};
// Same muted provider set as build_costs.PROV — one calm palette, both places.
const PROV_META = {
  anthropic: {logo: 'claude', color: '--prov-anthropic-chip'},
  'opencode-go':{sig: '\u25C8', color: '--prov-opencode-go-fg'},
  fireworks: {sig: '\u2726', color: '--prov-fireworks-fg'},
  'openai-codex':{logo: 'codex', color: '--prov-openai-codex-fg'},
  local: {sig: '\u25A3', color: '--prov-local-fg'},
  moa: {sig: '\u2B21', color: '--prov-moa-fg'},
  cloud: {sig: '\u2601', color: '--prov-cloud-fg'},
  nous: {sig: '\u25C6', color: '--prov-nous-fg'},
  // xai: same key provOf()/serving_provider_hint() emit for Grok bots.
  xai: {logo: 'xai', color: '--prov-xai-fg'},
};
let priceState = {q: '', tab: 'all'};
let priceTouched = false; // search keeps its text when re-rendering

// LST-193: the Prices header is a freshness pill with the ticket's own cuts —
// amber past 24 h, red past 72 h — not the generic cadence multiples. A price
// sheet that is four days old silently produces wrong cost figures, so it has
// to say so in colour before anyone reads a number off it.
export function priceFreshness(fresh){
  const PRICE_CUTS = {warn: 24 * 3600, bad: 72 * 3600};
  const f = fresh || {};
  const ageS = f.age_s == null ? null : Math.max(0, Math.round(f.age_s));
  if (ageS == null) {
    return {state: 'unknown', age_s: null, label: f.state ? String(f.state) : 'age unknown', hint: ''};
  }
  const state = ageS < PRICE_CUTS.warn ? 'fresh' : ageS < PRICE_CUTS.bad ? 'old' : 'stale';
  return {state, age_s: ageS, label: `${ago(ageS)} old`,
          hint: `catalogue fetched ${ago(ageS)} ago · amber past 24h, red past 72h · fed by llm-telemetry-build.timer`};
}

export function renderPrices(){
  const el = $('view-prices-container');
  const data = window.COSTS_DATA;
  if (!el) return;
  if (!$('priceSearch')) {           // shell mounts once; rebuild only if wiped
    if (data === undefined) { renderSkeleton(el); return; }
    if (!data || !Array.isArray(data.models)) {
      renderEmpty(el, {icon: '\u2205', message: 'Prices data not embedded in this build \u2014 run scripts/refresh-dashboard.sh.'});
      return;
    }
    if (!priceTouched) priceState.q = '';   // fresh mount starts clean
    el.innerHTML = pricesShell(data);
    installPriceControls();
  }
  // Table-only refresh keeps the search box and tabs (and their focus) alive.
  renderPriceTable(data);
  priceWhatIfInstall();
}

function pricesShell(data){
  const used = data.models.filter(m => (m.calls||0) > 0).length;
  const src = PRICE_SRC[data.catalog_source] ? data.catalog_source : 'openrouter';
  const fresh = data.freshness || {};
  const pf = priceFreshness(fresh);
  // LST-193: one pill carrying both halves of the question — how old the sheet
  // is and where the rates came from — so a reader never has to scroll to find
  // out whether the number they are about to trust is current.
  const srcLabel = (PRICE_SRC[src] || {label: data.catalog_source || 'catalogue'}).label;
  const pillCls = pf.state === 'stale' ? 'stamp stale' : pf.state === 'old' ? 'stamp old' : 'stamp';
  return `
  <div class="pt-4 pb-2 flex items-end justify-between flex-wrap gap-3" data-cat-state="${esc(src)}">
    <div>
      <div class="muted uppercase tracking-wide" style="font-size:var(--fs-xs)">Price sheet
        <span class="pv-freshpill ${pillCls}" data-fresh-state="${pf.state}"
              title="${escA(pf.hint)}">\u00b7 updated ${esc(pf.label)} \u00b7 ${esc(srcLabel)}</span>
      </div>
      <div class="muted pv-shell-sub" style="font-size:var(--fs-xs)">${data.catalog_size.toLocaleString()} models in catalogue \u00b7 ${used} with observed traffic \u00b7 generated ${esc((data.generated||'').replace('T',' '))}</div>
    </div>
    <div class="flex items-center gap-2 flex-wrap">
      <input id="priceSearch" class="chip" placeholder="Search model, provider or source\u2026" value="${esc(priceState.q)}" style="min-width:220px;font-size:var(--fs-xs)">
      <div id="priceTabs" class="flex gap-1">
        ${[['all','All'],['used','Used'],['local','Local'],['vendor','Vendor'],['openrouter','OpenRouter'],['unpriced','Unpriced']]
          .map(([k,l]) => `<button type="button" class="chip pt-tab${priceState.tab===k?' on':''}" data-tab="${k}" style="font-size:var(--fs-xs);text-transform:none;letter-spacing:0">${l}</button>`).join('')}
      </div>
    </div>
  </div>
  <div id="pricesTableWrap" class="pv-wrap card"></div>
  <div class="muted mt-2" data-parity="price-note" style="font-size:var(--fs-xs)">Costs shown at each model\u2019s own rate; local models burn electricity (energy), never the vendor metre.</div>
  ${priceWhatIfShell()}
}`;
}

// ---- What-if calculator (was the standalone sheet's costs.js) -------------
// Same contract as the old page: grouped select (local / metered / free /
// unpriced, used-first inside each group), accepts 100k / 1.5m input shorthands,
// unpriced models say "no rate available" and NEVER $0. Rates come from the
// same embedded payload as the table, so there is one source of truth.
let whatIfInit = false;

function priceWhatIfShell(){
  return `
  <div class="card p-4 mt-3">
    <div class="lbl mb-2">What-if calculator</div>
    <div class="flex items-end flex-wrap gap-3">
      <label class="flex-1" style="min-width:260px">
        <div class="muted" style="font-size:var(--fs-xs)">Model</div>
        <select id="cm" class="chip" style="width:100%;font-size:var(--fs-xs)"></select>
      </label>
      <label><div class="muted" style="font-size:var(--fs-xs)">In tokens</div>
        <input id="ci" class="chip" placeholder="100k" value="10k" style="max-width:120px;font-size:var(--fs-xs)"></label>
      <label><div class="muted" style="font-size:var(--fs-xs)" title="Tokens per run served from the provider's cache - prefilled from this model's observed mix; bills at the cache-read rate">Cached in</div>
        <input id="cc" class="chip" placeholder="0" style="max-width:120px;font-size:var(--fs-xs)"></label>
      <label><div class="muted" style="font-size:var(--fs-xs)">Out tokens</div>
        <input id="co" class="chip" placeholder="50k" value="5k" style="max-width:120px;font-size:var(--fs-xs)"></label>
      <label><div class="muted" style="font-size:var(--fs-xs)">Runs</div>
        <input id="cr" class="chip" value="1" style="max-width:90px;font-size:var(--fs-xs)"></label>
    </div>
    <div id="ctot" class="mt-2" style="font-size:var(--fs-lg);font-weight:600"></div>
    <div id="cbrk" class="muted" style="font-size:var(--fs-xs)"></div>
  </div>`;
}

function priceWhatIfInstall(){
  const sel = $('cm');
  if (!sel || sel.options.length) return;   // shell mounts once
  const data = window.COSTS_DATA || {};
  const M = (data.models || []).map((m, i) => ({
    n: m.short || m.model, i: m.in_1m || 0, o: m.out_1m || 0,
    by: m.served_by && m.served_by !== '\u2014' ? m.served_by : null,
    mix: (m.inp && m.cache) ? Math.max(0, Math.min(1, m.cache / (m.inp + m.cache))) : null,
    s: m.source, u: (m.calls || 0) > 0 ? 1 : 0, ix: i,
  }));
  const KIND = m => m.s === 'local' ? 'local'
    : m.s === 'unpriced' ? 'unpriced'
    : m.s === 'free-tier' ? 'free' : 'metered';
  const GROUPS = [['local', 'Local (electricity)'], ['metered', 'Metered (billed per token)'],
                  ['free', 'Free tier ($0)'], ['unpriced', 'Unpriced (no rate)']];
  GROUPS.forEach(([k, label]) => {
    const ms = M.map((m, ix) => [m, ix]).filter(([m]) => KIND(m) === k)
      .sort(([a], [b]) => (b.u - a.u) || a.n.localeCompare(b.n));
    if (!ms.length) return;
    const g = document.createElement('optgroup');
    g.label = label + ' \u00b7 ' + ms.length;
    ms.forEach(([m, ix]) => {
      const o2 = document.createElement('option');
      o2.value = String(ix);
      o2.textContent = m.n + (m.by ? '  \u00b7 ' + m.by : '') + (m.u ? '  \u2022 used' : '');
      g.appendChild(o2);
    });
    sel.appendChild(g);
  });
  const used = M.map((m, ix) => [m, ix]).filter(([m]) => m.u && KIND(m) === 'metered')
    .sort(([a], [b]) => b.o - a.o);
  if (used.length) sel.value = String(used[0][1]);
  // prefill "Cached in" from this model's observed prompt mix (per-run),
  // so the default estimate reflects how the fleet actually uses it
  const prefill = () => {
    const m = M[sel.value]; if (!m) return;
    const p = $('cc'); if (!p) return;
    p.placeholder = m.mix == null ? '0' : String(Math.round(m.mix * 100)) + '% of in';
    if (m.mix != null && !p.value) p.value = String(Math.round(m.mix * 100));
  };
  if (!whatIfInit) {
    whatIfInit = true;
    ['cm', 'ci', 'cc', 'co', 'cr'].forEach(id => {
      const e2 = $(id);
      if (e2) { e2.addEventListener('input', priceWhatIfCalc); e2.addEventListener('change', priceWhatIfCalc); }
    });
    sel.addEventListener('change', prefill);
  }
  prefill();
  priceWhatIfCalc();
}

export function wiParseTokens(s){
  s = String(s).trim().toLowerCase().replace(/[, _]/g, '');
  const mult = s.endsWith('m') ? 1e6 : s.endsWith('k') ? 1e3 : 1;
  const n = parseFloat(mult === 1 ? s : s.slice(0, -1));
  return isFinite(n) && n >= 0 ? n * mult : 0;
}

export function wiMoney(v){
  return v >= 1 ? '$' + v.toFixed(2)
       : v >= 0.01 ? '$' + v.toFixed(3)
       : v > 0 ? '$' + v.toFixed(5)
       : '$0.00';
}

function priceWhatIfCalc(){
  const data = window.COSTS_DATA || {};
  const M = (data.models || []).map((m, i) => ({
    n: m.short || m.model, i: m.in_1m || 0, o: m.out_1m || 0,
    c: (m.cache_1m != null) ? m.cache_1m : null,
    s: m.source, u: (m.calls || 0) > 0 ? 1 : 0, ix: i,
  }));
  const sel = $('cm'); if (!sel || !M.length) return;
  const m = M[sel.value]; if (!m) return;
  const k = m.s === 'local' ? 'local'
    : m.s === 'unpriced' ? 'unpriced'
    : m.s === 'free-tier' ? 'free' : 'metered';
  const tot = $('ctot'), brk = $('cbrk');
  tot.dataset.kind = k;
  if (k === 'unpriced'){
    tot.textContent = 'no rate available';   // never a silent $0
    tot.style.color = 'var(--z-bad)';
    brk.textContent = 'This model has no price in the catalogue or WEB_RATES, so a job on it cannot be costed.';
    return;
  }
  const i = wiParseTokens($('ci').value), o = wiParseTokens($('co').value);
  const runs = Math.max(1, Math.round(wiParseTokens($('cr').value) || 1));
  // Cache-aware: cached prompt tokens bill at the cache-read rate, the rest
  // at the fresh-input rate. Cache reads outnumber fresh inputs ~30:1 in
  // this fleet, so billing every input at the fresh rate overstated badly.
  const cached = Math.min(i, wiParseTokens($('cc') ? $('cc').value : ''));
  const fresh = Math.max(0, i - cached);
  const cin = fresh / 1e6 * (m.i || 0);
  const ccin = m.c != null ? cached / 1e6 * m.c : cached / 1e6 * (m.i || 0);
  const cout = o / 1e6 * (m.o || 0);
  const un = m.c == null && k === 'metered';   // metered & no published rate
  const total = (cin + ccin + cout) * runs;
  const what = k === 'local' ? 'electricity' : k === 'free' ? 'free tier' : 'billed';
  tot.textContent = (k === 'local' ? '\u2248 ' : '') + wiMoney(total) + ' ' + what;
  tot.style.color = k === 'local' ? 'var(--z-warn)' : 'inherit';
  const per = runs > 1 ? ` \u00d7 ${runs} runs` : '';
  brk.innerHTML =
    `in ${wiMoney(cin)} + cached ${wiMoney(ccin)} + out ${wiMoney(cout)}${per}` +
    (un ? ' \u00b7 no published cache rate \u2014 cached tokens billed at the fresh rate' : '') +
    (k === 'local' ? '<br>your power cost, not billed by anyone'
     : k === 'free' ? '<br>OpenRouter free tier: $0 per token' : '');
}

function priceTabsRow(models){
  const t = priceState.tab;
  const pass = m =>
    t === 'all' ? true :
    t === 'used' ? (m.calls||0) > 0 :
    t === 'local' ? m.source === 'local' :
    t === 'vendor' ? m.source === 'vendor' :
    t === 'openrouter' ? m.source === 'openrouter' :
    m.source === 'unpriced';
  return models.filter(pass);
}

function renderPriceTable(data){
  const wrap = $('pricesTableWrap');
  if (!wrap) return;
  const q = priceState.q.trim().toLowerCase();
  let rows = priceTabsRow(data.models);
  // LST-193: search reaches the provider and the rate source too, not just the
  // model name — "fireworks" or "local" are the questions people actually ask
  // of a price sheet, and a name-only filter made that a manual scroll.
  if (q) rows = rows.filter(m => {
    const provs = (m.providers || []).join(' ') + ' ' + (m.served_by || '') + ' ' + (m.inferred_by || '');
    const srcLabel = (PRICE_SRC[m.source] || {label: m.source || ''}).label;
    return (m.model||'').toLowerCase().includes(q)
        || provs.toLowerCase().includes(q) || srcLabel.toLowerCase().includes(q);
  });
  rows = rows.slice().sort((a,b) => (b.calls||0)-(a.calls||0) || (b.cost||0)-(a.cost||0));
  wrap.innerHTML = `
  <table class="pv-tbl"><thead><tr>
    <th>Model</th><th class="num">In $/1M</th><th class="num">Out $/1M</th><th class="num">Cache $/1M</th>
    <th>Source</th><th class="num">Calls</th><th class="num">Tok Out</th><th class="num">Spend</th><th>Served by</th>
  </tr></thead><tbody>
  ${rows.map(m => priceRow(m)).join('') || '<tr><td colspan="9" class="muted" style="padding:1rem">No models match.</td></tr>'}
  </tbody></table>
  <div class="muted p-2" data-parity="price-shown" style="font-size:var(--fs-xs)">${rows.length} shown of ${data.models.length}</div>`;
  enhanceTable(wrap.querySelector('table'), 'pv-tbl');
}

function priceRow(m){
  const rate = r => r == null ? '<span class="muted">\u2014</span>' : ('$' + (r < 0.01 ? r.toFixed(4) : r < 1 ? r.toFixed(3) : r.toLocaleString(undefined,{maximumFractionDigits:2})));
  const used = (m.calls||0) > 0;
  const srcMeta = PRICE_SRC[m.source] || {label: m.source, cls: ''};
  const provs = used ? (m.providers && m.providers.length ? m.providers : (m.served_by ? [m.served_by] : [])) : [];
  // Unused rows can now carry an INFERRED serving provider (build_costs
  // resolves it from the model's family; provenance rides in inferred_by).
  // Shown as a dashed hint badge so an inferred provider is never confused
  // with an observed one — the "—" only survives when nothing is knowable.
  const inf = !used && !provs.length && m.inferred_by ? [m.inferred_by] : [];
  const provHtml = provs.length || inf.length
    ? (provs.length ? provs : inf).map((pv) => {
        const meta = PROV_META[pv] || {sig: '\u25CF', color: '--lt-slate'};
        const inferred = !provs.length;
        const mc = rtColor(meta.color);
        return `<span class="pv-badge${inferred ? ' pv-badge-inferred' : ''}" title="${inferred ? 'Inferred from the model\'s family \u2014 no traffic recorded yet' : 'Observed traffic ran through this provider'}"`
          + ` style="color:${mc};border-color:color-mix(in srgb,${mc} 45%,transparent);background:color-mix(in srgb,${mc} 12%,var(--card))">${meta.logo ? kindLogo(meta.logo) : meta.sig} ${esc(pv)}</span>`;
      }).join(' ')
    : `<span class="muted" title="${used ? 'Observed traffic ran through this provider, but the telemetry could not attribute it' : 'No observed traffic for this model yet — served-by fills in after your first calls'}">\u2014</span>`;
  // LST-193: the chip now carries the provenance the reviewer asked for — a
  // manual override is visibly tagged (its number is a human decision, not a
  // fetched price), and every row's tooltip states the rate's origin and the
  // age of the sheet it came from, so no figure is trusted blind.
  const originTip = {
    catalog: 'live OpenRouter catalogue rate',
    override: 'manual override from pricing.RATE_OVERRIDES — beats the live catalogue on purpose',
    builtin: 'built-in vendor rate table (the catalogue does not list this model)',
    local: 'local model — electricity cost, never a vendor rate',
    'free-tier': 'free tier — $0 by contract',
  }[m.rate_origin] || 'no rate on record';
  const sheetAge = (window.COSTS_DATA && window.COSTS_DATA.freshness || {}).age_s;
  const ageTip = sheetAge == null ? '' : ` · sheet fetched ${ago(Math.round(sheetAge))} ago`;
  const overrideTag = m.rate_origin === 'override'
    ? '<span class="pv-src pv-src-override" title="Manual override, not a fetched rate">override</span> '
    : '';
  return `<tr class="${used ? '' : 'pv-unused'}" data-model="${esc(m.model)}"
    data-used="${used ? '1' : '0'}" data-source="${esc(m.source)}"
    ${m.oid ? `data-oid="${esc(m.oid)}"` : ''}>
    <td>${esc(m.model)}</td>
    <td class="num">${rate(m.in_1m)}</td><td class="num">${rate(m.out_1m)}</td><td class="num">${rate(m.cache_1m)}</td>
    <td>${overrideTag}<span class="pv-src ${srcMeta.cls}" title="${escA(originTip)}${escA(ageTip)}">${esc(srcMeta.label)}</span></td>
    <td class="num">${used ? (m.calls||0).toLocaleString() : '<span class="muted">\u2014</span>'}</td>
    <td class="num">${used ? fmtN(m.outp) : '<span class="muted">\u2014</span>'}</td>
    <td class="num">${used ? fmtMoney(m.cost) : '<span class="muted">\u2014</span>'}</td>
    <td>${provHtml}</td>
  </tr>`;
}

function fmtN(n){ n = n || 0;
  for (const [u,d] of [['B',1e9],['M',1e6],['K',1e3]]) if (n >= d) return (n/d).toFixed(1)+u;
  return String(Math.round(n));
}
function fmtMoney(v){ if (v == null) return '\u2014'; if (v < 0.01) return '$'+v.toFixed(4); if (v < 1) return '$'+v.toFixed(3); return '$'+v.toLocaleString(undefined,{maximumFractionDigits:2}); }

function installPriceControls(){
  const s = $('priceSearch');
  if (s) s.addEventListener('input', () => {
    priceState.q = s.value; priceTouched = true;
    const data = window.COSTS_DATA; if (data) renderPriceTable(data);
    const s2 = $('priceSearch'); if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); }
  });
  document.querySelectorAll('#priceTabs .pt-tab').forEach(b => b.addEventListener('click', () => {
    priceState.tab = b.dataset.tab;
    document.querySelectorAll('#priceTabs .pt-tab').forEach(x => x.classList.toggle('on', x.dataset.tab === priceState.tab));
    const data = window.COSTS_DATA; if (data) renderPriceTable(data);
  }));
}

