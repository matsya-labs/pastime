// Sudoku: generated puzzles with a unique solution, four levels, pencil marks, hints, undo.
// Game contract: see README.md. No imports, no libraries.

const LEVELS = [
  {name: 'Easy', target: 40, hint: 'About 40 numbers given. Relaxed.'},
  {name: 'Medium', target: 33, hint: 'About 33 given. A little thinking.'},
  {name: 'Hard', target: 28, hint: 'About 28 given. Pencil marks help.'},
  {name: 'Expert', target: 23, hint: 'About 23 given. Slow and deep.'},
];
const LEVEL_NAMES = LEVELS.map((l) => l.name);
const HISTORY_MAX = 300;
const BUDGET_MS = {Easy: 120, Medium: 150, Hard: 220, Expert: 260};

/* ---------- geometry ---------- */
const ROW = new Uint8Array(81), COL = new Uint8Array(81), BOX = new Uint8Array(81);
const PEERS = [];
for (let i = 0; i < 81; i++) {
  ROW[i] = (i / 9) | 0; COL[i] = i % 9; BOX[i] = ((ROW[i] / 3) | 0) * 3 + ((COL[i] / 3) | 0);
}
for (let i = 0; i < 81; i++) {
  const p = [];
  for (let j = 0; j < 81; j++) if (j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i])) p.push(j);
  PEERS.push(p);
}
const UNITS = [];
for (let k = 0; k < 9; k++) {
  const r = [], c = [], b = [];
  for (let i = 0; i < 81; i++) { if (ROW[i] === k) r.push(i); if (COL[i] === k) c.push(i); if (BOX[i] === k) b.push(i); }
  UNITS.push(r, c, b);
}
const POP = new Uint8Array(512);
for (let m = 1; m < 512; m++) POP[m] = POP[m >> 1] + (m & 1);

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
function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

/* ---------- solver: bitmasks, most-constrained cell first ----------
   search(g, limit, rand): counts solutions up to limit. With rand it tries candidates in random
   order and leaves the first solution in g (used to make a full grid). */
function search(g, limit, rand) {
  const rows = new Uint16Array(9), cols = new Uint16Array(9), boxes = new Uint16Array(9);
  const empties = [];
  for (let i = 0; i < 81; i++) {
    const v = g[i];
    if (!v) { empties.push(i); continue; }
    const bit = 1 << (v - 1);
    if ((rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]) & bit) return 0;
    rows[ROW[i]] |= bit; cols[COL[i]] |= bit; boxes[BOX[i]] |= bit;
  }
  const n = empties.length;
  let count = 0;
  const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  function rec(k) {
    if (k === n) { count++; return count >= limit; }
    let best = -1, bestMask = 0, bestN = 10;
    for (let j = k; j < n; j++) {
      const i = empties[j];
      const m = ~(rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]) & 511;
      const c = POP[m];
      if (c < bestN) { bestN = c; best = j; bestMask = m; if (c <= 1) break; }
    }
    if (bestN === 0) return false;
    const i = empties[best]; empties[best] = empties[k]; empties[k] = i;
    const r = ROW[i], c = COL[i], b = BOX[i];
    const order = rand ? shuffle(digits.slice(), rand) : digits;
    for (const d of order) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      rows[r] |= bit; cols[c] |= bit; boxes[b] |= bit;
      const stop = rec(k + 1);
      rows[r] &= ~bit; cols[c] &= ~bit; boxes[b] &= ~bit;
      if (stop) { if (rand) g[i] = d + 1; return true; }
    }
    return false;
  }
  rec(0);
  return count;
}
const countSolutions = (g, limit = 2) => search(Uint8Array.from(g), limit, null);

function fullGrid(rand) {
  const g = new Uint8Array(81);
  search(g, 1, rand);
  return g;
}

// Remove givens while the puzzle keeps one solution: symmetric pairs first, then single cells.
function carve(solution, target, rand) {
  const g = Uint8Array.from(solution);
  let givens = 81;
  const pairs = [];
  for (let i = 0; i <= 40; i++) pairs.push(i);
  shuffle(pairs, rand);
  for (const i of pairs) {
    if (givens <= target) break;
    const j = 80 - i;
    const vi = g[i], vj = g[j];
    g[i] = 0; g[j] = 0;
    const removed = i === j ? 1 : 2;
    if (countSolutions(g) === 1) givens -= removed;
    else { g[i] = vi; g[j] = vj; }
  }
  if (givens > target) {
    const singles = shuffle([...Array(81).keys()].filter((i) => g[i]), rand);
    for (const i of singles) {
      if (givens <= target) break;
      const v = g[i];
      g[i] = 0;
      if (countSolutions(g) === 1) givens--;
      else g[i] = v;
    }
  }
  return {g, givens};
}

