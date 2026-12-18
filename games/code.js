// Code Breaker: find the hidden colour code. After each guess the board tells how many pegs have the
// right colour in the right place (filled mark) and how many have the right colour in the wrong place
// (hollow mark). A traditional bulls-and-cows game with colours; every colour also carries its number.
// Game contract: see README.md. No imports, no libraries.

const LEVELS = {
  easy: {name: 'Easy', pegs: 4, colours: 6, repeats: false, tries: 10},
  normal: {name: 'Normal', pegs: 4, colours: 6, repeats: true, tries: 10},
  hard: {name: 'Hard', pegs: 5, colours: 8, repeats: true, tries: 12},
};
const NAMES = ['Red', 'Yellow', 'Green', 'Blue', 'Violet', 'Orange', 'Teal', 'Pink'];
const END_MS = 1100; // the revealed code shows a moment before the result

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

// [right colour and place, right colour wrong place]; repeats count once per matching peg.
function score(code, guess) {
  let exact = 0;
  const a = {}, b = {};
  for (let i = 0; i < code.length; i++) {
    if (code[i] === guess[i]) exact++;
    else { a[code[i]] = (a[code[i]] || 0) + 1; b[guess[i]] = (b[guess[i]] || 0) + 1; }
  }
  let near = 0;
  for (const k in b) near += Math.min(a[k] || 0, b[k]);
  return [exact, near];
}

function makeCode(L, rand) {
  if (!L.repeats) {
    const pool = [...Array(L.colours).keys()];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, L.pegs);
  }
  return Array.from({length: L.pegs}, () => Math.floor(rand() * L.colours));
}

const CSS = `
.cb{--res:352px}
.cb [data-c="0"]{--pc:var(--ml-cat-2);--pi:var(--ml-gray-0)}
.cb [data-c="1"]{--pc:var(--ml-amber-400);--pi:var(--ml-gray-950)}
.cb [data-c="2"]{--pc:var(--ml-cat-6);--pi:var(--ml-gray-0)}
.cb [data-c="3"]{--pc:var(--ml-cat-7);--pi:var(--ml-gray-0)}
.cb [data-c="4"]{--pc:var(--ml-violet-600);--pi:var(--ml-gray-0)}
.cb [data-c="5"]{--pc:var(--ml-cat-9);--pi:var(--ml-gray-950)}
.cb [data-c="6"]{--pc:var(--ml-cat-3);--pi:var(--ml-gray-950)}
.cb [data-c="7"]{--pc:var(--ml-cat-5);--pi:var(--ml-gray-0)}
.cb-stat{font-size:14px!important}
.cb-board{--rh:min(54px,calc((100dvh - var(--res)) / (var(--rows) + 1)));max-width:420px;margin:0 auto;display:flex;flex-direction:column}
.cb-row{display:flex;align-items:center;gap:8px;height:var(--rh);padding:0 8px;border-radius:14px;border:1px solid transparent}
.cb-n{flex:none;width:20px;text-align:right;font-size:12.5px;font-weight:650;color:var(--ink2);font-variant-numeric:tabular-nums}
.cb-pegs{flex:1;display:flex;justify-content:center;gap:4px}
.cb-slot{flex:none;width:var(--rh);height:var(--rh);display:grid;place-items:center;padding:0;border:0;background:none;border-radius:50%;
  touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.cb-peg{width:calc(var(--rh) - 10px);height:calc(var(--rh) - 10px);border-radius:50%;display:grid;place-items:center;
  font-weight:750;font-size:calc(var(--rh) * .34);line-height:1;font-variant-numeric:tabular-nums}
.cb-peg[data-c]{background:var(--pc);color:var(--pi);box-shadow:inset 0 -3px 0 color-mix(in oklab,var(--pc) 72%,var(--ml-gray-950)),0 1px 2px var(--ml-shadow)}
.cb-peg.e{border:2px dashed var(--line);width:calc(var(--rh) - 18px);height:calc(var(--rh) - 18px)}
.cb-row.past .cb-peg[data-c]{box-shadow:inset 0 -2px 0 color-mix(in oklab,var(--pc) 72%,var(--ml-gray-950))}
.cb-row.cur{background:var(--surface);border-color:var(--accent);box-shadow:0 1px 3px var(--ml-shadow)}
.cb-row.cur .cb-peg.e{border:2px dashed var(--ink2);width:calc(var(--rh) - 14px);height:calc(var(--rh) - 14px)}
.cb-row.cur .cb-slot.next .cb-peg.e{border:2px solid var(--accent);background:var(--wash)}
.cb-row.cur .cb-peg.pop{animation:cbpop .2s ease}
@keyframes cbpop{from{transform:scale(.6)}to{transform:scale(1)}}
.cb-row.fut .cb-peg.e{opacity:.55;width:calc(var(--rh) - 26px);height:calc(var(--rh) - 26px)}
.cb-fb{flex:none;width:44px;height:30px;display:grid;grid-template-columns:repeat(2,12px);gap:4px 6px;place-content:center}
.cb-fb.p5{grid-template-columns:repeat(3,10px);gap:4px 4px;width:44px}
.cb-fb i{width:12px;height:12px;border-radius:50%;box-sizing:border-box}
.cb-fb.p5 i{width:10px;height:10px}
.cb-fb i.x{background:var(--ink)}
.cb-fb i.n{border:2px solid var(--ink)}
.cb-fb i.o{background:var(--line);transform:scale(.45)}
.cb-secret{background:var(--track);margin-bottom:4px}
.cb-secret .cb-peg.h{background:color-mix(in oklab,var(--ink2) 22%,var(--track));color:var(--ink2);font-size:calc(var(--rh) * .3)}
.cb-secret .cb-n{font-size:16px}
.cb-secret .cb-lbl{flex:none;width:44px;font-size:12px;font-weight:650;color:var(--ink2);text-align:center}
.cb-secret.open{background:var(--wash)}
.cb-secret.open .cb-peg[data-c]{animation:cbpop .3s ease both}
.cb-pal{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,58px));justify-content:center;gap:6px;margin:10px auto 0;max-width:420px}
.cb-col{height:48px;border:0;border-radius:14px;padding:0;background:var(--pc);color:var(--pi);font-weight:750;font-size:18px;
  box-shadow:inset 0 -3px 0 color-mix(in oklab,var(--pc) 72%,var(--ml-gray-950)),0 1px 2px var(--ml-shadow);touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.cb-col:active{transform:translateY(1px);filter:brightness(.95)}
.cb-col:disabled{opacity:.45;cursor:default}
.cb-act{display:flex;gap:8px;margin:8px auto 0;max-width:420px}
.cb-act .btn{min-height:48px;touch-action:manipulation}
.cb-act .primary{flex:1}
@media (prefers-reduced-motion:reduce){.cb-peg.pop,.cb-secret.open .cb-peg[data-c]{animation:none}}
`;

