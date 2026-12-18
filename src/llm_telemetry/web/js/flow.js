/**
 * Flow: the provider→model→task force graph (layout, drag, focus/dim,
 * tooltip), the task-queue visualisation and the agent cards.
 */
import { $, MU, Z, ago, esc, escA, hashHue, short } from './palette.js';
import { current } from './charts.js';
import { provLogoSvg, tipPlace } from './views.js';
import { DATA, hueCss } from './main.js';
import { inFlight, kindMeta } from './live.js';
import { profileHue } from './router.js';
import { lnOpenModal, sfOpenPalette } from './drawer.js';

// LST-261: the queue is three glass jars of small balls. Depot = requests waiting at an Ollama
// host, on the line = live sessions (Hermes, Pi, Claude, Codex), yard = finished sessions. One
// ball per task, piled from the bottom (no scrolling: the balls shrink, then a "+N" chip takes
// over); balls are keyed and reused across polls, so only real arrivals/departures animate.
export function renderQueue(){
  const p = DATA.profiles[current] || {};
  const hosts = (DATA.ollama && DATA.ollama.hosts) || [];
  const titleOf = (title, model) => (title && title !== '(untitled)') ? title : (short(model) || 'session');

  // Queue lane = the fleet hub's own admission queue (probe reads :11434/status
  // every 5s and stores it as ollama.fleet). One brick per request WAITING at a
  // fleet host. Falls back to the per-host estimate only when the hub is down.
  const fleet = DATA.ollama && DATA.ollama.fleet;
  const fleetOk = !!(fleet && fleet.ok && Array.isArray(fleet.hosts));
  const qhosts = fleetOk
    ? fleet.hosts.map(h => ({ label: h.name, queue: h.queued, oldest_wait_s: h.oldest_wait_s,
        inflight: h.inflight, slots: h.slots, state: h.state, by_priority: h.by_priority }))
    : hosts;

  const queuedAll = [];
  qhosts.forEach(h => {
    const depth = Math.max(0, (+h.queue || 0));
    for (let i = 0; i < depth; i++) {
      queuedAll.push({ key: `q:${h.label}:${i}`, kind: 'q', label: h.label, host: h.label, pos: i + 1, depth,
        wait_s: h.oldest_wait_s, inflight: h.inflight, slots: h.slots, hub: fleetOk });
    }
  });

  // Hermes rows of this profile plus the fleet-wide Pi/Claude/Codex sessions.
  const runningAll = inFlight(p, DATA.pi_live, DATA.agent_live)
    .sort((a, b) => (+a.S.idle_s || 0) - (+b.S.idle_s || 0)) // most recently active leads
    .map(({ kind, S: L }) => {
      const hermes = kind === 'hermes', sid = hermes ? L.id : L.session_id;
      return {
        key: hermes ? `s:${sid}` : `${kind}:${sid}`, kind: 'r', eng: kind, sid, label: titleOf(L.title, L.model),
        model: short(L.model) || '', profile: L.profile || '', hue: hashHue(L.model || ''),
        phase: L.phase || '', state: /compress/i.test(L.phase || '') ? 'compressing' : /wait|approv|blocked|input/i.test(L.phase || '') ? 'waiting' : 'running',
        category: L.category || '', idle_s: L.idle_s, up: L.uptime_s, cost: +L.cost_usd || 0, covered: L.cost_class === 'subscription',
        tools: (L.tools || []).length, nmodels: L.nmodels,
      };
    });

  const doneAll = (p.recent_sessions || [])
    .slice()
    .sort((a, b) => (+b.last_ts || 0) - (+a.last_ts || 0))
    .map(s => ({
      key: `s:${s.id}`, kind: 'd', sid: s.id, label: titleOf(s.title, s.last_model || s.model),
      model: short(s.last_model || s.model) || '', profile: current, dur_s: s.dur_s, last_ts: s.last_ts,
      tokens: s.tokens, api_calls: s.api_calls, cost: +s.cost_usd || 0, hue: hashHue(s.last_model || s.model || ''),
    }));

  qtDemoWire(queuedAll, runningAll, doneAll);
  paintTrain(...qtDemoApply(queuedAll, runningAll, doneAll));

  const sub = $('qsub');
  if (sub){
    const busy = qhosts.filter(h => (+h.queue || 0) > 0).map(h => h.label);
    const nh = fleetOk ? (fleet.hosts_total || qhosts.length) : hosts.length;
    const down = fleetOk && fleet.hosts_up != null && fleet.hosts_up < nh ? ` · ${nh - fleet.hosts_up} down` : '';
    sub.textContent = busy.length
      ? `backed up on ${busy.join(', ')} · ${nh} host${nh===1?'':'s'}${down}`
      : (nh ? `fleet clear · ${nh} host${nh===1?'':'s'}${down}` : (fleet && !fleet.ok ? 'fleet hub unreachable' : ''));
  }
}

