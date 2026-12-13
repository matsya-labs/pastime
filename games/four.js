// Four in a Row: drop discs into a 7 x 6 grid, line up four across, down or diagonally.
// Against the phone (Easy, Medium, Hard) or two players passing the phone.
// The phone's search is a bitboard negamax with alpha-beta, a transposition table and iterative deepening.
const COLS = 7, ROWS = 6;
const RED = 1, YEL = 2;
const CENTRE = [3, 2, 4, 1, 5, 0, 6];
const LEVEL_NAME = {easy: 'Easy', medium: 'Medium', hard: 'Hard'};
const AI_DELAY = 280;      // ms before the phone moves, so the human's disc lands first
const HARD_MS = 400;       // search budget of Hard
const END_DELAY = 1000;    // ms the winning four shows before the result dialog
const SCORE_TTL = 6 * 3600e3; // the session score resets after 6 hours without a game

/* ======================= engine: bitboards in two 32-bit words =======================
   Bit b = c*7 + r (r = 0 is the bottom, r = 6 an always-empty sentinel row).
   Columns 0..3 live in the low word (bits 0..27), columns 4..6 in the high word (bits 0..20).
   Shifting the pair by k behaves like shifting one 49-bit number. */
const M28 = 0x0FFFFFFF, M21 = 0x1FFFFF;
let RL = 0, RH = 0; // result of shl/shr
let TL = 0, TH = 0; // result of threats
function shl(lo, hi, k) { RL = (lo << k) & M28; RH = ((hi << k) | (lo >>> (28 - k))) & M21; }
function shr(lo, hi, k) { RL = ((lo >>> k) | (hi << (28 - k))) & M28; RH = hi >>> k; }
function pc(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0F0F0F0F, 0x01010101) >>> 24;
}

const CL = new Int32Array(49), CH = new Int32Array(49);
const COLM_L = new Int32Array(7), COLM_H = new Int32Array(7);
let BOARD_L = 0, BOARD_H = 0, BOT_L = 0, BOT_H = 0, ODD_L = 0, ODD_H = 0, EVEN_L = 0, EVEN_H = 0;
// Cell weights = number of possible fours through the cell, stored as 4 bit planes.
const WEIGHT = [[3, 4, 5, 7, 5, 4, 3], [4, 6, 8, 10, 8, 6, 4], [5, 8, 11, 13, 11, 8, 5]];
const WPL = new Int32Array(4), WPH = new Int32Array(4);
for (let c = 0; c < 7; c++) for (let r = 0; r < 7; r++) {
  const b = c * 7 + r;
  if (c < 4) CL[b] = 1 << b; else CH[b] = 1 << (b - 28);
  if (r === 6) continue;
  BOARD_L |= CL[b]; BOARD_H |= CH[b];
  COLM_L[c] |= CL[b]; COLM_H[c] |= CH[b];
  if (r === 0) { BOT_L |= CL[b]; BOT_H |= CH[b]; }
  if (r % 2 === 0) { ODD_L |= CL[b]; ODD_H |= CH[b]; } else { EVEN_L |= CL[b]; EVEN_H |= CH[b]; } // rows 1,3,5 / 2,4,6 counted from 1
  const w = WEIGHT[Math.min(r, 5 - r)][c];
  for (let j = 0; j < 4; j++) if (w & (1 << j)) { WPL[j] |= CL[b]; WPH[j] |= CH[b]; }
}

// Cells (anywhere) that would complete four for the discs lo/hi. Result in TL/TH, not masked.
function threats(lo, hi) {
  shl(lo, hi, 1); let al = RL, ah = RH;
  shl(lo, hi, 2); al &= RL; ah &= RH;
  shl(lo, hi, 3); let rl = al & RL, rh = ah & RH;
  for (let i = 0; i < 3; i++) {
    const d = i === 0 ? 7 : i === 1 ? 6 : 8;
    shl(lo, hi, d); const l1 = RL, h1 = RH;
    shl(lo, hi, 2 * d); const l2 = RL, h2 = RH;
    shl(lo, hi, 3 * d); const l3 = RL, h3 = RH;
    shr(lo, hi, d); const r1 = RL, s1 = RH;
    shr(lo, hi, 2 * d); const r2 = RL, s2 = RH;
    shr(lo, hi, 3 * d); const r3 = RL, s3 = RH;
    let pl = l1 & l2, ph = h1 & h2;
    rl |= (pl & l3) | (pl & r1); rh |= (ph & h3) | (ph & s1);
    pl = r1 & r2; ph = s1 & s2;
    rl |= (pl & l1) | (pl & r3); rh |= (ph & h1) | (ph & s3);
  }
  TL = rl; TH = rh;
}
function posScore(lo, hi) {
  let s = 0;
  for (let j = 0; j < 4; j++) s += (pc(lo & WPL[j]) + pc(hi & WPH[j])) << j;
  return s;
}

