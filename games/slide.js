// Sliding Tiles: the traditional 15-puzzle. Slide the numbers back into order; the gap ends bottom right.
// Game contract: see README.md. No imports, no libraries.

const SIZES = {
  small: {name: 'Small', n: 3},
  medium: {name: 'Medium', n: 4},
  large: {name: 'Large', n: 5},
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
// tiles[i] = number at cell i (reading order), 0 = the gap. Solved: 1..n²-1, then the gap.
const solvedAt = (t) => t.every((v, i) => v === (i === t.length - 1 ? 0 : i + 1));
const placed = (t, i) => t[i] !== 0 && t[i] === i + 1;
function solvable(t, n) {
  const a = t.filter((x) => x);
  let inv = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) inv++;
  if (n % 2) return inv % 2 === 0;
  const fromBottom = n - Math.floor(t.indexOf(0) / n); // 1-based row of the gap, counted from the bottom
  return (inv + fromBottom) % 2 === 1;
}
// A random order of the tiles that can be solved and is not solved already.
function scramble(n, rand) {
  const N = n * n;
  for (;;) {
    const t = Array.from({length: N}, (_, i) => i);
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
    if (!solvable(t, n)) {
      // Swapping two numbered tiles flips the parity.
      const [p, q] = t.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
      [t[p], t[q]] = [t[q], t[p]];
    }
    if (!solvedAt(t)) return t;
  }
}

const CSS = `
.sl-board{--n:4;position:relative;aspect-ratio:1;width:min(100%,calc(100dvh - 250px));margin:4px auto 0;
  background:var(--track);border-radius:16px;padding:0;container-type:inline-size;touch-action:manipulation;
  box-shadow:inset 0 1px 3px var(--ml-shadow);border:1px solid var(--line)}
@media (prefers-color-scheme: dark){:root:where(:not([data-theme="light"])) .sl-board{background:color-mix(in oklab,var(--page) 70%,var(--track))}
  :root:where(:not([data-theme="light"])) .sl-t:not(.ok) .sl-f{background:color-mix(in oklab,var(--ink) 6%,var(--surface))}}
:root:is([data-theme="dark"],[data-theme="neon"]) .sl-board{background:color-mix(in oklab,var(--page) 70%,var(--track))}
:root:is([data-theme="dark"],[data-theme="neon"]) .sl-t:not(.ok) .sl-f{background:color-mix(in oklab,var(--ink) 6%,var(--surface))}
.sl-in{position:absolute;inset:5px}
.sl-t{position:absolute;left:0;top:0;width:calc(100% / var(--n));height:calc(100% / var(--n));padding:3px;border:0;background:none;
  transform:translate(calc(var(--c) * 100%),calc(var(--r) * 100%));transition:transform .12s ease-out;
  -webkit-tap-highlight-color:transparent;touch-action:manipulation;color:var(--ink)}
.sl-t:focus-visible{outline:none}
.sl-t:focus-visible .sl-f{outline:2px solid var(--accent);outline-offset:1px}
.sl-f{position:relative;display:grid;place-items:center;width:100%;height:100%;border-radius:12px;
  background:var(--surface);border:1px solid var(--ring);box-shadow:0 1px 0 var(--ring),0 2px 4px var(--ml-shadow);
  font-weight:750;font-size:calc(100cqi / var(--n) * .4);line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.sl-board.n5 .sl-f{border-radius:10px}
.sl-t.ok .sl-f{background:color-mix(in oklab,var(--accent) 12%,var(--surface));border-color:color-mix(in oklab,var(--accent) 45%,var(--ring));
  color:color-mix(in oklab,var(--accent) 55%,var(--ink))}
.sl-t.ok .sl-f::after{content:"";position:absolute;right:9%;bottom:9%;width:max(5px,7%);aspect-ratio:1;border-radius:50%;background:var(--accent);opacity:.75}
.sl-board.won .sl-f{background:color-mix(in oklab,var(--accent) 20%,var(--surface))}
@media (hover:hover){.sl-t.can:hover .sl-f{background:var(--wash)}}
.sl-t.can:active .sl-f{filter:brightness(.97)}
.sl-stat{font-size:15px!important}
.sl-note{text-align:center;color:var(--ink2);font-size:12.5px;margin:12px 0 0}
[data-game="slide"] .gbar .btn{touch-action:manipulation}
[data-game="slide"] .gbar .btn svg{width:18px;height:18px}
@media (prefers-reduced-motion: reduce){.sl-t{transition:none}}
`;
const UNDO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';

