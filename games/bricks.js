// Bricks: bounce a ball off the paddle and clear the wall. Three lives, eight walls, then faster.
// Game contract: see README.md. The canvas, the loop and pause come from arcade.js.
import {makeStage, hearts, PAUSE_SVG} from '../arcade.js';

const W = 100, H = 142;                       // the world, in units
const COLS = 10, BW = W / COLS, BH = 5, TOP = 12, GAP = 0.45;
const R = 1.5, PAD_Y = H - 9, PAD_H = 2.6;
const SPEEDS = {
  calm: {name: 'Calm', v: 58, pad: 24, hint: 'Slow ball, wide paddle'},
  normal: {name: 'Normal', v: 78, pad: 20, hint: 'The usual pace'},
  fast: {name: 'Fast', v: 100, pad: 17, hint: 'Quick ball, small paddle'},
};
// One character per brick: a digit is a colour (--ml-label-N), a capital A-H is the same colour but takes two hits.
const WALLS = [
  ['2222222222', '8888888888', '4444444444', '6666666666', '7777777777', '1111111111'],
  ['1.1.1.1.1.', '.5.5.5.5.5', '2.2.2.2.2.', '.8.8.8.8.8', '4.4.4.4.4.', '.6.6.6.6.6', '3.3.3.3.3.'],
  ['...1111...', '.11111..1.', '11E1111.11', '1111111111', '1111111.11', '.11111..1.', '...1111...'], // the Matsya fish
  ['....22....', '...2882...', '..284482..', '.28466482.', '..284482..', '...2882...', '....22....'],
  ['GGGGGGGGGG', '7........7', '7.555555.7', '7.5....5.7', '7.5.DD.5.7', '7.5....5.7', '7.555555.7'],
  ['3........3', '33......33', '333....333', '3333..3333', '66666.6666', '6666..6666', '666....666', '66......66'],
  ['5.5.55.5.5', '5.5.55.5.5', '1.1.11.1.1', 'A.A.AA.A.A', '7.7.77.7.7', '7.7.77.7.7', '3.3.33.3.3'],
  ['BBBBBBBBBB', '2882882882', '4444444444', 'DDD....DDD', '6666666666', '3773773773', 'CCCCCCCCCC'],
];
const DROPS = {wide: {sign: 'W', c: 6, name: 'Wide paddle'}, multi: {sign: '3', c: 7, name: 'Three balls'}, slow: {sign: 'S', c: 4, name: 'Slow ball'}, life: {sign: '♥', c: 2, name: 'Extra life'}};

const CSS = `
.bk-zone{min-height:92px;display:grid;place-items:center;text-align:center;color:var(--ink2);font-size:13px;cursor:ew-resize}
`;