// Search state
const PL = [0, 0], PH = [0, 0]; // discs of side 0 (red) and side 1 (yellow)
let ml = 0, mh = 0, side = 0, count = 0, rootCount = 0;
const height = new Int8Array(7);
let h1 = 0, h2 = 0;
const Z1 = new Int32Array(98), Z2 = new Int32Array(98);
{
  let s = 0x9E3779B9;
  const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) | 0; };
  for (let i = 0; i < 98; i++) { Z1[i] = rnd(); Z2[i] = rnd(); }
}
const TT_SIZE = 1 << 19, TT_MASK = TT_SIZE - 1;
let ttKey, ttVal, ttDepth, ttFlag, ttMove, ttGen, gen = 0;
const EXACT = 0, LOWER = 1, UPPER = 2;
const WIN = 100000, INF = 1 << 30;
let nodes = 0, deadline = 0, stop = false;
const ORDER = new Int8Array(44 * 7), OSCORE = new Int32Array(44 * 7);

function play(c) {
  const b = c * 7 + height[c];
  ml |= CL[b]; mh |= CH[b]; PL[side] |= CL[b]; PH[side] |= CH[b];
  h1 ^= Z1[b * 2 + side]; h2 ^= Z2[b * 2 + side];
  height[c]++; count++; side ^= 1;
}
function unplay(c) {
  side ^= 1; count--;
  const b = c * 7 + (--height[c]);
  ml &= ~CL[b]; mh &= ~CH[b]; PL[side] &= ~CL[b]; PH[side] &= ~CH[b];
  h1 ^= Z1[b * 2 + side]; h2 ^= Z2[b * 2 + side];
}
function setup(board, player) {
  PL[0] = PL[1] = PH[0] = PH[1] = 0; ml = mh = 0; h1 = h2 = 0; count = 0;
  for (let c = 0; c < 7; c++) {
    height[c] = 0;
    for (const p of board[c]) { side = p - 1; play(c); }
  }
  side = player - 1;
  if (!ttKey) {
    ttKey = new Int32Array(TT_SIZE); ttVal = new Int32Array(TT_SIZE); ttDepth = new Int8Array(TT_SIZE);
    ttFlag = new Int8Array(TT_SIZE); ttMove = new Int8Array(TT_SIZE); ttGen = new Uint8Array(TT_SIZE);
  }
  gen = (gen + 1) & 255;
  if (gen === 0) { ttGen.fill(0); gen = 1; }
}

// Static score for the side to move; mw*/ow* are the empty cells completing four for me / the opponent.
function evaluate(me, mwl, mwh, owl, owh) {
  const op = me ^ 1;
  const meFirst = (count & 1) === 0; // the side that moved first wants threats on odd rows
  const gml = meFirst ? ODD_L : EVEN_L, gmh = meFirst ? ODD_H : EVEN_H;
  const gol = meFirst ? EVEN_L : ODD_L, goh = meFirst ? EVEN_H : ODD_H;
  return 14 * (pc(mwl) + pc(mwh) - pc(owl) - pc(owh)) +
    22 * (pc(mwl & gml) + pc(mwh & gmh) - pc(owl & gol) - pc(owh & goh)) +
    posScore(PL[me], PH[me]) - posScore(PL[op], PH[op]);
}

// Legal and sensible moves of the side to move, as masks in RL/RH. Returns a terminal score, or null.
// Mate scores are absolute (WIN minus the number of discs when the game ends), so the TT stays valid.
let MOVL = 0, MOVH = 0, MWL = 0, MWH = 0, OWL = 0, OWH = 0;
function gen0() {
  if (count === 42) return 0;
  const me = side, op = side ^ 1;
  const el = BOARD_L & ~ml, eh = BOARD_H & ~mh;
  const pl = (ml + BOT_L) & BOARD_L, ph = (mh + BOT_H) & BOARD_H;
  threats(PL[me], PH[me]); MWL = TL & el; MWH = TH & eh;
  if ((MWL & pl) | (MWH & ph)) { MOVL = MWL & pl; MOVH = MWH & ph; return WIN - count - 1; }
  threats(PL[op], PH[op]); OWL = TL & el; OWH = TH & eh;
  const fl = OWL & pl, fh = OWH & ph;
  shr(OWL, OWH, 1); const ul = RL, uh = RH; // cells right below an opponent's winning cell
  if (fl | fh) {
    MOVL = fl; MOVH = fh;
    if (pc(fl) + pc(fh) > 1 || (fl & ul) | (fh & uh)) return -(WIN - count - 2);
    return null;
  }
  MOVL = pl & ~ul; MOVH = ph & ~uh;
  if (!(MOVL | MOVH)) { MOVL = pl; MOVH = ph; return -(WIN - count - 2); }
  return null;
}