// Preview-only: `?demoQueue=1` cycles one synthetic task Depot -> Line -> Yard every 3s so the
// jar motion can be watched without live traffic. Inert (returns the lists untouched) otherwise.
const QT_DEMO = { on: null, step: 0, timer: 0, last: null };
export function qtDemoOn(){
  if (QT_DEMO.on === null) QT_DEMO.on = /[?&]demoQueue=1(?:&|$)/.test((typeof window !== 'undefined' && window.location && window.location.search) || '');
  return QT_DEMO.on;
}
export function qtDemoApply(q, r, d){
  if (!qtDemoOn()) return [q, r, d];
  const n = Math.floor(QT_DEMO.step / 3), ph = QT_DEMO.step % 3, id = 'demo' + n;
  const base = { label: 'Demo task ' + (n + 1) + ': a long synthetic title that wraps over a few lines in the tile', model: 'demo', profile: 'demo', hue: 28 + (n * 47) % 300, sid: id };
  const past = [];
  for (let i = Math.max(0, n - 3); i < n; i++) past.push({ ...base, key: 's:demo' + i, kind: 'd', label: 'Demo task ' + (i + 1), sid: 'demo' + i, hue: 28 + (i * 47) % 300, last_ts: Date.now() / 1000 - 60 });
  const mine = ph === 0 ? [{ key: 'q:demo:' + n, kind: 'q', label: 'demo', host: 'demo-host', pos: 1, depth: 1 }]
    : ph === 1 ? [{ ...base, key: 's:' + id, kind: 'r', eng: 'hermes', state: 'running', idle_s: 2 }]
    : [{ ...base, key: 's:' + id, kind: 'd', last_ts: Date.now() / 1000 }];
  return [q.concat(ph === 0 ? mine : []), r.concat(ph === 1 ? mine : []), (ph === 2 ? mine : []).concat(past, d)];
}
function qtDemoWire(q, r, d){
  if (!qtDemoOn()) return;
  QT_DEMO.last = [q, r, d];
  if (QT_DEMO.timer) return;
  QT_DEMO.timer = setInterval(() => { QT_DEMO.step++; paintTrain(...qtDemoApply(...QT_DEMO.last)); }, 3000);
}

export function trainBall(it){
  const c = document.createElement('button');
  const st = it.kind === 'q' ? 'bk-wait' : it.kind === 'r' ? 'bk-run' : 'bk-ok sm';
  c.className = 'qt-ball bk qt-' + it.kind + ' ' + st;
  c.setAttribute('type', 'button'); c.setAttribute('aria-label', 'Task (queue item)');   // refined per render
  c.dataset.key = it.key;
  c.tabIndex = 0;
  const g = document.createElement('span'); g.className = 'qt-ball-g'; c.appendChild(g);
  return c;
}

