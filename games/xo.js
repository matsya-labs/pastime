// Tic-tac-toe: three in a row on a 3 x 3 grid, X against O.
// Against the phone (Easy, Medium, Hard) or two players passing the phone. Hard is a full minimax: it never loses.
// Game contract: see README.md. No imports, no libraries.
const X = 1, O = 2;
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const LEVEL_NAME = {easy: 'Easy', medium: 'Medium', hard: 'Hard'};
const AI_DELAY = 450;         // ms before the phone moves, so your mark lands first
const END_DELAY = 1100;       // ms the winning line shows before the result dialog
const SCORE_TTL = 6 * 3600e3; // the session score resets after 6 hours without a game

/* ---------- engine ---------- */
const other = (p) => 3 - p;
const playerOf = (first, i) => (i % 2 === 0 ? first : other(first));
function boardOf(moves, first) {
  const b = Array(9).fill(0);
  for (let i = 0; i < moves.length; i++) {
    const c = moves[i];
    if (!Number.isInteger(c) || c < 0 || c > 8 || b[c]) return null;
    b[c] = playerOf(first, i);
    if (i < moves.length - 1 && winLine(b)) return null; // moves after a finished game
  }
  return b;
}
function winLine(b) {
  for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return l;
  return null;
}
const empties = (b) => b.reduce((a, v, i) => (v ? a : (a.push(i), a)), []);
const full = (b) => b.every(Boolean);
// Score for the player to move: +(10 - depth) for a win, so a quicker win and a later loss score better.
function negamax(b, p, d) {
  if (winLine(b)) return -(10 - d); // the player before p just won
  if (full(b)) return 0;
  let best = -99;
  for (let i = 0; i < 9; i++) {
    if (b[i]) continue;
    b[i] = p;
    const v = -negamax(b, other(p), d + 1);
    b[i] = 0;
    if (v > best) best = v;
  }
  return best;
}
function bestMoves(b, p) {
  let best = -99, out = [];
  for (const i of empties(b)) {
    b[i] = p;
    const v = -negamax(b, other(p), 1);
    b[i] = 0;
    if (v > best) { best = v; out = [i]; } else if (v === best) out.push(i);
  }
  return out;
}
function winningMoves(b, p) {
  return empties(b).filter((i) => { b[i] = p; const w = !!winLine(b); b[i] = 0; return w; });
}
const any = (a) => a[Math.floor(Math.random() * a.length)];
function pickMove(b, p, level) {
  b = b.slice();
  if (!empties(b).length || winLine(b)) return -1;
  if (level === 'hard') return any(bestMoves(b, p));
  const win = winningMoves(b, p);
  if (win.length) return any(win);
  if (level === 'medium') {
    const block = winningMoves(b, other(p));
    if (block.length) return any(block);
  }
  return any(empties(b));
}

const markSvg = (p) => (p === X
  ? '<svg viewBox="0 0 100 100" aria-hidden="true"><path class="xo-a" d="M27 27 73 73"/><path class="xo-b" d="M73 27 27 73"/></svg>'
  : '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="xo-a" cx="50" cy="50" r="25"/></svg>');