function generate(level, seed) {
  const lv = LEVELS.find((l) => l.name === level) || LEVELS[0];
  const rand = rng(seed == null ? (Math.random() * 2 ** 32) >>> 0 : seed);
  const t0 = performance.now();
  const budget = BUDGET_MS[lv.name];
  let best = null;
  do {
    const sol = fullGrid(rand);
    const {g, givens} = carve(sol, lv.target, rand);
    if (!best || givens < best.givens) best = {puzzle: g, solution: sol, givens};
    if (best.givens <= lv.target) break;
  } while (performance.now() - t0 < budget);
  return {puzzle: Array.from(best.puzzle).join(''), solution: Array.from(best.solution).join(''),
    givens: best.givens, ms: Math.round(performance.now() - t0)};
}

/* ---------- helpers ---------- */
const fmt = (sec) => {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};
const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
  undo: ico('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  erase: ico('<path d="M20 20H9L4.6 15.6a2 2 0 0 1 0-2.8l8.2-8.2a2 2 0 0 1 2.8 0l4.2 4.2a2 2 0 0 1 0 2.8L12 19.4"/><path d="m8.5 9.5 6 6"/>'),
  pencil: ico('<path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z"/><path d="m15 5 4 4"/>'),
  hint: ico('<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/>'),
};

const CSS = `
.sd{max-width:480px;margin:0 auto;position:relative}
.sd-board{position:relative;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));gap:2px;padding:2px;background:var(--ink2);border-radius:10px;aspect-ratio:1;width:100%;touch-action:manipulation}
.sd-box{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));min-height:0;gap:1px;background:var(--line);overflow:hidden}
.sd-box:nth-child(1){border-top-left-radius:8px}.sd-box:nth-child(3){border-top-right-radius:8px}
.sd-box:nth-child(7){border-bottom-left-radius:8px}.sd-box:nth-child(9){border-bottom-right-radius:8px}
.sd-c{position:relative;display:grid;place-items:center;min-width:0;min-height:0;padding:0;border:0;background:var(--surface);color:var(--ink);font-size:clamp(18px,6.2vw,28px);font-variant-numeric:tabular-nums;line-height:1;-webkit-tap-highlight-color:transparent}
.sd-c:focus{outline:none}
.sd-c.peer{background:color-mix(in srgb,var(--accent) 9%,var(--surface))}
.sd-c.same{background:color-mix(in srgb,var(--accent) 24%,var(--surface))}
.sd-c.sel{background:color-mix(in srgb,var(--accent) 34%,var(--surface));box-shadow:inset 0 0 0 2px var(--accent)}
.sd-c.giv{font-weight:700;color:var(--ink)}
.sd-c.usr{font-weight:550;color:var(--accent)}
.sd-c.bad{color:var(--danger);background:color-mix(in srgb,var(--danger) 13%,var(--surface))}
.sd-c.bad.sel{background:color-mix(in srgb,var(--danger) 22%,var(--surface));box-shadow:inset 0 0 0 2px var(--danger)}
.sd-n{position:absolute;inset:1px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));font-size:clamp(9px,2.9vw,13px);font-weight:600;color:var(--ink2);line-height:1}
.sd-n i{display:grid;place-items:center;font-style:normal}
.sd-n i.hi{color:var(--accent-ink);background:var(--accent);border-radius:3px}
.sd-wait{position:absolute;inset:0;display:grid;place-items:center;background:color-mix(in srgb,var(--surface) 82%,transparent);border-radius:10px;font-weight:600;color:var(--ink2);z-index:2}
.sd-tools{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0 10px}
.sd-tool{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:56px;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:12px;font-size:12.5px;font-weight:600;padding:4px}
.sd-tool svg{width:21px;height:21px}
.sd-tool:active{background:var(--wash)}
.sd-tool:disabled{opacity:.45;cursor:default}
.sd-tool[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.sd-tool b{font-weight:700}
.sd-pad{display:grid;grid-template-columns:repeat(9,1fr);background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.sd-k{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:72px;min-width:0;border:0;border-left:1px solid var(--line);background:transparent;color:var(--accent);padding:0}
.sd-k:first-child{border-left:0}
.sd-k b{font-size:29px;font-weight:600;line-height:1}
.sd-k small{font-size:11.5px;font-weight:600;color:var(--ink2);line-height:1;font-variant-numeric:tabular-nums}
.sd-k:active{background:var(--wash)}
.sd-k.done b,.sd-k.done small{opacity:.3}
.sd.pencil .sd-k b{font-size:19px;font-weight:600}
.sd-hint{font-size:12.5px;color:var(--ink2);text-align:center;margin:8px 0 0;min-height:17px}
@media (hover:hover){.sd-c:hover:not(.sel){filter:brightness(.97)}.sd-k:hover,.sd-tool:hover:not(:disabled):not([aria-pressed="true"]){background:var(--wash)}}
`;

