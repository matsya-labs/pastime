// Dots and Boxes: draw a line between two neighbouring dots; the fourth side of a box takes the box
// and gives another turn. Against the phone (Easy, Medium, Hard) or two players passing the phone.
// Game contract: see README.md. No imports, no libraries.
const P1 = 1, P2 = 2;
const SIZES = {small: {name: 'Small', n: 3}, medium: {name: 'Medium', n: 4}, large: {name: 'Large', n: 5}};
const LEVEL_NAME = {easy: 'Easy', medium: 'Medium', hard: 'Hard'};
const AI_DELAY = 550;         // ms before each phone line, so the human can follow one line at a time
const END_DELAY = 1100;       // ms the full board shows before the result dialog
const SCORE_TTL = 6 * 3600e3; // the session score resets after 6 hours without a game
const M = 0.42;               // margin around the dots, in box units

/* ======================= geometry: lines and boxes of an n x n board ======================= */
// Horizontal line (r, c), r 0..n, c 0..n-1: id r*n + c. Vertical (r, c), r 0..n-1, c 0..n: id H + r*(n+1) + c.
const GEO = {};
function geo(n) {
  if (GEO[n]) return GEO[n];
  const H = (n + 1) * n, L = 2 * n * (n + 1);
  const boxEdges = [], lineBoxes = [], ends = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) boxEdges.push([r * n + c, (r + 1) * n + c, H + r * (n + 1) + c, H + r * (n + 1) + c + 1]);
  for (let l = 0; l < L; l++) {
    const bs = [];
    if (l < H) {
      const r = Math.floor(l / n), c = l % n;
      if (r > 0) bs.push((r - 1) * n + c);
      if (r < n) bs.push(r * n + c);
      ends.push([c, r, c + 1, r]);
    } else {
      const k = l - H, r = Math.floor(k / (n + 1)), c = k % (n + 1);
      if (c > 0) bs.push(r * n + c - 1);
      if (c < n) bs.push(r * n + c);
      ends.push([c, r, c, r + 1]);
    }
    lineBoxes.push(bs);
  }
  return (GEO[n] = {n, H, L, B: n * n, boxEdges, lineBoxes, ends});
}

/* ======================= rules ======================= */
// Rebuilds a game from its moves. null when the list is invalid.
function replay(n, first, moves) {
  const G = geo(n);
  const drawn = new Uint8Array(G.L), owner = new Int8Array(G.B), who = [];
  let turn = first, gain = 0;
  for (const l of moves) {
    if (!Number.isInteger(l) || l < 0 || l >= G.L || drawn[l]) return null;
    drawn[l] = 1; who.push(turn);
    gain = 0;
    for (const b of G.lineBoxes[l]) if (G.boxEdges[b].every((e) => drawn[e])) { owner[b] = turn; gain++; }
    if (!gain) turn = 3 - turn;
  }
  const over = moves.length === G.L;
  const cnt = [0, 0];
  for (const o of owner) if (o) cnt[o - 1]++;
  return {drawn, owner, who, turn, gain, over, counts: cnt, winner: over ? (cnt[0] > cnt[1] ? P1 : cnt[1] > cnt[0] ? P2 : 0) : 0};
}

