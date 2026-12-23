// Pairs: turn two cards, find the matches. Solo against the clock-free count, or two players on one phone.
// Game contract: see README.md. No imports, no libraries.

const SIZES = {
  small: {name: 'Small', cols: 4, rows: 4},
  medium: {name: 'Medium', cols: 4, rows: 5},
  large: {name: 'Large', cols: 5, rows: 6},
};
// Widely supported emoji only (no variation selectors, nothing newer than Unicode 12).
const SETS = {
  Animals: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🦉', '🐴', '🦄', '🐝', '🐢'],
  Fruit: ['🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍒', '🍑', '🍍', '🥝', '🥥', '🍅', '🥑', '🥕', '🌽', '🥦', '🍆'],
  Nature: ['🌸', '🌻', '🌹', '🌷', '🌼', '🌺', '🍀', '🍁', '🍂', '🌵', '🌴', '🌲', '🍄', '🌈', '⭐', '🌙', '🌊', '🐚'],
  Travel: ['🚗', '🚕', '🚌', '🚑', '🚒', '🚜', '🚲', '🛵', '🚂', '🚀', '🚁', '⛵', '🚢', '⚓', '🏰', '🗼', '🎡', '🎢', '⛺', '🗽'],
  Sweets: ['🍦', '🍩', '🍪', '🎂', '🍰', '🧁', '🥧', '🍫', '🍬', '🍭', '🍮', '🍯', '🥐', '🍿', '🥞', '🍡', '🍨'],
  Sea: ['🐳', '🐬', '🐟', '🐠', '🐡', '🦈', '🐙', '🦑', '🦀', '🦞', '🦐', '🐚', '🐢', '🌊', '⛵', '⚓'],
};
const BACK_MS = 800;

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
function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const fmt = (ms) => {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const CSS = `
.pr-score{display:flex;gap:8px;margin:0 0 10px}
.pr-pl{--pc:var(--ml-cat-7);flex:1;display:flex;align-items:center;gap:8px;min-height:44px;padding:6px 12px;border-radius:12px;
  border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-weight:650;transition:background .2s,border-color .2s,color .2s}
.pr-pl.p2{--pc:var(--ml-cat-9)}
.pr-pl i{width:12px;height:12px;border-radius:50%;background:var(--pc);flex:none}
.pr-pl b{margin-left:auto;font-size:20px;color:var(--ink);font-variant-numeric:tabular-nums}
.pr-pl small{font-size:12px;font-weight:700;color:var(--pc)}
.pr-pl.on{border-color:var(--pc);background:color-mix(in oklab,var(--pc) 14%,var(--surface));color:var(--ink);box-shadow:inset 0 0 0 1px var(--pc)}
.pr-pl:not(.on) small{visibility:hidden}
.pr-board{--res:252px;display:grid;grid-template-columns:repeat(var(--cols),1fr);gap:8px;margin:0 auto;
  width:min(100%,calc((100dvh - var(--res)) * var(--cols) * .75 / var(--rows)));touch-action:manipulation}
.pr-board.duo{--res:306px}
.pr-board{--back:var(--accent)}
@media (prefers-color-scheme: dark){:root:where(:not([data-theme="light"])) .pr-board{--back:color-mix(in oklab,var(--accent) 78%,var(--page))}}
:root:is([data-theme="dark"],[data-theme="neon"]) .pr-board{--back:color-mix(in oklab,var(--accent) 78%,var(--page))}
.pr-board.c5{gap:7px}
.pc{position:relative;aspect-ratio:3/4;border:0;padding:0;background:none;perspective:700px;container-type:inline-size;
  -webkit-tap-highlight-color:transparent;touch-action:manipulation;border-radius:12px}
.pc .in{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .25s ease}
.pc.up .in{transform:rotateY(180deg)}
.pc .bk,.pc .fc{position:absolute;inset:0;border-radius:12px;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.pc .bk{background:
    radial-gradient(circle at 50% 50%,color-mix(in oklab,var(--accent-ink) 26%,transparent) 0 14%,transparent 15%),
    radial-gradient(circle at 50% 50%,transparent 0 22%,color-mix(in oklab,var(--accent-ink) 16%,transparent) 23% 26%,transparent 27%),
    repeating-linear-gradient(45deg,color-mix(in oklab,var(--accent-ink) 9%,transparent) 0 5px,transparent 5px 11px),
    repeating-linear-gradient(-45deg,color-mix(in oklab,var(--accent-ink) 9%,transparent) 0 5px,transparent 5px 11px),
    var(--back);
  box-shadow:inset 0 0 0 4px var(--back),inset 0 0 0 5px color-mix(in oklab,var(--accent-ink) 30%,var(--back)),0 1px 3px var(--ml-shadow)}
.pc .fc{transform:rotateY(180deg);background:var(--surface);border:1px solid var(--ring);display:grid;place-items:center;
  font-size:50cqi;line-height:1;box-shadow:0 1px 3px var(--ml-shadow)}
.pc .fc span{transition:opacity .3s}
.pc.up:not(.matched) .fc{border:2px solid var(--accent)}
.pc.matched .fc{background:color-mix(in oklab,var(--wash) 60%,var(--surface));border-color:color-mix(in oklab,var(--accent) 35%,var(--ring));box-shadow:none}
.pc.matched .fc span{opacity:.62}
.pc.matched.by1 .fc{border-color:var(--ml-cat-7);background:color-mix(in oklab,var(--ml-cat-7) 10%,var(--surface))}
.pc.matched.by2 .fc{border-color:var(--ml-cat-9);background:color-mix(in oklab,var(--ml-cat-9) 10%,var(--surface))}
.pc.pop{animation:prpop .42s ease .24s}
@keyframes prpop{40%{transform:scale(1.09)}100%{transform:scale(1)}}
@media (hover:hover){.pc:not(.up):hover .bk{filter:brightness(1.06)}}
.pc:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.pr-mode{flex:none}
.pr-mode button{padding:7px 11px;font-size:14px;touch-action:manipulation}
[data-game="pairs"] .gbar .btn{touch-action:manipulation}
.pr-stat{font-size:15px!important;text-align:right}
.pr-set{text-align:center;color:var(--ink2);font-size:12.5px;margin:10px 0 0}
@media (prefers-reduced-motion: reduce){.pc .in{transition:none}.pc.pop{animation:none}}
`;

export function mount(root, api) {
  api.css(CSS);
  let destroyed = false;
  let busy = false;
  let P = null;        // {v, size, seed, set, deck[], matched[] (0, 1 = solo/player 1, 2 = player 2), up[], moves, elapsed, mode, scores[2], turn, done}
  let runFrom = null;
  let backTimer = 0;
  let cards = [];
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  root.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-a="new">New</button>
      <div class="seg pr-mode" role="tablist" aria-label="Players">
        <button type="button" role="tab" data-m="solo">Solo</button><button type="button" role="tab" data-m="duo">Two players</button>
      </div>
      <span class="spacer"></span>
      <span class="gstat pr-stat"></span>
    </div>
    <div class="pr-score" hidden>
      <div class="pr-pl p1"><i></i><span>Player 1</span><small>turn</small><b>0</b></div>
      <div class="pr-pl p2"><i></i><span>Player 2</span><small>turn</small><b>0</b></div>
    </div>
    <div class="pr-board" role="grid" aria-label="Cards"></div>
    <p class="pr-set"></p>`;
  const board = root.querySelector('.pr-board');
  const statEl = root.querySelector('.pr-stat');
  const scoreEl = root.querySelector('.pr-score');
  const setEl = root.querySelector('.pr-set');
  const Z = () => SIZES[P.size];
  const total = () => Z().cols * Z().rows;

  /* ---------- clock ---------- */
  const now = () => (P ? P.elapsed + (runFrom != null ? performance.now() - runFrom : 0) : 0);
  const started = () => !!P && (P.moves > 0 || P.up.length > 0 || P.matched.some(Boolean));
  function syncClock() {
    const want = started() && !P.done && !busy && !destroyed && document.visibilityState === 'visible';
    if (want && runFrom == null) runFrom = performance.now();
    else if (!want && runFrom != null) { P.elapsed = now(); runFrom = null; }
    drawStat();
  }
  function drawStat() {
    if (!P) return;
    statEl.textContent = P.mode === 'solo' ? `${P.moves} move${P.moves === 1 ? '' : 's'} · ${fmt(now())}` : fmt(now());
  }
  const tick = setInterval(() => { if (runFrom != null) drawStat(); }, 500);

  /* ---------- saving ---------- */
  function persist() {
    if (!P || P.done || destroyed) return;
    if (!started()) { api.save('game', null); return; }
    // A face-up pair that did not match comes back face down.
    api.save('game', {v: 1, size: P.size, seed: P.seed, set: P.set, deck: P.deck, matched: P.matched,
      up: P.up.length === 1 ? P.up : [], moves: P.moves, elapsed: Math.round(now()), mode: P.mode, scores: P.scores, turn: P.turn});
  }

  /* ---------- drawing ---------- */
  function build() {
    const {cols, rows} = Z();
    board.style.setProperty('--cols', cols);
    board.style.setProperty('--rows', rows);
    board.classList.toggle('c5', cols >= 5);
    board.classList.toggle('duo', P.mode === 'duo');
    board.innerHTML = '';
    cards = P.deck.map((face, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pc';
      b.dataset.i = i;
      b.innerHTML = `<span class="in"><span class="bk"></span><span class="fc"><span>${face}</span></span></span>`;
      board.append(b);
      return b;
    });
    setEl.textContent = `${P.set} · ${Z().name} · ${P.deck.length / 2} pairs`;
  }
  function render(pop = []) {
    for (let i = 0; i < cards.length; i++) {
      const m = P.matched[i];
      const up = !!m || P.up.includes(i);
      const c = cards[i];
      c.classList.toggle('up', up);
      c.classList.toggle('matched', !!m);
      c.classList.toggle('by1', P.mode === 'duo' && m === 1);
      c.classList.toggle('by2', P.mode === 'duo' && m === 2);
      if (pop.includes(i)) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
      c.setAttribute('aria-label', up ? `${P.deck[i]}${m ? ', found' : ''}` : `Card ${i + 1}, face down`);
    }
    root.querySelectorAll('.pr-mode button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.m === P.mode)));
    scoreEl.hidden = P.mode !== 'duo';
    board.classList.toggle('duo', P.mode === 'duo');
    if (P.mode === 'duo') {
      root.querySelectorAll('.pr-pl').forEach((el, k) => {
        el.classList.toggle('on', P.turn === k && !P.done);
        el.querySelector('b').textContent = P.scores[k];
      });
    }
    syncClock();
  }

  /* ---------- moves ---------- */
  function flipBack() {
    if (backTimer) { clearTimeout(backTimer); timers.delete(backTimer); backTimer = 0; }
    if (P.up.length === 2) P.up = [];
  }
  function flip(i) {
    if (!P || P.done || busy || i < 0 || i >= total()) return;
    if (P.matched[i]) return;
    if (P.up.length === 2) flipBack(); // no waiting forced: the next tap turns the pair back at once
    else if (P.up.includes(i)) return;
    P.up.push(i);
    let pop = [];
    if (P.up.length === 2) {
      const [a, b] = P.up;
      P.moves++;
      if (P.deck[a] === P.deck[b]) {
        const who = P.mode === 'duo' ? P.turn + 1 : 1;
        P.matched[a] = P.matched[b] = who;
        if (P.mode === 'duo') P.scores[P.turn]++;
        P.up = [];
        pop = [a, b];
      } else {
        if (P.mode === 'duo') P.turn = 1 - P.turn;
        backTimer = later(() => { backTimer = 0; if (P.up.length === 2) { P.up = []; render(); } }, BACK_MS);
      }
    }
    render(pop);
    persist(); // the last pair too: a close before the result still counts the win on resume
    if (P.matched.every(Boolean)) win();
  }

  function win() {
    P.done = true;
    syncClock();
    const t = Math.round(now());
    render();
    const size = P.size, mode = P.mode;
    let res;
    if (mode === 'solo') {
      const best = api.load('best', {}) || {};
      const prev = best[size];
      const isBest = prev == null || P.moves < prev;
      if (isBest) { best[size] = P.moves; api.save('best', best); }
      const extra = prev == null ? '' : isBest ? ' · new best!' : ` · best ${prev}`;
      res = {won: true, title: 'All pairs found!', text: `${P.moves} moves · ${fmt(t)}${extra}`};
    } else {
      const [a, b] = P.scores;
      res = {won: true, count: false, title: a === b ? "It's a draw" : `Player ${a > b ? 1 : 2} wins!`, text: `Player 1: ${a} · Player 2: ${b} pairs`};
    }
    later(() => { if (!destroyed) api.finish({...res, again: () => newGame(size, undefined, mode)}); }, 900);
  }

  function newGame(size = 'small', seed, mode) {
    if (destroyed) return;
    if (!SIZES[size]) size = 'small';
    mode = mode === 'duo' || mode === 'solo' ? mode : (P?.mode || 'solo');
    if (backTimer) { clearTimeout(backTimer); timers.delete(backTimer); backTimer = 0; }
    runFrom = null;
    seed = (seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    const rand = rng(seed);
    const names = Object.keys(SETS);
    const set = names[Math.floor(rand() * names.length)];
    const n = (SIZES[size].cols * SIZES[size].rows) / 2;
    const faces = shuffle(SETS[set].slice(), rand).slice(0, n);
    const deck = shuffle([...faces, ...faces], rand);
    P = {v: 1, size, seed, set, deck, matched: deck.map(() => 0), up: [], moves: 0, elapsed: 0, mode, scores: [0, 0], turn: 0, done: false};
    api.save('prefs', {size, mode});
    api.save('game', null);
    build(); render();
  }
  function restore(g) {
    const z = g && SIZES[g.size];
    const n = z ? z.cols * z.rows : 0;
    if (!z || !Array.isArray(g.deck) || g.deck.length !== n || !Array.isArray(g.matched) || g.matched.length !== n) return false;
    const mode = g.mode === 'duo' ? 'duo' : 'solo';
    P = {v: 1, size: g.size, seed: g.seed >>> 0, set: SETS[g.set] ? g.set : 'Animals', deck: g.deck.map(String),
      matched: g.matched.map((m) => (m === 2 ? 2 : m ? 1 : 0)),
      up: Array.isArray(g.up) && g.up.length === 1 && g.up[0] >= 0 && g.up[0] < n && !g.matched[g.up[0]] ? [g.up[0]] : [],
      moves: +g.moves || 0, elapsed: +g.elapsed || 0, mode,
      scores: Array.isArray(g.scores) ? [+g.scores[0] || 0, +g.scores[1] || 0] : [0, 0], turn: g.turn === 1 ? 1 : 0, done: false};
    build(); render();
    if (P.matched.every(Boolean)) win();
    return true;
  }

  async function onNew() {
    if (busy || destroyed || P.done) return; // a finished game: its result is on the way
    busy = true; syncClock();
    try {
      if (started() && !P.done) {
        const ok = await api.ask({title: 'Start a new game?', text: 'These cards will be lost.', ok: 'New game', cancel: 'Keep playing'});
        if (destroyed || !ok) return;
      }
      const best = api.load('best', {}) || {};
      const size = await api.choose({title: 'New game', text: 'How many cards?', options: Object.entries(SIZES).map(([v, z]) => ({
        label: z.name, value: v, hint: `${z.cols} × ${z.rows}, ${(z.cols * z.rows) / 2} pairs${best[v] != null ? ` · best ${best[v]} moves` : ''}`}))});
      if (destroyed || !size) return;
      busy = false;
      newGame(size, undefined, P.mode);
    } finally {
      if (!destroyed) { busy = false; syncClock(); }
    }
  }
  async function onMode(mode) {
    if (busy || destroyed || !P || P.done || mode === P.mode) return;
    if (started() && !P.done) {
      busy = true; syncClock();
      const ok = await api.ask({title: mode === 'duo' ? 'Two players?' : 'Play solo?', text: 'This starts a new game with the same size.', ok: 'Start', cancel: 'Keep playing'});
      if (destroyed) return;
      busy = false; syncClock();
      if (!ok) return;
    }
    newGame(P.size, undefined, mode);
  }

  board.addEventListener('click', (e) => {
    const c = e.target.closest('.pc');
    if (c && board.contains(c)) flip(+c.dataset.i);
  });
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  root.querySelector('[data-a="new"]').addEventListener('click', onNew);
  root.querySelectorAll('.pr-mode button').forEach((b) => b.addEventListener('click', () => onMode(b.dataset.m)));

  const onVis = () => { syncClock(); if (document.visibilityState === 'hidden') persist(); };
  const onHide = () => persist();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onHide);

  const prefs = api.load('prefs', {}) || {};
  if (!restore(api.load('game'))) newGame(SIZES[prefs.size] ? prefs.size : 'small', undefined, prefs.mode === 'duo' ? 'duo' : 'solo');

  window.__game = {
    state: () => ({size: P.size, cols: Z().cols, rows: Z().rows, seed: P.seed, set: P.set, deck: P.deck.slice(),
      matched: P.matched.slice(), up: P.up.slice(), moves: P.moves, elapsed: Math.round(now()), mode: P.mode,
      scores: P.scores.slice(), turn: P.turn, done: P.done}),
    flip: (i) => flip(i),
    newGame: (size, seed, mode) => newGame(size, seed, mode),
    setMode: (m) => newGame(P.size, undefined, m),
  };

  return {
    destroy() {
      persist();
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