// Deterministic 0..1 from a string: the same task id always lands on the same spot,
// so a 5s poll never re-shuffles the pile.
export function qtSeed(key){
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export const QT_CAP = Infinity;                     // no cap: fit as many balls as the jar holds
// Ball px: start at QT_MAX and step down to QT_MIN until the pile fits in QT_FILL of the jar.
export const QT_MAX = 28;
export const QT_MIN = 18;
// User rule: balls show provider icons. Do not replace with letters.
// Every ball (and the legend) carries its provider's brand SVG via provLogoSvg/provOf from
// views.js. A depot/queue ball has no model — it is a request waiting at an Ollama host — so it
// shows the Ollama logo; a provider with no brand mark gets a neutral hexagon, never a letter.
export function qtBallIcon(it){
  const model = it.model || '';
  const html = provLogoSvg(model, 14, it.kind === 'q' && !model ? 'local' : '');
  // provLogoSvg sizes the mark for inline text (fixed px in the style); the ball scales the icon
  // from the ball itself in CSS instead, so drop the fixed size and keep the brand fill.
  const svg = /<svg[\s>]/.test(html) ? html.replace(/width:\d+px;height:\d+px;?/, '') : '';
  if (svg) return svg;
  // No brand mark for this provider: a neutral hexagon, never the monogram letters.
  return '<svg class="qt-generic" viewBox="0 0 24 24" aria-hidden="true" style="fill:var(--c-neutral)"><path d="M12 2.6 20.2 7.1v9.8L12 21.4 3.8 16.9V7.1z"/></svg>';
}
// The legend swatch is filled from the very same icon path as the balls (user rule: the jar
// legend shows provider icons too, never letters).
export function qtLegend(){
  const gl = $('qt-leg-ico');
  if (gl && !gl.firstChild) gl.innerHTML = qtBallIcon({ kind: 'q' });
}
export const QT_FILL = 0.5;

// Pour the balls in, oldest first: each one drops from a seeded column (best of six, so it
// rolls into a valley) and rests on whatever is below. Only earlier balls matter, so
// appending a task never moves the existing pile. Centres, in px, inside a w x h box.
export function qtPack(keys, w, h, size, chip){
  const r = size / 2, d = size * 0.9, pad = 7, balls = [], chipW = 56, chipH = 50;   // the +N button, top right (44px tap target on touch)
  let top = h, ok = true;
  // A ball is clipped by the roof of the box (a running ball is 1.14x tall) or hidden by the +N chip.
  const fits = (x, y) => y - r * 1.14 >= 2 && !(chip && x + r > w - chipW && y - r < chipH);
  keys.forEach(k => {
    let best = null;
    for (let t = 0; t < 6; t++){
      const x = r + pad + qtSeed(k + ':' + t) * Math.max(0, w - size - 2 * pad);
      let y = h - r - pad;
      for (const b of balls){ const dx = Math.abs(b.x - x); if (dx < d) y = Math.min(y, b.y - Math.sqrt(d * d - dx * dx)); }
      const good = fits(x, y);
      if (!best || (good && !best.good) || (good === best.good && y > best.y)) best = { x, y, good };
    }
    if (!best.good) ok = false;
    balls.push({ x: best.x, y: best.y, rz: (qtSeed(k + ':r') - 0.5) * 44 });
    top = Math.min(top, best.y - r);
  });
  return { balls, top, ok };
}

// How many of the newest `keys` (oldest first) can sit in the box at the smallest ball size with
// none clipped or covered. Whatever does not fit joins the "+N" count, so a ball is never half hidden.
export function qtFit(keys, w, h, more){
  for (let n = keys.length; n > 0; n--){
    if (qtPack(keys.slice(keys.length - n), w, h, QT_MIN, more || n < keys.length).ok) return n;
  }
  return 0;
}

// Size the whole jar (steps down from 28px to 18px as it fills), pack it and write the
// positions. A ball that already sat somewhere and now moves glides there (.qt-repack).
export function qtLayout(box, els){
  const w = box.clientWidth || 200, h = box.clientHeight || 240;
  const keys = els.map(c => c.dataset.key);
  const chip = !!box._qtMore;
  let size = QT_MAX, pk = qtPack(keys, w, h, size, chip);
  while (size > QT_MIN && (pk.top < h * (1 - QT_FILL) || !pk.ok)){ size--; pk = qtPack(keys, w, h, size, chip); }
  const pos = pk.balls.map(b => [b.x.toFixed(1) + 'px', b.y.toFixed(1) + 'px']);
  const moved = els.some((c, i) => c._qtL !== undefined && (c._qtL !== pos[i][0] || c._qtT !== pos[i][1] || c._qtS !== size));
  if (moved){
    box.classList.add('qt-repack');
    clearTimeout(box._qtRp);
    box._qtRp = setTimeout(() => box.classList.remove('qt-repack'), 360);
  }
  // Liquid rises with the pile: at least as high as the balls, so the count and the fill agree.
  const jar = box.closest && box.closest('.qt-jar'), body = jar && jar.querySelector('.qt-body');
  if (jar && body && body.clientHeight && els.length){
    const pile = (h - pk.top) + size * 0.5 + 14;
    jar.style.setProperty('--fill', Math.min(94, 100 * pile / body.clientHeight).toFixed(1) + '%');
  }
  els.forEach((c, i) => {
    const fresh = c._qtL === undefined;
    c._qtL = pos[i][0]; c._qtT = pos[i][1]; c._qtS = size;
    c.style.left = pos[i][0]; c.style.top = pos[i][1];
    c.style.setProperty('--sz', size + 'px');
    c.style.setProperty('--zr', String(Math.round(pk.balls[i].y)));
    c.style.setProperty('--rz', pk.balls[i].rz.toFixed(1) + 'deg');
    if (fresh) c.style.setProperty('--drop', Math.round(Math.min(pk.balls[i].y, 150)) + 'px');
    c.classList.toggle('qt-sm', size <= QT_MIN + 2);
  });
}
export function qtRelayout(box){ if (box && box._qtEls && box._qtEls.length) qtLayout(box, box._qtEls); }

// Keyed reconcile of one jar. Returns the balls created this pass so the caller can fly
// them in from where the task was a moment ago. `elsewhere` = keys now in any jar: a ball
// whose task moved is removed at once (the flying ghost replaces it) instead of fading.
export function paintBalls(box, items, decorate, elsewhere){
  const have = new Map();
  [...box.children].forEach(c => {
    if (c.dataset && c.dataset.key && !c.classList.contains('qt-leaving')) have.set(c.dataset.key, c);
  });
  // Stable order: waiting preserves host queue order; running/done show newest first.
  const seq = box._qtSeq || (box._qtSeq = new Map()), live = new Set(items.map(it => it.key));
  [...seq.keys()].forEach(k => { if (!live.has(k)) seq.delete(k); });
  for (let i = items.length - 1; i >= 0; i--){
    if (!seq.has(items[i].key)) seq.set(items[i].key, box._qtN = (box._qtN || 0) + 1);
  }
  const byOrder = items.length && items[0].kind === 'q'
    ? items.slice()
    : items.slice().sort((a, b) => seq.get(b.key) - seq.get(a.key));
  const limit = items.length && items[0].kind === 'd' ? 48 : 80;
  const vis = byOrder.slice(0, Math.min(byOrder.length, QT_CAP, limit));
  const hidden = items.length - vis.length;
  box._qtMore = hidden > 0;
  const where = { q: 'waiting', r: 'running', d: 'finished' };
  const keep = new Set(), fresh = [], els = [];
  vis.forEach(it => {
    let c = have.get(it.key);
    if (!c){ c = trainBall(it); fresh.push(c); }
    keep.add(c); els.push(c);
    const eng = it.eng && it.eng !== 'hermes' ? (' · ' + kindMeta(it.eng).label + ' agent') : '';
    const when = carMeta(it);
    const ik = it.model || ('#' + it.kind);
    let gl = c.querySelector('.qt-gl');
    if (!gl){ gl = document.createElement('span'); gl.className = 'qt-gl'; gl.setAttribute('aria-hidden', 'true'); c.appendChild(gl); }
    if (gl.dataset.g !== ik){ gl.dataset.g = ik; gl.innerHTML = qtBallIcon(it); }

    // Front face of the 3D brick: readable prompt/task title + compact model pill + time/position.
    let nm = c.querySelector('.bk-n');
    if (!nm){ nm = document.createElement('span'); nm.className = 'bk-n'; c.appendChild(nm); }
    const titleTxt = it.kind === 'q' ? String(it.host || it.label || 'queue') : String(it.label || it.model || 'session');
    if (nm.textContent !== titleTxt) nm.textContent = titleTxt;

    let md = c.querySelector('.bk-model');
    const modTxt = it.kind === 'q' ? 'ollama' : (it.model || '');
    if (modTxt){
      if (!md){ md = document.createElement('span'); md.className = 'bk-model'; c.appendChild(md); }
      if (md.textContent !== modTxt) md.textContent = modTxt;
    } else if (md){ md.remove(); }

    let tm = c.querySelector('.bk-t');
    const timeTxt = it.kind === 'q' ? ('#' + it.pos + '/' + it.depth)
      : it.kind === 'r' ? (it.idle_s != null ? ago(Math.max(0, +it.idle_s)) : '')
      : (it.dur_s != null ? ago(Math.max(0, +it.dur_s)) : (it.last_ts ? ago(Math.max(0, Date.now() / 1000 - it.last_ts)) : ''));
    if (timeTxt){
      if (!tm){ tm = document.createElement('span'); tm.className = 'bk-t'; c.appendChild(tm); }
      if (tm.textContent !== timeTxt) tm.textContent = timeTxt;
    } else if (tm){ tm.remove(); }

    c.setAttribute('aria-label', (where[it.kind] || '') + ': ' + it.label + (it.model ? ' · ' + it.model : '') + eng + (when ? ' · ' + when : ''));
    c._qt = it;
    const isWarn = it.state === 'waiting' || it.state === 'compressing';
    c.classList.toggle('qt-run', it.kind === 'r');
    c.classList.toggle('qt-warn', it.state === 'waiting');
    c.classList.toggle('bk-wait', it.kind === 'q');
    c.classList.toggle('bk-run', it.kind === 'r' && !isWarn);
    c.classList.toggle('bk-warn', it.kind === 'r' && isWarn);
    c.classList.toggle('bk-diag', it.kind === 'r' && isWarn);
    c.classList.toggle('bk-ok', it.kind === 'd');
    c.classList.toggle('sm', it.kind === 'd');
    decorate(c, it);
  });
  fresh.forEach(c => box.appendChild(c));
  box._qtEls = els;
  have.forEach((c, k) => {
    if (keep.has(c)) return;
    if (elsewhere && elsewhere.has(k)){ c.remove(); return; }
    c.classList.add('qt-leaving');
    setTimeout(() => c.remove(), 360);
  });
  let chip = box._qtChip;
  if (hidden > 0){
    if (!chip){
      chip = document.createElement('button'); chip.className = 'qt-overflow'; chip.setAttribute('type', 'button');
      box._qtChip = chip; box.appendChild(chip);
    }
    chip.textContent = '+' + hidden;
    chip.setAttribute('aria-label', hidden + ' more tasks; open the session finder');
  } else if (chip){ chip.remove(); box._qtChip = null; }
  return fresh;
}

// Second line of a ball's label: who ran it, how long ago, and a short id so two balls
// with the same title can still be told apart.
export function carMeta(it){
  const id = it.sid ? '#' + String(it.sid).slice(-6) : '';
  const at = it.kind === 'd' ? (it.last_ts ? ago(Math.max(0, Date.now() / 1000 - it.last_ts)) + ' ago' : '')
    : it.idle_s != null ? ago(+it.idle_s) + ' ago' : '';
  if (it.kind === 'q') return `${it.host} · ${it.pos} of ${it.depth}`;
  return [at, it.profile, id].filter(Boolean).join(' · ');
}

export const ttRow = (k, v) => (v === '' || v == null || v === 0) ? ''
  : `<div class="ft-r"><span>${esc(k)}</span><b>${esc(String(v))}</b></div>`;
// Hover/focus card for one ball. Only fields the feeds really carry.
export function carTip(it){
  if (!it) return '';
  const row = ttRow;
  const tk = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n);
  if (it.kind === 'q'){
    return `<div class="ft-h">Waiting on ${esc(it.host)}</div>`
      + row('position', `${it.pos} of ${it.depth}`)
      + row('oldest wait', it.wait_s != null ? ago(Math.max(0, Math.round(+it.wait_s))) : '')
      + row('slots busy', it.slots != null && it.inflight != null ? `${it.inflight} of ${it.slots}` : '')
      + row('state', it.hub ? 'queued at the fleet hub' : 'queued at the Ollama host');
  }
  const head = `<div class="ft-h">${esc(it.label)}</div>`;
  if (it.kind === 'r'){
    return head + row('state', ({ compressing: 'compressing', waiting: 'waiting on a tool or approval' })[it.state] || 'running')
      + row('engine', kindMeta(it.eng).label) + `<div class="ft-r"><span>${esc('model')}</span><b>${provLogoSvg(it.model)} ${esc(it.model || '')}</b></div>` + row('profile', it.profile)
      + row('doing', it.phase || it.category)
      + row('last activity', it.idle_s != null ? ago(+it.idle_s) + ' ago' : '')
      + row('tools used', it.tools) + row('models seen', it.nmodels > 1 ? it.nmodels : '');
  }
  return head + row('profile', it.profile) + row('engine', 'Hermes') + `<div class="ft-r"><span>${esc('model')}</span><b>${provLogoSvg(it.model)} ${esc(it.model || '')}</b></div>`
    + row('ran for', it.dur_s != null ? ago(Math.max(0, +it.dur_s)) : '')
    + row('finished', it.last_ts ? ago(Math.max(0, Date.now() / 1000 - it.last_ts)) + ' ago' : '')
    + row('tokens', it.tokens ? tk(+it.tokens) : '') + row('API calls', it.api_calls);
}