function negamax(depth, alpha, beta) {
  if ((++nodes & 1023) === 0 && performance.now() > deadline) stop = true;
  if (stop) return 0;
  const term = gen0();
  if (term !== null) return term;
  const me = side;
  if (depth <= 0) return evaluate(me, MWL, MWH, OWL, OWH);
  const movL = MOVL, movH = MOVH;
  const max = WIN - count - 3;
  if (beta > max) { beta = max; if (alpha >= beta) return beta; }
  const min = -(WIN - count - 4);
  if (alpha < min) { alpha = min; if (alpha >= beta) return alpha; }
  const idx = h1 & TT_MASK;
  let ttm = -1;
  if (ttGen[idx] === gen && ttKey[idx] === h2) {
    ttm = ttMove[idx];
    if (ttDepth[idx] >= depth) {
      const v = ttVal[idx], f = ttFlag[idx];
      if (f === EXACT) return v;
      if (f === LOWER) { if (v > alpha) alpha = v; } else if (v < beta) beta = v;
      if (alpha >= beta) return v;
    }
  }
  const a0 = alpha;
  // order: TT move, then moves creating the most threats, then centre first
  const base = (count - rootCount) * 7;
  let n = 0;
  const el = BOARD_L & ~ml, eh = BOARD_H & ~mh;
  for (let i = 0; i < 7; i++) {
    const c = CENTRE[i];
    if (!((movL & COLM_L[c]) | (movH & COLM_H[c]))) continue;
    let s;
    if (c === ttm) s = 1 << 20;
    else if (depth >= 2) {
      const b = c * 7 + height[c];
      threats(PL[me] | CL[b], PH[me] | CH[b]);
      s = (pc(TL & el & ~CL[b]) + pc(TH & eh & ~CH[b])) * 16 - i;
    } else s = -i;
    let j = n++;
    while (j > 0 && OSCORE[base + j - 1] < s) { OSCORE[base + j] = OSCORE[base + j - 1]; ORDER[base + j] = ORDER[base + j - 1]; j--; }
    OSCORE[base + j] = s; ORDER[base + j] = c;
  }
  let best = -INF, bestc = -1;
  for (let i = 0; i < n; i++) {
    const c = ORDER[base + i];
    play(c);
    const v = -negamax(depth - 1, -beta, -alpha);
    unplay(c);
    if (stop) return 0;
    if (v > best) {
      best = v; bestc = c;
      if (v > alpha) { alpha = v; if (alpha >= beta) break; }
    }
  }
  ttGen[idx] = gen; ttKey[idx] = h2; ttVal[idx] = best; ttDepth[idx] = depth; ttMove[idx] = bestc;
  ttFlag[idx] = best <= a0 ? UPPER : best >= beta ? LOWER : EXACT;
  return best;
}

function colsOf(lo, hi) {
  const out = [];
  for (const c of CENTRE) if ((lo & COLM_L[c]) | (hi & COLM_H[c])) out.push(c);
  return out;
}