export function mount(root, api) {
  api.css(CSS);
  root.innerHTML = `
    <div class="gbar">
      <button type="button" class="btn" data-a="new">New</button>
      <button type="button" class="btn" data-a="pause" aria-label="Pause">${PAUSE_SVG}</button>
      <span class="spacer"></span>
      <span class="gstat bk-lives"></span><span class="gstat bk-wall"></span><span class="gstat ar-stat bk-score"></span>
    </div>
    <div class="bk-host"></div>
    <div class="bk-zone"></div>`;
  const q = (s) => root.querySelector(s);
  const zone = q('.bk-zone');
  let S, busy = false, destroyed = false, timer = 0;
  const keys = new Set();

  const stage = makeStage({api, host: q('.bk-host'), w: W, h: H, below: 104, step, draw, onPause: persist});

  /* ---------- state ---------- */
  const layout = (level) => WALLS[(level - 1) % WALLS.length];
  function wall(level) {
    const out = [];
    layout(level).forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      const hard = ch >= 'A';
      out.push({x: c * BW, y: TOP + r * BH, c: hard ? ch.charCodeAt(0) - 64 : +ch, hp: hard ? 2 : 1});
    }));
    return out;
  }
  // Every new wall is a little faster, up to 1.6 times the start.
  const speed = () => SPEEDS[S.speed].v * Math.min(1.6, 1 + (S.level - 1) * 0.05) * (S.slow > 0 ? 0.7 : 1);
  const padW = () => SPEEDS[S.speed].pad * (S.wide > 0 ? 1.5 : 1);
  function serve() { S.balls = [{x: S.pad, y: PAD_Y - R, vx: 0, vy: 0}]; S.held = true; S.drops = []; S.wide = 0; S.slow = 0; }
  function persist() {
    if (!S || S.over || destroyed) return;
    api.save('game', S.started ? {v: 1, ...S} : null);
  }
  function newGame(sp = 'normal') {
    if (destroyed) return;
    clearTimeout(timer);
    if (!SPEEDS[sp]) sp = 'normal';
    S = {speed: sp, level: 1, lives: 3, score: 0, pad: W / 2, bricks: wall(1), started: false, over: false};
    serve();
    api.save('prefs', {speed: sp}); api.save('game', null);
    stats();
    stage.play();
  }
  function restore(g) {
    const num = Number.isFinite;
    if (!g || g.v !== 1 || !SPEEDS[g.speed] || !Array.isArray(g.bricks) || !g.bricks.length || !Array.isArray(g.balls) || !g.balls.length
      || !Array.isArray(g.drops) || !g.drops.every((d) => DROPS[d.kind]) || ![g.level, g.lives, g.score, g.pad].every(num) || g.lives < 1) return false;
    S = g; stats();
    stage.pause('Welcome back', 'Tap to go on');
    return true;
  }
  function stats() {
    q('.bk-lives').innerHTML = hearts(S.lives);
    q('.bk-wall').textContent = `Wall ${S.level}`;
    q('.bk-score').textContent = S.score;
    zone.textContent = S.held ? 'Slide here or on the board, lift to launch' : 'Slide here to move the paddle';
  }

  /* ---------- the world ---------- */
  function launch() {
    if (!S.held || !stage.running) return;
    const a = (Math.random() * 0.5 + 0.15) * (Math.random() < 0.5 ? -1 : 1), v = speed();
    Object.assign(S.balls[0], {vx: v * Math.sin(a), vy: -v * Math.cos(a)});
    S.held = false; S.started = true;
    stats();
  }
  function movePad(x) { const half = padW() / 2; S.pad = Math.max(half, Math.min(W - half, x)); }

  function step(dt) {
    if (S.over) return;
    const dir = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    movePad(S.pad + dir * 110 * dt);
    if (S.held) { S.balls[0].x = S.pad; return; }
    S.wide = Math.max(0, S.wide - dt); S.slow = Math.max(0, S.slow - dt);
    const v = speed();
    for (const b of S.balls) moveBall(b, v, dt);
    S.balls = S.balls.filter((b) => b.y < H + R * 2);
    for (const d of S.drops) {
      d.y += 34 * dt;
      if (d.y > PAD_Y - 2 && d.y < PAD_Y + PAD_H + 2 && Math.abs(d.x - S.pad) < padW() / 2 + 3) { d.y = H * 2; take(d.kind); }
    }
    S.drops = S.drops.filter((d) => d.y < H + 4);
    if (!S.bricks.length) return nextWall();
    if (!S.balls.length) lose();
  }
  // Always full speed, and never so flat that the ball crosses the board for ages.
  function aim(b, v) {
    const len = Math.hypot(b.vx, b.vy) || 1;
    let x = b.vx / len, y = b.vy / len;
    if (Math.abs(y) < 0.28) { y = (y < 0 ? -1 : 1) * 0.28; x = (x < 0 ? -1 : 1) * Math.sqrt(1 - y * y); }
    b.vx = x * v; b.vy = y * v;
  }
  function moveBall(b, v, dt) {
    aim(b, v);
    b.x += b.vx * dt; b.y += b.vy * dt; // at most 1.4 units a step: less than the ball's radius
    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
    if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); }
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
    const half = padW() / 2;
    if (b.vy > 0 && b.y + R > PAD_Y && b.y < PAD_Y + PAD_H && Math.abs(b.x - S.pad) < half + R) {
      const a = Math.max(-1, Math.min(1, (b.x - S.pad) / half)) * 1.05; // where it lands sets the angle, up to 60°
      b.y = PAD_Y - R; b.vx = v * Math.sin(a); b.vy = -v * Math.cos(a);
      return;
    }
    // The brick whose edge is nearest to the ball.
    let hit = null, near = R * R, dx = 0, dy = 0;
    for (const k of S.bricks) {
      const ex = b.x - Math.max(k.x + GAP, Math.min(b.x, k.x + BW - GAP)), ey = b.y - Math.max(k.y + GAP, Math.min(b.y, k.y + BH - GAP));
      const d = ex * ex + ey * ey;
      if (d < near) { near = d; hit = k; dx = ex; dy = ey; }
    }
    if (!hit) return;
    if (dx === 0 && dy === 0) b.vy = -b.vy;
    else if (Math.abs(dx) > Math.abs(dy)) b.vx = Math.sign(dx) * Math.abs(b.vx);
    else b.vy = Math.sign(dy) * Math.abs(b.vy);
    hit.hp--;
    S.score += 10;
    if (hit.hp <= 0) {
      S.bricks.splice(S.bricks.indexOf(hit), 1);
      if (Math.random() < 0.12 && S.drops.length < 2) {
        const r = Math.random();
        S.drops.push({x: hit.x + BW / 2, y: hit.y + BH / 2, kind: r < 0.36 ? 'wide' : r < 0.68 ? 'multi' : r < 0.93 ? 'slow' : 'life'});
      }
    }
    q('.bk-score').textContent = S.score;
  }
  function take(kind) {
    if (kind === 'wide') S.wide = 15;
    if (kind === 'slow') S.slow = 10;
    if (kind === 'life') S.lives = Math.min(5, S.lives + 1);
    if (kind === 'multi') {
      const b = S.balls.find((o) => o.y < H);
      if (b && S.balls.length < 7) for (const a of [-0.45, 0.45]) {
        const c = Math.cos(a), s = Math.sin(a);
        S.balls.push({x: b.x, y: b.y, vx: b.vx * c - b.vy * s, vy: b.vx * s + b.vy * c});
      }
    }
    stats();
    api.toast(DROPS[kind].name);
  }
  function nextWall() {
    S.level++; S.score += 100; S.bricks = wall(S.level);
    serve(); stats(); persist();
    api.toast(`Wall ${S.level}`);
  }
  function lose() {
    S.lives--;
    if (S.lives > 0) { serve(); stats(); persist(); navigator.vibrate?.(60); return; }
    S.over = true; stats();
    const {score, speed: sp, level} = S;
    const best = api.load('best', {}) || {}, prev = best[sp] || 0, isBest = score > prev;
    if (isBest) { best[sp] = score; api.save('best', best); }
    api.save('game', null);
    stage.stop();
    timer = setTimeout(() => api.finish({won: isBest, icon: isBest ? '🏆' : '🧱', count: false, title: isBest ? 'New best!' : 'Game over', again: () => newGame(sp),
      text: `${score} points · wall ${level} · ${SPEEDS[sp].name}${isBest ? '' : ` · best ${prev}`}`}), 500);
  }

  /* ---------- drawing ---------- */
  function box(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  function draw(c, st) {
    if (!S) return;
    const active = st.colour('--ml-active'), ink = st.colour('--ink'), page = st.colour('--page');
    for (const k of S.bricks) {
      const col = st.colour(`--ml-label-${k.c}`), w = BW - GAP * 2, h = BH - GAP * 2;
      st.sprite(`b${k.c}${k.hp}`, k.x + GAP, k.y + GAP, w, h, (g) => {
        st.glow(g, col, 1.6);
        g.fillStyle = col; box(g, 0, 0, w, h, 0.9); g.fill();
        g.shadowBlur = 0;
        if (k.hp > 1) { g.strokeStyle = page; g.lineWidth = 0.7; box(g, 1, 1, w - 2, h - 2, 0.5); g.stroke(); }
      });
    }
    for (const d of S.drops) {
      const col = st.colour(`--ml-label-${DROPS[d.kind].c}`);
      st.sprite(`d${d.kind}`, d.x - 3.6, d.y - 2.4, 7.2, 4.8, (g) => {
        st.glow(g, col, 1.6);
        g.fillStyle = page; g.strokeStyle = col; g.lineWidth = 0.7;
        box(g, 0.35, 0.35, 6.5, 4.1, 2); g.fill(); g.stroke();
        g.shadowBlur = 0; g.fillStyle = ink; g.font = '700 3.4px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(DROPS[d.kind].sign, 3.6, 2.55);
      });
    }
    const w = padW();
    st.sprite(`p${w}`, S.pad - w / 2, PAD_Y, w, PAD_H, (g) => {
      st.glow(g, active, 2.2);
      g.fillStyle = active; box(g, 0, 0, w, PAD_H, PAD_H / 2); g.fill();
    });
    for (const b of S.balls) st.sprite('ball', b.x - R, b.y - R, R * 2, R * 2, (g) => {
      st.glow(g, ink, 2);
      g.fillStyle = ink; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
    });
  }

  /* ---------- input: slide anywhere under the buttons; the paddle moves with the finger, not to it ---------- */
  let finger = null, fx = 0;
  const unit = () => W / (q('.bk-host').clientWidth || W);
  const inPlay = (e) => !e.target.closest('.gbar,.ar-over');
  function down(e) {
    if (!inPlay(e) || finger !== null || !stage.running) return;
    finger = e.pointerId; fx = e.clientX;
    root.setPointerCapture?.(e.pointerId);
  }
  function move(e) {
    if (!stage.running) return;
    if (e.pointerType === 'mouse') { // a mouse needs no button
      const r = q('.bk-host').getBoundingClientRect();
      movePad((e.clientX - r.left) * unit());
    } else if (e.pointerId === finger) { movePad(S.pad + (e.clientX - fx) * unit() * 1.25); fx = e.clientX; }
  }
  function up(e) {
    if (e.pointerId !== finger) return;
    finger = null;
    if (e.type === 'pointerup') launch();
  }
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  const free = (e) => !e.target.closest?.('button,dialog') && !document.querySelector('#dlg').open;
  function keydown(e) {
    if (!free(e)) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { keys.add(e.key); e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); if (stage.running) launch(); else if (!S.over) stage.play(); }
    else if (e.key === 'p' || e.key === 'Escape') togglePause();
  }
  const keyup = (e) => keys.delete(e.key);
  const letGo = () => { keys.clear(); finger = null; };
  document.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup); window.addEventListener('blur', letGo);

  function togglePause() { if (S.over || busy) return; if (stage.running) stage.pause(); else stage.play(); }
  async function onNew() {
    if (busy || S.over) return;
    busy = true;
    try {
      stage.pause();
      if (S.started && !await api.ask({title: 'Start a new game?', text: 'This game will be lost.', ok: 'New game', cancel: 'Keep playing'})) return;
      if (destroyed) return;
      const best = api.load('best', {}) || {};
      const sp = await api.choose({title: 'New game', text: 'Pick a speed.', options: Object.entries(SPEEDS).map(([value, s]) => ({
        label: s.name, value, hint: s.hint + (best[value] ? ` · best ${best[value]}` : '')}))});
      if (sp) newGame(sp);
    } finally { busy = false; }
  }
  q('[data-a="new"]').addEventListener('click', (e) => { e.currentTarget.blur(); onNew(); });
  q('[data-a="pause"]').addEventListener('click', (e) => { e.currentTarget.blur(); togglePause(); });
  window.addEventListener('pagehide', persist);

  /* ---------- start ---------- */
  if (!restore(api.load('game'))) newGame(api.load('prefs', {})?.speed);

  window.__game = {
    state: () => JSON.parse(JSON.stringify({...S, running: stage.running, padW: padW()})),
    set: (o) => { Object.assign(S, o); stats(); stage.render(); },
    newGame, launch, take, walls: WALLS.length, wall,
    run: (sec, auto) => { for (let i = 0; i < sec * 120 && !S.over; i++) { if (auto) { if (S.held) launch(); movePad([...S.balls].sort((a, b) => b.y - a.y)[0].x + Math.sin(i / 90) * 6); } step(1 / 120); } stage.render(); },
  };
  return {
    destroy() {
      persist(); destroyed = true; clearTimeout(timer); stage.destroy();
      document.removeEventListener('keydown', keydown); document.removeEventListener('keyup', keyup); window.removeEventListener('blur', letGo);
      window.removeEventListener('pagehide', persist);
      for (const [t, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) root.removeEventListener(t, f);
      delete window.__game;
    },
  };
}
