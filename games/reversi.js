// Reversi: place a disc so it surrounds a line of the other colour; the surrounded discs turn over.
// 8 x 8, the traditional start. Against the phone (Easy, Medium, Hard) or two players passing the phone.
// Game contract: see README.md. No imports, no libraries.
const N = 8, SQ = 64;
const DARK = 1, LIGHT = 2;
const LEVEL_NAME = {easy: 'Easy', medium: 'Medium', hard: 'Hard'};
const AI_DELAY = 420;         // ms before the phone moves, so the human's flips show first
const HARD_MS = 400;          // search budget of Hard
const END_DELAY = 1300;       // ms the final board shows before the result dialog
const SCORE_TTL = 6 * 3600e3; // the session score resets after 6 hours without a game
const COLS = 'abcdefgh';

/* ======================= engine: Int8Array(64), 0 empty, 1 dark, 2 light ======================= */
// RAYS[sq] = the squares in each of the 8 directions, nearest first.
const RAYS = [];
for (let sq = 0; sq < SQ; sq++) {
  const r0 = sq >> 3, c0 = sq & 7, rays = [];
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
    const ray = [];
    for (let r = r0 + dr, c = c0 + dc; r >= 0 && r < N && c >= 0 && c < N; r += dr, c += dc) ray.push(r * N + c);
    if (ray.length >= 2) rays.push(Int8Array.from(ray));
  }
  RAYS.push(rays);
}
// Square weights: corners good, the squares next to an empty corner bad.
const W = Int16Array.from([
  100, -20, 10, 5, 5, 10, -20, 100,
  -20, -50, -2, -2, -2, -2, -50, -20,
  10, -2, 1, 1, 1, 1, -2, 10,
  5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5,
  10, -2, 1, 1, 1, 1, -2, 10,
  -20, -50, -2, -2, -2, -2, -50, -20,
  100, -20, 10, 5, 5, 10, -20, 100]);
const CORNERS = [[0, [1, 8, 9]], [7, [6, 15, 14]], [56, [57, 48, 49]], [63, [62, 55, 54]]];
const ORDER = [...Array(SQ).keys()].sort((a, b) => W[b] - W[a]); // good squares first: better pruning

function startBoard() {
  const b = new Int8Array(SQ);
  b[27] = LIGHT; b[36] = LIGHT; b[28] = DARK; b[35] = DARK; // d4, e5 light; e4, d5 dark
  return b;
}
function isLegal(b, sq, p) {
  if (b[sq]) return false;
  const o = 3 - p;
  for (const ray of RAYS[sq]) {
    if (b[ray[0]] !== o) continue;
    for (let i = 1; i < ray.length; i++) { const v = b[ray[i]]; if (v === p) return true; if (v !== o) break; }
  }
  return false;
}
function legalMoves(b, p) { const out = []; for (const sq of ORDER) if (isLegal(b, sq, p)) out.push(sq); return out; }
function countMoves(b, p) { let n = 0; for (let sq = 0; sq < SQ; sq++) if (isLegal(b, sq, p)) n++; return n; }
const hasMove = (b, p) => { for (let sq = 0; sq < SQ; sq++) if (isLegal(b, sq, p)) return true; return false; };
// The squares a move turns over (empty when the move is not legal).
function flipsOf(b, sq, p) {
  const out = [];
  if (b[sq]) return out;
  const o = 3 - p;
  for (const ray of RAYS[sq]) {
    let i = 0;
    while (i < ray.length && b[ray[i]] === o) i++;
    if (i > 0 && i < ray.length && b[ray[i]] === p) for (let k = 0; k < i; k++) out.push(ray[k]);
  }
  return out;
}
function counts(b) { let d = 0, l = 0; for (let i = 0; i < SQ; i++) { if (b[i] === DARK) d++; else if (b[i] === LIGHT) l++; } return [d, l]; }