/* ---------- the game ---------- */
export function mount(root, api) {
  api.css(CSS);
  const prefs = api.load('prefs', {level: 'Easy'});
  let level = LEVEL_NAMES.includes(prefs.level) ? prefs.level : 'Easy';
  let st = null;            // {level, puzzle, solution, cells, notes, elapsed, hints, history, sel}
  let pencil = false;
  let done = false;         // finished, waiting for the result dialog
  let busy = false;         // generating
  let alive = true;
  let runStart = null;      // performance.now() of the running timer segment, null while paused
  let genTimer = null;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const el = document.createElement('div');
  el.className = 'sd';
  el.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-act="new">New</button>
      <span class="gstat" data-lv></span>
      <span class="spacer"></span>
      <span class="gstat" data-time aria-label="Time">00:00</span>
    </div>
    <div class="sd-board" role="grid" aria-label="Sudoku board"></div>
    <div class="sd-tools">
      <button type="button" class="sd-tool" data-act="undo">${ICONS.undo}<span>Undo</span></button>
      <button type="button" class="sd-tool" data-act="erase">${ICONS.erase}<span>Erase</span></button>
      <button type="button" class="sd-tool" data-act="pencil" aria-pressed="false">${ICONS.pencil}<span>Pencil</span></button>
      <button type="button" class="sd-tool" data-act="hint">${ICONS.hint}<span>Hint</span></button>
    </div>
    <div class="sd-pad" role="group" aria-label="Numbers"></div>
    <p class="sd-hint" aria-live="polite"></p>`;
  root.append(el);
  const board = el.querySelector('.sd-board');
  const pad = el.querySelector('.sd-pad');
  const timeEl = el.querySelector('[data-time]');
  const lvEl = el.querySelector('[data-lv]');
  const hintEl = el.querySelector('.sd-hint');
  const undoBtn = el.querySelector('[data-act="undo"]');
  const pencilBtn = el.querySelector('[data-act="pencil"]');

  const cellEls = new Array(81);
  for (let b = 0; b < 9; b++) {
    const box = document.createElement('div');
    box.className = 'sd-box';
    for (let k = 0; k < 9; k++) {
      const r = ((b / 3) | 0) * 3 + ((k / 3) | 0), c = (b % 3) * 3 + (k % 3), i = r * 9 + c;
      const cell = document.createElement('button');
      cell.type = 'button'; cell.className = 'sd-c'; cell.dataset.i = i; cell.setAttribute('role', 'gridcell');
      cellEls[i] = cell; box.append(cell);
    }
    board.append(box);
  }
  const keyEls = [];
  for (let d = 1; d <= 9; d++) {
    const k = document.createElement('button');
    k.type = 'button'; k.className = 'sd-k'; k.dataset.d = d;
    k.innerHTML = `<b>${d}</b><small></small>`;
    keyEls.push(k); pad.append(k);
  }

  /* ----- timer ----- */
  const elapsed = () => (st ? st.elapsed + (runStart != null ? (performance.now() - runStart) / 1000 : 0) : 0);
  function pause() { if (runStart != null && st) { st.elapsed += (performance.now() - runStart) / 1000; runStart = null; } }
  function resume() { if (runStart == null && st && !done && !busy && document.visibilityState === 'visible') runStart = performance.now(); }
  function tick() { timeEl.textContent = fmt(elapsed()); }
  const tickTimer = setInterval(tick, 1000);

  /* ----- persistence ----- */
  function persist() {
    if (!st || done) return;
    api.save('game', {v: 1, level: st.level, puzzle: st.puzzle, solution: st.solution, cells: st.cells.join(''),
      notes: st.notes, elapsed: Math.round(elapsed() * 10) / 10, hints: st.hints, history: st.history, sel: st.sel});
  }
  function restore(s) {
    if (!s || s.v !== 1 || !LEVEL_NAMES.includes(s.level) || !/^[0-9]{81}$/.test(s.puzzle || '') ||
        !/^[1-9]{81}$/.test(s.solution || '') || !/^[0-9]{81}$/.test(s.cells || '') ||
        !Array.isArray(s.notes) || s.notes.length !== 81) return null;
    return {level: s.level, puzzle: s.puzzle, solution: s.solution, cells: [...s.cells].map(Number),
      notes: s.notes.map((n) => (n | 0) & 511), elapsed: +s.elapsed || 0, hints: s.hints | 0,
      history: Array.isArray(s.history) ? s.history.slice(-HISTORY_MAX) : [],
      sel: Number.isInteger(s.sel) && s.sel >= 0 && s.sel < 81 ? s.sel : -1};
  }

  /* ----- derived ----- */
  const isGiven = (i) => st.puzzle[i] !== '0';
  function conflicts() {
    const bad = new Uint8Array(81);
    for (const u of UNITS) {
      const seen = new Array(10).fill(-1);
      for (const i of u) {
        const v = st.cells[i];
        if (!v) continue;
        if (seen[v] >= 0) { bad[i] = 1; bad[seen[v]] = 1; } else seen[v] = i;
      }
    }
    return bad;
  }

  /* ----- render ----- */
  const prevKey = new Array(81).fill('');
  function render() {
    if (!st) return;
    const sel = st.sel;
    const selV = sel >= 0 ? st.cells[sel] : 0;
    const bad = conflicts();
    const counts = new Array(10).fill(0);
    for (let i = 0; i < 81; i++) counts[st.cells[i]]++;
    for (let i = 0; i < 81; i++) {
      const v = st.cells[i];
      const giv = isGiven(i);
      let cls = 'sd-c';
      if (v) cls += giv ? ' giv' : ' usr';
      if (sel >= 0) {
        if (i === sel) cls += ' sel';
        else if (selV && v === selV) cls += ' same';
        else if (ROW[i] === ROW[sel] || COL[i] === COL[sel] || BOX[i] === BOX[sel]) cls += ' peer';
      }
      if (bad[i] && !giv) cls += ' bad';
      const n = v ? 0 : st.notes[i];
      const hi = n && selV && (n & (1 << (selV - 1))) ? selV : 0;
      const key = `${cls}|${v}|${n}|${hi}`;
      if (key === prevKey[i]) continue;
      prevKey[i] = key;
      const c = cellEls[i];
      c.className = cls;
      if (v) c.textContent = v;
      else if (n) {
        let h = '<span class="sd-n" aria-hidden="true">';
        for (let d = 1; d <= 9; d++) h += `<i${d === hi ? ' class="hi"' : ''}>${n & (1 << (d - 1)) ? d : ''}</i>`;
        c.innerHTML = h + '</span>';
      } else c.textContent = '';
      const r = ROW[i] + 1, col = COL[i] + 1;
      c.setAttribute('aria-label', `Row ${r}, column ${col}: ${v ? v + (giv ? ', given' : '') : 'empty'}`);
    }
    for (let d = 1; d <= 9; d++) {
      const left = 9 - counts[d];
      keyEls[d - 1].classList.toggle('done', left <= 0);
      keyEls[d - 1].querySelector('small').textContent = left > 0 ? left : '✓';
      keyEls[d - 1].setAttribute('aria-label', `${d}, ${Math.max(0, left)} left`);
    }
    undoBtn.disabled = !st.history.length;
    pencilBtn.setAttribute('aria-pressed', String(pencil));
    el.classList.toggle('pencil', pencil);
    lvEl.textContent = st.level;
    hintEl.textContent = pencil ? 'Pencil on: numbers go in as small notes' : (sel < 0 ? 'Tap a square, then a number' : '');
    tick();
  }

  /* ----- moves ----- */
  // Change cells; records the previous values of every touched cell as one undo step.
  function apply(changes) {
    const step = [];
    for (const [i, v, n] of changes) {
      if (st.cells[i] === v && st.notes[i] === n) continue;
      step.push(i, st.cells[i], st.notes[i]);
      st.cells[i] = v; st.notes[i] = n;
    }
    if (!step.length) return false;
    st.history.push(step);
    if (st.history.length > HISTORY_MAX) st.history.splice(0, st.history.length - HISTORY_MAX);
    return true;
  }
  function place(i, d) {
    const changes = [[i, d, 0]];
    if (d) {
      const bit = 1 << (d - 1);
      for (const j of PEERS[i]) if (!st.cells[j] && (st.notes[j] & bit)) changes.push([j, 0, st.notes[j] & ~bit]);
    }
    return apply(changes);
  }
  function after(changed, placedAt = -1) {
    if (!changed) { render(); return; }
    persist();
    render();
    if (placedAt >= 0) { celebrate(placedAt); checkWin(); }
  }

  function input(d) {
    if (!st || done || busy) return;
    const i = st.sel;
    if (i < 0) { hintEl.textContent = 'Tap a square first'; return; }
    if (isGiven(i)) return;
    if (pencil) {
      if (st.cells[i]) { hintEl.textContent = 'Erase the number first to add notes'; return; }
      after(apply([[i, 0, st.notes[i] ^ (1 << (d - 1))]]));
      return;
    }
    if (st.cells[i] === d) { after(apply([[i, 0, 0]])); return; }
    after(place(i, d), i);
  }
  function erase() {
    if (!st || done || busy) return;
    const i = st.sel;
    if (i < 0 || isGiven(i)) return;
    after(apply([[i, 0, 0]]));
  }
  function undo() {
    if (!st || done || busy) return;
    const step = st.history.pop();
    if (!step) return;
    for (let k = step.length - 3; k >= 0; k -= 3) { st.cells[step[k]] = step[k + 1]; st.notes[step[k]] = step[k + 2]; }
    st.sel = step[0];
    persist(); render();
  }
  function hint() {
    if (!st || done || busy) return;
    let i = st.sel;
    const wrong = (j) => !isGiven(j) && st.cells[j] !== +st.solution[j];
    if (i < 0 || !wrong(i)) {
      const empty = [], bad = [];
      for (let j = 0; j < 81; j++) if (wrong(j)) (st.cells[j] ? bad : empty).push(j);
      const pool = empty.length ? empty : bad;
      if (!pool.length) return;
      i = pool[(Math.random() * pool.length) | 0];
    }
    st.sel = i;
    st.hints++;
    const changed = place(i, +st.solution[i]);
    after(changed, i);
  }
  function select(i) {
    if (!st || busy) return;
    st.sel = i;
    render();
  }
  function togglePencil(on) {
    pencil = on == null ? !pencil : !!on;
    render();
  }

  // A small pop on a row, column or box that was just completed correctly.
  function celebrate(i) {
    if (reduceMotion || !st.cells[i] || st.cells[i] !== +st.solution[i]) return;
    const units = [UNITS[ROW[i] * 3], UNITS[COL[i] * 3 + 1], UNITS[BOX[i] * 3 + 2]];
    const cells = new Set();
    for (const u of units) if (u.every((j) => st.cells[j] === +st.solution[j])) u.forEach((j) => cells.add(j));
    for (const j of cells) {
      const dist = Math.abs(ROW[j] - ROW[i]) + Math.abs(COL[j] - COL[i]);
      cellEls[j].animate?.([{transform: 'scale(1)'}, {transform: 'scale(.86)'}, {transform: 'scale(1)'}],
        {duration: 320, delay: dist * 35, easing: 'ease-out'});
    }
  }

  function checkWin() {
    if (st.cells.some((v) => !v)) return;
    if (st.cells.join('') !== st.solution) {
      hintEl.textContent = 'The grid is full, but some numbers clash. Look for the red ones.';
      return;
    }
    pause();
    const secs = Math.round(st.elapsed);
    done = true;
    const best = api.load('best', {});
    const prev = best[st.level];
    let note = '';
    if (prev == null || secs < prev) { best[st.level] = secs; api.save('best', best); if (prev != null) note = ' · New best time!'; }
    else note = ` · Best ${fmt(prev)}`;
    const h = st.hints;
    const lv = st.level;
    tick();
    // let the last digit and the pop show before the dialog covers the board
    genTimer = setTimeout(() => {
      genTimer = null;
      if (!alive) return;
      api.finish({won: true, title: 'Solved!', text: `${lv} · ${fmt(secs)}${h ? ` · ${h} hint${h > 1 ? 's' : ''}` : ''}${note}`,
        again: () => { if (alive) newGame(lv); }});
    }, reduceMotion ? 50 : 450);
  }

  /* ----- new game ----- */
  let waitEl = null;
  function newGame(lv = level, seed) {
    if (!alive) return;
    clearTimeout(genTimer);
    level = LEVEL_NAMES.includes(lv) ? lv : 'Easy';
    api.save('prefs', {level});
    busy = true; done = false; pause();
    if (!waitEl) { waitEl = document.createElement('div'); waitEl.className = 'sd-wait'; waitEl.textContent = 'Making a puzzle…'; board.append(waitEl); }
    // let the message paint before the (short) generation runs
    genTimer = setTimeout(() => {
      genTimer = null;
      if (!alive) return;
      start(generate(level, seed));
    }, 30);
  }
  function start(gen) {
    st = {level, puzzle: gen.puzzle, solution: gen.solution, cells: [...gen.puzzle].map(Number),
      notes: new Array(81).fill(0), elapsed: 0, hints: 0, history: [], sel: -1};
    busy = false; done = false; pencil = false;
    waitEl?.remove(); waitEl = null;
    prevKey.fill('');
    runStart = null; resume();
    persist(); render();
  }
  async function askNew() {
    if (busy) return;
    const running = st && !done && (st.history.length || elapsed() > 20);
    if (running && !(await api.ask({title: 'Start a new puzzle?', text: 'This puzzle will be lost.', ok: 'New puzzle', cancel: 'Keep playing'}))) return;
    if (!alive) return;
    const lv = await api.choose({title: 'New puzzle', text: 'Pick a level.', options: LEVELS.map((l) => ({label: l.name, value: l.name, hint: l.hint}))});
    if (lv && alive) newGame(lv);
  }

  /* ----- events ----- */
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || !el.contains(t)) return;
    if (t.classList.contains('sd-c')) return select(+t.dataset.i);
    if (t.classList.contains('sd-k')) return input(+t.dataset.d);
    const act = t.dataset.act;
    if (act === 'new') askNew();
    else if (act === 'undo') undo();
    else if (act === 'erase') erase();
    else if (act === 'pencil') togglePencil();
    else if (act === 'hint') hint();
  });
  function onKey(e) {
    if (document.querySelector('dialog[open]') || !st) return;
    if (e.target.closest?.('input,textarea,select')) return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z')) { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(k)) { input(+k); e.preventDefault(); }
    else if (k === 'Backspace' || k === 'Delete' || k === '0') { erase(); e.preventDefault(); }
    else if (k === 'p' || k === 'P') { togglePencil(); e.preventDefault(); }
    else if (k.startsWith('Arrow')) {
      e.preventDefault();
      let i = st.sel < 0 ? 40 : st.sel;
      let r = ROW[i], c = COL[i];
      if (st.sel >= 0) {
        if (k === 'ArrowUp') r = (r + 8) % 9; else if (k === 'ArrowDown') r = (r + 1) % 9;
        else if (k === 'ArrowLeft') c = (c + 8) % 9; else if (k === 'ArrowRight') c = (c + 1) % 9;
      }
      i = r * 9 + c;
      select(i);
    }
  }
  function onVis() {
    if (document.visibilityState === 'hidden') { pause(); persist(); } else { resume(); tick(); }
  }
  function onHide() { pause(); persist(); resume(); }
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', onHide);

  /* ----- boot ----- */
  const saved = restore(api.load('game'));
  if (saved && saved.cells.join('') !== saved.solution) { st = saved; level = st.level; resume(); render(); }
  else newGame(level);

  window.__game = {
    state: () => st && {...st, cells: st.cells.slice(), notes: st.notes.slice(), pencil, done, busy,
      elapsed: elapsed(), givens: [...st.puzzle].filter((x) => x !== '0').length},
    solution: () => st && st.solution,
    // Fill every cell correctly except one, which gets selected. Returns its index.
    solve: () => {
      if (!st) return -1;
      const changes = [];
      let last = -1;
      for (let i = 80; i >= 0; i--) if (st.cells[i] !== +st.solution[i]) { if (last < 0) last = i; else changes.push([i, +st.solution[i], 0]); }
      if (last < 0) return -1;
      changes.push([last, 0, 0]);
      apply(changes); st.sel = last; persist(); render();
      return last;
    },
    select: (r, c) => select(r * 9 + c),
    input: (d) => input(d),
    erase, undo, hint,
    pencil: (on) => togglePencil(on),
    newGame: (lv, seed) => { newGame(lv, seed); },
    ready: () => !!st && !busy,
    generate: (lv, seed) => generate(lv, seed),
    count: (puzzle) => countSolutions([...puzzle].map(Number), 2),
  };

  return {
    destroy() {
      alive = false;
      if (st && !done && !busy) { pause(); persist(); }
      clearInterval(tickTimer);
      clearTimeout(genTimer);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      delete window.__game;
    },
  };
}