const CSS = `
.xo{--xo-x:var(--ml-cat-7);--xo-o:var(--ml-cat-9)}
.xo [data-p="1"]{--mc:var(--xo-x)}
.xo [data-p="2"]{--mc:var(--xo-o)}
.xo-status{display:flex;align-items:center;gap:10px;min-height:40px;margin:0 2px 8px;font-weight:650;font-size:16px}
.xo-ic{flex:none;width:24px;height:24px;color:var(--mc)}
.xo-ic svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:13;stroke-linecap:round}
.xo-ic[data-p="0"]{color:var(--ink2)}
.xo-status.thinking .xo-ic{animation:xoblink 1.1s ease-in-out infinite}
@keyframes xoblink{50%{opacity:.35}}
.xo-mode{margin-left:auto;font-size:13px;font-weight:600;color:var(--ink2)}
.xo-board{position:relative;width:min(100%,380px);aspect-ratio:1;margin:6px auto 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
  grid-template-rows:repeat(3,minmax(0,1fr));gap:8px;padding:8px;border-radius:22px;background:var(--track)}
.xo-cell{position:relative;min-width:0;min-height:0;border:0;padding:0;border-radius:14px;background:var(--surface);box-shadow:0 1px 2px var(--ml-shadow);
  display:grid;place-items:center;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:background .2s}
.xo-cell:not([data-p]):active{background:var(--wash)}
@media (hover:hover) and (pointer:fine){.xo.can .xo-cell:not([data-p]):hover{background:var(--wash)}}
.xo-cell svg{width:74%;height:74%;fill:none;stroke:var(--mc);stroke-width:11;stroke-linecap:round}
.xo-cell.new .xo-a,.xo-cell.new .xo-b{stroke-dasharray:160;animation:xodraw .28s ease-out both}
.xo-cell.new .xo-b{animation-delay:.14s}
@keyframes xodraw{from{stroke-dashoffset:160}to{stroke-dashoffset:0}}
.xo-cell.last::after{content:"";position:absolute;bottom:9px;left:50%;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:var(--mc);opacity:.5}
.xo.over .xo-cell[data-p]:not(.win) svg{opacity:.35}
.xo-cell.win{background:color-mix(in oklab,var(--mc) 16%,var(--surface));box-shadow:inset 0 0 0 3px var(--mc)}
.xo-cell.win::after{display:none}
.xo-cell:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.xo-line{position:absolute;inset:8px;pointer-events:none;width:calc(100% - 16px);height:calc(100% - 16px)}
.xo-line line{stroke:var(--ink);stroke-width:2.2;stroke-linecap:round;opacity:.55;stroke-dasharray:140;animation:xodraw .45s ease-out .15s both}
.xo-players{display:flex;justify-content:center;align-items:center;gap:10px;margin:18px 0 0}
.xo-pl{display:inline-flex;align-items:center;gap:8px;min-width:128px;justify-content:center;padding:8px 14px;border-radius:999px;
  border:1px solid var(--line);background:var(--surface);font-weight:650;color:var(--ink2);transition:box-shadow .2s,color .2s}
.xo-pl .xo-ic{width:16px;height:16px}
.xo-pl.on{color:var(--ink);border-color:var(--mc);box-shadow:inset 0 0 0 1px var(--mc)}
.xo-vs{color:var(--ink2);font-size:13px}
.xo-foot{margin:12px 4px 0;color:var(--ink2);font-size:13px;text-align:center}
@media (prefers-reduced-motion:reduce){.xo-cell.new .xo-a,.xo-cell.new .xo-b,.xo-line line,.xo-status.thinking .xo-ic{animation:none}}
`;

