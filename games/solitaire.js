// Solitaire (Klondike patience). Tap a card and it jumps to the best legal spot; drag works too.
// State: {v, seed, draw, stock, waste, found[4], tab[7] of {id, up}, moves}. Card ids: suit letter + rank, e.g. 'H1' = ace of hearts.
export function mount(root, api) {
  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_NAME = {S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs'};
  const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RANK_NAME = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
  const HIST_MAX = 200;
  const DRAG_PX = 8;
  const rank = (id) => +id.slice(1);
  const isRed = (id) => id[0] === 'H' || id[0] === 'D';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const ALL = SUITS.flatMap((s) => RANK.slice(1).map((_, i) => s + (i + 1)));

  const SUIT_SVG = {
    H: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 21.2S2 14.8 2 8.6C2 5.5 4.4 3 7.4 3c2 0 3.7 1.1 4.6 2.9C12.9 4.1 14.6 3 16.6 3 19.6 3 22 5.5 22 8.6c0 6.2-10 12.6-10 12.6z"/></svg>',
    D: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.8Q16 7 20.2 12 16 17 12 22.2 8 17 3.8 12 8 7 12 1.8z"/></svg>',
    S: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.8S2 8.6 2 14.1C2 17 4.3 19.2 7.1 19.2c1.8 0 3.2-.8 4-2.1L10.2 22h3.6l-.9-4.9c.8 1.3 2.2 2.1 4 2.1 2.8 0 5.1-2.2 5.1-5.1C22 8.6 12 1.8 12 1.8z"/></svg>',
    C: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="12" cy="6.6" r="4.4"/><circle cx="6.6" cy="13.6" r="4.4"/><circle cx="17.4" cy="13.6" r="4.4"/><path d="M10.6 9.5h2.8l-.3 6.5.9 6h-4l.9-6z"/><circle cx="12" cy="12.4" r="2.4"/></g></svg>',
  };
  const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    new: ic('<path d="M12 5v14M5 12h14"/>'),
    undo: ic('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    hint: ic('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>'),
    recycle: ic('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 3.5v4h-4"/>'),
  };

  api.css(CSS);

  /* ---------- timers: everything goes through these so destroy() can clear it ---------- */
  const timers = new Set();
  const rafs = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const frame = (fn) => { const r = requestAnimationFrame(() => { rafs.delete(r); fn(); }); rafs.add(r); return r; };
  let dead = false;

  /* ---------- rules ---------- */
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
  function deal(seed, draw) {
    const r = rng(seed);
    const deck = ALL.slice();
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const tab = [[], [], [], [], [], [], []];
    for (let row = 0; row < 7; row++) for (let c = row; c < 7; c++) tab[c].push({id: deck.pop(), up: c === row});
    return {v: 1, seed, draw, stock: deck, waste: [], found: [[], [], [], []], tab, moves: 0};
  }
  function valid(s) {
    try {
      const ids = [...s.stock, ...s.waste, ...s.found.flat(), ...s.tab.flat().map((c) => c.id)];
      return s.tab.length === 7 && s.found.length === 4 && (s.draw === 1 || s.draw === 3) && Number.isFinite(s.moves) &&
        ids.length === 52 && new Set(ids).size === 52 && ids.every((id) => ALL.includes(id));
    } catch { return false; }
  }
  const foundCount = (s) => s.found.reduce((n, p) => n + p.length, 0);
  const isWon = (s) => foundCount(s) === 52;

  function where(s, id) {
    let k = s.stock.indexOf(id);
    if (k >= 0) return {t: 'stock', k};
    k = s.waste.indexOf(id);
    if (k >= 0) return {t: 'waste', k};
    for (let i = 0; i < 4; i++) { k = s.found[i].indexOf(id); if (k >= 0) return {t: 'found', i, k}; }
    for (let i = 0; i < 7; i++) { k = s.tab[i].findIndex((c) => c.id === id); if (k >= 0) return {t: 'tab', i, k}; }
    return null;
  }
  function movingIds(s, src) {
    if (src.t === 'waste') return s.waste.length ? [s.waste.at(-1)] : [];
    if (src.t === 'found') return s.found[src.i].length ? [s.found[src.i].at(-1)] : [];
    const run = s.tab[src.i].slice(src.k);
    return run.length && run.every((c) => c.up) ? run.map((c) => c.id) : [];
  }
  const fitsFound = (pile, id) => pile.length === 0 ? rank(id) === 1 : pile.at(-1)[0] === id[0] && rank(pile.at(-1)) === rank(id) - 1;
  function foundFor(s, id, prefer = -1) {
    if (prefer >= 0 && fitsFound(s.found[prefer], id)) return prefer;
    for (let i = 0; i < 4; i++) if (s.found[i].length && fitsFound(s.found[i], id)) return i;
    for (let i = 0; i < 4; i++) if (fitsFound(s.found[i], id)) return i;
    return -1;
  }
  function tabFits(s, id, c) {
    const col = s.tab[c];
    if (!col.length) return rank(id) === 13;
    const t = col.at(-1);
    return t.up && isRed(t.id) !== isRed(id) && rank(t.id) === rank(id) + 1;
  }
  function legal(s, src, dst, ids = movingIds(s, src)) {
    if (!ids.length || !dst) return false;
    if (dst.t === 'found') return ids.length === 1 && !(src.t === 'found' && src.i === dst.i) && fitsFound(s.found[dst.i], ids[0]);
    if (dst.t === 'tab') return !(src.t === 'tab' && src.i === dst.i) && tabFits(s, ids[0], dst.i);
    return false;
  }
  // Mutates s. Turns the newly exposed tableau card face up (automatic flip).
  function applyMove(s, src, dst) {
    const ids = movingIds(s, src);
    if (src.t === 'waste') s.waste.pop();
    else if (src.t === 'found') s.found[src.i].pop();
    else {
      const col = s.tab[src.i];
      col.splice(src.k);
      if (col.length && !col.at(-1).up) col.at(-1).up = true;
    }
    if (dst.t === 'found') s.found[dst.i].push(ids[0]);
    else s.tab[dst.i].push(...ids.map((id) => ({id, up: true})));
    s.moves++;
    return true;
  }
  function drawStock(s) {
    if (s.stock.length) {
      const n = Math.min(s.draw, s.stock.length);
      for (let i = 0; i < n; i++) s.waste.push(s.stock.pop());
    } else if (s.waste.length) {
      s.stock = s.waste.reverse();
      s.waste = [];
    } else return false;
    s.moves++;
    return true;
  }
  // Best destination for a tap: foundation first for a single card, then a column that builds,
  // then an empty column for a King that is not already at the bottom of one.
  function bestDest(s, src, ids) {
    if (!ids.length) return null;
    if (ids.length === 1 && src.t !== 'found') {
      const f = foundFor(s, ids[0]);
      if (f >= 0) return {t: 'found', i: f};
    }
    let best = null, bestScore = 0;
    for (let c = 0; c < 7; c++) {
      if (src.t === 'tab' && src.i === c) continue;
      if (!tabFits(s, ids[0], c)) continue;
      let score;
      if (s.tab[c].length) score = 3;
      else if (src.t === 'tab' && src.k === 0) continue;
      else score = 2;
      if (score > bestScore) { best = {t: 'tab', i: c}; bestScore = score; }
    }
    return best;
  }
  const firstUp = (col) => col.findIndex((c) => c.up);
  // One useful move for the Hint button, or null.
  function hintMove(s) {
    const tops = [];
    if (s.waste.length) tops.push({src: {t: 'waste'}, id: s.waste.at(-1)});
    s.tab.forEach((col, i) => { if (col.length && col.at(-1).up) tops.push({src: {t: 'tab', i, k: col.length - 1}, id: col.at(-1).id}); });
    // 1. A move that turns over a face-down card.
    for (let i = 0; i < 7; i++) {
      const col = s.tab[i], k = firstUp(col);
      if (k > 0) {
        const src = {t: 'tab', i, k}, ids = movingIds(s, src);
        const dst = ids.length === 1 && foundFor(s, ids[0]) >= 0 ? {t: 'found', i: foundFor(s, ids[0])} : bestTab(s, src, ids);
        if (dst) return {src, ids, dst};
      }
    }
    // 2. Anything onto a foundation.
    for (const t of tops) { const f = foundFor(s, t.id); if (f >= 0) return {src: t.src, ids: [t.id], dst: {t: 'found', i: f}}; }
    // 3. The waste card onto a column.
    if (s.waste.length) { const src = {t: 'waste'}, ids = movingIds(s, src), dst = bestTab(s, src, ids); if (dst) return {src, ids, dst}; }
    // 4. Empty a column when a King is waiting for one.
    const kingWaits = (s.waste.length && rank(s.waste.at(-1)) === 13) || s.tab.some((col) => col.some((c, k) => k > 0 && c.up && rank(c.id) === 13 && !(col[k - 1].up)));
    if (kingWaits) {
      for (let i = 0; i < 7; i++) {
        const col = s.tab[i];
        if (col.length && firstUp(col) === 0 && rank(col[0].id) !== 13) {
          const src = {t: 'tab', i, k: 0}, ids = movingIds(s, src), dst = bestTab(s, src, ids);
          if (dst) return {src, ids, dst};
        }
      }
    }
    return null;
  }
  function bestTab(s, src, ids) {
    for (let c = 0; c < 7; c++) {
      if ((src.t === 'tab' && src.i === c) || !tabFits(s, ids[0], c)) continue;
      if (!s.tab[c].length && src.t === 'tab' && src.k === 0) continue;
      return {t: 'tab', i: c};
    }
    return null;
  }
  // Auto-finish: one greedy step (lowest card to its foundation, else waste to a column, else draw).
  function autoStep(s) {
    let best = null;
    const consider = (src, id) => { const f = foundFor(s, id); if (f >= 0 && (!best || rank(id) < best.r)) best = {src, dst: {t: 'found', i: f}, r: rank(id)}; };
    if (s.waste.length) consider({t: 'waste'}, s.waste.at(-1));
    s.tab.forEach((col, i) => { if (col.length && col.at(-1).up) consider({t: 'tab', i, k: col.length - 1}, col.at(-1).id); });
    if (best) return best;
    if (s.waste.length) { const src = {t: 'waste'}, dst = bestTab(s, src, movingIds(s, src)); if (dst) return {src, dst}; }
    if (s.stock.length || s.waste.length) return {draw: true};
    return null;
  }
  const applyStep = (s, st) => st.draw ? drawStock(s) : applyMove(s, st.src, st.dst);
  function canAutoFinish(s) {
    if (isWon(s) || !s.tab.every((col) => col.every((c) => c.up))) return false;
    const t = clone(s);
    let idle = 0;
    for (let n = 0; n < 3000; n++) {
      if (isWon(t)) return true;
      const st = autoStep(t);
      if (!st) return false;
      if (st.draw) { if (++idle > 2 * (t.stock.length + t.waste.length) + 6) return false; } else idle = 0;
      applyStep(t, st);
    }
    return false;
  }

  /* ---------- state and persistence ---------- */
  const prefs = api.load('prefs', {draw: 1});
  if (prefs.draw !== 1 && prefs.draw !== 3) prefs.draw = 1;
  let state, hist = [], busy = false, won = false;
  const saved = api.load('game');
  if (saved && valid(saved.state) && !isWon(saved.state)) {
    state = saved.state;
    hist = Array.isArray(saved.hist) ? saved.hist.filter(valid).slice(-HIST_MAX) : [];
  } else {
    state = deal(newSeed(), prefs.draw);
  }
  function newSeed() { return Math.floor(Math.random() * 2147483647); }
  function persist() { if (!won) api.save('game', {v: 1, state, hist}); }

  /* ---------- DOM ---------- */
  root.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-a="new">${ICON.new}New</button>
      <button type="button" class="btn" data-a="undo">${ICON.undo}Undo</button>
      <button type="button" class="btn" data-a="hint">${ICON.hint}Hint</button>
      <button type="button" class="btn primary" data-a="auto" hidden>Auto-finish</button>
      <span class="spacer"></span>
      <span class="gstat" data-a="stat"></span>
    </div>
    <div class="sol notrans" aria-label="Solitaire table"></div>`;
  const $a = (a) => root.querySelector(`[data-a="${a}"]`);
  const board = root.querySelector('.sol');
  const slots = {};
  const addSlot = (name, label) => {
    const el = document.createElement('div');
    el.className = 'sol-slot'; el.dataset.slot = name;
    el.innerHTML = label;
    board.append(el); slots[name] = el;
  };
  addSlot('stock', `<span class="sol-recycle">${ICON.recycle}</span>`);
  for (let i = 0; i < 4; i++) addSlot('f' + i, '<span class="sol-mark">A</span>');
  for (let i = 0; i < 7; i++) addSlot('t' + i, '<span class="sol-mark">K</span>');
  const els = {};
  for (const id of ALL) {
    const el = document.createElement('div');
    el.className = 'pc' + (isRed(id) ? ' red' : '') + (rank(id) > 10 ? ' face' : '');
    el.dataset.id = id;
    el.innerHTML = `<span class="pc-tl"><b>${RANK[rank(id)]}</b>${SUIT_SVG[id[0]]}</span><span class="pc-big">${SUIT_SVG[id[0]]}</span>`;
    board.append(el); els[id] = el;
  }

  /* ---------- geometry ---------- */
  let G = null;
  function measure() {
    const bw = board.clientWidth || 380;
    const gap = bw < 500 ? 5 : 10;
    const cw = Math.max(36, Math.min(100, Math.floor((bw - 6 * gap) / 7)));
    const g = Math.min(18, Math.floor((bw - 7 * cw) / 6));
    const ch = Math.round(cw * 1.4);
    const rowGap = Math.round(ch * 0.18);
    const tabY = ch + rowGap;
    const top = board.getBoundingClientRect().top + window.scrollY;
    G = {
      cw, ch, gap: g, x0: Math.floor((bw - (7 * cw + 6 * g)) / 2), tabY, rowGap,
      fd: Math.round(ch * 0.15), fu: Math.round(ch * 0.42), minFd: Math.max(3, Math.round(ch * 0.06)), minFu: Math.round(ch * 0.22),
      avail: Math.max(ch * 3, window.innerHeight - top - tabY - 12),
      fan: Math.round(cw * 0.5),
    };
    board.style.setProperty('--cw', cw + 'px');
    board.style.setProperty('--ch', ch + 'px');
  }
  const colX = (i) => G.x0 + i * (G.cw + G.gap);
  function colOffsets(col) {
    const nd = col.slice(0, -1).filter((c) => !c.up).length;
    const nu = Math.max(0, col.length - 1 - nd);
    let fd = G.fd, fu = G.fu;
    if (G.ch + nd * fd + nu * fu > G.avail) {
      fd = G.minFd;
      if (nu && G.ch + nd * fd + nu * fu > G.avail) fu = Math.max(G.minFu, Math.floor((G.avail - G.ch - nd * fd) / nu));
    }
    return {fd, fu};
  }
  // id -> {x, y, z, up, pile}; also the tableau height.
  function computeLayout(s) {
    const L = {};
    s.stock.forEach((id, k) => { L[id] = {x: colX(0), y: 0, z: 10 + k, up: false, pile: 'stock'}; });
    const n = s.waste.length, v = s.draw === 3 ? Math.min(3, n) : 1;
    s.waste.forEach((id, k) => { const j = k - (n - v); L[id] = {x: colX(1) + (j > 0 ? j * G.fan : 0), y: 0, z: 10 + k, up: true, pile: 'waste'}; });
    s.found.forEach((p, i) => p.forEach((id, k) => { L[id] = {x: colX(3 + i), y: 0, z: 10 + k, up: true, pile: 'f' + i}; }));
    let maxH = G.ch;
    s.tab.forEach((col, i) => {
      const {fd, fu} = colOffsets(col);
      let y = G.tabY;
      col.forEach((c, k) => {
        L[c.id] = {x: colX(i), y, z: 10 + k, up: c.up, pile: 't' + i};
        if (k < col.length - 1) y += c.up ? fu : fd;
      });
      maxH = Math.max(maxH, y - G.tabY + G.ch);
    });
    return {L, height: G.tabY + maxH + 6};
  }

  /* ---------- render ---------- */
  let pos = {};
  let prevPile = {};
  let prevUp = {};
  let first = true;
  function render() {
    if (dead) return;
    updateBar();
    measure();
    const {L, height} = computeLayout(state);
    board.style.height = height + 'px';
    slots.stock.style.transform = `translate(${colX(0)}px,0)`;
    for (let i = 0; i < 4; i++) slots['f' + i].style.transform = `translate(${colX(3 + i)}px,0)`;
    for (let i = 0; i < 7; i++) slots['t' + i].style.transform = `translate(${colX(i)}px,${G.tabY}px)`;
    slots.stock.classList.toggle('can-recycle', !state.stock.length && state.waste.length > 0);
    const bumped = [];
    for (const id of ALL) {
      const p = L[id], el = els[id];
      if (!p) { el.hidden = true; continue; }
      el.hidden = false;
      el.style.transform = `translate(${p.x}px,${p.y}px)`;
      const moved = !first && prevPile[id] !== p.pile;
      el.style.zIndex = moved ? 300 + p.z : p.z;
      if (moved) bumped.push(id);
      if (first || el.classList.contains('down') === p.up) {
        el.classList.toggle('down', !p.up);
        el.setAttribute('aria-label', p.up ? `${RANK_NAME[rank(id)]} of ${SUIT_NAME[id[0]]}` : 'Face-down card');
        if (p.up && !first && prevUp[id] === false) { el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); }
      }
      prevPile[id] = p.pile; prevUp[id] = p.up;
    }
    pos = L;
    if (bumped.length) later(() => { for (const id of bumped) if (pos[id] && !els[id].classList.contains('drag')) els[id].style.zIndex = pos[id].z; }, 190);
    if (first) { first = false; frame(() => frame(() => board.classList.remove('notrans'))); }
  }
  function updateBar() {
    const m = state.moves;
    $a('stat').textContent = `${m} ${m === 1 ? 'move' : 'moves'}`;
    $a('stat').title = `Draw ${state.draw}`;
    $a('undo').disabled = !hist.length || busy || won;
    const auto = !busy && !won && canAutoFinish(state);
    $a('auto').hidden = !auto;
    $a('hint').hidden = auto;
    $a('hint').disabled = busy || won;
    $a('new').disabled = busy && !won;
  }

  /* ---------- effects ---------- */
  function shake(targets) {
    for (const el of targets) {
      if (!el) continue;
      el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
      later(() => el.classList.remove('shake'), 340);
    }
  }
  let hintEls = [];
  function highlight(list) {
    for (const el of hintEls) el.classList.remove('hl');
    hintEls = list.filter(Boolean);
    for (const el of hintEls) el.classList.add('hl');
    const mine = hintEls;
    later(() => { for (const el of mine) el.classList.remove('hl'); if (hintEls === mine) hintEls = []; }, 1600);
  }
  // The element standing for a destination: its top card, else its empty slot.
  function dstEl(dst) {
    if (dst.t === 'found') { const p = state.found[dst.i]; return p.length ? els[p.at(-1)] : slots['f' + dst.i]; }
    const col = state.tab[dst.i];
    return col.length ? els[col.at(-1).id] : slots['t' + dst.i];
  }

  /* ---------- actions ---------- */
  function commit(fn) {
    if (busy || won) return false;
    const before = clone(state);
    if (!fn(state)) return false;
    hist.push(before);
    if (hist.length > HIST_MAX) hist.splice(0, hist.length - HIST_MAX);
    after();
    return true;
  }
  function after() {
    render();
    if (isWon(state)) win(); else persist();
  }
  function tapStock() {
    if (busy || won) return;
    if (!state.stock.length && !state.waste.length) { shake([slots.stock]); return; }
    commit(drawStock);
  }
  function onTap(id) {
    if (busy || won) return;
    if (id === 'stock') return tapStock();
    const loc = where(state, id);
    if (!loc) return;
    if (loc.t === 'stock') return tapStock();
    let src;
    if (loc.t === 'waste') src = {t: 'waste'};
    else if (loc.t === 'found') {
      if (loc.k !== state.found[loc.i].length - 1) return shake([els[id]]);
      src = {t: 'found', i: loc.i};
    } else {
      const col = state.tab[loc.i];
      if (!col[loc.k].up) {
        if (loc.k === col.length - 1) commit((s) => { s.tab[loc.i][loc.k].up = true; return true; });
        else shake([els[id]]);
        return;
      }
      src = {t: 'tab', i: loc.i, k: loc.k};
    }
    const ids = movingIds(state, src);
    const dst = bestDest(state, src, ids);
    if (!dst) return shake(ids.map((x) => els[x]));
    commit((s) => applyMove(s, src, dst));
  }
  function undo() {
    if (busy || won || !hist.length) return;
    state = hist.pop();
    render(); persist();
  }
  function hint() {
    if (busy || won) return;
    const h = hintMove(state);
    if (h) { highlight([...h.ids.map((x) => els[x]), dstEl(h.dst)]); return; }
    if (state.stock.length || state.waste.length) {
      highlight([state.stock.length ? els[state.stock.at(-1)] : slots.stock]);
      api.toast(state.stock.length ? 'Nothing to move. Draw from the stock.' : 'Nothing to move. Tap the stock to turn the pile over.');
    } else api.toast('No moves left. Undo a few moves or start a new game.');
  }
  function autoFinish() {
    if (busy || won || !canAutoFinish(state)) return false;
    hist.push(clone(state));
    if (hist.length > HIST_MAX) hist.splice(0, hist.length - HIST_MAX);
    busy = true;
    const tick = () => {
      if (dead) return;
      const st = autoStep(state);
      if (!st) { busy = false; after(); return; }
      applyStep(state, st);
      if (isWon(state)) { busy = false; after(); return; }
      render();
      later(tick, st.draw ? 120 : 85);
    };
    render();
    tick();
    return true;
  }
  function win() {
    won = true;
    api.save('game', null);
    updateBar();
    later(() => {
      if (dead) return;
      api.finish({won: true, title: 'You won!', text: `${state.moves} moves`, again: playAgain});
    }, 520);
  }

  function startNew(draw, seed = newSeed()) {
    prefs.draw = draw;
    api.save('prefs', {draw});
    api.save('game', null);
    state = deal(seed, draw);
    hist = []; busy = false; won = false;
    for (const el of hintEls) el.classList.remove('hl');
    hintEls = [];
    // Deal animation: every card starts on the stock, then flies to its place.
    measure();
    board.classList.add('notrans');
    for (const id of ALL) {
      els[id].hidden = false;
      els[id].classList.add('down');
      els[id].style.transform = `translate(${colX(0)}px,0)`;
      els[id].style.zIndex = 10;
      prevUp[id] = false; prevPile[id] = 'stock';
    }
    void board.offsetWidth;
    board.classList.remove('notrans');
    let n = 0;
    state.tab.forEach((col) => col.forEach((c) => { els[c.id].style.transitionDelay = `${Math.min(n++, 27) * 14}ms`; }));
    render();
    later(() => { for (const id of ALL) els[id].style.transitionDelay = ''; }, 600);
  }
  const chooseDraw = () => api.choose({
    title: 'New game', text: 'How many cards to turn from the stock?',
    options: [
      {label: 'Draw 1', value: 1, hint: 'Easier: turn one card at a time'},
      {label: 'Draw 3', value: 3, hint: 'Classic: turn three cards at a time'},
    ],
  });
  async function onNew() {
    if (busy && !won) return;
    if (!won && state.moves > 0) {
      const ok = await api.ask({title: 'Start a new game?', text: 'The game you are playing will be lost.', ok: 'New game'});
      if (!ok || dead) return;
    }
    const d = await chooseDraw();
    if (d == null || dead) return;
    startNew(d);
  }
  async function playAgain() {
    if (dead) return;
    const d = await chooseDraw();
    if (dead) return;
    startNew(d ?? prefs.draw);
  }

  $a('new').onclick = onNew;
  $a('undo').onclick = undo;
  $a('hint').onclick = hint;
  $a('auto').onclick = autoFinish;

  /* ---------- pointer input: tap first, drag when it moves more than DRAG_PX ---------- */
  let press = null;
  let tgtEl = null;
  function dragSrc(id) {
    const loc = where(state, id);
    if (!loc) return null;
    if (loc.t === 'waste') return loc.k === state.waste.length - 1 ? {t: 'waste'} : null;
    if (loc.t === 'found') return loc.k === state.found[loc.i].length - 1 ? {t: 'found', i: loc.i} : null;
    if (loc.t === 'tab') { const src = {t: 'tab', i: loc.i, k: loc.k}; return movingIds(state, src).length ? src : null; }
    return null;
  }
  function onDown(e) {
    if (press || busy || won) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t = e.target.closest('[data-id],[data-slot]');
    if (!t || !board.contains(t)) return;
    press = {pid: e.pointerId, x: e.clientX, y: e.clientY, id: t.dataset.id || null, slot: t.dataset.slot || null, drag: false};
    press.src = press.id ? dragSrc(press.id) : null;
    try { board.setPointerCapture(e.pointerId); } catch { /* capture is a nicety */ }
  }
  function dropTarget(p, dx, dy) {
    const cx = p.base[0].x + dx + G.cw / 2, cy = p.base[0].y + dy + G.ch / 2;
    const cols = [0, 1, 2, 3, 4, 5, 6].map((c) => ({c, d: Math.abs(colX(c) + G.cw / 2 - cx)})).filter((o) => o.d < G.cw).sort((a, b) => a.d - b.d);
    if (!cols.length) return null;
    if (cy < G.tabY - G.rowGap / 2) {
      if (p.ids.length !== 1) return null;
      const f = cols.find((o) => o.c >= 3);
      if (!f) return null;
      const i = foundFor(state, p.ids[0], f.c - 3);
      return {t: 'found', i: i >= 0 ? i : f.c - 3};
    }
    const ok = cols.find((o) => legal(state, p.src, {t: 'tab', i: o.c}, p.ids));
    return {t: 'tab', i: (ok || cols[0]).c};
  }
  function setTarget(el) {
    if (tgtEl === el) return;
    if (tgtEl) tgtEl.classList.remove('tgt');
    tgtEl = el;
    if (el) el.classList.add('tgt');
  }
  function onMove(e) {
    if (!press || e.pointerId !== press.pid) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.drag) {
      if (!press.src || Math.hypot(dx, dy) < DRAG_PX) return;
      press.drag = true;
      press.ids = movingIds(state, press.src);
      press.base = press.ids.map((id) => ({...pos[id]}));
      press.ids.forEach((id, j) => { els[id].classList.add('drag'); els[id].style.zIndex = 1000 + j; });
    }
    e.preventDefault();
    press.ids.forEach((id, j) => { els[id].style.transform = `translate(${press.base[j].x + dx}px,${press.base[j].y + dy}px)`; });
    const dst = dropTarget(press, dx, dy);
    setTarget(dst && legal(state, press.src, dst, press.ids) ? dstEl(dst) : null);
  }
  function endDrag(p, dx, dy) {
    setTarget(null);
    for (const id of p.ids) els[id].classList.remove('drag');
    const dst = dx == null ? null : dropTarget(p, dx, dy);
    if (dst && legal(state, p.src, dst, p.ids) && commit((s) => applyMove(s, p.src, dst))) return;
    render();
    // Snap back above the neighbours, then settle into the stack.
    for (const id of p.ids) if (pos[id]) els[id].style.zIndex = 300 + pos[id].z;
    later(() => { for (const id of p.ids) if (pos[id] && !els[id].classList.contains('drag')) els[id].style.zIndex = pos[id].z; }, 190);
  }
  function onUp(e) {
    if (!press || e.pointerId !== press.pid) return;
    const p = press; press = null;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (p.drag) { endDrag(p, dx, dy); return; }
    if (Math.hypot(dx, dy) >= 24) return;
    if (p.id) onTap(p.id);
    else if (p.slot === 'stock') tapStock();
  }
  function onCancel(e) {
    if (!press || e.pointerId !== press.pid) return;
    const p = press; press = null;
    if (p.drag) endDrag(p);
  }
  const noMenu = (e) => e.preventDefault();
  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);
  board.addEventListener('contextmenu', noMenu);
  const onResize = () => { if (press?.drag) return; board.classList.add('notrans'); render(); frame(() => board.classList.remove('notrans')); };
  window.addEventListener('resize', onResize);

  render();

  /* ---------- test hook ---------- */
  window.__game = {
    state: () => clone(state),
    newGame: (seed, draw) => startNew(draw === 3 ? 3 : draw === 1 ? 1 : prefs.draw, seed ?? newSeed()),
    tap: (id) => onTap(id),
    undo, hint, autoFinish,
    hintMove: () => hintMove(state),
    autoFinishable: () => canAutoFinish(state),
    histLength: () => hist.length,
    busy: () => busy || won,
    _setState: (s) => { state = clone(s); hist = []; busy = false; won = false; render(); persist(); },
  };

  return {
    destroy() {
      dead = true;
      press = null;
      window.removeEventListener('resize', onResize);
      for (const t of timers) clearTimeout(t);
      timers.clear();
      for (const r of rafs) cancelAnimationFrame(r);
      rafs.clear();
      delete window.__game;
    },
  };
}

const CSS = `
.game[data-game="solitaire"]{padding-bottom:16px}
.sol{position:relative;margin-top:2px;touch-action:manipulation;
  --pc-red:var(--ml-red-600);--pc-back:var(--accent);--pc-line:color-mix(in srgb,var(--surface) 22%,transparent);
  --pc-edge:color-mix(in srgb,var(--ink) 16%,var(--ring));--pc-face:var(--surface)}
@media (prefers-color-scheme: dark){
  :root:where(:not([data-theme="light"])) .sol{--pc-red:var(--ml-red-400);--pc-back:color-mix(in srgb,var(--accent) 22%,var(--ml-violet-900));
    --pc-line:color-mix(in srgb,var(--accent) 22%,transparent);--pc-edge:var(--ml-gray-600);--pc-face:var(--ml-bg-subtle)}
}
:root[data-theme="dark"] .sol{--pc-red:var(--ml-red-400);--pc-back:color-mix(in srgb,var(--accent) 22%,var(--ml-violet-900));
  --pc-line:color-mix(in srgb,var(--accent) 22%,transparent);--pc-edge:var(--ml-gray-600);--pc-face:var(--ml-bg-subtle)}
.sol-slot,.pc{position:absolute;left:0;top:0;width:var(--cw);height:var(--ch);border-radius:calc(var(--cw) * .12)}
.sol-slot{border:1.5px dashed color-mix(in srgb,var(--ink2) 40%,transparent);display:grid;place-items:center;color:color-mix(in srgb,var(--ink2) 45%,transparent)}
.sol-mark{font-weight:800;font-size:calc(var(--cw) * .4)}
.sol-slot[data-slot="stock"]{cursor:pointer}
.sol-recycle{display:none;width:calc(var(--cw) * .5);height:calc(var(--cw) * .5);color:var(--ink2)}
.sol-recycle svg{width:100%;height:100%}
.sol-slot.can-recycle .sol-recycle{display:block}
.sol-slot.can-recycle{border-style:solid;border-color:color-mix(in srgb,var(--ink2) 35%,transparent)}
.pc{background:var(--pc-face);border:1px solid var(--pc-edge);box-shadow:0 1px 2px var(--ml-shadow);color:var(--ink);overflow:hidden;cursor:pointer;
  touch-action:none;transition:transform .15s ease-out,box-shadow .15s;will-change:transform}
.pc.red{color:var(--pc-red)}
.pc-tl{position:absolute;left:calc(var(--cw) * .06);top:calc(var(--cw) * .02);display:flex;align-items:center;gap:calc(var(--cw) * .02);line-height:1.2}
.pc-tl b{font-size:calc(var(--cw) * .36);font-weight:800;letter-spacing:-.05em;font-variant-numeric:tabular-nums}
.pc-tl svg{width:calc(var(--cw) * .28);height:calc(var(--cw) * .28);flex:none}
.pc-big{position:absolute;right:calc(var(--cw) * .07);bottom:calc(var(--cw) * .07);width:calc(var(--cw) * .5);height:calc(var(--cw) * .5)}
.pc-big svg{width:100%;height:100%;display:block}
.pc.face .pc-big{opacity:.85}
.pc.face{background:linear-gradient(to bottom,var(--pc-face) 34%,color-mix(in srgb,var(--accent) 9%,var(--pc-face)))}
.pc.down{border-color:color-mix(in srgb,var(--pc-back) 70%,var(--ink));
  background:repeating-linear-gradient(45deg,var(--pc-line) 0 1.5px,transparent 1.5px 6px),repeating-linear-gradient(-45deg,var(--pc-line) 0 1.5px,transparent 1.5px 6px),var(--pc-back);
  box-shadow:inset 0 0 0 2px var(--pc-back),inset 0 0 0 3px var(--pc-line),0 1px 2px var(--ml-shadow)}
.pc.down>*{visibility:hidden}
.pc.drag{transition:none!important;box-shadow:0 10px 24px var(--ml-shadow)}
.pc.hl,.pc.tgt{box-shadow:0 0 0 3px var(--accent),0 4px 12px var(--ml-shadow)}
.sol-slot.hl,.sol-slot.tgt{border:2.5px solid var(--accent)}
.pc.shake,.sol-slot.shake{animation:sol-shake .32s ease-in-out}
.pc.flip{animation:sol-flip .16s ease-out}
.sol.notrans .pc{transition:none}
@keyframes sol-shake{0%,100%{translate:0 0}20%{translate:-5px 0}40%{translate:5px 0}60%{translate:-3px 0}80%{translate:3px 0}}
@keyframes sol-flip{from{scale:.15 1}to{scale:1 1}}
@media (prefers-reduced-motion: reduce){.pc{transition-duration:.01s}.pc.flip,.pc.shake{animation:none}}
`;