// The click popover: the hover card plus what is too long for a tooltip (cost, session id)
// and the way into the session.
export function carPop(it){
  if (!it) return '';
  const usd = it.cost ? '$' + (+it.cost).toFixed(+it.cost < 1 ? 4 : 2) + (it.covered ? ' (covered by subscription)' : '') : '';
  const up = it.up != null && it.kind === 'r' ? ago(Math.max(0, +it.up)) : '';
  const open = it.kind !== 'q' && it.sid
    ? `<div class="pp-act"><button type="button" class="pp-open" data-sid="${escA(it.sid)}" data-profile="${escA(it.profile || current)}" data-title="${escA(it.label)}">Open session</button></div>` : '';
  return carTip(it) + ttRow('running for', up) + ttRow('cost', usd) + ttRow('session', it.sid ? '#' + String(it.sid).slice(-8) : '') + open;
}

// Splash fires when a ball LANDS in the yard, not when the poll arrives.
export function qtSplash(jar){
  if (!jar) return;
  jar.classList.remove('qt-splash'); void jar.offsetWidth; jar.classList.add('qt-splash');
  setTimeout(() => jar.classList.remove('qt-splash'), 1700);
}

// Fly a ghost ball from where a task WAS (fromRect) to its new ball along a shallow arc, then
// reveal the real ball with a landing bounce. Duration scales with distance (600-900ms),
// flights in one poll start 70ms apart and at most four fly at once (the rest just appear).
// No-op without the Web Animations API, without layout (rects of 0), or under reduced motion.
export const QT_FLY = { live: 0, batch: 0 };
export function qtFly(tr, fromRect, toEl, cls){
  if (!tr || !toEl || !fromRect || typeof toEl.animate !== 'function') return false;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (QT_FLY.live >= 4) return false;
  const base = tr.getBoundingClientRect(), to = toEl.getBoundingClientRect();
  if (!to.width || !fromRect.width) return false;
  const g = toEl.cloneNode(true);
  g.classList.add('qt-ghost');
  g.removeAttribute('data-key');
  g.style.cssText = 'position:absolute;left:' + (fromRect.left - base.left) + 'px;top:' + (fromRect.top - base.top) + 'px;'
    + 'width:' + to.width + 'px;height:' + to.height + 'px;margin:0';
  ['--k'].forEach(v => { const x = toEl.style.getPropertyValue(v); if (x) g.style.setProperty(v, x); });
  tr.appendChild(g);
  toEl.style.visibility = 'hidden';
  const dx = to.left - fromRect.left, dy = to.top - fromRect.top, dist = Math.hypot(dx, dy);
  const lift = Math.min(32, Math.max(12, dist * 0.08));
  const anim = g.animate([
    { transform: 'translate(0,0)', easing: 'cubic-bezier(.22,.61,.36,1)' },
    { transform: 'translate(' + (dx / 2) + 'px,' + (dy / 2 - lift) + 'px)', offset: 0.45, easing: 'cubic-bezier(.22,.61,.36,1)' },
    { transform: 'translate(' + dx + 'px,' + dy + 'px)' },
  ], { duration: Math.min(720, Math.max(420, 380 + dist * 0.45)), delay: QT_FLY.batch++ * 60, fill: 'backwards' });
  QT_FLY.live++;
  let fin = false;
  const land = () => {
    if (fin) return; fin = true;
    QT_FLY.live--;
    g.remove(); toEl.style.visibility = '';
    toEl.classList.add('qt-land');
    setTimeout(() => toEl.classList.remove('qt-land'), 300);
    if (/yard/.test(cls)) qtSplash(toEl.closest && toEl.closest('.qt-jar'));
  };
  anim.onfinish = land; anim.oncancel = land;
  return true;
}