// Best column for `player` (1 or 2) on `board` (7 column arrays, bottom first).
// level 'medium': fixed depth with a little randomness; 'hard': iterative deepening within the budget.
function searchMove(board, player, level, budget = HARD_MS) {
  const t0 = performance.now();
  setup(board, player);
  rootCount = count; nodes = 0; stop = false; deadline = t0 + budget;
  const info = (col, depth, score) => ({col, depth, score, nodes, ms: Math.round(performance.now() - t0)});
  const term = gen0();
  const cands = colsOf(MOVL, MOVH);
  if (cands.length === 1 || (term !== null && term > 0)) return info(cands[0], 0, term ?? 0);
  if (term !== null) return info(cands[0], 0, term); // lost anyway: play the centre-most
  if (count === 0 && level === 'hard') return info(3, 0, 0);
  if (level === 'medium') {
    const scores = cands.map((c) => { play(c); const v = -negamax(3, -INF, INF); unplay(c); return v; });
    const top = Math.max(...scores);
    const ok = cands.filter((c, i) => scores[i] >= top - 12);
    return info(ok[Math.floor(Math.random() * ok.length)], 4, top);
  }
  let best = cands[0], bestScore = 0, reached = 0;
  for (let d = 1; d <= 42 - count; d++) {
    let alpha = -INF, bc = -1, bs = -INF;
    for (const c of cands) {
      play(c);
      const v = -negamax(d - 1, -INF, -alpha);
      unplay(c);
      if (stop) break;
      if (v > bs) { bs = v; bc = c; }
      if (v > alpha) alpha = v;
    }
    if (bc !== -1) { best = bc; bestScore = bs; } // a partly searched depth still beat the previous best
    if (stop) break;
    reached = d;
    cands.splice(cands.indexOf(best), 1); cands.unshift(best);
    if (Math.abs(bestScore) > WIN - 100) break; // solved
  }
  return info(best, reached, bestScore);
}

/* ======================= rules on the plain board ======================= */
const emptyBoard = () => Array.from({length: COLS}, () => []);
const at = (b, c, r) => (c >= 0 && c < COLS && r >= 0 ? b[c][r] : undefined);
// Cells of every line of 4+ through (c, r) for player p; [] when none.
function lineCells(b, c, r, p) {
  const out = [];
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const line = [[c, r]];
    for (const s of [1, -1]) {
      let cc = c + dc * s, rr = r + dr * s;
      while (at(b, cc, rr) === p) { line.push([cc, rr]); cc += dc * s; rr += dr * s; }
    }
    if (line.length >= 4) out.push(...line);
  }
  return out;
}
const full = (b) => b.every((col) => col.length === ROWS);
const playerOf = (first, i) => (i % 2 === 0 ? first : 3 - first);
// Rebuild a board from moves; null when the list is invalid.
function replay(moves, first) {
  const board = emptyBoard();
  let win = [];
  for (let i = 0; i < moves.length; i++) {
    const c = moves[i];
    if (!Number.isInteger(c) || c < 0 || c >= COLS || board[c].length >= ROWS || win.length) return null;
    const p = playerOf(first, i);
    board[c].push(p);
    win = lineCells(board, c, board[c].length - 1, p);
  }
  return {board, win};
}
function easyMove(board, p) {
  const open = [...Array(COLS).keys()].filter((c) => board[c].length < ROWS);
  const winsWith = (c, q) => { board[c].push(q); const w = lineCells(board, c, board[c].length - 1, q).length > 0; board[c].pop(); return w; };
  const win = open.find((c) => winsWith(c, p));
  if (win !== undefined) return win;
  const block = open.find((c) => winsWith(c, 3 - p));
  if (block !== undefined && Math.random() < 0.55) return block;
  const w = open.map((c) => 4 - Math.abs(3 - c));
  let x = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < open.length; i++) { x -= w[i]; if (x < 0) return open[i]; }
  return open[open.length - 1];
}
function pickMove(board, p, level) {
  if (level === 'easy') return {col: easyMove(board, p), depth: 0, nodes: 0, ms: 0};
  return searchMove(board, p, level);
}

