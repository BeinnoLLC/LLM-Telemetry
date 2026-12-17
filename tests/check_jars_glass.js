// LST-261: Home order (range + KPI above the jars), glass jars of balls, fly code path,
// reduced-motion, and the inert ?demoQueue=1 hook. Loads the BUILT dashboard.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
let html = fs.readFileSync(path.join(__dirname, '..', 'examples', 'reports', 'dashboard.html'), 'utf8');
const _sp = {};
let _spEmpty = false;
const _spRe = /--sp-(\d+)\s*:\s*([^;}\s]+)/g;
let _spm;
while ((_spm = _spRe.exec(html)) !== null) _sp[_spm[1]] = _spm[2];
if (Object.keys(_sp).length === 0) _spEmpty = true;
html = html.replace(/var\(--sp-(\d+)\)/g, (m,n) => _sp[n] || m);
const _fs = {};
const _fsRe = /--fs-([A-Za-z0-9_-]+)\s*:\s*([0-9.]+px)\s*[;}]/g;
let _fsm;
while ((_fsm = _fsRe.exec(html)) !== null) _fs[_fsm[1]] = _fsm[2];
html = html.replace(/var\(--fs-([A-Za-z0-9_-]+)\)/g, (m,n) => _fs[n] ? _fs[n] : m);
let pass = 0, fail = 0;
const chk = (ok, name, got) => { if (ok) { pass++; console.log(`  ok  ${name}`); } else { fail++; console.log(`  FAIL ${name}${got !== undefined ? ' — ' + got : ''}`); } };
if (_spEmpty) chk(false, 'spacing tokens found in dashboard.html');

function boot(query, reduce) {
  return new JSDOM(html, {
    runScripts: 'dangerously', url: 'http://127.0.0.1:8477/dashboard.html' + (query || ''), pretendToBeVisual: true,
    beforeParse(w) {
      w.matchMedia = q => ({ matches: !!reduce && /reduce/.test(q), addEventListener() {}, removeEventListener() {} });
      w.HTMLCanvasElement.prototype.getContext = () => null;
      function Stub() { this.destroy = () => {}; this.update = () => {}; this.data = {}; this.options = {}; this.scales = {}; this.getDatasetMeta = () => ({ data: [] }); }
      Stub.register = () => {}; Stub.defaults = { font: {}, color: '' }; Stub.getChart = () => null; Stub.registerables = [];
      w.Chart = Stub;
      const m = new Map();
      Object.defineProperty(w, 'localStorage', { value: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear(), key: () => null, length: 0 }, configurable: true });
    },
  });
}