export function paintTrain(queued, running, done){
  const tr = $('qtrain'), qb = $('qt-queued'), rb = $('qt-running'), db = $('qt-done');
  if (!tr || !qb || !rb || !db) return;
  qtLegend();
  const nq = queued.length, nr = running.length, nd = done.length;
  const prevDone = +($('qt-n-done') || {}).textContent || 0, painted = !!tr.dataset.tip;
  // Slosh: shake jars whose count changed since the last paint.
  const prevCounts = tr._qtCounts || { q: nq, r: nr, d: nd };
  const changed = [prevCounts.q !== nq, prevCounts.r !== nr, prevCounts.d !== nd];
  tr._qtCounts = { q: nq, r: nr, d: nd };

  // Where every ball is right now, so a task that changes jar flies across.
  const before = new Map();
  tr.querySelectorAll('.qt-ball[data-key]').forEach(c => {
    if (c.classList.contains('qt-leaving') || c.classList.contains('qt-ghost')) return;
    before.set(c.dataset.key, { rect: c.getBoundingClientRect(),
      sec: c.classList.contains('qt-q') ? 'q' : c.classList.contains('qt-r') ? 'r' : 'd' });
  });
  const keepQ = new Set(queued.map(q => q.key));
  const departing = [...qb.querySelectorAll('.qt-ball[data-key]')]
    .filter(c => !keepQ.has(c.dataset.key) && !c.classList.contains('qt-leaving'))
    .map(c => c.getBoundingClientRect());

  [[qb, nq], [rb, nr], [db, nd]].forEach(([box, n]) => {
    const jar = box.closest && box.closest('.qt-jar');
    if (jar) jar.style.setProperty('--wv', n ? 1 : 0);
    if (jar && !n) jar.style.setProperty('--fill', '0%');
  });

  tr.classList.toggle('moving', nr > 0);
  tr.classList.toggle('backed', nq > 0);
  tr.classList.toggle('clear', nq === 0 && nr === 0);

  QT_FLY.batch = 0;
  const elsewhere = new Set([...queued, ...running, ...done].map(i => i.key));
  const freshQ = paintBalls(qb, queued, (c) => { c.style.setProperty('--k', 'var(--qk-wait)'); }, elsewhere);
  const freshR = paintBalls(rb, running, (c, it) => {
    c.dataset.kind = it.eng;
    c.dataset.state = it.state;
    // Per-profile colour for Hermes balls; engine colour for fleet-wide agents.
    const hue = (it.eng === 'hermes' || !it.eng) ? profileHue(it.profile || '') : null;
    c.style.setProperty('--k', hue != null ? hueCss(hue, 'ball') : kindMeta(it.eng).color);
  }, elsewhere);
  const freshD = paintBalls(db, done, (c, it) => {
    c.style.setProperty('--k', hueCss(profileHue((it && it.profile) || current || ''), 'ball'));
  }, elsewhere);

  // line -> yard is an exact identity (same session id in both feeds).
  let flewYard = false;
  const flown = new Set();
  freshD.forEach(c => {
    const b = before.get(c.dataset.key);
    if (b && b.sec === 'r' && qtFly(tr, b.rect, c, 'qt-fly-yard')){ flewYard = true; flown.add(c); }
  });
  // depot -> line: a queue slot has no id, so a departing depot ball is paired
  // with a newly running one by COUNT. Never claimed as an exact match.
  freshR.forEach(c => {
    if (before.has(c.dataset.key)) return;
    const from = departing.shift();
    if (from && qtFly(tr, from, c, 'qt-fly-line')) flown.add(c);
  });
  // Everything else that is new drops in from the top of its jar, with a small bounce.
  if (painted) [...freshQ, ...freshR, ...freshD].forEach(c => { if (!flown.has(c)) c.classList.add('qt-arrive'); });

  if (painted && nd > prevDone && !flewYard) qtSplash(db.closest && db.closest('.qt-jar'));

  // Slosh: shake jars whose count changed this paint (water sloshing).
  if (painted) {
    const boxes = [qb, rb, db];
    boxes.forEach((box, i) => {
      if (!changed[i]) return;
      const jar = box.closest && box.closest('.qt-jar');
      if (!jar) return;
      jar.classList.remove('qt-slosh'); void jar.offsetWidth; jar.classList.add('qt-slosh');
      setTimeout(() => jar.classList.remove('qt-slosh'), 700);
    });
  }

  [['qt-n-queued', nq], ['qt-n-running', nr], ['qt-n-done', nd]].forEach(([id, n]) => {
    const el = $(id);
    if (el && el.textContent !== String(n)){
      el.textContent = String(n);
      el.classList.remove('qt-bump'); void el.offsetWidth; el.classList.add('qt-bump');
    }
  });

  if (!tr.dataset.tip){
    tr.dataset.tip = '1'; qtTipWire(tr);
    if (typeof ResizeObserver !== 'undefined'){
      const ro = new ResizeObserver(es => es.forEach(e => qtRelayout(e.target)));
      [qb, rb, db].forEach(b => ro.observe(b));
    }
  }
}