/* ======================= UI ======================= */
const CSS = `
.f4{--f4-board:var(--ml-sky-700);--f4-rim:color-mix(in srgb,var(--ml-sky-700) 62%,var(--ml-gray-950));
  --f4-hole:color-mix(in srgb,var(--page) 90%,var(--ml-sky-500));--f4-red:var(--ml-red-500);--f4-yel:var(--ml-amber-400);
  --f4-ringc:var(--ml-gray-0)}
@media (prefers-color-scheme: dark){:root:where(:not([data-theme="light"])) .f4{--f4-board:var(--ml-sky-800);
  --f4-rim:color-mix(in srgb,var(--ml-sky-800) 55%,var(--ml-gray-950));--f4-hole:color-mix(in srgb,var(--page) 88%,var(--ml-sky-700))}}
:root[data-theme="dark"] .f4{--f4-board:var(--ml-sky-800);--f4-rim:color-mix(in srgb,var(--ml-sky-800) 55%,var(--ml-gray-950));
  --f4-hole:color-mix(in srgb,var(--page) 88%,var(--ml-sky-700))}
.f4 [data-p="1"]{--dc:var(--f4-red)}
.f4 [data-p="2"]{--dc:var(--f4-yel)}
.f4-status{display:flex;align-items:center;gap:9px;min-height:36px;margin:0 2px 4px;font-weight:650;font-size:16px}
.f4-dot{flex:none;width:18px;height:18px;border-radius:50%;background:var(--dc);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--dc) 70%,var(--ml-gray-950))}
.f4-dot[data-p="0"]{background:linear-gradient(90deg,var(--f4-red) 50%,var(--f4-yel) 50%);box-shadow:none}
.f4-status.thinking .f4-dot{animation:f4blink 1s ease-in-out infinite}
.f4-mode{margin-left:auto;font-size:13px;font-weight:600;color:var(--ink2)}
@keyframes f4blink{50%{opacity:.35;transform:scale(.8)}}
.f4-stage{position:relative;max-width:520px;margin:0 auto}
.f4-ghostrow{position:relative;aspect-ratio:7/1;margin:0 10px}
.f4-ghost{position:absolute;top:0;width:calc(100%/7);height:100%;left:calc(var(--gc,3)*100%/7);opacity:0;transition:left .12s ease,opacity .12s}
.f4-ghost::after{content:"";position:absolute;inset:11%;border-radius:50%;background:var(--dc);opacity:.55}
@media (hover:hover) and (pointer:fine){.f4-ghost.on{opacity:1}}
.f4-board{position:relative;padding:10px;border-radius:18px;background:var(--f4-board);box-shadow:0 6px 18px var(--ml-shadow),inset 0 -3px 0 var(--f4-rim)}
.f4-inner{position:relative;aspect-ratio:7/6}
.f4-discs{position:absolute;inset:0;overflow:hidden;background:var(--f4-hole);border-radius:4px}
.f4-front,.f4-marks{position:absolute;inset:0;pointer-events:none}
.f4-front{display:grid;grid-template-columns:repeat(7,1fr);grid-template-rows:repeat(6,1fr)}
.f4-front i{background:radial-gradient(circle closest-side,transparent 0 77%,var(--f4-rim) 79% 84%,var(--f4-board) 86%)}
.f4-disc,.f4-ring{position:absolute;width:calc(100%/7);height:calc(100%/6);left:calc(var(--c)*100%/7);bottom:calc(var(--r)*100%/6)}
.f4-disc::after{content:"";position:absolute;inset:10%;border-radius:50%;
  background:radial-gradient(circle closest-side,var(--dc) 0 55%,color-mix(in srgb,var(--dc) 74%,var(--ml-gray-950)) 57% 64%,var(--dc) 66%);transition:opacity .25s}
.f4-disc.last::before{content:"";position:absolute;z-index:1;left:50%;top:50%;width:16%;height:16%;margin:-8% 0 0 -8%;border-radius:50%;
  background:color-mix(in srgb,var(--ml-gray-950) 40%,transparent)}
.f4-disc.drop{animation:f4drop calc(170ms + var(--n) * 32ms) both}
@keyframes f4drop{
  0%{transform:translateY(calc(var(--n) * -100%));animation-timing-function:cubic-bezier(.55,0,1,.6)}
  68%{transform:translateY(0);animation-timing-function:cubic-bezier(0,0,.4,1)}
  84%{transform:translateY(-9%);animation-timing-function:cubic-bezier(.6,0,1,1)}
  100%{transform:translateY(0)}}
.f4.won .f4-disc:not(.win)::after{opacity:.55;filter:saturate(.7)}
.f4-ring::after{content:"";position:absolute;inset:7%;border-radius:50%;border:3px solid var(--f4-ringc);
  box-shadow:0 0 0 2px color-mix(in srgb,var(--ml-gray-950) 25%,transparent);animation:f4pulse .7s ease-in-out .3s infinite alternate both}
@keyframes f4pulse{from{transform:scale(.9);opacity:.6}to{transform:scale(1.04);opacity:1}}
.f4-cols{position:absolute;inset:0 10px;display:grid;grid-template-columns:repeat(7,1fr);z-index:4}
.f4-col{border:0;margin:0;padding:0;background:transparent;border-radius:12px;touch-action:manipulation}
.f4-col:active{background:color-mix(in srgb,var(--ml-gray-0) 14%,transparent)}
@media (hover:hover) and (pointer:fine){.f4-col:hover{background:color-mix(in srgb,var(--ml-gray-0) 8%,transparent)}}
.f4-col:focus-visible{outline:2px solid var(--f4-ringc);outline-offset:-3px}
.f4-players{display:flex;justify-content:center;align-items:center;gap:10px;margin:18px 0 0}
.f4-pl{display:inline-flex;align-items:center;gap:8px;min-width:120px;justify-content:center;padding:8px 14px;border-radius:999px;
  border:1px solid var(--line);background:var(--surface);font-weight:650;color:var(--ink2);transition:box-shadow .2s,color .2s}
.f4-pl .f4-dot{width:14px;height:14px}
.f4-pl.on{color:var(--ink);border-color:var(--dc);box-shadow:inset 0 0 0 1px var(--dc)}
.f4-vs{color:var(--ink2);font-size:13px}
.f4-foot{margin:12px 4px 0;color:var(--ink2);font-size:13px;text-align:center}
@media (prefers-reduced-motion:reduce){.f4-disc.drop,.f4-ring::after,.f4-status.thinking .f4-dot{animation:none}}
`;