export function mount(root, api) {
  api.css(CSS);
  let destroyed = false, busy = false;
  let G = null; // {level, seed, code[], guesses[][], cur[] (null = empty), done, won}
  let popAt = -1;
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

  root.innerHTML = `<div class="cb">
    <div class="gbar">
      <button type="button" class="btn" data-a="new">New</button>
      <span class="spacer"></span><span class="gstat cb-stat" aria-live="polite"></span>
    </div>
    <div class="cb-board" role="grid" aria-label="Guesses"></div>
    <div class="cb-pal" role="group" aria-label="Colours"></div>
    <div class="cb-act">
      <button type="button" class="btn" data-a="clear">Clear row</button>
      <button type="button" class="btn primary" data-a="check">Check</button>
    </div>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const board = $('.cb-board'), pal = $('.cb-pal'), statEl = $('.cb-stat');
  const btnCheck = $('[data-a="check"]'), btnClear = $('[data-a="clear"]');
  const L = () => LEVELS[G.level];
  const started = () => !!G && (G.guesses.length > 0 || G.cur.some((c) => c != null));
  const full = () => G.cur.every((c) => c != null);

  /* ---------- saving ---------- */
  function persist() {
    if (!G || destroyed) return;
    if (G.done || !started()) { if (!G.done) api.save('game', null); return; }
    api.save('game', {v: 1, level: G.level, code: G.code, guesses: G.guesses, cur: G.cur});
  }

  /* ---------- drawing ---------- */
  const peg = (c, extra = '') => (c == null ? `<span class="cb-peg e${extra}"></span>` : `<span class="cb-peg${extra}" data-c="${c}">${c + 1}</span>`);
  function marks(code, guess) {
    const [x, n] = score(code, guess);
    const out = [];
    for (let i = 0; i < code.length; i++) out.push(`<i class="${i < x ? 'x' : i < x + n ? 'n' : 'o'}"></i>`);
    return `<span class="cb-fb${code.length > 4 ? ' p5' : ''}" role="img" aria-label="${x} right place, ${n} right colour wrong place">${out.join('')}</span>`;
  }
  function render() {
    const {pegs, tries, colours} = L();
    board.style.setProperty('--rows', tries);
    const open = G.done;
    let h = `<div class="cb-row cb-secret${open ? ' open' : ''}" aria-label="${open ? 'The code' : 'Hidden code'}"><span class="cb-n">${open ? '' : '?'}</span><span class="cb-pegs">${
      G.code.map((c) => (open ? `<span class="cb-slot">${peg(c)}</span>` : '<span class="cb-slot"><span class="cb-peg h">?</span></span>')).join('')}</span><span class="cb-lbl">${open ? (G.won ? 'Found' : 'Code') : ''}</span></div>`;
    const next = G.cur.findIndex((c) => c == null);
    for (let r = 0; r < tries; r++) {
      const g = G.guesses[r];
      if (g) {
        h += `<div class="cb-row past"><span class="cb-n">${r + 1}</span><span class="cb-pegs">${g.map((c) => `<span class="cb-slot">${peg(c)}</span>`).join('')}</span>${marks(G.code, g)}</div>`;
      } else if (r === G.guesses.length && !G.done) {
        h += `<div class="cb-row cur" aria-label="Guess ${r + 1}"><span class="cb-n">${r + 1}</span><span class="cb-pegs">${G.cur.map((c, i) =>
          `<button type="button" class="cb-slot${i === next ? ' next' : ''}" data-i="${i}" aria-label="${c == null ? `Slot ${i + 1}, empty` : `Slot ${i + 1}, ${NAMES[c]} ${c + 1}. Tap to clear`}">${peg(c, i === popAt ? ' pop' : '')}</button>`).join('')}</span><span class="cb-fb"></span></div>`;
      } else {
        h += `<div class="cb-row fut"><span class="cb-n">${r + 1}</span><span class="cb-pegs">${'<span class="cb-slot"><span class="cb-peg e"></span></span>'.repeat(pegs)}</span><span class="cb-fb"></span></div>`;
      }
    }
    board.innerHTML = h;
    popAt = -1;
    if (pal.childElementCount !== colours) {
      pal.style.setProperty('--cols', colours);
      pal.innerHTML = [...Array(colours).keys()].map((c) => `<button type="button" class="cb-col" data-c="${c}" aria-label="${NAMES[c]} ${c + 1}">${c + 1}</button>`).join('');
    }
    pal.querySelectorAll('.cb-col').forEach((b) => { b.disabled = G.done || full(); });
    btnCheck.disabled = G.done || !full();
    btnClear.disabled = G.done || !G.cur.some((c) => c != null);
    statEl.textContent = G.done ? `${L().name} · ${G.won ? `found in ${G.guesses.length}` : 'out of tries'}`
      : `${L().name} · try ${G.guesses.length + 1} of ${tries}`;
  }

  /* ---------- moves ---------- */
  function addPeg(c) {
    if (!G || G.done || busy || !Number.isInteger(c) || c < 0 || c >= L().colours) return false;
    const i = G.cur.findIndex((x) => x == null);
    if (i < 0) return false;
    G.cur[i] = c; popAt = i;
    persist(); render();
    return true;
  }
  function clearSlot(i) {
    if (!G || G.done || busy || G.cur[i] == null) return false;
    G.cur[i] = null;
    persist(); render();
    return true;
  }
  function clearRow() {
    if (!G || G.done || busy) return;
    G.cur = G.cur.map(() => null);
    persist(); render();
  }
  function check() {
    if (!G || G.done || busy || !full()) return false;
    G.guesses.push(G.cur.slice());
    G.cur = G.cur.map(() => null);
    persist(); // the last guess too: a close before the result still ends the game on resume
    const [x] = score(G.code, G.guesses[G.guesses.length - 1]);
    if (x === L().pegs || G.guesses.length >= L().tries) end(x === L().pegs);
    else render();
    return true;
  }
  function end(won) {
    G.done = true; G.won = won;
    render();
    const level = G.level, n = G.guesses.length, codeText = G.code.map((c) => c + 1).join(' ');
    let res;
    if (won) {
      const best = api.load('best', {}) || {};
      const prev = best[level];
      const isBest = prev == null || n < prev;
      if (isBest) { best[level] = n; api.save('best', best); }
      const extra = prev == null ? '' : isBest ? ' · new best!' : ` · best ${prev}`;
      res = {won: true, title: 'Code found!', text: `${n} ${n === 1 ? 'guess' : 'guesses'} · ${LEVELS[level].name}${extra}`};
    } else {
      res = {won: false, title: 'Out of tries', text: `The code was ${codeText}.`};
    }
    later(() => { if (!destroyed) api.finish({...res, again: () => newGame(level)}); }, END_MS);
  }

  function newGame(level, seed) {
    if (destroyed) return;
    if (!LEVELS[level]) level = 'normal';
    for (const t of timers) clearTimeout(t);
    timers.clear();
    seed = (seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
    const Lv = LEVELS[level];
    G = {level, seed, code: makeCode(Lv, rng(seed)), guesses: [], cur: Array(Lv.pegs).fill(null), done: false, won: false};
    api.save('prefs', {level});
    api.save('game', null);
    render();
  }
  function restore(s) {
    const Lv = s && LEVELS[s.level];
    if (!Lv) return false;
    const okRow = (r) => Array.isArray(r) && r.length === Lv.pegs && r.every((c) => Number.isInteger(c) && c >= 0 && c < Lv.colours);
    if (!okRow(s.code) || !Array.isArray(s.guesses) || !s.guesses.every(okRow) || s.guesses.length > Lv.tries) return false;
    const cur = Array.isArray(s.cur) && s.cur.length === Lv.pegs ? s.cur.map((c) => (Number.isInteger(c) && c >= 0 && c < Lv.colours ? c : null)) : Array(Lv.pegs).fill(null);
    G = {level: s.level, seed: 0, code: s.code.slice(), guesses: s.guesses.map((r) => r.slice()), cur, done: false, won: false};
    const last = G.guesses[G.guesses.length - 1];
    const won = !!last && score(G.code, last)[0] === Lv.pegs;
    if (won || G.guesses.length >= Lv.tries) end(won);
    else render();
    return true;
  }

  async function onNew() {
    if (busy || destroyed || !G || G.done) return; // a finished game: its result is on the way
    busy = true;
    try {
      if (started()) {
        const ok = await api.ask({title: 'Start a new game?', text: 'This code stays unsolved.', ok: 'New game', cancel: 'Keep playing'});
        if (destroyed || !ok) return;
      }
      const best = api.load('best', {}) || {};
      const level = await api.choose({title: 'New game', text: 'Pick a level.', options: Object.entries(LEVELS).map(([v, z]) => ({
        label: z.name, value: v,
        hint: `${z.pegs} pegs, ${z.colours} colours, ${z.repeats ? 'repeats allowed' : 'no repeats'}, ${z.tries} tries${best[v] != null ? ` · best ${best[v]}` : ''}`}))});
      if (destroyed || !level) return;
      busy = false;
      newGame(level);
    } finally {
      if (!destroyed) busy = false;
    }
  }

  /* ---------- input ---------- */
  board.addEventListener('click', (e) => {
    const s = e.target.closest('.cb-slot[data-i]');
    if (s && board.contains(s)) clearSlot(+s.dataset.i);
  });
  pal.addEventListener('click', (e) => {
    const b = e.target.closest('.cb-col');
    if (b) addPeg(+b.dataset.c);
  });
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  $('[data-a="new"]').addEventListener('click', onNew);
  btnCheck.addEventListener('click', check);
  btnClear.addEventListener('click', clearRow);
  const onKey = (e) => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || !G) return;
    if (e.key >= '1' && e.key <= '8') { addPeg(+e.key - 1); e.preventDefault(); }
    else if (e.key === 'Backspace') {
      for (let i = G.cur.length - 1; i >= 0; i--) if (G.cur[i] != null) { clearSlot(i); break; }
      e.preventDefault();
    } else if (e.key === 'Enter' && full()) { check(); e.preventDefault(); }
  };
  document.addEventListener('keydown', onKey);
  const onHide = () => persist();
  window.addEventListener('pagehide', onHide);

  const prefs = api.load('prefs', {}) || {};
  if (!restore(api.load('game'))) newGame(LEVELS[prefs.level] ? prefs.level : 'normal');

  window.__game = {
    state: () => ({level: G.level, ...L(), code: G.code.slice(), guesses: G.guesses.map((r) => r.slice()),
      results: G.guesses.map((r) => score(G.code, r)), cur: G.cur.slice(), done: G.done, won: G.won}),
    score: (code, guess) => score(code, guess),
    tap: (c) => addPeg(c),
    clear: (i) => clearSlot(i),
    check: () => check(),
    // Shortcut: fill the row with these colours and check it.
    guess: (row) => { if (!G || G.done) return false; G.cur = row.slice(0, L().pegs); return check(); },
    newGame: (level, seed) => newGame(level, seed),
  };

  return {
    destroy() {
      persist();
      destroyed = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', onHide);
      delete window.__game;
    },
  };
}