// Search make/unmake with one shared stack of turned squares.
const FS = new Int8Array(SQ * 64);
let fsp = 0;
function make(b, sq, p) {
  const o = 3 - p;
  let n = 0;
  for (const ray of RAYS[sq]) {
    let i = 0;
    const L = ray.length;
    while (i < L && b[ray[i]] === o) i++;
    if (i > 0 && i < L && b[ray[i]] === p) { for (let k = 0; k < i; k++) { b[ray[k]] = p; FS[fsp++] = ray[k]; } n += i; }
  }
  b[sq] = p;
  return n;
}
function unmake(b, sq, p, n) { const o = 3 - p; for (let k = 0; k < n; k++) b[FS[--fsp]] = o; b[sq] = 0; }

const WIN = 100000;
let nodes = 0, stop = false, deadline = 0;
function timeUp() { if ((++nodes & 1023) === 0 && performance.now() > deadline) stop = true; return stop; }
function finalScore(b, p) { const [d, l] = counts(b); const diff = p === DARK ? d - l : l - d; return diff > 0 ? WIN + diff : diff < 0 ? -WIN + diff : 0; }

// Position + mobility, from p's side. weightsOnly: Medium's simpler view.
function evaluate(b, p, weightsOnly) {
  const o = 3 - p;
  let s = 0;
  for (let i = 0; i < SQ; i++) { const v = b[i]; if (v === p) s += W[i]; else if (v === o) s -= W[i]; }
  for (const [c, near] of CORNERS) {
    if (!b[c]) continue;
    for (const x of near) { const v = b[x]; if (v === p) s -= W[x]; else if (v === o) s += W[x]; } // corner taken: its neighbours are no longer bad
  }
  if (weightsOnly) return s;
  const mm = countMoves(b, p), om = countMoves(b, o);
  return s + 9 * (mm - om) + (om === 0 && mm > 0 ? 25 : 0);
}