export function mount(root, api) {
  api.css(CSS);
  let destroyed = false;
  let busy = false;   // a dialog of ours is open
  let S = null;       // {v, size, seed, tiles[], hist[] (gap before each move), moves, started, done}
  let els = [];       // tile element per number (index = number; 0 unused)
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  root.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-a="new">New</button>
      <button type="button" class="btn" data-a="undo" aria-label="Undo">${UNDO_SVG}Undo</button>
      <span class="spacer"></span>
      <span class="gstat sl-stat"></span>
    </div>
    <div class="sl-board" role="group" aria-label="Tiles"><div class="sl-in"></div></div>
    <p class="sl-note"></p>`;
  const board = root.querySelector('.sl-board');
  const inner = root.querySelector('.sl-in');
  const statEl = root.querySelector('.sl-stat');
  const noteEl = root.querySelector('.sl-note');
  const undoBtn = root.querySelector('[data-a="undo"]');
  const n = () => SIZES[S.size].n;
  const running = () => !!S && S.started && !S.done;

  /* ---------- saving ---------- */
  function persist() {
    if (!S || S.done || destroyed) return;
    if (!S.started) { api.save('game', null); return; }
    api.save('game', {v: 1, size: S.size, seed: S.seed, tiles: S.tiles, hist: S.hist, moves: S.moves});
  }

  /* ---------- drawing ---------- */
  function build() {
    const k = n();
    board.style.setProperty('--n', k);
    board.classList.toggle('n5', k >= 5);
    board.classList.remove('won');
    inner.innerHTML = '';
    els = [null];
    for (let v = 1; v < k * k; v++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sl-t';
      b.dataset.v = v;
      b.innerHTML = `<span class="sl-f">${v}</span>`;
      els.push(b);
    }
    inner.append(...els.slice(1));
    const best = (api.load('best', {}) || {})[S.size];
    noteEl.textContent = `${SIZES[S.size].name} · ${k} × ${k}${best != null ? ` · best ${best} moves` : ''} · tap a tile in line with the gap`;
  }
  function render() {
    const k = n(), g = S.tiles.indexOf(0), gr = Math.floor(g / k), gc = g % k;
    S.tiles.forEach((v, i) => {
      if (!v) return;
      const el = els[v], r = Math.floor(i / k), c = i % k;
      el.style.setProperty('--r', r);
      el.style.setProperty('--c', c);
      el.classList.toggle('ok', placed(S.tiles, i));
      el.classList.toggle('can', !S.done && (r === gr) !== (c === gc));
      el.dataset.i = i;
      el.setAttribute('aria-label', `${v}${placed(S.tiles, i) ? ', in place' : ''}`);
    });
    board.classList.toggle('won', S.done);
    statEl.textContent = `${S.moves} move${S.moves === 1 ? '' : 's'}`;
    undoBtn.disabled = !S.hist.length || S.done;
  }

  /* ---------- moves ---------- */
  // Slide the run of tiles between cell i and the gap one step toward the gap. Returns the tiles moved.
  function shift(i) {
    const k = n(), t = S.tiles, g = t.indexOf(0);
    if (i === g || i < 0 || i >= t.length) return 0;
    let d;
    if (Math.floor(i / k) === Math.floor(g / k)) d = i > g ? 1 : -1;
    else if (i % k === g % k) d = i > g ? k : -k;
    else return 0;
    let moved = 0;
    for (let p = g; p !== i; p += d) { t[p] = t[p + d]; moved++; }
    t[i] = 0;
    return moved;
  }
  function tap(i) {
    if (!S || S.done || busy || destroyed) return false;
    const g = S.tiles.indexOf(0);
    const moved = shift(i);
    if (!moved) return false;
    S.hist.push(g);
    S.moves += moved;
    S.started = true;
    render();
    persist(); // the winning move too: a close before the result still counts the win on resume
    if (solvedAt(S.tiles)) win();
    return true;
  }
  function undo() {
    if (!S || S.done || busy || !S.hist.length) return;
    const moved = shift(S.hist.pop());
    S.moves = Math.max(0, S.moves - moved);
    render(); persist();
  }
  // Arrow keys move the tile next to the gap in the arrow's direction.
  function arrow(dir) {
    const k = n(), g = S.tiles.indexOf(0), r = Math.floor(g / k), c = g % k;
    const from = {left: [r, c + 1], right: [r, c - 1], up: [r + 1, c], down: [r - 1, c]}[dir];
    if (!from) return false;
    const [rr, cc] = from;
    if (rr < 0 || rr >= k || cc < 0 || cc >= k) return false;
    return tap(rr * k + cc);
  }

  function win() {
    S.done = true;
    render();
    const best = api.load('best', {}) || {};
    const prev = best[S.size];
    const isBest = prev == null || S.moves < prev;
    if (isBest) { best[S.size] = S.moves; api.save('best', best); }
    const extra = prev == null ? '' : isBest ? ' · new best!' : ` · best ${prev}`;
    const size = S.size, moves = S.moves;
    later(() => {
      if (!destroyed) api.finish({won: true, title: 'In order!', text: `${SIZES[size].name} · ${moves} move${moves === 1 ? '' : 's'}${extra}`, again: () => newGame(size)});
    }, 700);
  }

  function start(size, seed, tiles) {
    S = {v: 1, size, seed, tiles, hist: [], moves: 0, started: false, done: false};
    api.save('prefs', {size});
    api.save('game', null);
    build(); render();
  }
  function newGame(size = 'medium', seed) {
    if (destroyed) return;
    if (!SIZES[size]) size = 'medium';
    seed = (seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    start(size, seed, scramble(SIZES[size].n, rng(seed)));
  }
  function restore(g) {
    const z = g && SIZES[g.size];
    if (!z) return false;
    const N = z.n * z.n;
    if (!Array.isArray(g.tiles) || g.tiles.length !== N) return false;
    const tiles = g.tiles.map((v) => +v);
    if ([...tiles].sort((a, b) => a - b).some((v, i) => v !== i) || !solvable(tiles, z.n)) return false;
    const hist = Array.isArray(g.hist) ? g.hist.map((v) => +v).filter((v) => Number.isInteger(v) && v >= 0 && v < N) : [];
    S = {v: 1, size: g.size, seed: g.seed >>> 0, tiles, hist, moves: Math.max(0, +g.moves || 0), started: true, done: false};
    build(); render();
    if (solvedAt(S.tiles)) win();
    return true;
  }

  async function onNew() {
    if (busy || destroyed || S.done) return; // a finished game: its result is on the way
    busy = true;
    try {
      if (running()) {
        const ok = await api.ask({title: 'Start a new game?', text: 'This puzzle will be lost.', ok: 'New game', cancel: 'Keep playing'});
        if (destroyed || !ok) return;
      }
      const best = api.load('best', {}) || {};
      const size = await api.choose({title: 'New game', text: 'Pick a size.', options: Object.entries(SIZES).map(([v, z]) => ({
        label: z.name, value: v, hint: `${z.n} × ${z.n}, ${z.n * z.n - 1} tiles${best[v] != null ? ` · best ${best[v]} moves` : ''}`}))});
      if (destroyed || !size) return;
      busy = false;
      newGame(size);
    } finally {
      if (!destroyed) busy = false;
    }
  }

  /* ---------- input ---------- */
  inner.addEventListener('click', (e) => {
    const el = e.target.closest('.sl-t');
    if (el && inner.contains(el)) tap(+el.dataset.i);
  });
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  root.querySelector('[data-a="new"]').addEventListener('click', onNew);
  undoBtn.addEventListener('click', undo);
  const KEYS = {ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down'};
  const onKey = (e) => {
    const dir = KEYS[e.key];
    if (!dir || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    arrow(dir);
  };
  document.addEventListener('keydown', onKey);

  const onVis = () => { if (document.visibilityState === 'hidden') persist(); };
  const onHide = () => persist();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onHide);

  /* ---------- start ---------- */
  const prefs = api.load('prefs', {}) || {};
  if (!restore(api.load('game'))) newGame(SIZES[prefs.size] ? prefs.size : 'medium');

  window.__game = {
    state: () => ({size: S.size, n: n(), seed: S.seed, tiles: S.tiles.slice(), hist: S.hist.slice(), moves: S.moves,
      started: S.started, done: S.done, solvable: solvable(S.tiles, n())}),
    tap: (i) => tap(i),
    arrow: (d) => arrow(d),
    undo: () => undo(),
    newGame: (size, seed) => newGame(size, seed),
    // Tests: start a game from a given order (must be a solvable, unsolved permutation).
    setTiles: (tiles) => { if (SIZES[S.size].n ** 2 === tiles.length && solvable(tiles, n()) && !solvedAt(tiles)) start(S.size, S.seed, tiles.slice()); },
  };

  return {
    destroy() {
      persist();
      destroyed = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      delete window.__game;
    },
  };
}
