// Lights: a tap flips a light and its four neighbours. Turn them all off.
// Game contract: see README.md. No imports, no libraries.

const SIZES = {
  small: {name: 'Small', n: 4, presses: [4, 6]},
  medium: {name: 'Medium', n: 5, presses: [6, 9]},
  large: {name: 'Large', n: 6, presses: [8, 12]},
};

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

/* ---------- puzzle rules ---------- */
// Cells a press at i flips: i and its four orthogonal neighbours.
function reach(n, i) {
  const r = Math.floor(i / n), c = i % n, out = [i];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}
function press(on, n, i) { for (const j of reach(n, i)) on[j] ^= 1; }

// The fewest presses that turn every light off, or null when that cannot be done.
// Gaussian elimination over GF(2); with free variables (4×4 and 5×5 have them) every combination of
// the null space is tried and the lightest solution wins. Pressing a cell twice undoes it, so a
// solution is a set of cells.
function solve(on, n) {
  const N = n * n;
  const M = Array.from({length: N}, (_, i) => {
    const row = new Uint8Array(N + 1);
    for (const j of reach(n, i)) row[j] = 1; // the press matrix is symmetric
    row[N] = on[i];
    return row;
  });
  const where = new Array(N).fill(-1);
  let r = 0;
  for (let c = 0; c < N && r < N; c++) {
    let p = r;
    while (p < N && !M[p][c]) p++;
    if (p === N) continue;
    [M[p], M[r]] = [M[r], M[p]];
    for (let q = 0; q < N; q++) {
      if (q !== r && M[q][c]) { const a = M[q], b = M[r]; for (let k = c; k <= N; k++) a[k] ^= b[k]; }
    }
    where[c] = r++;
  }
  for (let q = r; q < N; q++) if (M[q][N]) return null;
  const free = [];
  for (let c = 0; c < N; c++) if (where[c] < 0) free.push(c);
  let best = null;
  for (let mask = 0; mask < 1 << free.length; mask++) {
    const x = new Uint8Array(N);
    free.forEach((f, k) => { x[f] = (mask >> k) & 1; });
    for (let c = 0; c < N; c++) {
      if (where[c] < 0) continue;
      const row = M[where[c]];
      let v = row[N];
      for (const f of free) if (x[f] && row[f]) v ^= 1;
      x[c] = v;
    }
    const sol = [];
    for (let i = 0; i < N; i++) if (x[i]) sol.push(i);
    if (!best || sol.length < best.length) best = sol;
  }
  return best;
}

const CSS = `
.lt-board{--n:5;display:grid;grid-template-columns:repeat(var(--n),1fr);gap:8px;aspect-ratio:1;
  width:min(100%,calc(100dvh - 250px));margin:6px auto 0;padding:10px;border-radius:18px;
  background:color-mix(in oklab,var(--track) 70%,var(--page));border:1px solid var(--line);touch-action:manipulation;
  --lit:var(--ml-amber-300);--lit-edge:var(--ml-amber-500);--lit-core:var(--ml-amber-50);--glow:color-mix(in oklab,var(--ml-amber-400) 55%,transparent);
  --off:var(--surface);--off-edge:color-mix(in oklab,var(--ink2) 45%,var(--surface))}
.lt-board.n6{gap:6px;padding:8px}
@media (prefers-color-scheme: dark){:root:where(:not([data-theme="light"])) .lt-board{
  --lit-edge:var(--ml-amber-200);--off:color-mix(in oklab,var(--page) 60%,var(--surface));--off-edge:color-mix(in oklab,var(--ink2) 40%,var(--page));
  --glow:color-mix(in oklab,var(--ml-amber-400) 50%,transparent)}}
:root:is([data-theme="dark"],[data-theme="neon"]) .lt-board{
  --lit-edge:var(--ml-amber-200);--off:color-mix(in oklab,var(--page) 60%,var(--surface));--off-edge:color-mix(in oklab,var(--ink2) 40%,var(--page));
  --glow:color-mix(in oklab,var(--ml-amber-400) 50%,transparent)}
.lt-c{position:relative;min-width:0;border:2px solid var(--off-edge);border-radius:14px;background:var(--off);padding:0;
  -webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:background .16s,border-color .16s,box-shadow .16s}
.lt-board.n6 .lt-c{border-radius:12px}
.lt-c::after{content:"";position:absolute;left:50%;top:50%;width:26%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);
  border:2px solid var(--off-edge);opacity:.7;transition:opacity .16s,background .16s,border-color .16s}
.lt-c.on{background:radial-gradient(circle at 50% 45%,var(--lit-core) 0 18%,var(--lit) 55%);border-color:var(--lit-edge);
  box-shadow:0 0 14px 2px var(--glow),inset 0 0 0 1px color-mix(in oklab,var(--lit-core) 60%,transparent)}
.lt-c.on::after{background:var(--lit-core);border-color:var(--lit-core);opacity:1;box-shadow:0 0 10px 3px var(--lit-core)}
.lt-c:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.lt-c.hint{outline:3px solid var(--accent);outline-offset:3px;animation:ltpulse 1.2s ease-in-out infinite}
@keyframes ltpulse{50%{outline-offset:0}}
@media (hover:hover){.lt-c:not(.on):hover{background:var(--wash)}}
.lt-board.won .lt-c{border-style:dashed}
.lt-stat{font-size:15px!important}
.lt-note{text-align:center;color:var(--ink2);font-size:12.5px;margin:12px 0 0}
[data-game="lights"] .gbar .btn{touch-action:manipulation}
[data-game="lights"] .gbar .btn svg{width:18px;height:18px}
@media (prefers-reduced-motion: reduce){.lt-c,.lt-c::after{transition:none}.lt-c.hint{animation:none}}
`;
const UNDO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
const HINT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>';