function negamax(b, p, depth, alpha, beta, passed, exact, weightsOnly) {
  if (timeUp()) return 0;
  if (depth === 0 && !exact) return evaluate(b, p, weightsOnly);
  const o = 3 - p;
  let any = false, best = -Infinity;
  for (const sq of ORDER) {
    if (!isLegal(b, sq, p)) continue;
    any = true;
    const n = make(b, sq, p);
    const v = -negamax(b, o, depth - 1, -beta, -alpha, false, exact, weightsOnly);
    unmake(b, sq, p, n);
    if (stop) return 0;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  if (any) return best;
  if (passed) return finalScore(b, p);
  return -negamax(b, o, depth, -beta, -alpha, true, exact, weightsOnly);
}
// Scores of every root move at one depth; null when time ran out.
function rootScores(b, p, cands, depth, exact, weightsOnly) {
  const out = [];
  let alpha = -Infinity;
  for (const sq of cands) {
    const n = make(b, sq, p);
    // Hard needs only the best move: a narrow window. Medium wants every score for its random pick.
    const v = -negamax(b, 3 - p, depth - 1, -Infinity, weightsOnly ? Infinity : -alpha, false, exact, weightsOnly);
    unmake(b, sq, p, n);
    if (stop) return null;
    out.push(v);
    if (v > alpha) alpha = v;
  }
  return out;
}

function easyMove(b, p) {
  const ms = legalMoves(b, p);
  if (Math.random() < 0.3) return ms[Math.floor(Math.random() * ms.length)];
  let best = ms[0], bs = -Infinity;
  for (const sq of ms) { const s = flipsOf(b, sq, p).length + Math.random() * 3; if (s > bs) { bs = s; best = sq; } }
  return best;
}

// Best square for `p` on `board` (array of 64). Returns {sq, depth, score, nodes, ms, exact}; sq -1 when p has no move.
function pickMove(board, p, level, budget = HARD_MS) {
  const t0 = performance.now();
  const b = Int8Array.from(board);
  const info = (sq, depth = 0, score = 0, exact = false) => ({sq, depth, score, nodes, ms: Math.round(performance.now() - t0), exact});
  nodes = 0; stop = false; fsp = 0;
  const cands = legalMoves(b, p);
  if (!cands.length) return info(-1);
  if (cands.length === 1) return info(cands[0]);
  if (level === 'easy') return info(easyMove(b, p));
  if (level === 'medium') {
    deadline = Infinity;
    const scores = rootScores(b, p, cands, 2, false, true);
    const top = Math.max(...scores);
    const ok = cands.filter((_, i) => scores[i] >= top - 4);
    return info(ok[Math.floor(Math.random() * ok.length)], 2, top);
  }
  let empties = 0;
  for (let i = 0; i < SQ; i++) if (!b[i]) empties++;
  if (empties <= 10) { // play the ending perfectly when the search finishes in time
    deadline = t0 + budget;
    const scores = rootScores(b, p, cands, 64, true, false);
    if (scores) { const top = Math.max(...scores); return info(cands[scores.indexOf(top)], empties, top, true); }
    stop = false;
  }
  deadline = Math.max(performance.now() + budget * 0.4, t0 + budget);
  let best = cands[0], bestScore = 0, reached = 0;
  for (let d = 1; d <= empties; d++) {
    const scores = rootScores(b, p, cands, d, false, false);
    if (!scores) break;
    const order = cands.map((sq, i) => [sq, scores[i]]).sort((x, y) => y[1] - x[1]);
    best = order[0][0]; bestScore = order[0][1]; reached = d;
    cands.splice(0, cands.length, ...order.map((x) => x[0])); // best first at the next depth
    if (Math.abs(bestScore) >= WIN) break; // the end is in sight
  }
  return info(best, reached, bestScore);
}

/* ======================= rules on the plain board ======================= */
// Rebuilds a game from its start and moves. Passes happen on their own. null when the list is invalid.
function replay(start, startTurn, moves) {
  const b = Int8Array.from(start);
  let turn = startTurn;
  const who = [];
  for (const sq of moves) {
    if (!hasMove(b, turn)) { if (!hasMove(b, 3 - turn)) return null; turn = 3 - turn; }
    if (!Number.isInteger(sq) || sq < 0 || sq >= SQ || !isLegal(b, sq, turn)) return null;
    for (const f of flipsOf(b, sq, turn)) b[f] = turn;
    b[sq] = turn; who.push(turn); turn = 3 - turn;
  }
  let over = false;
  if (!hasMove(b, turn)) { if (hasMove(b, 3 - turn)) turn = 3 - turn; else over = true; }
  const [d, l] = counts(b);
  return {board: b, turn, who, over, winner: over ? (d > l ? DARK : l > d ? LIGHT : 0) : 0};
}
const sqName = (sq) => `${COLS[sq & 7]}${(sq >> 3) + 1}`;

/* ======================= UI ======================= */
const CSS = `
.rv{--rv-board:color-mix(in oklab,var(--ml-sky-800) 30%,var(--ml-gray-400));--rv-line:color-mix(in oklab,var(--rv-board) 72%,var(--ml-gray-950));
  --rv-dark:var(--ml-gray-900);--rv-light:var(--ml-gray-50);--rv-mark:var(--ml-cat-8)}
@media (prefers-color-scheme: dark){:root:where(:not([data-theme="light"])) .rv{--rv-board:color-mix(in oklab,var(--ml-sky-800) 32%,var(--ml-gray-500));
  --rv-line:color-mix(in oklab,var(--rv-board) 62%,var(--ml-gray-950))}}
:root:is([data-theme="dark"],[data-theme="neon"]) .rv{--rv-board:color-mix(in oklab,var(--ml-sky-800) 32%,var(--ml-gray-500));
  --rv-line:color-mix(in oklab,var(--rv-board) 62%,var(--ml-gray-950))}
.rv [data-p="1"]{--dc:var(--rv-dark);--rim:color-mix(in oklab,var(--rv-dark) 62%,var(--ml-gray-400))}
.rv [data-p="2"]{--dc:var(--rv-light);--rim:color-mix(in oklab,var(--rv-light) 72%,var(--ml-gray-500))}
.rv-status{display:flex;align-items:center;gap:9px;min-height:36px;margin:0 2px 6px;font-weight:650;font-size:16px}
.rv-dot{flex:none;width:18px;height:18px;border-radius:50%;background:var(--dc);box-shadow:inset 0 0 0 1.5px var(--rim),0 0 0 1.5px var(--ml-gray-500)}
.rv-dot[data-p="0"]{background:linear-gradient(90deg,var(--rv-dark) 50%,var(--rv-light) 50%)}
.rv-status.thinking .rv-dot{animation:rvblink 1s ease-in-out infinite}
.rv-mode{margin-left:auto;font-size:13px;font-weight:600;color:var(--ink2)}
@keyframes rvblink{50%{opacity:.35;transform:scale(.8)}}
.rv-board{display:grid;grid-template-columns:repeat(8,1fr);gap:2px;padding:6px;margin:0 auto;max-width:520px;aspect-ratio:1;
  border-radius:16px;background:var(--rv-line);box-shadow:0 6px 18px var(--ml-shadow);touch-action:manipulation}
.rv-c{position:relative;border:0;margin:0;padding:0;background:var(--rv-board);border-radius:3px;min-width:0;touch-action:manipulation}
.rv-c:nth-child(1){border-top-left-radius:11px}.rv-c:nth-child(8){border-top-right-radius:11px}
.rv-c:nth-child(57){border-bottom-left-radius:11px}.rv-c:nth-child(64){border-bottom-right-radius:11px}
.rv-c:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.rv-c.can::after{content:"";position:absolute;left:50%;top:50%;width:22%;height:22%;margin:-11% 0 0 -11%;border-radius:50%;
  background:color-mix(in oklab,var(--tc) 60%,transparent);box-shadow:0 0 0 1px color-mix(in oklab,var(--rv-line) 50%,transparent)}
.rv[data-t="1"]{--tc:var(--rv-dark)}.rv[data-t="2"]{--tc:var(--rv-light)}
@media (hover:hover) and (pointer:fine){.rv-c.can:hover{background:color-mix(in oklab,var(--rv-board) 82%,var(--tc))}}
.rv-c:active.can{background:color-mix(in oklab,var(--rv-board) 78%,var(--tc))}
.rv-d{position:absolute;inset:9%;border-radius:50%;background:var(--dc);
  box-shadow:inset 0 0 0 2px var(--rim),inset 0 -3px 0 color-mix(in oklab,var(--dc) 80%,var(--ml-gray-950)),0 1px 2px color-mix(in oklab,var(--ml-gray-950) 45%,transparent)}
.rv-c.last .rv-d::after{content:"";position:absolute;left:50%;top:50%;width:24%;height:24%;margin:-12% 0 0 -12%;border-radius:50%;background:var(--rv-mark)}
.rv-d.put{animation:rvput .22s ease-out both}
@keyframes rvput{from{transform:scale(.4);opacity:.3}to{transform:scale(1);opacity:1}}
.rv-d.flip{animation:rvflip .34s ease-in-out both;animation-delay:calc(var(--k,0) * 45ms)}
@keyframes rvflip{0%{transform:scaleX(1);background:var(--odc);box-shadow:none}49%{transform:scaleX(.08);background:var(--odc);box-shadow:none}
  51%{transform:scaleX(.08);background:var(--dc)}100%{transform:scaleX(1);background:var(--dc)}}
.rv-players{display:flex;justify-content:center;align-items:center;gap:10px;margin:16px 0 0}
.rv-pl{display:inline-flex;align-items:center;gap:9px;min-width:134px;justify-content:center;padding:8px 14px;border-radius:999px;
  border:1px solid var(--line);background:var(--surface);font-weight:650;color:var(--ink2);transition:box-shadow .2s,color .2s,border-color .2s}
.rv-pl .rv-n{font-size:19px;color:var(--ink);font-variant-numeric:tabular-nums;min-width:2ch;text-align:right}
.rv-pl.on{color:var(--ink);border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.rv-vs{color:var(--ink2);font-size:13px}
.rv-foot{margin:12px 4px 0;color:var(--ink2);font-size:13px;text-align:center}
@media (prefers-reduced-motion:reduce){.rv-d.put,.rv-d.flip,.rv-status.thinking .rv-dot{animation:none}}
`;

export function mount(root, api) {
  api.css(CSS);
  let prefs = Object.assign({mode: 'ai', level: 'medium', human: DARK}, api.load('prefs', {}));
  let g = null; // {mode, level, human, start, startTurn, moves, who, board, turn, over, winner}
  let thinking = false, aiTimer = 0, endTimer = 0, lockUntil = 0, destroyed = false, busy = false;
  let lastInfo = null;

  root.innerHTML = `<div class="rv">
    <div class="gbar">
      <button type="button" class="btn" data-act="new">New</button>
      <button type="button" class="btn" data-act="undo">Undo</button>
      <span class="spacer"></span><span class="gstat rv-score"></span>
    </div>
    <div class="rv-status" aria-live="polite"><span class="rv-dot"></span><span class="rv-msg"></span><span class="rv-mode"></span></div>
    <div class="rv-board" role="group" aria-label="Board">${[...Array(SQ).keys()].map((sq) =>
      `<button type="button" class="rv-c" data-sq="${sq}" aria-label="${sqName(sq)}"></button>`).join('')}</div>
    <div class="rv-players"><span class="rv-pl" data-p="1"><span class="rv-dot" data-p="1"></span><b></b><span class="rv-n"></span></span>
      <span class="rv-vs">vs</span><span class="rv-pl" data-p="2"><span class="rv-dot" data-p="2"></span><b></b><span class="rv-n"></span></span></div>
    <p class="rv-foot"></p>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const wrap = $('.rv'), cells = [...root.querySelectorAll('.rv-c')];
  const statusEl = $('.rv-status'), btnNew = $('[data-act="new"]'), btnUndo = $('[data-act="undo"]');

  /* ---------- session score: ai = [you, phone], two = [dark, light] ---------- */
  let score = api.load('session', null);
  if (!score || !Array.isArray(score.ai) || !Array.isArray(score.two) || Date.now() - score.t > SCORE_TTL) score = {t: Date.now(), ai: [0, 0], two: [0, 0]};
  const name = (p) => (g.mode === 'ai' ? (p === g.human ? 'You' : 'Phone') : (p === DARK ? 'Dark' : 'Light'));
  const scoreText = () => {
    const s = score[g.mode];
    return g.mode === 'ai' ? `You ${s[0]} – ${s[1]} Phone` : `Dark ${s[0]} – ${s[1]} Light`;
  };

  /* ---------- state helpers ---------- */
  const isHuman = (p) => g.mode === 'two' || p === g.human;
  const humanCanPlay = () => g && !g.over && !thinking && isHuman(g.turn);
  const customStart = () => g.start.some((v, i) => v !== (i === 27 || i === 36 ? LIGHT : i === 28 || i === 35 ? DARK : 0)) || g.startTurn !== DARK;
  function save() {
    if (g.over) return;
    api.save('game', {v: 1, mode: g.mode, level: g.level, human: g.human, moves: g.moves,
      ...(customStart() ? {start: g.start.join(''), startTurn: g.startTurn} : {})});
  }
  function rebuild() {
    const rep = replay(g.start, g.startTurn, g.moves);
    Object.assign(g, {board: rep.board, turn: rep.turn, who: rep.who, over: rep.over, winner: rep.winner});
  }

  /* ---------- rendering ---------- */
  let shown = null; // the board last drawn, to find what turned over
  function renderBoard(animate) {
    const last = g.moves.length ? g.moves[g.moves.length - 1] : -1;
    const legal = humanCanPlay() ? new Set(legalMoves(g.board, g.turn)) : new Set();
    wrap.dataset.t = g.turn;
    for (let sq = 0; sq < SQ; sq++) {
      const cell = cells[sq], p = g.board[sq], was = shown ? shown[sq] : p;
      let d = cell.firstElementChild;
      if (!p) { d?.remove(); d = null; }
      else if (!d || +d.dataset.p !== p) {
        if (!d) { d = document.createElement('span'); d.className = 'rv-d'; cell.append(d); }
        d.dataset.p = p;
        d.classList.remove('put', 'flip');
        if (animate) {
          void d.offsetWidth; // restart the animation
          if (!was) d.classList.add('put');
          else {
            d.style.setProperty('--odc', `var(--rv-${was === DARK ? 'dark' : 'light'})`);
            const dist = last >= 0 ? Math.max(Math.abs((sq >> 3) - (last >> 3)), Math.abs((sq & 7) - (last & 7))) : 1;
            d.style.setProperty('--k', dist - 1);
            d.classList.add('flip');
          }
        }
      }
      cell.classList.toggle('last', sq === last);
      cell.classList.toggle('can', legal.has(sq));
      const who = p ? (p === DARK ? 'dark' : 'light') : (legal.has(sq) ? 'empty, you can play here' : 'empty');
      cell.setAttribute('aria-label', `${sqName(sq)}: ${who}`);
    }
    shown = Int8Array.from(g.board);
  }
  function renderStatus() {
    const dot = statusEl.querySelector('.rv-dot'), msg = statusEl.querySelector('.rv-msg');
    let p = g.turn, text;
    if (g.over) {
      p = g.winner;
      text = !g.winner ? "It's a draw" : g.mode === 'ai' ? (g.winner === g.human ? 'You win!' : 'The phone wins') : `${name(g.winner)} wins!`;
    } else if (g.mode === 'ai') text = p === g.human ? 'Your turn' : 'Phone is thinking…';
    else text = `${name(p)}’s turn`;
    dot.dataset.p = p; msg.textContent = text;
    statusEl.classList.toggle('thinking', thinking);
    $('.rv-mode').textContent = g.mode === 'ai' ? LEVEL_NAME[g.level] : 'Two players';
    $('.rv-score').textContent = scoreText();
    btnUndo.disabled = g.over || (g.mode === 'ai' ? !g.who.includes(g.human) : !g.moves.length);
    btnNew.disabled = g.over;
    const [d, l] = counts(g.board);
    for (const el of root.querySelectorAll('.rv-pl')) {
      const q = +el.dataset.p;
      el.querySelector('b').textContent = name(q);
      el.querySelector('.rv-n').textContent = q === DARK ? d : l;
      el.classList.toggle('on', g.over ? g.winner === q : g.turn === q);
    }
    $('.rv-foot').textContent = g.over ? '' : g.mode === 'ai'
      ? `You play ${g.human === DARK ? 'dark and start' : 'light; the phone starts'}. Dots show where you can play.`
      : 'Dark starts. Dots show where the player to move can play.';
  }
  const render = (animate = false) => { renderBoard(animate); renderStatus(); };

  /* ---------- moves ---------- */
  function place(sq) {
    const p = g.turn;
    g.moves.push(sq);
    rebuild();
    if (g.over) {
      if (g.winner) score[g.mode][g.mode === 'ai' ? (g.winner === g.human ? 0 : 1) : g.winner - 1]++;
      score.t = Date.now(); api.save('session', score);
      api.save('game', null);
      render(true);
      endTimer = setTimeout(end, END_DELAY);
      return;
    }
    if (g.turn === p) {
      const o = 3 - p;
      api.toast(g.mode === 'ai'
        ? (o === g.human ? 'You have no move. The phone plays again.' : 'The phone has no move. Your turn again.')
        : `${name(o)} has no move. ${name(p)} plays again.`);
    }
    save(); render(true);
    maybeAi();
  }
  function end() {
    endTimer = 0;
    if (destroyed) return;
    const again = () => { if (!destroyed) newGame(); };
    const [d, l] = counts(g.board);
    if (g.mode === 'ai') {
      const you = g.human === DARK ? d : l, phone = g.human === DARK ? l : d;
      api.finish({won: g.winner === g.human, title: g.winner === g.human ? 'You win!' : g.winner ? 'The phone wins' : "It's a draw",
        text: `${you} to ${phone} · Level: ${LEVEL_NAME[g.level]}`, again});
    } else {
      api.finish({won: true, count: false, title: g.winner ? `${name(g.winner)} wins!` : "It's a draw", text: `${d} to ${l}. Games so far: ${scoreText()}`, again});
    }
  }
  function humanPlay(sq, force = false) {
    if (!humanCanPlay() || busy || !Number.isInteger(sq) || sq < 0 || sq >= SQ || !isLegal(g.board, sq, g.turn)) return false;
    if (!force && performance.now() < lockUntil) return false;
    lockUntil = performance.now() + 260; // a double tap must not play for the other player too
    place(sq);
    return true;
  }
  function maybeAi() {
    if (g.mode !== 'ai' || g.over || g.turn === g.human || thinking) return;
    thinking = true; renderStatus(); renderBoard(false);
    aiTimer = setTimeout(() => {
      aiTimer = 0;
      if (destroyed) return;
      lastInfo = pickMove(g.board, g.turn, g.level);
      thinking = false;
      if (lastInfo.sq >= 0) place(lastInfo.sq);
    }, AI_DELAY);
  }
  function cancelAi() { clearTimeout(aiTimer); aiTimer = 0; thinking = false; }
  function undo() {
    if (!g || g.over || busy) return;
    if (g.mode === 'ai') {
      if (!g.who.includes(g.human)) return;
      cancelAi();
      while (g.moves.length) { g.moves.pop(); if (g.who.pop() === g.human) break; }
    } else {
      if (!g.moves.length) return;
      g.moves.pop();
    }
    rebuild(); save(); shown = null; render(false);
    maybeAi();
  }
  function start(mode, level, human, moves = [], startB = null, startTurn = DARK) {
    cancelAi(); clearTimeout(endTimer); endTimer = 0;
    const st = startB ? Int8Array.from(startB) : startBoard();
    let rep = replay(st, startTurn, moves);
    g = {mode, level, human: mode === 'ai' ? human : 0, start: [...st], startTurn, moves: moves.slice()};
    if (!rep) { g.moves = []; rep = replay(st, startTurn, []); }
    Object.assign(g, {board: rep.board, turn: rep.turn, who: rep.who, over: rep.over, winner: rep.winner});
    shown = null;
    save(); render(false);
  }
  function newGame(opts = {}) {
    const mode = opts.mode === 'two' ? 'two' : opts.mode === 'ai' ? 'ai' : prefs.mode;
    const level = LEVEL_NAME[opts.level] ? opts.level : prefs.level;
    const human = opts.human === DARK || opts.human === LIGHT ? opts.human : (prefs.human === LIGHT ? LIGHT : DARK);
    // In the next game against the phone the colours swap, so the start alternates.
    prefs = {...prefs, mode, level, human: mode === 'ai' ? 3 - human : prefs.human};
    api.save('prefs', prefs);
    start(mode, level, human);
    maybeAi();
  }
  async function askNew() {
    if (busy || g.over) return;
    busy = true;
    try {
      if (g.moves.length && !(await api.ask({title: 'Start a new game?', text: 'This game will be lost.', ok: 'New game'}))) return;
      if (destroyed) return;
      const v = await api.choose({title: 'New game', text: 'Who do you want to play against?', options: [
        {label: 'The phone: Easy', value: 'ai:easy', hint: 'Relaxed. Likes to turn many discs.'},
        {label: 'The phone: Medium', value: 'ai:medium', hint: 'Knows good squares, looks a move ahead.'},
        {label: 'The phone: Hard', value: 'ai:hard', hint: 'Thinks deeply. Very tough to beat.'},
        {label: 'Two players', value: 'two', hint: 'Pass the phone: dark against light.'},
      ]});
      if (!v || destroyed) return;
      const [mode, level] = v.split(':');
      busy = false;
      newGame({mode, level: level || prefs.level});
    } finally { busy = false; }
  }

  /* ---------- input ---------- */
  $('.rv-board').addEventListener('click', (e) => {
    const c = e.target.closest('.rv-c');
    if (c) humanPlay(+c.dataset.sq);
  });
  btnNew.addEventListener('click', askNew);
  btnUndo.addEventListener('click', undo);

  /* ---------- resume or start ---------- */
  const saved = api.load('game', null);
  let resumed = false;
  if (saved && Array.isArray(saved.moves) && (saved.mode === 'ai' || saved.mode === 'two')) {
    const sb = typeof saved.start === 'string' && /^[012]{64}$/.test(saved.start) ? [...saved.start].map(Number) : null;
    const turn0 = saved.startTurn === LIGHT ? LIGHT : DARK;
    const rep = replay(sb || startBoard(), turn0, saved.moves);
    if (rep && !rep.over) {
      start(saved.mode, LEVEL_NAME[saved.level] ? saved.level : 'medium', saved.human === LIGHT ? LIGHT : DARK, saved.moves, sb, turn0);
      maybeAi();
      resumed = true;
    }
  }
  if (!resumed) newGame();

  window.__game = {
    state: () => ({mode: g.mode, level: g.level, human: g.human, moves: g.moves.slice(), who: g.who.slice(), board: [...g.board],
      turn: g.turn, over: g.over, winner: g.winner, counts: counts(g.board), legal: g.over ? [] : legalMoves(g.board, g.turn).sort((a, b) => a - b),
      thinking, score: {ai: score.ai.slice(), two: score.two.slice()}, last: g.moves.length ? g.moves[g.moves.length - 1] : -1}),
    play: (sq) => humanPlay(sq, true),
    aiMove: (level = 'hard', budget = HARD_MS) => { if (g.over) return -1; lastInfo = pickMove([...g.board], g.turn, level, budget); return lastInfo.sq; },
    info: () => lastInfo,
    newGame: (opts = {}) => newGame(opts),
    // A hand-made position: board = 64 numbers (0 empty, 1 dark, 2 light), turn = side to move. No phone move.
    _setPosition: (board, turn = DARK, opts = {}) => { start(opts.mode || g.mode, opts.level || g.level, opts.human || DARK, [], board, turn); return {turn: g.turn, over: g.over}; },
    undo,
    // Plays a whole game engine against engine, off screen. Returns {winner, counts, moves}.
    selfPlay: (darkLevel, lightLevel, budget = 60) => {
      const b = startBoard();
      let turn = DARK, n = 0;
      for (;;) {
        if (!hasMove(b, turn)) { if (!hasMove(b, 3 - turn)) break; turn = 3 - turn; }
        const sq = pickMove([...b], turn, turn === DARK ? darkLevel : lightLevel, budget).sq;
        if (!isLegal(b, sq, turn)) return {error: `illegal ${sq}`};
        for (const f of flipsOf(b, sq, turn)) b[f] = turn;
        b[sq] = turn; turn = 3 - turn; n++;
      }
      const [d, l] = counts(b);
      return {winner: d > l ? DARK : l > d ? LIGHT : 0, counts: [d, l], moves: n};
    },
  };

  return {
    destroy() {
      destroyed = true;
      cancelAi(); clearTimeout(endTimer); endTimer = 0;
      delete window.__game;
    },
  };
}
