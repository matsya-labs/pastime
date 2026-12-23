// Lane Race: dodge the traffic on 2 or 3 lanes, drawn in blocks like the old handheld games.
// Game contract: see README.md. The canvas, the loop and pause come from arcade.js.
import {makeStage, hearts, PAUSE_SVG} from '../arcade.js';

const CAR_H = 4, MAX_SPEED = 9, WAVES_PER_SPEED = 10;
const CAR = ['.#.', '###', '.#.', '#.#']; // every car, 3 × 4 blocks
const COLOURS = [2, 8, 4, 7, 5];          // --ml-label-N of the traffic
const MODES = {
  2: {label: '2 lanes', hint: 'Left or right, nothing else'},
  3: {label: '3 lanes', hint: 'Two cars can come side by side'},
};
const cols = (lanes) => lanes * 4 + 3;    // wall, gap, then a car and a gap per lane, wall
const laneX = (l) => 2 + l * 4;

const CSS = `
.rc-keys{display:grid;grid-template-columns:1fr .8fr 1fr;gap:10px;margin:12px auto 0;max-width:460px}
.rc-keys button{min-height:76px;border-radius:18px;border:1px solid var(--line);background:var(--surface);display:grid;place-items:center;align-content:center;gap:2px;
  font-size:12.5px;font-weight:650;color:var(--ink2);touch-action:none}
.rc-keys svg{width:30px;height:30px;color:var(--ink)}
.rc-keys button.on,.rc-keys button:active{background:var(--wash);border-color:var(--accent)}
`;
const arrow = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export function mount(root, api) {
  api.css(CSS);
  root.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-a="new">New</button>
      <button type="button" class="btn" data-a="pause" aria-label="Pause">${PAUSE_SVG}</button>
      <span class="spacer"></span>
      <span class="gstat rc-lives"></span><span class="gstat rc-speed"></span><span class="gstat ar-stat rc-score"></span>
    </div>
    <div class="rc-host"></div>
    <div class="rc-keys">
      <button type="button" data-k="left" aria-label="Left">${arrow('M15 5l-7 7 7 7')}</button>
      <button type="button" data-k="boost" aria-label="Boost, hold">${arrow('M6 12l6-6 6 6M6 18l6-6 6 6')}Boost</button>
      <button type="button" data-k="right" aria-label="Right">${arrow('M9 5l7 7-7 7')}</button>
    </div>`;
  const q = (s) => root.querySelector(s);
  let ROWS = 20, MINE = 15; // rows of the road, top row of the player's car; set by road()
  let S, busy = false, destroyed = false, timer = 0, clock = 0, boost = false, boostBy = null;

  const stage = makeStage({api, host: q('.rc-host'), w: 11, h: ROWS, below: 104, step, draw, onPause: () => { setBoost(false); persist(); }});

  /* ---------- state ---------- */
  // Three lanes make narrower blocks, so a longer road fits the same screen.
  function road(lanes) { ROWS = lanes === 3 ? 26 : 20; MINE = ROWS - CAR_H - 1; stage.size(cols(lanes), ROWS); }
  function persist() {
    if (!S || S.over || destroyed) return;
    api.save('game', S.started ? {v: 1, ...S} : null);
  }
  function newGame(lanes = 2, speed = 1) {
    if (destroyed) return;
    clearTimeout(timer);
    lanes = MODES[lanes] ? +lanes : 2;
    S = {lanes, from: speed, speed, lane: lanes === 3 ? 1 : 0, lives: 3, score: 0, waves: 0, cars: [], next: 3, road: 0, crash: 0, started: false, over: false};
    clock = 0;
    api.save('prefs', {lanes, speed}); api.save('game', null);
    road(lanes);
    stats();
    stage.pause(MODES[lanes].label, 'Tap to start. Then tap the left or right half to change lane.');
  }
  function restore(g) {
    if (!g || g.v !== 1 || !MODES[g.lanes] || !Array.isArray(g.cars) || !(g.lives >= 1) || !(g.lane >= 0 && g.lane < g.lanes)
      || !(g.speed >= 1 && g.speed <= MAX_SPEED) || !Number.isFinite(g.score) || !g.cars.every((c) => c.lane >= 0 && c.lane < g.lanes && Number.isFinite(c.y))) return false;
    S = g; clock = 0;
    road(S.lanes);
    stats();
    stage.pause('Welcome back', 'Tap to go on');
    return true;
  }
  function stats() {
    q('.rc-lives').innerHTML = hearts(S.lives);
    q('.rc-speed').textContent = `Speed ${S.speed}`;
    q('.rc-score').textContent = S.score;
  }

  /* ---------- the world: everything moves one block at a time ---------- */
  const tickTime = () => (0.17 - (S.speed - 1) * 0.0135) / (boost ? 2.2 : 1);
  // Free rows between two waves: always enough to cross every lane, more at high speed.
  const gap = () => (S.lanes === 3 ? 8 : 6) + Math.floor(S.speed / 3);
  function step(dt) {
    if (S.over) return;
    if (S.crash > 0) {
      S.crash -= dt;
      if (S.crash <= 0) afterCrash();
      return;
    }
    S.started = true;
    clock += dt;
    if (clock < tickTime()) return;
    clock = 0;
    tick();
  }
  function tick() {
    S.road = (S.road + 1) % 4;
    for (const c of S.cars) c.y++;
    const passed = S.cars.filter((c) => c.y >= ROWS);
    if (passed.length) {
      S.cars = S.cars.filter((c) => c.y < ROWS);
      S.score += passed.length * 10;
      S.waves++;
      S.speed = Math.min(MAX_SPEED, S.from + Math.floor(S.waves / WAVES_PER_SPEED));
      stats();
    }
    if (--S.next <= 0) {
      const lanes = [...Array(S.lanes).keys()].sort(() => Math.random() - 0.5);
      const n = S.lanes === 3 && Math.random() < 0.55 ? 2 : 1; // one lane is always free
      for (const lane of lanes.slice(0, n)) S.cars.push({lane, y: -CAR_H, c: COLOURS[Math.floor(Math.random() * COLOURS.length)]});
      S.next = CAR_H + gap();
    }
    hitTest();
  }
  function hitTest() {
    if (S.cars.some((c) => c.lane === S.lane && c.y + CAR_H > MINE && c.y < MINE + CAR_H)) {
      S.crash = 1; S.lives--; stats(); setBoost(false);
      navigator.vibrate?.(120);
    }
  }
  function afterCrash() {
    S.crash = 0; S.cars = []; S.next = 3; clock = 0;
    if (S.lives > 0) { persist(); return; }
    S.over = true;
    const {score, lanes, from, speed} = S;
    const best = api.load('best', {}) || {}, prev = best[lanes] || 0, isBest = score > prev;
    if (isBest) { best[lanes] = score; api.save('best', best); }
    api.save('game', null);
    stage.stop();
    timer = setTimeout(() => api.finish({won: isBest, icon: isBest ? '🏆' : '🏁', count: false, title: isBest ? 'New best!' : 'Game over', again: () => newGame(lanes, from),
      text: `${score} points · speed ${speed} · ${lanes} lanes${isBest ? '' : ` · best ${prev}`}`}), 300);
  }
  function steer(d) {
    if (!stage.running || S.crash > 0 || S.over) return;
    const to = S.lane + d;
    if (to < 0 || to >= S.lanes) return;
    S.lane = to;
    hitTest();
  }
  function setBoost(on, by = null) {
    if (boost !== on) q('[data-k="boost"]').classList.toggle('on', on);
    boost = on; boostBy = on ? by : null;
  }

  /* ---------- drawing: a block is a frame with a filled heart, like an old LCD ---------- */
  function block(st, x, y, name) {
    const col = st.colour(name);
    st.sprite(name, x, y, 1, 1, (g) => {
      st.glow(g, col, 0.35);
      g.strokeStyle = col; g.lineWidth = 0.09; g.strokeRect(0.09, 0.09, 0.82, 0.82);
      g.fillStyle = col; g.fillRect(0.24, 0.24, 0.52, 0.52);
    });
  }
  function car(st, lane, y, name) {
    CAR.forEach((row, r) => { if (y + r >= 0 && y + r < ROWS) [...row].forEach((ch, c) => { if (ch === '#') block(st, laneX(lane) + c, y + r, name); }); });
  }
  function draw(c, st) {
    if (!S) return;
    const w = cols(S.lanes);
    c.globalAlpha = st.neon ? 0.09 : 0.07; // the unlit blocks of the display
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < w; x++) {
      st.sprite('off', x, y, 1, 1, (g) => { g.fillStyle = st.colour('--ink'); g.fillRect(0.09, 0.09, 0.82, 0.82); });
    }
    c.globalAlpha = 1;
    for (let y = 0; y < ROWS; y++) if ((y - S.road + 4) % 4 !== 0) { block(st, 0, y, '--ml-accent'); block(st, w - 1, y, '--ml-accent'); }
    for (const o of S.cars) car(st, o.lane, o.y, `--ml-label-${o.c}`);
    if (S.crash > 0) { if (Math.floor(S.crash * 8) % 2) car(st, S.lane, MINE, '--ml-danger'); }
    else car(st, S.lane, MINE, st.neon ? '--ml-active' : '--ink');
  }

  /* ---------- input ---------- */
  q('.rc-host').addEventListener('pointerdown', (e) => {
    if (e.target.closest('.ar-over')) return;
    const r = e.currentTarget.getBoundingClientRect();
    steer(e.clientX < r.left + r.width / 2 ? -1 : 1);
  });
  root.querySelectorAll('.rc-keys button').forEach((b) => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => {
      if (k === 'boost') { if (stage.running) setBoost(true, e.pointerId); } else steer(k === 'left' ? -1 : 1);
    });
    b.addEventListener('click', (e) => { if (e.detail === 0 && k !== 'boost') steer(k === 'left' ? -1 : 1); }); // keyboard and screen reader
  });
  const lift = (e) => { if (boostBy !== null && e.pointerId === boostBy) setBoost(false); };
  window.addEventListener('pointerup', lift); window.addEventListener('pointercancel', lift);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  function keydown(e) {
    if (document.querySelector('#dlg').open) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); if (!e.repeat) steer(e.key === 'ArrowLeft' ? -1 : 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (stage.running) setBoost(true); }
    else if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); togglePause(); }
    else if (e.key === 'p' || e.key === 'Escape') togglePause();
  }
  const keyup = (e) => { if (e.key === 'ArrowUp') setBoost(false); };
  document.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup);

  function togglePause() { if (S.over || busy) return; if (stage.running) stage.pause(); else stage.play(); }
  async function onNew() {
    if (busy || S.over) return;
    busy = true;
    try {
      if (stage.running) stage.pause();
      if (S.started && !await api.ask({title: 'Start a new game?', text: 'This game will be lost.', ok: 'New game', cancel: 'Keep playing'})) return;
      if (destroyed) return;
      const best = api.load('best', {}) || {};
      const pick = await api.choose({title: 'New game', text: `The speed goes up every ${WAVES_PER_SPEED} rows of cars.`, options: Object.entries(MODES).flatMap(([lanes, m]) => [
        {label: m.label, value: [lanes, 1], hint: m.hint + (best[lanes] ? ` · best ${best[lanes]}` : '')},
        {label: `${m.label}, fast start`, value: [lanes, 5], hint: 'Begins at speed 5'}])});
      if (pick) newGame(...pick);
    } finally { busy = false; }
  }
  q('[data-a="new"]').addEventListener('click', (e) => { e.currentTarget.blur(); onNew(); });
  q('[data-a="pause"]').addEventListener('click', (e) => { e.currentTarget.blur(); togglePause(); });
  window.addEventListener('pagehide', persist);

  /* ---------- start ---------- */
  const prefs = api.load('prefs', {}) || {};
  if (!restore(api.load('game'))) newGame(prefs.lanes, prefs.speed >= 1 && prefs.speed <= MAX_SPEED ? prefs.speed : 1);

  window.__game = {
    state: () => JSON.parse(JSON.stringify({...S, boost, tick: tickTime(), running: stage.running})),
    set: (o) => { Object.assign(S, o); stats(); stage.render(); },
    newGame, steer, tick, get MINE() { return MINE; },
    run: (sec) => { for (let i = 0; i < sec * 120 && !S.over; i++) step(1 / 120); stage.render(); },
  };
  return {
    destroy() {
      persist(); destroyed = true; clearTimeout(timer); stage.destroy();
      document.removeEventListener('keydown', keydown); document.removeEventListener('keyup', keyup);
      window.removeEventListener('pointerup', lift); window.removeEventListener('pointercancel', lift);
      window.removeEventListener('pagehide', persist);
      delete window.__game;
    },
  };
}