/* ======================= the phone ======================= */
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function sidesOf(G, drawn, b) { let s = 0; for (const e of G.boxEdges[b]) s += drawn[e]; return s; }
// Undrawn lines that close a box, and lines that give no box its third side.
function classify(G, drawn) {
  const cap = [], safe = [], rest = [];
  for (let l = 0; l < G.L; l++) {
    if (drawn[l]) continue;
    const s = G.lineBoxes[l].map((b) => sidesOf(G, drawn, b));
    if (s.some((x) => x === 3)) cap.push(l);
    else if (s.every((x) => x <= 1)) safe.push(l);
    else rest.push(l);
  }
  return {cap, safe, rest};
}
const otherBox = (G, l, b) => { const bs = G.lineBoxes[l]; return bs.length === 2 ? (bs[0] === b ? bs[1] : bs[0]) : -1; };
const openEdges = (G, drawn, b) => G.boxEdges[b].filter((e) => !drawn[e]);
// Follows a chain from box `start` across line `l`. end: 'ground' (border or a box with 0-1 sides), 'box3', 'loop'.
function walk(G, drawn, start, l) {
  const boxes = [], lines = [l];
  let cur = start, line = l;
  for (;;) {
    const nx = otherBox(G, line, cur);
    if (nx === -1) return {boxes, lines, end: 'ground'};
    if (nx === start) return {boxes, lines, end: 'loop'};
    const s = sidesOf(G, drawn, nx);
    if (s === 3) { boxes.push(nx); return {boxes, lines, end: 'box3'}; }
    if (s !== 2) return {boxes, lines, end: 'ground'};
    boxes.push(nx);
    const next = openEdges(G, drawn, nx).find((e) => e !== line);
    cur = nx; line = next; lines.push(line);
  }
}
// Chains and loops of boxes with two sides. Returns [{loop, boxes, lines}] (chain: lines = boxes + 1, in order).
function components(G, drawn, skip) {
  const seen = new Set(skip), out = [];
  for (let b = 0; b < G.B; b++) {
    if (seen.has(b) || sidesOf(G, drawn, b) !== 2) continue;
    const [la, lb] = openEdges(G, drawn, b);
    const r1 = walk(G, drawn, b, la);
    let comp;
    if (r1.end === 'loop') comp = {loop: true, boxes: [b, ...r1.boxes], lines: r1.lines};
    else {
      const r2 = walk(G, drawn, b, lb);
      comp = {loop: false, boxes: [...r2.boxes.reverse(), b, ...r1.boxes], lines: [...r2.lines.reverse(), ...r1.lines]};
    }
    for (const x of comp.boxes) seen.add(x);
    out.push(comp);
  }
  return out;
}
// Net boxes for the player who must open the next of these chains and loops, both sides playing well.
// The receiver of a chain of 3+ (loop of 4+) may take all but 2 (4) and hand those back, to stay in control.
function value(comps, memo = new Map()) {
  if (!comps.length) return 0;
  const key = comps.map((c) => (c.loop ? 'l' : 'c') + c.len).sort().join();
  if (memo.has(key)) return memo.get(key);
  let best = -Infinity;
  for (let i = 0; i < comps.length; i++) {
    if (i && (comps[i].loop === comps[i - 1].loop && comps[i].len === comps[i - 1].len)) continue;
    const rest = comps.filter((_, j) => j !== i), v = value(rest, memo), {len, loop} = comps[i];
    let net = -(len + v); // the receiver takes all and opens the next
    if (!loop && len >= 3) net = Math.min(net, 2 - (len - 2) + v);
    if (loop && len >= 4) net = Math.min(net, 4 - (len - 4) + v);
    best = Math.max(best, net);
  }
  memo.set(key, best);
  return best;
}
const sortComps = (cs) => cs.map((c) => ({...c, len: c.boxes.length})).sort((a, b) => (a.loop - b.loop) || (a.len - b.len));

function hardMove(G, drawn) {
  const {cap, safe, rest} = classify(G, drawn);
  if (safe.length) return cap.length ? cap[0] : pick(safe);
  if (cap.length) {
    // Boxes on offer: follow each from its three-sided box.
    const paths = [], used = new Set();
    for (let b = 0; b < G.B; b++) {
      if (used.has(b) || sidesOf(G, drawn, b) !== 3) continue;
      const r = walk(G, drawn, b, openEdges(G, drawn, b)[0]);
      const p = {boxes: [b, ...r.boxes], lines: r.lines, end: r.end};
      p.boxes.forEach((x) => used.add(x));
      paths.push(p);
    }
    const restV = value(sortComps(components(G, drawn, used)));
    const total = paths.reduce((a, p) => a + p.boxes.length, 0);
    let keep = null, bestNet = total + restV; // take everything, then open the next chain
    for (const p of paths) {
      const give = p.end === 'box3' ? (p.boxes.length >= 4 ? 4 : 0) : (p.boxes.length >= 2 ? 2 : 0);
      if (!give) continue;
      const net = (total - give) - give - restV; // hand back `give` boxes, the other player must open next
      if (net > bestNet) { bestNet = net; keep = {p, give}; }
    }
    if (!keep) return cap[0];
    const other = paths.find((p) => p !== keep.p);
    if (other) return other.lines[0];
    const {p, give} = keep;
    if (p.boxes.length > give) return p.lines[0]; // take the first box of the chain
    return p.lines[1]; // the double-cross: leave the last two (four) boxes for the other player
  }
  // Nothing safe, nothing to take: open the chain or loop that costs least.
  const comps = sortComps(components(G, drawn, []));
  if (!comps.length) return pick(rest);
  let best = null, bestNet = -Infinity;
  const memo = new Map();
  for (let i = 0; i < comps.length; i++) {
    const others = comps.filter((_, j) => j !== i), v = value(others, memo), {len, loop} = comps[i];
    let net = -(len + v);
    if (!loop && len >= 3) net = Math.min(net, 2 - (len - 2) + v);
    if (loop && len >= 4) net = Math.min(net, 4 - (len - 4) + v);
    if (net > bestNet) { bestNet = net; best = comps[i]; }
  }
  // A chain of two opens in the middle, so the other player cannot hand it back.
  if (!best.loop && best.len === 2) return best.lines[1];
  return best.lines[0];
}
function pickLine(G, drawn, level) {
  const {cap, safe, rest} = classify(G, drawn);
  if (level === 'hard') return hardMove(G, drawn);
  if (cap.length) return pick(cap);
  if (level === 'medium' && safe.length) return pick(safe);
  return pick([...safe, ...rest]);
}