export function mount(root, api) {
  api.css(CSS);
  let prefs = Object.assign({mode: 'ai', level: 'medium', next: {ai: X, two: X}}, api.load('prefs', {}));
  if (!prefs.next || typeof prefs.next !== 'object') prefs.next = {ai: X, two: X};
  if (!LEVEL_NAME[prefs.level]) prefs.level = 'medium';
  let g = null; // {mode, level, first, moves, board, over, winner, line}
  let thinking = false, aiTimer = 0, endTimer = 0, lockUntil = 0, destroyed = false, busy = false;

  root.innerHTML = `<div class="xo">
    <div class="gbar">
      <button type="button" class="btn" data-act="new">New</button>
      <button type="button" class="btn" data-act="undo">Undo</button>
      <span class="spacer"></span><span class="gstat xo-score"></span>
    </div>
    <div class="xo-status" aria-live="polite"><span class="xo-ic"></span><span class="xo-msg"></span><span class="xo-mode"></span></div>
    <div class="xo-board" role="grid" aria-label="Board">
      ${[...Array(9).keys()].map((i) => `<button type="button" class="xo-cell" data-i="${i}"></button>`).join('')}
    </div>
    <div class="xo-players"><span class="xo-pl" data-p="1"><span class="xo-ic" data-p="1">${markSvg(X)}</span><b></b></span>
      <span class="xo-vs">vs</span><span class="xo-pl" data-p="2"><span class="xo-ic" data-p="2">${markSvg(O)}</span><b></b></span></div>
    <p class="xo-foot"></p>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const wrap = $('.xo'), boardEl = $('.xo-board'), statusEl = $('.xo-status');
  const cells = [...root.querySelectorAll('.xo-cell')];
  const btnNew = $('[data-act="new"]'), btnUndo = $('[data-act="undo"]');

  /* ---------- session score: [X wins, O wins, draws] per mode ---------- */
  let score = api.load('session', null);
  const okScore = (a) => Array.isArray(a) && a.length === 3;
  if (!score || !okScore(score.ai) || !okScore(score.two) || Date.now() - score.t > SCORE_TTL) score = {t: Date.now(), ai: [0, 0, 0], two: [0, 0, 0]};
  const name = (p) => (g.mode === 'ai' ? (p === X ? 'You' : 'Phone') : (p === X ? 'X' : 'O'));
  const scoreText = () => {
    const s = score[g.mode];
    return `${name(X)} ${s[0]} – ${s[1]} ${name(O)}${s[2] ? ` · ${s[2]} draw${s[2] === 1 ? '' : 's'}` : ''}`;
  };

  /* ---------- state helpers ---------- */
  const turn = () => playerOf(g.first, g.moves.length);
  const humanCanPlay = () => !!g && !g.over && !thinking && (g.mode === 'two' || turn() === X);
  function save() {
    if (g.over) return;
    api.save('game', {v: 1, mode: g.mode, level: g.level, first: g.first, moves: g.moves});
  }

  /* ---------- rendering ---------- */
  function render(animate = -1) {
    const last = g.moves.length ? g.moves[g.moves.length - 1] : -1;
    cells.forEach((el, i) => {
      const p = g.board[i];
      if (String(p || '') !== (el.dataset.p || '')) {
        if (p) { el.dataset.p = p; el.innerHTML = markSvg(p); } else { delete el.dataset.p; el.innerHTML = ''; }
      }
      el.classList.toggle('new', i === animate);
      el.classList.toggle('last', i === last && !g.over);
      el.classList.toggle('win', !!g.line && g.line.includes(i));
      const where = `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}`;
      el.setAttribute('aria-label', `${where}, ${p ? (p === X ? 'X' : 'O') : 'empty'}`);
    });
    boardEl.querySelector('.xo-line')?.remove();
    if (g.line) {
      const c = (i) => [(i % 3) * 100 / 3 + 100 / 6, Math.floor(i / 3) * 100 / 3 + 100 / 6];
      const [a, b] = [c(g.line[0]), c(g.line[2])];
      const dx = (b[0] - a[0]) * 0.17, dy = (b[1] - a[1]) * 0.17; // reach a little past the end cells' centres
      boardEl.insertAdjacentHTML('beforeend', `<svg class="xo-line" viewBox="0 0 100 100" aria-hidden="true"><line x1="${a[0] - dx}" y1="${a[1] - dy}" x2="${b[0] + dx}" y2="${b[1] + dy}"/></svg>`);
    }
    wrap.classList.toggle('over', g.over);
    wrap.classList.toggle('can', humanCanPlay());
    renderStatus();
  }
  function renderStatus() {
    const ic = statusEl.querySelector('.xo-ic'), msg = statusEl.querySelector('.xo-msg');
    let p = turn(), text;
    if (g.over) {
      p = g.winner;
      text = !g.winner ? "It's a draw" : g.mode === 'ai' ? (g.winner === X ? 'You win!' : 'The phone wins') : `${name(g.winner)} wins!`;
    } else if (g.mode === 'ai') text = p === X ? 'Your turn' : 'Phone is thinking…';
    else text = `${name(p)}’s turn`;
    ic.dataset.p = p; ic.innerHTML = p ? markSvg(p) : '';
    msg.textContent = text;
    statusEl.classList.toggle('thinking', thinking);
    statusEl.querySelector('.xo-mode').textContent = g.mode === 'ai' ? LEVEL_NAME[g.level] : 'Two players';
    $('.xo-score').textContent = scoreText();
    btnUndo.disabled = g.over || (g.mode === 'ai' ? !g.moves.some((_, i) => playerOf(g.first, i) === X) : !g.moves.length);
    btnNew.disabled = g.over;
    for (const el of root.querySelectorAll('.xo-pl')) {
      const q = +el.dataset.p;
      el.querySelector('b').textContent = g.mode === 'ai' ? (q === X ? 'You (X)' : 'Phone (O)') : name(q);
      el.classList.toggle('on', g.over ? g.winner === q : turn() === q);
    }
    $('.xo-foot').textContent = g.over ? '' : g.mode === 'ai'
      ? `${g.first === X ? 'You start' : 'The phone starts'} this game. Tap a square.`
      : `${name(g.first)} starts this game. Tap a square.`;
  }

  /* ---------- moves ---------- */
  function place(i) {
    const p = turn();
    g.board[i] = p; g.moves.push(i);
    g.line = winLine(g.board);
    if (g.line || full(g.board)) {
      g.over = true; g.winner = g.line ? p : 0;
      score[g.mode][g.winner ? g.winner - 1 : 2]++;
      score.t = Date.now(); api.save('session', score);
      api.save('game', null);
      render(i);
      endTimer = setTimeout(end, END_DELAY);
      return;
    }
    save(); render(i);
    maybeAi();
  }
  function end() {
    endTimer = 0;
    if (destroyed) return;
    const again = () => { if (!destroyed) newGame(); };
    if (g.mode === 'ai') {
      api.finish({won: g.winner === X, title: g.winner === X ? 'You win!' : g.winner ? 'The phone wins' : "It's a draw",
        text: `Level: ${LEVEL_NAME[g.level]} · ${scoreText()}`, again});
    } else {
      api.finish({won: true, count: false, title: g.winner ? `${name(g.winner)} wins!` : "It's a draw", text: scoreText(), again});
    }
  }
  function humanPlay(i, force = false) {
    if (!humanCanPlay() || busy || !Number.isInteger(i) || i < 0 || i > 8 || g.board[i]) return false;
    if (!force && performance.now() < lockUntil) return false;
    lockUntil = performance.now() + 260; // a double tap must not play for the other player too
    place(i);
    return true;
  }
  function maybeAi() {
    if (g.mode !== 'ai' || g.over || turn() !== O || thinking) return;
    thinking = true; renderStatus(); wrap.classList.remove('can'); // not render(): keep your mark's draw animation
    aiTimer = setTimeout(() => {
      aiTimer = 0;
      if (destroyed) return;
      const i = pickMove(g.board, O, g.level);
      thinking = false;
      place(i);
    }, AI_DELAY);
  }
  function cancelAi() { clearTimeout(aiTimer); aiTimer = 0; thinking = false; }
  function undo() {
    if (!g || g.over || busy) return;
    if (g.mode === 'ai') {
      if (!g.moves.some((_, i) => playerOf(g.first, i) === X)) return;
      cancelAi();
      while (g.moves.length) { const p = playerOf(g.first, g.moves.length - 1); g.board[g.moves.pop()] = 0; if (p === X) break; }
    } else {
      if (!g.moves.length) return;
      g.board[g.moves.pop()] = 0;
    }
    g.line = null; save(); render();
  }
  function start(mode, level, first, moves = []) {
    cancelAi(); clearTimeout(endTimer); endTimer = 0;
    const b = boardOf(moves, first);
    if (!b) moves = [];
    g = {mode, level, first, moves: moves.slice(), board: b || Array(9).fill(0), over: false, winner: 0, line: null};
    const line = winLine(g.board);
    if (line || full(g.board)) { g.over = true; g.line = line; g.winner = line ? playerOf(first, moves.length - 1) : 0; }
    save(); render();
  }
  function newGame(opts = {}) {
    const mode = opts.mode === 'two' ? 'two' : opts.mode === 'ai' ? 'ai' : prefs.mode;
    const level = LEVEL_NAME[opts.level] ? opts.level : prefs.level;
    const first = opts.first === X || opts.first === O ? opts.first : (prefs.next[mode] === O ? O : X);
    prefs = {...prefs, mode, level, next: {...prefs.next, [mode]: other(first)}};
    api.save('prefs', prefs);
    start(mode, level, first);
    maybeAi();
  }
  async function askNew() {
    if (busy || g.over) return;
    busy = true;
    try {
      if (g.moves.length && !(await api.ask({title: 'Start a new game?', text: 'This game will be lost.', ok: 'New game'}))) return;
      if (destroyed) return;
      const v = await api.choose({title: 'New game', text: 'Who do you want to play against?', options: [
        {label: 'The phone: Easy', value: 'ai:easy', hint: 'Relaxed. Takes a win when it sees one.'},
        {label: 'The phone: Medium', value: 'ai:medium', hint: 'Takes a win and blocks yours.'},
        {label: 'The phone: Hard', value: 'ai:hard', hint: 'Never loses. Can you hold a draw?'},
        {label: 'Two players', value: 'two', hint: 'Pass the phone: X against O.'},
      ]});
      if (!v || destroyed) return;
      const [mode, level] = v.split(':');
      busy = false;
      newGame({mode, level: level || prefs.level});
    } finally { busy = false; }
  }

  /* ---------- input ---------- */
  boardEl.addEventListener('click', (e) => {
    const c = e.target.closest('.xo-cell');
    if (c) humanPlay(+c.dataset.i);
  });
  boardEl.addEventListener('contextmenu', (e) => e.preventDefault());
  btnNew.addEventListener('click', askNew);
  btnUndo.addEventListener('click', undo);
  const onKey = (e) => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key >= '1' && e.key <= '9') { humanPlay(+e.key - 1); e.preventDefault(); }
  };
  document.addEventListener('keydown', onKey);

  /* ---------- resume or start ---------- */
  const saved = api.load('game', null);
  const b0 = saved && Array.isArray(saved.moves) && (saved.first === X || saved.first === O) && boardOf(saved.moves, saved.first);
  if (b0 && !winLine(b0) && !full(b0) && (saved.mode === 'ai' || saved.mode === 'two')) {
    start(saved.mode, LEVEL_NAME[saved.level] ? saved.level : 'medium', saved.first, saved.moves);
    maybeAi();
  } else newGame();

  window.__game = {
    state: () => ({mode: g.mode, level: g.level, first: g.first, moves: g.moves.slice(), board: g.board.slice(),
      turn: turn(), over: g.over, winner: g.winner, line: g.line ? g.line.slice() : null, thinking,
      score: {ai: score.ai.slice(), two: score.two.slice()}}),
    play: (i) => humanPlay(i, true),
    // The phone's choice for the side to move in the current position (does not play it).
    aiMove: (level = 'hard') => (g.over ? -1 : pickMove(g.board, turn(), level)),
    // Pure engine access: board = 9 numbers (0 empty, 1 X, 2 O), p = side to move.
    pick: (board, p, level) => pickMove(board, p, level),
    best: (board, p) => bestMoves(board.slice(), p),
    newGame: (opts = {}) => newGame(opts),
    // Sets a position from a move list (no phone move). opts: {mode, level, first}
    _setMoves: (moves, opts = {}) => { start(opts.mode || g.mode, opts.level || g.level, opts.first || X, moves); return g.moves.length === moves.length; },
    undo,
  };

  return {
    destroy() {
      destroyed = true;
      cancelAi(); clearTimeout(endTimer); endTimer = 0;
      document.removeEventListener('keydown', onKey);
      delete window.__game;
    },
  };
}
