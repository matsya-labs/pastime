// Mines: clear the field by logic. The first tap is always safe, and a mine hit can be taken back.
// Game contract: see README.md. No imports, no libraries.

const LEVELS = {
  small: {name: 'Small', cols: 8, rows: 10, mines: 10},
  medium: {name: 'Medium', cols: 10, rows: 14, mines: 24},
  large: {name: 'Large', cols: 12, rows: 18, mines: 42},
};
const HIDDEN = 0, OPEN = 1, FLAG = 2;
const LONG_MS = 400;

/* ---------- seeded random ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fmt = (ms) => {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/* ---------- glyphs (currentColor) ---------- */
const FLAG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pole" d="M7.5 20.5V4"/><path class="cloth" d="M8.5 4.2h9.2l-2.5 3.9 2.5 3.9H8.5z"/><path class="base" d="M4.5 20.5h6"/></svg>';
const MINE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="spk" d="M12 3.2v3.2M12 17.6v3.2M3.2 12h3.2M17.6 12h3.2M5.8 5.8l2.2 2.2M16 16l2.2 2.2M5.8 18.2 8 16M16 8l2.2-2.2"/><circle cx="12" cy="12" r="5.6"/><circle class="gl" cx="10.1" cy="10.1" r="1.6"/></svg>';
const DIG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/></svg>';
const FLAG_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21V4"/><path d="M6 4.5h11l-2.8 4 2.8 4H6" fill="currentColor"/></svg>';

const CSS = `
.mb-wrap{--mgap:2px}
.mb{--n1:var(--ml-sky-600);--n2:var(--ml-emerald-600);--n3:var(--ml-red-600);--n4:var(--ml-violet-700);
  --n5:var(--ml-amber-700);--n6:var(--ml-cat-5);--n7:var(--ink);--n8:var(--ink2);
  --hid:color-mix(in oklab,var(--accent) 11%,var(--surface));
  --hid-hi:color-mix(in oklab,var(--accent) 2%,var(--surface));
  --hid-lo:color-mix(in oklab,var(--accent) 30%,var(--surface));
  --hid-hover:color-mix(in oklab,var(--accent) 17%,var(--surface));
  display:grid;grid-template-columns:repeat(var(--cols),1fr);gap:var(--mgap);
  width:min(100%,calc((100dvh - 250px) * var(--cols) / var(--rows)));margin:0 auto;padding:var(--mgap);
  background:color-mix(in oklab,var(--line) 70%,var(--page));border-radius:12px;
  container-type:inline-size;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
  outline:2px solid transparent;outline-offset:2px;transition:outline-color .2s}
.mb.flagmode{outline-color:var(--accent)}
@media (prefers-color-scheme: dark){
  :root:where(:not([data-theme="light"])) .mb{--n1:var(--ml-sky-300);--n2:var(--ml-emerald-300);--n3:var(--ml-red-300);
    --n4:var(--ml-violet-300);--n5:var(--ml-amber-300);--n6:var(--ml-violet-200);
    --hid:color-mix(in oklab,var(--accent) 16%,var(--track));--hid-hi:color-mix(in oklab,var(--accent) 30%,var(--track));
    --hid-lo:color-mix(in oklab,var(--page) 70%,var(--track));--hid-hover:color-mix(in oklab,var(--accent) 24%,var(--track))}
}
:root:is([data-theme="dark"],[data-theme="neon"]) .mb{--n1:var(--ml-sky-300);--n2:var(--ml-emerald-300);--n3:var(--ml-red-300);
  --n4:var(--ml-violet-300);--n5:var(--ml-amber-300);--n6:var(--ml-violet-200);
  --hid:color-mix(in oklab,var(--accent) 16%,var(--track));--hid-hi:color-mix(in oklab,var(--accent) 30%,var(--track));
  --hid-lo:color-mix(in oklab,var(--page) 70%,var(--track));--hid-hover:color-mix(in oklab,var(--accent) 24%,var(--track))}
.mb .c{aspect-ratio:1;display:grid;place-items:center;min-width:0;border-radius:3px;
  font-weight:800;font-size:calc(100cqi / var(--cols) * .56);line-height:1;font-variant-numeric:tabular-nums;cursor:pointer}
.mb .c svg{width:72%;height:72%;display:block}
.mb .c.h{background:var(--hid);border:2px solid;border-color:var(--hid-hi) var(--hid-lo) var(--hid-lo) var(--hid-hi);border-radius:5px}
@media (hover:hover){.mb .c.h:hover{background:var(--hid-hover)}}
.mb .c.h.press,.mb .c.h.peek{background:var(--page);border-color:color-mix(in oklab,var(--line) 80%,var(--page))}
.mb .c.o{background:var(--page);border:0;border-radius:0;cursor:default}
.mb .c.o.n{cursor:pointer}
.mb .c.new{animation:mbo .2s ease-out both;animation-delay:var(--d,0ms)}
@keyframes mbo{from{opacity:.15;transform:scale(.72)}to{opacity:1;transform:none}}
.mb .n1{color:var(--n1)}.mb .n2{color:var(--n2)}.mb .n3{color:var(--n3)}.mb .n4{color:var(--n4)}
.mb .n5{color:var(--n5)}.mb .n6{color:var(--n6)}.mb .n7{color:var(--n7)}.mb .n8{color:var(--n8)}
.mb .f .pole,.mb .f .base{stroke:var(--ink);stroke-width:2;stroke-linecap:round;fill:none}
.mb .f .cloth{fill:var(--danger)}
.mb .f.x{position:relative}
.mb .f.x svg{opacity:.45}
.mb .f.x::after{content:"";position:absolute;left:18%;right:18%;top:50%;height:2px;background:var(--ink);transform:rotate(-45deg);border-radius:2px}
.mb .f.nope{animation:mbn .3s ease}
@keyframes mbn{25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
.mb .mine{color:var(--ink)}
.mb .mine .spk{stroke:currentColor;stroke-width:2;stroke-linecap:round}
.mb .mine circle{fill:currentColor}
.mb .mine .gl{fill:var(--page)}
.mb .mine.hit{background:var(--danger);color:var(--page);border-radius:5px}
.mb .mine.hit .gl{fill:var(--danger)}
.mtog,[data-game="mines"] .gbar .btn{touch-action:manipulation}
.mtog{padding:3px!important;gap:2px!important;background:var(--track)!important;border-color:var(--line)!important}
.mtog>span{display:inline-flex;align-items:center;gap:5px;min-height:34px;padding:0 12px;border-radius:9px;color:var(--ink2);font-weight:650;transition:background .15s,color .15s}
.mtog svg{width:17px;height:17px}
.mtog[aria-pressed="false"] .md{background:var(--segsel);color:var(--ink);box-shadow:var(--shadow)}
.mtog[aria-pressed="true"] .mf{background:var(--accent);color:var(--accent-ink);box-shadow:var(--shadow)}
.ms-left{display:inline-flex;align-items:center;gap:4px;font-size:15px!important}
.ms-left svg{width:17px;height:17px}
.ms-left .spk{stroke:currentColor;stroke-width:2;stroke-linecap:round}.ms-left circle{fill:currentColor}.ms-left .gl{fill:var(--page)}
.ms-time{font-size:15px!important;min-width:46px;text-align:right}
.mhint{text-align:center;color:var(--ink2);font-size:12.5px;margin:10px 0 0}
@media (prefers-reduced-motion: reduce){.mb .c.new,.mb .f.nope{animation:none}}
`;

