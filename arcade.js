// The stage shared by the arcade games (bricks, race): a sharp canvas in theme colours, a frame loop
// with a fixed step, pause, and the overlay that starts and pauses the game. See README "Arcade games".

const CSS = `
.ar-stage{position:relative;margin:0 auto;border-radius:16px;overflow:hidden;border:1px solid var(--line);background:var(--track);touch-action:none}
.ar-stage canvas{display:block;width:100%;height:100%}
:root[data-theme="neon"] .ar-stage{box-shadow:0 0 28px color-mix(in oklab,var(--ml-accent) 35%,transparent)}
.ar-over{position:absolute;inset:0;border:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;
  background:color-mix(in oklab,var(--page) 72%,transparent);color:var(--ink);text-align:center;padding:20px}
.ar-over b{font-size:26px;letter-spacing:-.01em}
.ar-over span{font-size:15px;color:var(--ink2);max-width:28ch}
.ar-over:focus-visible{outline-offset:-4px}
.ar-stat{font-size:15px!important;color:var(--ink)!important}
.ar-life{color:var(--ml-danger);letter-spacing:1px}
[data-game="bricks"],[data-game="race"]{touch-action:none;padding-bottom:calc(12px + env(safe-area-inset-bottom))}
`;

// w, h: size of the game's world in its own units. below: px kept free under the board for controls.
// step(dt): moves the world by dt seconds (always STEP). draw(ctx, stage): paints it in world units.
export function makeStage({api, host, w, h, below = 110, step, draw, onPause}) {
  const STEP = 1 / 120;
  api.css(CSS);
  host.classList.add('ar-stage');
  host.innerHTML = '<canvas aria-hidden="true"></canvas><button type="button" class="ar-over"><b></b><span></span></button>';
  const canvas = host.querySelector('canvas'), over = host.querySelector('.ar-over'), ctx = canvas.getContext('2d');
  let raf = 0, last = 0, acc = 0, running = false, dead = false, scale = 1;
  let colours = new Map(), sprites = new Map();

  const stage = {
    get running() { return running; },
    get neon() { return document.documentElement.dataset.theme === 'neon'; },
    // The value of a CSS colour variable, read once per theme.
    colour(name) {
      if (!colours.has(name)) colours.set(name, getComputedStyle(host).getPropertyValue(name).trim());
      return colours.get(name);
    },
    // Draws a w × h picture at x, y. paint(ctx) runs once per size and theme: glow is too slow for every frame.
    sprite(key, x, y, sw, sh, paint) {
      const pad = Math.ceil(Math.max(sw, sh) * scale * 0.6);
      let s = sprites.get(key);
      if (!s) {
        s = document.createElement('canvas');
        s.width = Math.ceil(sw * scale) + pad * 2; s.height = Math.ceil(sh * scale) + pad * 2;
        const c = s.getContext('2d');
        c.translate(pad, pad); c.scale(scale, scale);
        paint(c);
        sprites.set(key, s);
      }
      ctx.drawImage(s, x - pad / scale, y - pad / scale, s.width / scale, s.height / scale);
    },
    // Neon glow for the next fills on a sprite's context. Blur is in device px, so scale it.
    glow(c, colour, size) { if (stage.neon) { c.shadowColor = colour; c.shadowBlur = size * scale; } },
    render() {
      if (dead) return;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, w + 1, h + 1); // the canvas can be a pixel larger than the world
      draw(ctx, stage);
    },
    size(nw, nh) { w = nw; h = nh; fit(); },
    play() {
      if (running || dead) return;
      over.hidden = true; running = true; last = 0; acc = 0;
      raf = requestAnimationFrame(frame);
    },
    pause(title = 'Paused', text = 'Tap to go on') {
      const was = running;
      running = false; cancelAnimationFrame(raf);
      over.querySelector('b').textContent = title; over.querySelector('span').textContent = text;
      over.hidden = false;
      stage.render();
      if (was) onPause?.();
    },
    stop() { running = false; cancelAnimationFrame(raf); over.hidden = true; stage.render(); }, // no overlay: the game is over
    destroy() {
      dead = true; running = false; cancelAnimationFrame(raf);
      watch.disconnect(); mq.removeEventListener('change', retheme);
      window.removeEventListener('resize', fit); window.removeEventListener('blur', away);
      document.removeEventListener('visibilitychange', away);
    },
  };

  function frame(t) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    // After a hitch the game slows down for a moment instead of jumping.
    acc += last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    while (acc >= STEP && running) { acc -= STEP; step(STEP); }
    stage.render();
  }
  function fit() {
    const top = host.getBoundingClientRect().top + window.scrollY;
    const maxW = host.parentElement.clientWidth - 32, maxH = Math.max(240, window.innerHeight - top - below);
    const px = Math.min(maxW / w, maxH / h);
    host.style.width = `${Math.floor(px * w)}px`; host.style.height = `${Math.floor(px * h)}px`;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(host.clientWidth * dpr); canvas.height = Math.round(host.clientHeight * dpr);
    scale = canvas.width / w;
    sprites = new Map();
    stage.render();
  }
  function retheme() {
    colours = new Map(); sprites = new Map();
    if (running) stage.pause(); else stage.render();
  }
  const away = () => { if (running && (document.hidden || !document.hasFocus())) stage.pause(); };

  over.addEventListener('click', () => stage.play());
  const watch = new MutationObserver(retheme);
  watch.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', retheme);
  window.addEventListener('resize', fit); window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', away);
  requestAnimationFrame(() => { if (!dead) fit(); });
  return stage;
}

export const hearts = (n) => `<span class="ar-life" role="img" aria-label="${n} ${n === 1 ? 'life' : 'lives'}">${'♥'.repeat(Math.max(0, n))}</span>`;

export const PAUSE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