/* ======================= UI ======================= */
const CSS = `
.bx{--c1:var(--ml-cat-7);--c2:var(--ml-cat-9)}
.bx [data-p="1"]{--pc:var(--c1)}
.bx [data-p="2"]{--pc:var(--c2)}
.bx[data-t="1"]{--tc:var(--c1)}.bx[data-t="2"]{--tc:var(--c2)}
.bx-status{display:flex;align-items:center;gap:9px;min-height:36px;margin:0 2px 4px;font-weight:650;font-size:16px}
.bx-msg{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bx-dot{flex:none;width:16px;height:16px;border-radius:50%;background:var(--pc)}
.bx-dot[data-p="0"]{background:linear-gradient(90deg,var(--c1) 50%,var(--c2) 50%)}
.bx-status.thinking .bx-dot{animation:bxblink 1s ease-in-out infinite}
.bx-mode{margin-left:auto;font-size:13px;font-weight:600;color:var(--ink2);white-space:nowrap}
@keyframes bxblink{50%{opacity:.35;transform:scale(.8)}}
.bx-board{max-width:440px;margin:0 auto;background:var(--surface);border:1px solid var(--ring);border-radius:18px;box-shadow:var(--shadow);touch-action:manipulation}
.bx-svg{display:block;width:100%;height:auto;aspect-ratio:1}
.bx-ln{stroke:color-mix(in oklab,var(--ink2) 45%,transparent);stroke-width:.035;stroke-linecap:round;stroke-dasharray:0 .1;fill:none}
.bx-ln.on{stroke:var(--ink);stroke-width:.085;stroke-dasharray:none}
.bx-ln.last{stroke:var(--pc)}
.bx-ln.new{stroke-dasharray:1;animation:bxdraw .3s ease-out both}
@keyframes bxdraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.bx-ln.hover:not(.on){stroke:color-mix(in oklab,var(--tc) 65%,transparent);stroke-width:.07;stroke-dasharray:none}
.bx-dt{fill:var(--ink)}
.bx-box{fill:transparent}
.bx-box[data-p]{fill:color-mix(in oklab,var(--pc) 26%,var(--surface))}
.bx-box.new{animation:bxpop .35s ease-out both}
@keyframes bxpop{from{opacity:0}to{opacity:1}}
.bx-ini{font-size:.4px;font-weight:750;text-anchor:middle;dominant-baseline:central;fill:color-mix(in oklab,var(--pc) 70%,var(--ink));pointer-events:none}
.bx-hit{fill:transparent;stroke:none;pointer-events:fill;cursor:pointer;-webkit-tap-highlight-color:transparent}
.bx-hit.on{cursor:default}
.bx-svg *{outline:none}
.bx-hit:focus-visible{fill:color-mix(in oklab,var(--accent) 18%,transparent)}
.bx-players{display:flex;gap:8px;margin:14px 0 0}
.bx-pl{flex:1;display:flex;align-items:center;gap:8px;min-height:46px;padding:6px 12px;border-radius:12px;
  border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-weight:650;transition:background .2s,border-color .2s,color .2s}
.bx-pl b{margin-left:auto;font-size:20px;color:var(--ink);font-variant-numeric:tabular-nums}
.bx-pl .bx-tag{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:6px;font-size:12px;font-weight:800;
  background:color-mix(in oklab,var(--pc) 26%,var(--surface));color:color-mix(in oklab,var(--pc) 70%,var(--ink))}
.bx-pl.on{border-color:var(--pc);background:color-mix(in oklab,var(--pc) 12%,var(--surface));color:var(--ink);box-shadow:inset 0 0 0 1px var(--pc)}
.bx-foot{margin:12px 4px 0;color:var(--ink2);font-size:13px;text-align:center}
@media (prefers-reduced-motion:reduce){.bx-ln.new,.bx-box.new,.bx-status.thinking .bx-dot{animation:none}}
`;