// Placement for the ball cards lives in the one shared helper (views.js
// tipPlace) since LLMTELEMET-312 — same 'fit' behaviour as the old qtPlace:
// below the jar, else above it, else beside the ball, never covering the lid.

export function qtPopClose(restore){
  const pop = $('qpop');
  if (!pop || !pop._ball) return;
  const b = pop._ball;
  pop._ball = null;
  pop.classList.remove('on');
  b.classList.remove('qt-tip-on');
  if (restore && b.focus) b.focus();
}
export function qtPopOpen(ball){
  const pop = $('qpop'), it = ball && ball._qt;
  if (!pop || !it) return false;
  qtPopClose(false);
  const tip = $('qtip'); if (tip) tip.classList.remove('on');
  pop._ball = ball;
  ball.classList.add('qt-tip-on');
  pop.innerHTML = carPop(it);
  pop.classList.add('on');
  tipPlace(pop, ball.getBoundingClientRect(), { jar: ball.closest('.qt-sec') });
  const go = pop.querySelector('.pp-open');
  if (go && go.focus) go.focus(); else if (pop.focus) pop.focus();
  return true;
}

// One shared tooltip for every ball (event delegation, wired once), plus the click popover.
export function qtTipWire(tr){
  const tip = $('qtip');
  if (!tip) return;
  let cur = null;
  const hide = () => { tip.classList.remove('on'); if (cur && !($('qpop') || {})._ball) cur.classList.remove('qt-tip-on'); cur = null; };
  const show = c => {
    if (!c || !c._qt) return;
    const pop = $('qpop');
    if (pop && pop._ball) return;
    if (cur && cur !== c) cur.classList.remove('qt-tip-on');
    cur = c; c.classList.add('qt-tip-on');
    tip.innerHTML = carTip(c._qt);
    tip.classList.add('on');
    tipPlace(tip, c.getBoundingClientRect(), { jar: c.closest('.qt-sec') });
  };
  const carOf = t => (t && t.closest) ? t.closest('.qt-ball') : null;
  tr.addEventListener('mouseover', e => { const c = carOf(e.target); if (c) show(c); });
  tr.addEventListener('mouseout', e => { const c = carOf(e.target); if (c && !c.contains(e.relatedTarget)) hide(); });
  tr.addEventListener('focusin', e => show(carOf(e.target)));
  tr.addEventListener('focusout', hide);
  tr.addEventListener('mouseleave', hide);
  tr.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('.qt-overflow')){ qtPopClose(false); hide(); sfOpenPalette(); return; }
    const c = carOf(e.target);
    if (!c) return;
    const pop = $('qpop');
    if (pop && pop._ball === c) qtPopClose(true); else qtPopOpen(c);
  });
  const pop = $('qpop');
  if (pop){
    pop.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('.pp-open');
      if (!b) return;
      const d = b.dataset;
      qtPopClose(false);
      lnOpenModal(d.sid, d.profile, d.title);
    });
    document.addEventListener('click', e => {
      if (!pop._ball || pop.contains(e.target) || carOf(e.target)) return;
      qtPopClose(false);
    });
  }
  window.addEventListener('scroll', () => { hide(); qtPopClose(false); }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    hide();
    qtPopClose(true);
  });
}