export function mount(root, api) {
  api.css(CSS);
  let destroyed = false;
  let busy = false;      // a dialog of ours is open
  let S = null;          // the game: {v, level, seed, mines|null, st[], elapsed, over}
  let mineMap = null, nums = null, nbs = null;
  let mode = 'dig';
  let runFrom = null;    // performance.now() while the clock runs
  let drawn = [];        // last drawn key per cell
  let cells = [];
  let press = null;      // {i, id, x, y, t, long}
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  root.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-a="new">New</button>
      <button type="button" class="btn mtog" data-a="mode" aria-pressed="false" aria-label="Flag mode">
        <span class="md">${DIG_SVG}Dig</span><span class="mf">${FLAG_ICON}Flag</span></button>
      <span class="spacer"></span>
      <span class="gstat ms-left" title="Mines left">${MINE_SVG}<b>0</b></span>
      <span class="gstat ms-time" title="Time">00:00</span>
    </div>
    <div class="mb-wrap"><div class="mb" role="grid" aria-label="Mine field"></div></div>
    <p class="mhint"></p>`;
  const board = root.querySelector('.mb');
  const leftEl = root.querySelector('.ms-left b');
  const timeEl = root.querySelector('.ms-time');
  const togEl = root.querySelector('.mtog');
  const hintEl = root.querySelector('.mhint');

  const L = () => LEVELS[S.level];
  const N = () => L().cols * L().rows;

  /* ---------- clock ---------- */
  const now = () => (S ? S.elapsed + (runFrom != null ? performance.now() - runFrom : 0) : 0);
  function syncClock() {
    const want = !!(S && S.mines && !S.over && !busy && !destroyed && document.visibilityState === 'visible');
    if (want && runFrom == null) runFrom = performance.now();
    else if (!want && runFrom != null) { S.elapsed = now(); runFrom = null; }
    timeEl.textContent = fmt(now());
  }
  const tick = setInterval(() => { if (runFrom != null) timeEl.textContent = fmt(now()); }, 500);

  /* ---------- geometry ---------- */
  function neighbours() {
    const {cols, rows} = L();
    nbs = [];
    for (let i = 0; i < cols * rows; i++) {
      const r = (i / cols) | 0, c = i % cols, list = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) list.push(rr * cols + cc);
      }
      nbs.push(list);
    }
  }
  function indexMines() {
    mineMap = new Uint8Array(N());
    nums = new Uint8Array(N());
    if (!S.mines) return;
    for (const m of S.mines) mineMap[m] = 1;
    for (let i = 0; i < N(); i++) nums[i] = nbs[i].reduce((a, j) => a + mineMap[j], 0);
  }
  // Mines go in after the first tap: never on the tapped square or its neighbours.
  function place(first) {
    const safe = new Set([first, ...nbs[first]]);
    const pool = [];
    for (let i = 0; i < N(); i++) if (!safe.has(i)) pool.push(i);
    const rand = rng(S.seed);
    const k = Math.min(L().mines, pool.length);
    for (let j = 0; j < k; j++) {
      const p = j + Math.floor(rand() * (pool.length - j));
      [pool[j], pool[p]] = [pool[p], pool[j]];
    }
    S.mines = pool.slice(0, k).sort((a, b) => a - b);
    indexMines();
  }

  /* ---------- state helpers ---------- */
  const flags = () => S.st.reduce((a, s) => a + (s === FLAG), 0);
  const opened = () => S.st.reduce((a, s, i) => a + (s === OPEN && !mineMap[i]), 0);
  const running = () => !!S && !S.over && S.st.some((s) => s !== HIDDEN);
  function persist() {
    if (!S || S.over || destroyed) return;
    if (!S.st.some((s) => s !== HIDDEN)) { api.save('game', null); return; }
    api.save('game', {v: 1, level: S.level, seed: S.seed, mines: S.mines, st: S.st, elapsed: Math.round(now())});
  }

  /* ---------- drawing ---------- */
  function build() {
    const {cols, rows} = L();
    board.style.setProperty('--cols', cols);
    board.style.setProperty('--rows', rows);
    board.parentElement.style.setProperty('--mgap', cols >= 12 ? '1px' : '2px');
    board.innerHTML = '';
    cells = [];
    drawn = [];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < cols * rows; i++) {
      const el = document.createElement('div');
      el.dataset.i = i;
      el.setAttribute('role', 'gridcell');
      cells.push(el); frag.append(el);
    }
    board.append(frag);
    hintEl.textContent = `${L().name} · long-press to flag · tap a number to open around it`;
  }
  function look(i) {
    const s = S.st[i], m = mineMap[i];
    if (s === FLAG) return S.over === 'boom' && !m ? ['c h f x', FLAG_SVG, 'wrong flag'] : ['c h f', FLAG_SVG, 'flag'];
    if (s === HIDDEN) return S.over === 'boom' && m ? ['c o mine', MINE_SVG, 'mine'] : ['c h', '', 'hidden'];
    if (m) return ['c o mine hit', MINE_SVG, 'mine'];
    const n = nums[i];
    return n ? [`c o n n${n}`, String(n), String(n)] : ['c o', '', 'empty'];
  }
  function render(origin = -1) {
    const cols = L().cols;
    const or = (origin / cols) | 0, oc = origin % cols;
    for (let i = 0; i < cells.length; i++) {
      const [cls, html, label] = look(i);
      const key = cls + '|' + html.length;
      if (drawn[i] === key) continue;
      const el = cells[i];
      const wasHidden = drawn[i] == null || drawn[i].startsWith('c h');
      let c = cls;
      if (origin >= 0 && wasHidden && cls.startsWith('c o')) {
        const d = Math.max(Math.abs(((i / cols) | 0) - or), Math.abs((i % cols) - oc));
        el.style.setProperty('--d', `${Math.min(d * 24, 360)}ms`);
        c += ' new';
      }
      el.className = c;
      el.innerHTML = html;
      el.setAttribute('aria-label', label);
      drawn[i] = key;
    }
    leftEl.textContent = String(L().mines - flags());
    board.classList.toggle('flagmode', mode === 'flag');
    syncClock();
  }

  /* ---------- moves ---------- */
  function openFrom(start) {
    const stack = [start], hits = [];
    while (stack.length) {
      const i = stack.pop();
      if (S.st[i] !== HIDDEN) continue;
      S.st[i] = OPEN;
      if (mineMap[i]) { hits.push(i); continue; }
      if (nums[i] === 0) for (const j of nbs[i]) if (S.st[j] === HIDDEN) stack.push(j);
    }
    return hits;
  }
  function dig(i) {
    if (!S || S.over || busy || S.st[i] !== HIDDEN) return;
    const before = S.st.slice();
    if (!S.mines) place(i);
    const hits = openFrom(i);
    after(i, hits, before);
  }
  function chord(i) {
    if (!S || S.over || busy || S.st[i] !== OPEN || !S.mines || mineMap[i]) return;
    const n = nums[i];
    if (!n) return;
    const around = nbs[i];
    const f = around.filter((j) => S.st[j] === FLAG).length;
    const hidden = around.filter((j) => S.st[j] === HIDDEN);
    if (!hidden.length) return;
    if (f !== n) { // not enough (or too many) flags: show the squares it would open
      for (const j of hidden) cells[j].classList.add('peek');
      later(() => { for (const j of hidden) cells[j]?.classList.remove('peek'); }, 260);
      return;
    }
    const before = S.st.slice();
    const hits = [];
    for (const j of hidden) hits.push(...openFrom(j));
    after(i, hits, before);
  }
  function toggleFlag(i, buzz = false) {
    if (!S || S.over || busy || S.st[i] === OPEN) return;
    S.st[i] = S.st[i] === FLAG ? HIDDEN : FLAG;
    if (buzz) { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(15); } catch { /* no vibration */ } }
    render(); persist();
  }
  function after(origin, hits, before) {
    if (hits.length) { boom(hits, before); return; }
    render(origin);
    if (opened() === N() - L().mines) win(); else persist();
  }

  async function boom(hits, before) {
    S.over = 'boom';
    render();
    for (const h of hits) cells[h].classList.add('hit');
    busy = true; syncClock();
    // The saved game is still the one before this tap: closing the app now is a free take-back.
    const back = await api.ask({title: 'Boom!', text: 'You hit a mine.', ok: 'Take it back', cancel: 'End game'});
    if (destroyed) return;
    busy = false;
    if (back) {
      S.st = before; S.over = false;
      render(); persist();
      return;
    }
    const t = now();
    S.over = 'lost';
    syncClock();
    api.finish({won: false, title: 'Boom!', text: `${L().name} · ${fmt(t)} · ${opened()} of ${N() - L().mines} squares cleared`, again: () => newGame(S.level)});
  }

  function win() {
    syncClock();
    const t = Math.round(now());
    S.elapsed = t;
    S.over = 'won';
    for (const m of S.mines) S.st[m] = FLAG;
    render();
    const best = api.load('best', {}) || {};
    const prev = best[S.level];
    const isBest = prev == null || t < prev;
    if (isBest) { best[S.level] = t; api.save('best', best); }
    const extra = isBest ? (prev == null ? '' : ' · new best!') : ` · best ${fmt(prev)}`;
    const level = S.level;
    later(() => {
      if (destroyed) return;
      api.finish({won: true, title: 'Field cleared!', text: `${LEVELS[level].name} · ${fmt(t)}${extra}`, again: () => newGame(level)});
    }, 650);
  }

  function newGame(level = 'small', seed) {
    if (destroyed) return;
    if (!LEVELS[level]) level = 'small';
    runFrom = null;
    S = {v: 1, level, seed: (seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0, mines: null,
      st: new Array(LEVELS[level].cols * LEVELS[level].rows).fill(HIDDEN), elapsed: 0, over: false};
    api.save('prefs', {level});
    api.save('game', null);
    neighbours(); indexMines(); build(); render();
  }
  function restore(g) {
    const Lv = g && LEVELS[g.level];
    if (!Lv || !Array.isArray(g.st) || g.st.length !== Lv.cols * Lv.rows) return false;
    if (g.mines != null && (!Array.isArray(g.mines) || g.mines.length !== Lv.mines)) return false;
    S = {v: 1, level: g.level, seed: g.seed >>> 0, mines: g.mines || null, st: g.st.map((s) => (s === OPEN || s === FLAG ? s : HIDDEN)),
      elapsed: +g.elapsed || 0, over: false};
    if (!S.mines && S.st.includes(OPEN)) return false;
    neighbours(); indexMines(); build(); render();
    if (S.mines && opened() === N() - L().mines) win();
    return true;
  }

  async function onNew() {
    if (busy || destroyed || S.over) return; // a finished game: its result is on the way
    busy = true; syncClock();
    try {
      if (running()) {
        const ok = await api.ask({title: 'Start a new game?', text: 'This field will be lost.', ok: 'New game', cancel: 'Keep playing'});
        if (destroyed || !ok) return;
      }
      const best = api.load('best', {}) || {};
      const lv = await api.choose({title: 'New game', text: 'Pick a field size.', options: Object.entries(LEVELS).map(([v, l]) => ({
        label: l.name, value: v, hint: `${l.cols} × ${l.rows}, ${l.mines} mines${best[v] != null ? ` · best ${fmt(best[v])}` : ''}`}))});
      if (destroyed || !lv) return;
      busy = false;
      newGame(lv);
    } finally {
      if (!destroyed) { busy = false; syncClock(); }
    }
  }
  function setMode(m) {
    mode = m;
    togEl.setAttribute('aria-pressed', String(m === 'flag'));
    board.classList.toggle('flagmode', m === 'flag');
  }

  /* ---------- input ---------- */
  const idx = (t) => { const el = t.closest?.('.c'); return el && board.contains(el) ? +el.dataset.i : -1; };
  function tap(i) {
    if (!S || S.over || busy) return;
    const s = S.st[i];
    if (s === OPEN) chord(i);
    else if (mode === 'flag') toggleFlag(i);
    else if (s === HIDDEN) dig(i);
    else { cells[i].classList.remove('nope'); void cells[i].offsetWidth; cells[i].classList.add('nope'); }
  }
  function endPress() {
    if (!press) return;
    clearTimeout(press.t); timers.delete(press.t);
    cells[press.i]?.classList.remove('press');
    press = null;
  }
  board.addEventListener('pointerdown', (e) => {
    const i = idx(e.target);
    if (i < 0 || !S || S.over || busy) return;
    if (e.button === 2) { e.preventDefault(); toggleFlag(i); return; }
    if (e.button !== 0) return;
    endPress();
    const p = {i, id: e.pointerId, x: e.clientX, y: e.clientY, long: false, t: 0};
    p.t = later(() => {
      if (press !== p) return;
      cells[i].classList.remove('press');
      if (S.st[i] !== OPEN && !S.over) { p.long = true; toggleFlag(i, true); }
    }, LONG_MS);
    press = p;
    if (S.st[i] === HIDDEN && mode === 'dig') cells[i].classList.add('press');
  });
  board.addEventListener('pointermove', (e) => {
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) endPress();
  });
  board.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const {i, long} = press;
    endPress();
    if (!long) tap(i);
  });
  board.addEventListener('pointercancel', endPress);
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  board.addEventListener('selectstart', (e) => e.preventDefault());
  root.querySelector('[data-a="new"]').addEventListener('click', onNew);
  togEl.addEventListener('click', () => setMode(mode === 'dig' ? 'flag' : 'dig'));

  const onVis = () => { syncClock(); if (document.visibilityState === 'hidden') persist(); };
  const onHide = () => persist();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onHide);

  /* ---------- start ---------- */
  const prefs = api.load('prefs', {}) || {};
  if (!restore(api.load('game'))) newGame(LEVELS[prefs.level] ? prefs.level : 'small');

  const rc = (r, c) => r * L().cols + c;
  window.__game = {
    state: () => ({level: S.level, cols: L().cols, rows: L().rows, count: L().mines, seed: S.seed,
      mines: S.mines ? S.mines.slice() : null, st: S.st.slice(), over: S.over, minesLeft: L().mines - flags(),
      elapsed: Math.round(now()), mode, nums: S.mines ? Array.from(nums) : null}),
    reveal: (r, c) => { const i = rc(r, c); if (S.st[i] === OPEN) chord(i); else dig(i); },
    flag: (r, c) => toggleFlag(rc(r, c)),
    tap: (r, c) => tap(rc(r, c)),
    setMode,
    newGame: (level, seed) => newGame(level, seed),
  };

  return {
    destroy() {
      persist();
      endPress();
      destroyed = true;
      runFrom = null;
      clearInterval(tick);
      for (const t of timers) clearTimeout(t);
      timers.clear();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      delete window.__game;
    },
  };
}