export function mount(root, api) {
  api.css(CSS);
  let prefs = Object.assign({mode: 'ai', level: 'medium', size: 'medium', next: {ai: P1, two: P1}}, api.load('prefs', {}));
  if (!prefs.next || typeof prefs.next !== 'object') prefs.next = {ai: P1, two: P1};
  if (!SIZES[prefs.size]) prefs.size = 'medium';
  let g = null; // {mode, level, size, n, first, moves, drawn, owner, who, turn, gain, over, counts, winner}
  let thinking = false, aiTimer = 0, endTimer = 0, lockUntil = 0, destroyed = false, busy = false;
  let G = null, lineEls = [], hitEls = [], boxEls = [], iniEls = [], builtN = 0, shownMoves = 0;

  root.innerHTML = `<div class="bx">
    <div class="gbar">
      <button type="button" class="btn" data-act="new">New</button>
      <button type="button" class="btn" data-act="undo">Undo</button>
      <span class="spacer"></span><span class="gstat bx-score"></span>
    </div>
    <div class="bx-status" aria-live="polite"><span class="bx-dot"></span><span class="bx-msg"></span><span class="bx-mode"></span></div>
    <div class="bx-board"></div>
    <div class="bx-players">
      <div class="bx-pl" data-p="1"><span class="bx-tag"></span><span class="bx-name"></span><b>0</b></div>
      <div class="bx-pl" data-p="2"><span class="bx-tag"></span><span class="bx-name"></span><b>0</b></div>
    </div>
    <p class="bx-foot"></p>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const wrap = $('.bx'), boardEl = $('.bx-board'), statusEl = $('.bx-status');
  const btnNew = $('[data-act="new"]'), btnUndo = $('[data-act="undo"]');

  /* ---------- session score: [player 1 or you, player 2 or phone] ---------- */
  let score = api.load('session', null);
  if (!score || !Array.isArray(score.ai) || !Array.isArray(score.two) || Date.now() - score.t > SCORE_TTL) score = {t: Date.now(), ai: [0, 0], two: [0, 0]};
  const name = (p) => (g.mode === 'ai' ? (p === P1 ? 'You' : 'Phone') : `Player ${p}`);
  const initial = (p) => (g.mode === 'ai' ? (p === P1 ? 'Y' : 'P') : String(p));
  const scoreText = () => { const s = score[g.mode]; return `${name(P1)} ${s[0]} – ${s[1]} ${name(P2)}`; };

  /* ---------- state helpers ---------- */
  const humanCanPlay = () => g && !g.over && !thinking && (g.mode === 'two' || g.turn === P1);
  function save() {
    if (g.over) return;
    api.save('game', {v: 1, mode: g.mode, level: g.level, size: g.size, first: g.first, moves: g.moves});
  }
  function rebuild() {
    const rep = replay(g.n, g.first, g.moves);
    Object.assign(g, rep);
  }

  /* ---------- drawing ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  function build() {
    G = geo(g.n); builtN = g.n;
    const n = g.n, f = (x) => +x.toFixed(3);
    boardEl.innerHTML = '';
    const svg = el('svg', {class: 'bx-svg', viewBox: `${-M} ${-M} ${n + 2 * M} ${n + 2 * M}`, role: 'group', 'aria-label': 'Board'}, boardEl);
    const gBoxes = el('g', {}, svg), gLines = el('g', {}, svg), gDots = el('g', {}, svg), gHits = el('g', {}, svg);
    boxEls = []; iniEls = [];
    for (let b = 0; b < G.B; b++) {
      const r = Math.floor(b / n), c = b % n;
      boxEls.push(el('rect', {class: 'bx-box', x: c + 0.07, y: r + 0.07, width: 0.86, height: 0.86, rx: 0.08}, gBoxes));
      iniEls.push(el('text', {class: 'bx-ini', x: c + 0.5, y: r + 0.52}, gBoxes));
    }
    lineEls = G.ends.map(([x1, y1, x2, y2], l) => el('line', {class: 'bx-ln', x1, y1, x2, y2, pathLength: 1, 'data-l': l}, gLines));
    for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) el('circle', {class: 'bx-dt', cx: c, cy: r, r: 0.075}, gDots);
    // Each line's tap area is the diamond between its two dots and the centres of its boxes: a tap anywhere lands on the nearest line.
    hitEls = G.ends.map(([x1, y1, x2, y2], l) => {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, h = x1 !== x2;
      const pts = h ? [[x1, y1], [mx, my - 0.5], [x2, y2], [mx, my + 0.5]] : [[x1, y1], [mx + 0.5, my], [x2, y2], [mx - 0.5, my]];
      const r = h ? Math.floor(l / n) : Math.floor((l - G.H) / (n + 1)), c = h ? l % n : (l - G.H) % (n + 1);
      return el('polygon', {class: 'bx-hit', points: pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' '), 'data-l': l, tabindex: 0, role: 'button',
        'aria-label': h ? `Line along row ${r + 1}, between dots ${c + 1} and ${c + 2}` : `Line down column ${c + 1}, between dots ${r + 1} and ${r + 2}`}, gHits);
    });
    shownMoves = 0;
  }
  function renderBoard(animate) {
    if (builtN !== g.n) build();
    const last = g.moves.length ? g.moves[g.moves.length - 1] : -1;
    const fresh = animate ? new Set(g.moves.slice(shownMoves)) : new Set();
    wrap.dataset.t = g.turn;
    for (let l = 0; l < G.L; l++) {
      const on = !!g.drawn[l], e = lineEls[l];
      e.classList.toggle('on', on);
      e.classList.toggle('last', l === last);
      e.classList.toggle('new', fresh.has(l));
      if (l === last) e.dataset.p = g.who[g.who.length - 1]; else delete e.dataset.p;
      if (on) e.classList.remove('hover');
      hitEls[l].classList.toggle('on', on);
      hitEls[l].setAttribute('aria-disabled', on ? 'true' : 'false');
    }
    const freshBoxes = new Set();
    for (const l of fresh) for (const b of G.lineBoxes[l]) freshBoxes.add(b);
    for (let b = 0; b < G.B; b++) {
      const o = g.owner[b];
      if (o) { boxEls[b].dataset.p = o; iniEls[b].dataset.p = o; iniEls[b].textContent = initial(o); }
      else { delete boxEls[b].dataset.p; delete iniEls[b].dataset.p; iniEls[b].textContent = ''; }
      boxEls[b].classList.toggle('new', !!o && freshBoxes.has(b));
    }
    shownMoves = g.moves.length;
  }
  function renderStatus() {
    const dot = statusEl.querySelector('.bx-dot'), msg = statusEl.querySelector('.bx-msg');
    let p = g.turn, text;
    if (g.over) {
      p = g.winner;
      text = !g.winner ? "It's a draw" : g.mode === 'ai' ? (g.winner === P1 ? 'You win!' : 'The phone wins') : `${name(g.winner)} wins!`;
    } else {
      const again = g.gain > 0 && g.who[g.who.length - 1] === p; // the last line closed a box: same player again
      if (g.mode === 'ai') text = p === P2 ? (again ? 'Phone goes again…' : 'Phone is thinking…') : (again ? 'You go again' : 'Your turn');
      else text = again ? `${name(p)} goes again` : `${name(p)}’s turn`;
    }
    dot.dataset.p = p; msg.textContent = text;
    statusEl.classList.toggle('thinking', thinking);
    $('.bx-mode').textContent = `${g.n}×${g.n} · ${g.mode === 'ai' ? LEVEL_NAME[g.level] : 'Two players'}`;
    $('.bx-score').textContent = scoreText();
    btnUndo.disabled = g.over || (g.mode === 'ai' ? !g.who.includes(P1) : !g.moves.length);
    btnNew.disabled = g.over;
    for (const e of root.querySelectorAll('.bx-pl')) {
      const q = +e.dataset.p;
      e.querySelector('.bx-name').textContent = name(q);
      e.querySelector('.bx-tag').textContent = initial(q);
      e.querySelector('b').textContent = g.counts[q - 1];
      e.classList.toggle('on', g.over ? g.winner === q : g.turn === q);
    }
    $('.bx-foot').textContent = g.over ? '' : `${g.mode === 'ai' ? (g.first === P1 ? 'You start' : 'The phone starts') : `${name(g.first)} starts`}. `
      + 'Tap between two dots to draw a line. Close a box to take it and go again.';
  }
  const render = (animate = false) => { renderBoard(animate); renderStatus(); };

  /* ---------- moves ---------- */
  function place(l) {
    g.moves.push(l);
    rebuild();
    if (g.over) {
      if (g.winner) score[g.mode][g.winner - 1]++;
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
    const [a, b] = g.counts;
    if (g.mode === 'ai') {
      api.finish({won: g.winner === P1, title: g.winner === P1 ? 'You win!' : g.winner ? 'The phone wins' : "It's a draw",
        text: `${a} boxes to ${b} · ${SIZES[g.size].name} · ${LEVEL_NAME[g.level]}`, again});
    } else {
      api.finish({won: true, count: false, title: g.winner ? `${name(g.winner)} wins!` : "It's a draw", text: `${a} boxes to ${b}. Games so far: ${scoreText()}`, again});
    }
  }
  function humanDraw(l, force = false) {
    if (!humanCanPlay() || busy || !Number.isInteger(l) || l < 0 || l >= G.L || g.drawn[l]) return false;
    if (!force && performance.now() < lockUntil) return false;
    lockUntil = performance.now() + 220; // a double tap must not draw a second line
    place(l);
    return true;
  }
  function maybeAi() {
    if (g.mode !== 'ai' || g.over || g.turn !== P2 || thinking) return;
    thinking = true; renderStatus();
    aiTimer = setTimeout(() => {
      aiTimer = 0;
      if (destroyed) return;
      const l = pickLine(G, g.drawn, g.level);
      thinking = false;
      place(l);
    }, AI_DELAY);
  }
  function cancelAi() { clearTimeout(aiTimer); aiTimer = 0; thinking = false; }
  function undo() {
    if (!g || g.over || busy) return;
    if (g.mode === 'ai') {
      if (!g.who.includes(P1)) return;
      cancelAi();
      while (g.moves.length) { g.moves.pop(); if (g.who.pop() === P1) break; }
    } else {
      if (!g.moves.length) return;
      g.moves.pop();
    }
    rebuild(); save(); render(false);
    maybeAi();
  }
  function start(mode, level, size, first, moves = []) {
    cancelAi(); clearTimeout(endTimer); endTimer = 0;
    const n = SIZES[size].n;
    let rep = replay(n, first, moves);
    if (!rep) { moves = []; rep = replay(n, first, []); }
    g = {mode, level, size, n, first, moves: moves.slice(), ...rep};
    save(); render(false);
  }
  function newGame(opts = {}) {
    const mode = opts.mode === 'two' ? 'two' : opts.mode === 'ai' ? 'ai' : prefs.mode;
    const level = LEVEL_NAME[opts.level] ? opts.level : prefs.level;
    const size = SIZES[opts.size] ? opts.size : prefs.size;
    const first = opts.first === P1 || opts.first === P2 ? opts.first : (prefs.next[mode] === P2 ? P2 : P1);
    prefs = {...prefs, mode, level, size, next: {...prefs.next, [mode]: 3 - first}};
    api.save('prefs', prefs);
    start(mode, level, size, first);
    maybeAi();
  }
  async function askNew() {
    if (busy || g.over) return;
    busy = true;
    try {
      if (g.moves.length && !(await api.ask({title: 'Start a new game?', text: 'This game will be lost.', ok: 'New game'}))) return;
      if (destroyed) return;
      const v = await api.choose({title: 'New game', text: 'Who do you want to play against?', options: [
        {label: 'The phone: Easy', value: 'ai:easy', hint: 'Relaxed. Takes a box when it sees one.'},
        {label: 'The phone: Medium', value: 'ai:medium', hint: 'Takes boxes and avoids drawing a third side.'},
        {label: 'The phone: Hard', value: 'ai:hard', hint: 'Plays the chains at the end well. Tough to beat.'},
        {label: 'Two players', value: 'two', hint: 'Pass the phone: blue against orange.'},
      ]});
      if (!v || destroyed) return;
      const size = await api.choose({title: 'Board size', options: [
        {label: 'Small', value: 'small', hint: '3 × 3 boxes. A quick game.'},
        {label: 'Medium', value: 'medium', hint: '4 × 4 boxes.'},
        {label: 'Large', value: 'large', hint: '5 × 5 boxes. A longer game.'},
      ]});
      if (!size || destroyed) return;
      const [mode, level] = v.split(':');
      busy = false;
      newGame({mode, level: level || prefs.level, size});
    } finally { busy = false; }
  }

  /* ---------- input ---------- */
  boardEl.addEventListener('click', (e) => {
    const h = e.target.closest('.bx-hit');
    if (h) humanDraw(+h.dataset.l);
  });
  boardEl.addEventListener('keydown', (e) => {
    const h = e.target.closest('.bx-hit');
    if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); humanDraw(+h.dataset.l, true); }
  });
  let hovered = null;
  boardEl.addEventListener('pointerover', (e) => {
    const h = e.target.closest('.bx-hit');
    hovered?.classList.remove('hover'); hovered = null;
    if (!h || e.pointerType !== 'mouse' || !humanCanPlay()) return;
    hovered = lineEls[+h.dataset.l]; hovered.classList.add('hover');
  });
  boardEl.addEventListener('pointerleave', () => { hovered?.classList.remove('hover'); hovered = null; });
  btnNew.addEventListener('click', askNew);
  btnUndo.addEventListener('click', undo);

  /* ---------- resume or start ---------- */
  const saved = api.load('game', null);
  const okSaved = saved && Array.isArray(saved.moves) && SIZES[saved.size] && (saved.first === P1 || saved.first === P2)
    && (saved.mode === 'ai' || saved.mode === 'two');
  const rep = okSaved && replay(SIZES[saved.size].n, saved.first, saved.moves);
  if (rep && !rep.over) {
    start(saved.mode, LEVEL_NAME[saved.level] ? saved.level : 'medium', saved.size, saved.first, saved.moves);
    maybeAi();
  } else newGame();

  window.__game = {
    state: () => ({mode: g.mode, level: g.level, size: g.size, n: g.n, first: g.first, moves: g.moves.slice(), who: g.who.slice(),
      drawn: [...g.drawn], owner: [...g.owner], turn: g.turn, over: g.over, winner: g.winner, counts: g.counts.slice(), thinking,
      score: {ai: score.ai.slice(), two: score.two.slice()}, last: g.moves.length ? g.moves[g.moves.length - 1] : -1}),
    // Line ids: h(r, c) along the top of box row r; v(r, c) down the left of box column c.
    h: (r, c) => r * g.n + c,
    v: (r, c) => G.H + r * (g.n + 1) + c,
    draw: (l) => humanDraw(l, true),
    aiMove: (level = 'hard') => (g.over ? -1 : pickLine(G, Uint8Array.from(g.drawn), level)),
    newGame: (opts = {}) => newGame(opts),
    // Sets a position from a line list (no animation, no phone move). opts: {mode, level, size, first}
    _setMoves: (moves, opts = {}) => {
      const size = opts.size || g.size;
      start(opts.mode || g.mode, opts.level || g.level, size, opts.first || P1, moves);
      return !!replay(SIZES[size].n, opts.first || P1, moves);
    },
    undo,
    // Plays a whole game engine against engine, off screen. Returns {winner, counts}.
    selfPlay: (level1, level2, size = 'medium') => {
      const n = SIZES[size].n, Gs = geo(n), moves = [];
      let rep = replay(n, P1, moves);
      while (!rep.over) {
        const l = pickLine(Gs, rep.drawn, rep.turn === P1 ? level1 : level2);
        if (rep.drawn[l]) return {error: `line ${l} drawn twice`};
        moves.push(l); rep = replay(n, P1, moves);
      }
      return {winner: rep.winner, counts: rep.counts};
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