export function mount(root, api) {
  api.css(CSS);
  let destroyed = false;
  let busy = false;   // a dialog of ours is open
  let S = null;       // {v, size, seed, on[], hist[] (pressed cells), moves, hints, par, started, done}
  let hintAt = -1;    // the cell the hint points at, until the next move
  let cells = [];
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  root.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-a="new">New</button>
      <button type="button" class="btn" data-a="undo" aria-label="Undo">${UNDO_SVG}Undo</button>
      <button type="button" class="btn" data-a="hint" aria-label="Hint">${HINT_SVG}Hint</button>
      <span class="spacer"></span>
      <span class="gstat lt-stat"></span>
    </div>
    <div class="lt-board" role="grid" aria-label="Lights"></div>
    <p class="lt-note"></p>`;
  const board = root.querySelector('.lt-board');
  const statEl = root.querySelector('.lt-stat');
  const noteEl = root.querySelector('.lt-note');
  const undoBtn = root.querySelector('[data-a="undo"]');
  const hintBtn = root.querySelector('[data-a="hint"]');
  const n = () => SIZES[S.size].n;
  const lit = () => S.on.reduce((a, v) => a + v, 0);
  const running = () => !!S && S.started && !S.done;

  /* ---------- saving ---------- */
  function persist() {
    if (!S || S.done || destroyed) return;
    if (!S.started) { api.save('game', null); return; }
    api.save('game', {v: 1, size: S.size, seed: S.seed, on: S.on, hist: S.hist, moves: S.moves, hints: S.hints, par: S.par});
  }

  /* ---------- drawing ---------- */
  function build() {
    const k = n();
    board.style.setProperty('--n', k);
    board.classList.toggle('n6', k >= 6);
    board.innerHTML = '';
    cells = [];
    for (let i = 0; i < k * k; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lt-c';
      b.dataset.i = i;
      b.setAttribute('role', 'gridcell');
      cells.push(b);
    }
    board.append(...cells);
    noteEl.textContent = note();
  }
  function note() {
    const best = (api.load('best', {}) || {})[S.size];
    return `${SIZES[S.size].name} · ${n()} × ${n()} · can be done in ${S.par}${best != null ? ` · best ${best} moves` : ''}`;
  }
  function render() {
    cells.forEach((el, i) => {
      el.classList.toggle('on', !!S.on[i]);
      el.classList.toggle('hint', i === hintAt);
      el.setAttribute('aria-label', `Light ${Math.floor(i / n()) + 1}-${(i % n()) + 1}, ${S.on[i] ? 'on' : 'off'}${i === hintAt ? ', hint' : ''}`);
    });
    board.classList.toggle('won', S.done);
    statEl.textContent = `${S.moves} move${S.moves === 1 ? '' : 's'}`;
    undoBtn.disabled = !S.hist.length || S.done;
    hintBtn.disabled = S.done;
  }

  /* ---------- moves ---------- */
  function tap(i) {
    if (!S || S.done || busy || destroyed || !(i >= 0 && i < S.on.length)) return;
    press(S.on, n(), i);
    S.hist.push(i);
    S.moves++;
    S.started = true;
    hintAt = -1;
    render();
    persist(); // the last press too: a close before the result still counts the win on resume
    if (!lit()) win();
  }
  function undo() {
    if (!S || S.done || busy || !S.hist.length) return;
    press(S.on, n(), S.hist.pop());
    S.moves = Math.max(0, S.moves - 1);
    hintAt = -1;
    render(); persist();
  }
  function hint() {
    if (!S || S.done || busy) return;
    const sol = solve(S.on, n()) || [];
    if (!sol.length) return;
    // Keep pointing at the same cell while it is still part of the answer.
    if (!sol.includes(hintAt)) { hintAt = sol[0]; S.hints++; S.started = true; persist(); }
    render();
    api.toast(sol.length === 1 ? 'One press left: this one.' : `${sol.length} presses left. Try this one.`);
  }

  function win() {
    S.done = true;
    hintAt = -1;
    render();
    const best = api.load('best', {}) || {};
    const prev = best[S.size];
    let extra;
    if (S.hints) extra = ` · with ${S.hints} hint${S.hints === 1 ? '' : 's'}`; // hints do not set a best
    else {
      const isBest = prev == null || S.moves < prev;
      if (isBest) { best[S.size] = S.moves; api.save('best', best); }
      extra = prev == null ? '' : isBest ? ' · new best!' : ` · best ${prev}`;
    }
    const size = S.size;
    const text = `${S.moves} move${S.moves === 1 ? '' : 's'} · could be done in ${S.par}${extra}`;
    later(() => { if (!destroyed) api.finish({won: true, title: 'All off!', text, again: () => newGame(size)}); }, 700);
  }

  function newGame(size = 'medium', seed) {
    if (destroyed) return;
    if (!SIZES[size]) size = 'medium';
    seed = (seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    const rand = rng(seed), z = SIZES[size], N = z.n * z.n;
    let on, par;
    do { // press a few different cells from all off: always solvable; try again if the presses cancel out
      on = new Array(N).fill(0);
      const cellsIdx = Array.from({length: N}, (_, i) => i);
      const k = z.presses[0] + Math.floor(rand() * (z.presses[1] - z.presses[0] + 1));
      for (let j = 0; j < k; j++) {
        const p = j + Math.floor(rand() * (N - j));
        [cellsIdx[j], cellsIdx[p]] = [cellsIdx[p], cellsIdx[j]];
        press(on, z.n, cellsIdx[j]);
      }
      par = on.some(Boolean) ? solve(on, z.n).length : 0;
    } while (par < 2);
    S = {v: 1, size, seed, on, hist: [], moves: 0, hints: 0, par, started: false, done: false};
    hintAt = -1;
    api.save('prefs', {size});
    api.save('game', null);
    build(); render();
  }
  function restore(g) {
    const z = g && SIZES[g.size];
    if (!z) return false;
    const N = z.n * z.n;
    if (!Array.isArray(g.on) || g.on.length !== N) return false;
    const on = g.on.map((v) => (v ? 1 : 0));
    const sol = solve(on, z.n);
    if (!sol) return false;
    const hist = Array.isArray(g.hist) ? g.hist.map((v) => +v).filter((v) => Number.isInteger(v) && v >= 0 && v < N) : [];
    S = {v: 1, size: g.size, seed: g.seed >>> 0, on, hist, moves: Math.max(0, +g.moves || 0), hints: Math.max(0, +g.hints || 0),
      par: +g.par > 0 ? +g.par : sol.length, started: true, done: false};
    hintAt = -1;
    build(); render();
    if (!lit()) win();
    return true;
  }

  async function onNew() {
    if (busy || destroyed || S.done) return; // a finished game: its result is on the way
    busy = true;
    try {
      if (running()) {
        const ok = await api.ask({title: 'Start a new game?', text: 'These lights will be lost.', ok: 'New game', cancel: 'Keep playing'});
        if (destroyed || !ok) return;
      }
      const best = api.load('best', {}) || {};
      const size = await api.choose({title: 'New game', text: 'Pick a size.', options: Object.entries(SIZES).map(([v, z]) => ({
        label: z.name, value: v, hint: `${z.n} × ${z.n} lights${best[v] != null ? ` · best ${best[v]} moves` : ''}`}))});
      if (destroyed || !size) return;
      busy = false;
      newGame(size);
    } finally {
      if (!destroyed) busy = false;
    }
  }

  /* ---------- input ---------- */
  board.addEventListener('click', (e) => {
    const el = e.target.closest('.lt-c');
    if (el && board.contains(el)) tap(+el.dataset.i);
  });
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  root.querySelector('[data-a="new"]').addEventListener('click', onNew);
  undoBtn.addEventListener('click', undo);
  hintBtn.addEventListener('click', hint);

  const onVis = () => { if (document.visibilityState === 'hidden') persist(); };
  const onHide = () => persist();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onHide);

  /* ---------- start ---------- */
  const prefs = api.load('prefs', {}) || {};
  if (!restore(api.load('game'))) newGame(SIZES[prefs.size] ? prefs.size : 'medium');

  window.__game = {
    state: () => ({size: S.size, n: n(), seed: S.seed, on: S.on.slice(), hist: S.hist.slice(), moves: S.moves, hints: S.hints,
      par: S.par, hintAt, started: S.started, done: S.done}),
    tap: (i) => tap(i),
    undo: () => undo(),
    hint: () => hint(),
    solution: () => solve(S.on, n()),
    newGame: (size, seed) => newGame(size, seed),
  };

  return {
    destroy() {
      persist();
      destroyed = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      delete window.__game;
    },
  };
}