// ---- CSS: order on Home
const ord = sel => { const m = html.match(new RegExp(sel.replace(/[.#>\[\]="]/g, '\\$&') + '\\{order:(-?\\d+)\\}')); return m ? +m[1] : null; };
const head = ord('.page[data-pageview="Home"] > .pagehead'), rng = ord('.page[data-pageview="Home"] > #filterbar'),
  lk = ord('.page[data-pageview="Home"] > .view[data-view="Home"] > #livekpis'), kp = ord('.page[data-pageview="Home"] > #kpis'),
  qc = ord('.page[data-pageview="Home"] > .view[data-view="Home"] > #qcard'), lg = ord('.page[data-pageview="Home"] > .view[data-view="Home"] > .livegrid');
chk([head, rng, lk, kp, qc, lg].every(x => x !== null) && head < rng && rng < lk && lk < kp && kp < qc && qc < lg,
  'Home order: title < range < KPI cards < task queue < in progress', [head, rng, lk, kp, qc, lg].join(','));

// ---- CSS: Fleet-matching 3D bricks, top flat-dot legend, shelf, completed tray, reduced motion
chk(/\.bk\{[^}]*display:inline-flex/.test(html) && /\.bk::before\{[^}]*skewX\(-45deg\)/.test(html) && /\.bk::after\{[^}]*skewY\(-45deg\)/.test(html), '3D oblique brick (.bk) has top and right skewed faces');
chk(/\.bk-wait\{/.test(html) && /\.bk-run\{/.test(html) && /\.bk-warn\{/.test(html) && /\.bk-ok\{/.test(html), 'brick state classes (wait, run, warn, ok) defined');
chk(/\.fl-shelf\{[^}]*border-bottom:3px/.test(html), 'shelf has inset floor line');
chk(/\.fl-legend\{/.test(html) && /\.fl-legend i\{[^}]*width:7px;height:7px/.test(html), 'compact flat-dot .fl-legend header bar');
chk(/\.bk-n\{[^}]*text-overflow:ellipsis/.test(html) && /\.bk-model\{/.test(html) && /\.bk-t\{/.test(html), 'brick front face has prompt title (.bk-n), model pill (.bk-model), and time (.bk-t)');
chk(/@keyframes qt-brick-in/.test(html) && /@keyframes qt-brick-land/.test(html) && /@keyframes qt-brick-out/.test(html) && /@keyframes qt-bump/.test(html), 'brick arrival, landing, exit, and count-bump keyframes exist');
const rm = [...html.matchAll(/@media\s*\(prefers-reduced-motion:\s*reduce\)\{([\s\S]*?)\n\}/g)].map(m => m[1]).join('\n');
chk(/qt-ghost\{display:none\}/.test(rm) && /qt-ball-fade/.test(rm), 'reduced motion disables flight ghost and uses gentle fade');

const dom = boot();
setTimeout(() => {
  try {
    const w = dom.window, d = w.document, ev = c => w.eval(c);
    const secs = [...d.querySelectorAll('#qtrain .qt-sec')];
    chk(secs.length === 3 && !!d.getElementById('fl-traysec'), 'three lanes + #fl-traysec');
    const leg = d.querySelector('#qcard .fl-legend');
    const tr = d.getElementById('qtrain');
    chk(!!leg && !!(leg.compareDocumentPosition(tr) & 4), 'flat-dot .fl-legend sits at top of #qcard above #qtrain (not under COMPLETED)');

    ev(`paintTrain([{key:'q:raider:0',kind:'q',host:'raider',label:'raider',pos:1,depth:1}], [{key:'s:a',kind:'r',eng:'hermes',label:'Summarize PR #42',model:'qwen3.5:9b',state:'running',idle_s:4,hue:1}], [])`);
    const rb = d.querySelector('#qt-running .qt-ball[data-key="s:a"]');
    chk(!!rb && rb.classList.contains('bk') && rb.classList.contains('bk-run'), 'running task renders as .bk.bk-run 3D brick');
    chk(rb && rb.querySelector('.bk-n') && rb.querySelector('.bk-n').textContent === 'Summarize PR #42', 'brick shows readable prompt title');
    chk(rb && rb.querySelector('.bk-model') && rb.querySelector('.bk-model').textContent === 'qwen3.5:9b', 'brick shows compact model indicator pill');

    const calls = [], anims = [];
    w.Element.prototype.getBoundingClientRect = function(){ return { left: 10, top: 10, width: 120, height: 28 }; };
    w.Element.prototype.animate = function(kf, o){ calls.push({ cls: this.className, kf, o }); const a = {}; anims.push(a); return a; };
    const six = k => Array.from({ length: 6 }, (_, i) => `{key:'s:m${i}',kind:'${k}',eng:'hermes',label:'Task ${i}',model:'qwen3.5:9b',state:'running',idle_s:1,hue:1}`).join(',');
    ev(`paintTrain([], [${six('r')}], [])`);
    calls.length = 0; anims.length = 0; ev('QT_FLY.live = 0');
    ev(`paintTrain([], [], [${six('d')}])`);
    const ghosts = calls.filter(c => /qt-ghost/.test(c.cls));
    chk(ghosts.length === 4, 'at most four bricks fly at once', ghosts.length);
    chk(ghosts.map(g => g.o.delay).join() === '0,60,120,180', 'flights are staggered by 60ms', ghosts.map(g => g.o.delay).join());
    chk(ghosts.every(g => !g.kf[2].transform.includes('rotate')), '3D bricks glide cleanly without tumbling');
    chk(d.getElementById('qt-n-done').classList.contains('qt-bump'), 'completed count bumps');
  } catch (e) { fail++; console.log('  FAIL threw', e && e.stack); }

  // reduced motion: no flight
  const d2 = boot('', true);
  setTimeout(() => {
    try {
      const w2 = d2.window;
      w2.eval(`paintTrain([], [{key:'s:y',kind:'r',eng:'hermes',label:'Y',state:'running',idle_s:1,hue:1}], [])`);
      w2.Element.prototype.getBoundingClientRect = () => ({ left: 5, top: 5, width: 90, height: 40 });
      w2.Element.prototype.animate = () => ({});
      w2.eval(`window.__r = qtFly(document.getElementById('qtrain'), {left:0,top:0,width:50,height:20}, document.querySelector('.qt-ball'), 'x')`);
      chk(w2.__r === false, 'reduced motion: qtFly does not animate');
    } catch (e) { fail++; console.log('  FAIL threw2', e && e.stack); }
    // demo hook active
    const d3 = boot('?demoQueue=1');
    setTimeout(() => {
      try {
        const w3 = d3.window;
        chk(w3.eval('qtDemoOn()') === true, 'demo hook on with ?demoQueue=1');
        const ph = [0, 1, 2].map(s => w3.eval(`(QT_DEMO.step=${s}, qtDemoApply([],[],[]).map(a=>a.length))`).join());
        chk(ph.join('|') === '1,0,0|0,1,0|0,0,1', 'demo task cycles Depot -> Line -> Yard', ph.join('|'));
      } catch (e) { fail++; console.log('  FAIL threw3', e && e.stack); }
      console.log(`\n${pass} passed, ${fail} failed`);
      process.exit(fail ? 1 : 0);
    }, 800);
  }, 800);
}, 1000);