// P10-08 (#96): agents alive. Renders the collector's own already-computed
// classification (alive/stale/dead + kill_hint); never guesses liveness
// client-side.
export function renderAgents(agents){
  const card = $('agentscard');
  if (!card) return;
  agents = agents || [];
  if (!agents.length) { card.hidden = true; return; }
  card.hidden = false;
  const stateColor = {
    alive: Z.ok,
    stale: Z.warn,
    dead: Z.bad,
  };
  $('agentslist').innerHTML = agents.map(a => `
    <div class="flex items-center gap-2 text-[length:var(--fs-sm)] py-1.5" style="border-bottom:1px solid var(--border)">
      <span class="qdotwrap" style="background:${stateColor[a.state] || MU};width:7px;height:7px;border-radius:999px;flex:none"></span>
      <span class="font-semibold" style="min-width:5.5rem">${esc(a.state)}</span>
      <span class="muted flex-1 truncate" title="${escA(a.backend)}">${esc(a.host)} · pid ${a.pid} · ${esc(a.profile)}</span>
      <span class="muted">${ago(a.age_s)} ago</span>
      <span class="muted" title="mid-turn session leases held by this backend">${a.leases} lease${a.leases===1?'':'s'}</span>
      ${a.kill_hint ? `<code class="muted text-[length:var(--fs-xs)]" title="confirmed-dead on this host">${esc(a.kill_hint)}</code>` : ''}
    </div>`).join('');
}