export function mount(root, api) {
  api.css(CSS);
  let prefs = Object.assign({mode: 'ai', level: 'medium', next: {ai: RED, two: RED}}, api.load('prefs', {}));
  if (!prefs.next || typeof prefs.next !== 'object') prefs.next = {ai: RED, two: RED};
  let g = null;           // {mode, level, first, moves, board, over, winner, win}
  let thinking = false, aiTimer = 0, endTimer = 0, lockUntil = 0, destroyed = false, busy = false;
  let lastInfo = null;

  root.innerHTML = `<div class="f4">
    <div class="gbar">
      <button type="button" class="btn" data-act="new">New</button>
      <button type="button" class="btn" data-act="undo">Undo</button>
      <span class="spacer"></span><span class="gstat f4-score"></span>
    </div>
    <div class="f4-status" aria-live="polite"><span class="f4-dot"></span><span class="f4-msg"></span><span class="f4-mode"></span></div>
    <div class="f4-stage">
      <div class="f4-ghostrow"><span class="f4-ghost"></span></div>
      <div class="f4-board"><div class="f4-inner">
        <div class="f4-discs"></div>
        <div class="f4-front">${'<i></i>'.repeat(COLS * ROWS)}</div>
        <div class="f4-marks"></div>
      </div></div>
      <div class="f4-cols">${[...Array(COLS).keys()].map((c) => `<button type="button" class="f4-col" data-c="${c}" aria-label="Column ${c + 1}"></button>`).join('')}</div>
    </div>
    <div class="f4-players"><span class="f4-pl" data-p="1"><span class="f4-dot" data-p="1"></span><b></b></span>
      <span class="f4-vs">vs</span><span class="f4-pl" data-p="2"><span class="f4-dot" data-p="2"></span><b></b></span></div>
    <p class="f4-foot"></p>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const wrap = $('.f4'), discsEl = $('.f4-discs'), marksEl = $('.f4-marks'), ghost = $('.f4-ghost');
  const statusEl = $('.f4-status'), btnNew = $('[data-act="new"]'), btnUndo = $('[data-act="undo"]');

  /* ---------- session score ---------- */
  let score = api.load('session', null);
  if (!score || !Array.isArray(score.ai) || !Array.isArray(score.two) || Date.now() - score.t > SCORE_TTL) score = {t: Date.now(), ai: [0, 0], two: [0, 0]};
  const name = (p) => (g.mode === 'ai' ? (p === RED ? 'You' : 'Phone') : (p === RED ? 'Red' : 'Yellow'));
  const scoreText = () => { const s = score[g.mode]; return `${name(RED)} ${s[0]} – ${s[1]} ${name(YEL)}`; };

  /* ---------- state helpers ---------- */
  const turn = () => playerOf(g.first, g.moves.length);
  const humanCanPlay = () => g && !g.over && !thinking && (g.mode === 'two' || turn() === RED);
  function save() {
    if (g.over) return;
    api.save('game', {v: 1, mode: g.mode, level: g.level, first: g.first, moves: g.moves, board: g.board, turn: turn()});
  }

  /* ---------- rendering ---------- */
  const discEls = new Map(); // "c,r" -> element
  function renderDiscs(animate) {
    const lastC = g.moves.length ? g.moves[g.moves.length - 1] : -1;
    const keep = new Set();
    for (let c = 0; c < COLS; c++) for (let r = 0; r < g.board[c].length; r++) {
      const k = `${c},${r}`, p = g.board[c][r];
      keep.add(k);
      let el = discEls.get(k);
      if (!el || +el.dataset.p !== p) {
        el?.remove();
        el = document.createElement('span');
        el.className = 'f4-disc'; el.dataset.p = p;
        el.style.setProperty('--c', c); el.style.setProperty('--r', r); el.style.setProperty('--n', ROWS - r);
        if (animate && c === lastC && r === g.board[c].length - 1) el.classList.add('drop');
        discsEl.append(el); discEls.set(k, el);
      }
      el.classList.toggle('last', c === lastC && r === g.board[c].length - 1);
      el.classList.toggle('win', g.win.some(([x, y]) => x === c && y === r));
    }
    for (const [k, el] of discEls) if (!keep.has(k)) { el.remove(); discEls.delete(k); }
    marksEl.innerHTML = g.win.map(([c, r]) => `<span class="f4-ring" style="--c:${c};--r:${r}"></span>`).join('');
    wrap.classList.toggle('won', g.win.length > 0);
  }
  function renderStatus() {
    const dot = statusEl.querySelector('.f4-dot'), msg = statusEl.querySelector('.f4-msg');
    let p = turn(), text;
    if (g.over) {
      p = g.winner;
      text = !g.winner ? "It's a draw" : g.mode === 'ai' ? (g.winner === RED ? 'You win!' : 'The phone wins') : `${name(g.winner)} wins!`;
    } else if (g.mode === 'ai') text = p === RED ? 'Your turn' : 'Phone is thinking…';
    else text = `${name(p)}’s turn`;
    dot.dataset.p = p; msg.textContent = text;
    statusEl.classList.toggle('thinking', thinking);
    statusEl.querySelector('.f4-mode').textContent = g.mode === 'ai' ? LEVEL_NAME[g.level] : 'Two players';
    ghost.dataset.p = turn();
    $('.f4-score').textContent = scoreText();
    btnUndo.disabled = g.over || (g.mode === 'ai' ? !g.moves.some((_, i) => playerOf(g.first, i) === RED) : !g.moves.length);
    btnNew.disabled = g.over;
    for (const el of root.querySelectorAll('.f4-pl')) {
      const q = +el.dataset.p;
      el.querySelector('b').textContent = name(q);
      el.classList.toggle('on', g.over ? g.winner === q : turn() === q);
    }
    $('.f4-foot').textContent = g.over ? '' : g.mode === 'ai'
      ? `${g.first === RED ? 'You start' : 'The phone starts'} this game. Tap a column to drop a disc.`
      : `${name(g.first)} starts this game. Tap a column to drop a disc.`;
    if (!humanCanPlay()) ghost.classList.remove('on');
  }
  const render = (animate = false) => { renderDiscs(animate); renderStatus(); };

  /* ---------- moves ---------- */
  function place(c) {
    const p = turn();
    g.board[c].push(p); g.moves.push(c);
    const r = g.board[c].length - 1;
    g.win = lineCells(g.board, c, r, p);
    if (g.win.length || full(g.board)) {
      g.over = true; g.winner = g.win.length ? p : 0;
      if (g.winner) { score[g.mode][g.winner - 1]++; }
      score.t = Date.now(); api.save('session', score);
      api.save('game', null);
      render(true);
      endTimer = setTimeout(end, END_DELAY);
      return;
    }
    save(); render(true);
    maybeAi();
  }
  function end() {
    endTimer = 0;
    if (destroyed) return;
    const again = () => { if (!destroyed) newGame(); };
    if (g.mode === 'ai') {
      api.finish({won: g.winner === RED, title: g.winner === RED ? 'You win!' : g.winner ? 'The phone wins' : "It's a draw",
        text: `Level: ${LEVEL_NAME[g.level]}`, again});
    } else {
      api.finish({won: true, count: false, title: g.winner ? `${name(g.winner)} wins!` : "It's a draw", text: scoreText(), again});
    }
  }
  function humanDrop(c, force = false) {
    if (!humanCanPlay() || busy || !Number.isInteger(c) || c < 0 || c >= COLS || g.board[c].length >= ROWS) return false;
    if (!force && performance.now() < lockUntil) return false;
    lockUntil = performance.now() + 260; // a double tap must not drop a disc for the other player too
    place(c);
    return true;
  }
  function maybeAi() {
    if (g.mode !== 'ai' || g.over || turn() !== YEL || thinking) return;
    thinking = true; renderStatus();
    aiTimer = setTimeout(() => {
      aiTimer = 0;
      if (destroyed) return;
      lastInfo = pickMove(g.board, YEL, g.level);
      thinking = false;
      place(lastInfo.col);
    }, AI_DELAY);
  }
  function cancelAi() { clearTimeout(aiTimer); aiTimer = 0; thinking = false; }
  function undo() {
    if (!g || g.over || busy) return;
    if (g.mode === 'ai') {
      if (!g.moves.some((_, i) => playerOf(g.first, i) === RED)) return;
      cancelAi();
      while (g.moves.length) { const p = playerOf(g.first, g.moves.length - 1); g.board[g.moves.pop()].pop(); if (p === RED) break; }
    } else {
      if (!g.moves.length) return;
      g.board[g.moves.pop()].pop();
    }
    g.win = []; save(); render(false);
  }
  function start(mode, level, first, moves = []) {
    cancelAi(); clearTimeout(endTimer); endTimer = 0;
    const rep = replay(moves, first) || {board: emptyBoard(), win: []};
    g = {mode, level, first, moves: moves.slice(), board: rep.board, over: false, winner: 0, win: []};
    if (rep.win.length || full(g.board)) { g.over = true; g.win = rep.win; g.winner = rep.win.length ? playerOf(first, moves.length - 1) : 0; }
    save(); render(false);
  }
  function newGame(opts = {}) {
    const mode = opts.mode === 'two' ? 'two' : opts.mode === 'ai' ? 'ai' : prefs.mode;
    const level = LEVEL_NAME[opts.level] ? opts.level : prefs.level;
    const first = opts.first === RED || opts.first === YEL ? opts.first : (prefs.next[mode] === YEL ? YEL : RED);
    prefs = {...prefs, mode, level, next: {...prefs.next, [mode]: first === RED ? YEL : RED}};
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
        {label: 'The phone: Medium', value: 'ai:medium', hint: 'Looks a few moves ahead.'},
        {label: 'The phone: Hard', value: 'ai:hard', hint: 'Thinks deeply. Very tough to beat.'},
        {label: 'Two players', value: 'two', hint: 'Pass the phone: red against yellow.'},
      ]});
      if (!v || destroyed) return;
      const [mode, level] = v.split(':');
      busy = false;
      newGame({mode, level: level || prefs.level});
    } finally { busy = false; }
  }

  /* ---------- input ---------- */
  root.querySelector('.f4-cols').addEventListener('click', (e) => {
    const b = e.target.closest('.f4-col');
    if (b) humanDrop(+b.dataset.c);
  });
  root.querySelector('.f4-cols').addEventListener('pointerover', (e) => {
    const b = e.target.closest('.f4-col');
    if (!b || e.pointerType !== 'mouse') return;
    ghost.style.setProperty('--gc', b.dataset.c);
    ghost.classList.toggle('on', humanCanPlay());
  });
  root.querySelector('.f4-cols').addEventListener('pointerleave', () => ghost.classList.remove('on'));
  btnNew.addEventListener('click', askNew);
  btnUndo.addEventListener('click', undo);
  const onKey = (e) => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key >= '1' && e.key <= '7') { humanDrop(+e.key - 1); e.preventDefault(); }
  };
  document.addEventListener('keydown', onKey);

  /* ---------- resume or start ---------- */
  const saved = api.load('game', null);
  const rep = saved && Array.isArray(saved.moves) && (saved.first === RED || saved.first === YEL) && replay(saved.moves, saved.first);
  if (rep && !rep.win.length && !full(rep.board) && (saved.mode === 'ai' || saved.mode === 'two')) {
    start(saved.mode, LEVEL_NAME[saved.level] ? saved.level : 'medium', saved.first, saved.moves);
    maybeAi();
  } else newGame();

  window.__game = {
    state: () => ({mode: g.mode, level: g.level, first: g.first, moves: g.moves.slice(), board: g.board.map((c) => c.slice()),
      turn: turn(), over: g.over, winner: g.winner, win: g.win.map((x) => x.slice()), thinking, score: {ai: score.ai.slice(), two: score.two.slice()}}),
    drop: (c) => humanDrop(c, true),
    aiMove: (level = 'hard') => { if (g.over) return -1; lastInfo = pickMove(g.board.map((c) => c.slice()), turn(), level); return lastInfo.col; },
    info: () => lastInfo,
    newGame: (opts = {}) => newGame(opts),
    // Sets a position from a move list (no animation, no phone move). opts: {mode, level, first}
    _setMoves: (moves, opts = {}) => { start(opts.mode || g.mode, opts.level || g.level, opts.first || RED, moves); return !!replay(moves, opts.first || RED); },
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
