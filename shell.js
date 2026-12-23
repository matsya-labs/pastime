// Pastime shell: the game menu, routing, the dialog, the toast and the small API every game gets.
// Games live in games/<id>.js and export mount(root, api); see README.md "Game contract".
const APP_VERSION = '2.1.0';
const NS = 'pastime';

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

// slot = Matsya category colour (--ml-cat-N) of the game's tile. group: 'arcade', 'solo' or 'two' (menu section).
export const GAMES = [
  {id: 'bricks', group: 'arcade', title: 'Bricks', blurb: 'Bounce the ball, clear the wall. Eight walls, falling extras.', slot: 2,
    glyph: svg('<rect x="3" y="4" width="8" height="4" rx="1" fill="currentColor"/><rect x="13" y="4" width="8" height="4" rx="1"/><rect x="3" y="10" width="8" height="4" rx="1"/><circle cx="15.5" cy="14.5" r="1.7" fill="currentColor" stroke="none"/><path d="M8 20h8"/>')},
  {id: 'race', group: 'arcade', title: 'Lane Race', blurb: 'Dodge the traffic on 2 or 3 lanes, like the old handhelds.', slot: 7,
    glyph: svg('<path d="M3 3v18M21 3v18"/><g fill="currentColor" stroke="none"><path d="M10.4 6h3.2v3.2h-3.2zM7 9.4h3.2v3.2H7zM10.4 9.4h3.2v3.2h-3.2zM13.8 9.4H17v3.2h-3.2zM10.4 12.8h3.2V16h-3.2zM7 16.2h3.2v3.2H7zM13.8 16.2H17v3.2h-3.2z"/></g>')},
  {id: 'sudoku', group: 'solo', title: 'Sudoku', blurb: 'Fill the grid with 1 to 9. Four levels, pencil marks, hints.', slot: 3,
    glyph: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>')},
  {id: 'mines', group: 'solo', title: 'Mines', blurb: 'Clear the field by logic. The first tap is always safe.', slot: 5,
    glyph: svg('<circle cx="12" cy="13" r="6"/><path d="M12 3v4M12 19v2M4 13H2M22 13h-2M6.3 7.3 5 6M17.7 7.3 19 6"/><circle cx="10" cy="11" r="1.2" fill="currentColor" stroke="none"/>')},
  {id: 'slide', group: 'solo', title: 'Sliding Tiles', blurb: 'Slide the numbers back into order. Three sizes.', slot: 1,
    glyph: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="6" y="6" width="5" height="5" rx="1"/><rect x="13" y="6" width="5" height="5" rx="1"/><rect x="6" y="13" width="5" height="5" rx="1"/>')},
  {id: 'code', group: 'solo', title: 'Code Breaker', blurb: 'Find the hidden colour code. Each guess tells you how close you are.', slot: 8,
    glyph: svg('<circle cx="5.5" cy="9" r="2.6"/><circle cx="12" cy="9" r="2.6" fill="currentColor"/><circle cx="18.5" cy="9" r="2.6"/><circle cx="9" cy="17" r="1.6" fill="currentColor" stroke="none"/><circle cx="15" cy="17" r="1.4"/>')},
  {id: 'lights', group: 'solo', title: 'Lights', blurb: 'A tap flips a light and its neighbours. Turn them all off.', slot: 4,
    glyph: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>')},
  {id: 'pairs', group: 'solo', title: 'Pairs', blurb: 'Turn two cards, find the matches. Solo or with a visitor.', slot: 9,
    glyph: svg('<rect x="3" y="5" width="8" height="12" rx="2"/><rect x="13" y="7" width="8" height="12" rx="2"/><path d="M7 9.5l1.2 1.5L7 12.5 5.8 11z"/><path d="M17 11.5l1.2 1.5-1.2 1.5-1.2-1.5z"/>')},
  {id: 'reversi', group: 'two', title: 'Reversi', blurb: 'Surround discs to flip them. Against the phone or a visitor.', slot: 6,
    glyph: svg('<circle cx="7" cy="7" r="3.3"/><circle cx="17" cy="7" r="3.3" fill="currentColor"/><circle cx="7" cy="17" r="3.3" fill="currentColor"/><circle cx="17" cy="17" r="3.3"/>')},
  {id: 'boxes', group: 'two', title: 'Dots and Boxes', blurb: 'Draw lines, close boxes, take another turn.', slot: 7,
    glyph: svg('<path d="M5 5h7v7H5z" fill="currentColor" fill-opacity=".35"/><path d="M12 5h7M19 5v7"/><g fill="currentColor" stroke="none"><circle cx="5" cy="5" r="1.6"/><circle cx="12" cy="5" r="1.6"/><circle cx="19" cy="5" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/><circle cx="5" cy="19" r="1.6"/><circle cx="12" cy="19" r="1.6"/><circle cx="19" cy="19" r="1.6"/></g>')},
  {id: 'xo', group: 'two', title: 'Tic-tac-toe', blurb: 'Three in a row on a small grid. Quick, for a visit.', slot: 10,
    glyph: svg('<path d="M4 4l7 7M11 4l-7 7"/><circle cx="16.5" cy="16.5" r="4"/>')},
];
const GROUPS = [['arcade', 'Arcade'], ['solo', 'On your own'], ['two', 'Against the phone or a visitor']];

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

/* ---------- storage: localStorage, JSON, one key per game and name ---------- */
const key = (game, name) => `${NS}:${game}:${name}`;
function load(game, name, fallback = null) {
  try { const v = localStorage.getItem(key(game, name)); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function save(game, name, value) {
  try {
    if (value == null) localStorage.removeItem(key(game, name));
    else localStorage.setItem(key(game, name), JSON.stringify(value));
  } catch { toast('Could not save: storage is full'); }
}

/* ---------- toast ---------- */
let toastTimer;
function toast(text, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('show'); action.run(); };
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 5000 : 2200);
}

/* ---------- dialog: one at a time; resolves with the chosen value or null ---------- */
let dlgResolve = null;
function dialog({title, html = '', buttons}) {
  const d = $('#dlg');
  if (d.open) { d.close(); }
  $('#dlgTitle').textContent = title;
  $('#dlgBody').innerHTML = html;
  $('#dlgFoot').innerHTML = buttons.map((b, i) =>
    (b.spacer ? '<span class="spacer"></span>' : '') +
    `<button type="button" class="btn${b.primary ? ' primary' : ''}${b.block ? ' block' : ''}" data-i="${i}">${esc(b.label)}</button>`).join('');
  return new Promise((resolve) => {
    dlgResolve = resolve;
    $('#dlgFoot').querySelectorAll('button').forEach((el) => {
      el.onclick = () => { const v = buttons[+el.dataset.i].value; closeDlg(v); };
    });
    d.showModal();
  });
}
function closeDlg(value = null) {
  const d = $('#dlg');
  const r = dlgResolve; dlgResolve = null;
  if (d.open) d.close();
  if (r) r(value);
}
$('#dlg').addEventListener('cancel', (e) => { e.preventDefault(); closeDlg(null); });
$('#dlg').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeDlg(null); });

/* ---------- the API a game gets ---------- */
function makeApi(game, root) {
  const injected = new Set();
  return {
    id: game.id,
    load: (name, fallback = null) => load(game.id, name, fallback),
    save: (name, value) => save(game.id, name, value),
    toast,
    // Yes/no question. Resolves true or false.
    ask: async ({title, text = '', ok = 'OK', cancel = 'Cancel'}) =>
      (await dialog({title, html: text ? `<p>${esc(text)}</p>` : '', buttons: [{label: cancel, value: false}, {label: ok, value: true, primary: true, spacer: true}]})) === true,
    // Pick one option. options: [{label, value, hint?}]. Resolves the value, or null when dismissed.
    choose: ({title, text = '', options}) => {
      const html = (text ? `<p>${esc(text)}</p>` : '') + '<div class="choices">' + options.map((o, i) =>
        `<button type="button" class="choice" data-i="${i}"><b>${esc(o.label)}</b>${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</button>`).join('') + '</div>';
      const p = dialog({title, html, buttons: [{label: 'Cancel', value: null}]});
      $('#dlgBody').querySelectorAll('.choice').forEach((el) => { el.onclick = () => closeDlg(options[+el.dataset.i].value); });
      return p;
    },
    // End of a game: counts it in the stats, clears the saved game and shows the result.
    // Resolves 'again' or 'menu'.
    // count: false leaves the stats alone (e.g. two players on one phone).
    finish: async ({won, title, text = '', again, count = true, icon = won ? '🎉' : '🙂'}) => {
      const st = load(game.id, 'stats', {played: 0, won: 0});
      if (count) { st.played++; if (won) st.won++; save(game.id, 'stats', st); }
      save(game.id, 'game', null);
      const html = `<div class="result-big">${icon}</div>${text ? `<p class="center">${esc(text)}</p>` : ''}${count && st.played ? `<p class="center muted">Won ${st.won} of ${st.played}</p>` : ''}`;
      const v = await dialog({title, html, buttons: [{label: 'Games', value: 'menu'}, {label: 'Play again', value: 'again', primary: true, spacer: true}]});
      if (v === 'menu') history.back();
      else if (again) again();
      return v || 'again';
    },
    // Add a game's own CSS once (style-src allows inline <style>).
    css: (text) => {
      if (injected.has(text)) return;
      injected.add(text);
      const s = document.createElement('style');
      s.dataset.game = game.id; s.textContent = text;
      document.head.append(s);
    },
    // Ask before leaving with Back? Games call this with a function returning true while a game is running.
    root,
  };
}

/* ---------- screens ---------- */
let current = null; // {id, inst}

function renderHome() {
  const tile = (g) => {
    const st = load(g.id, 'stats');
    const resume = load(g.id, 'game') != null;
    const best = g.group === 'arcade' ? Math.max(0, ...Object.values(load(g.id, 'best') || {})) : 0;
    const line = best ? `Best ${best}` : st && st.played ? `Won ${st.won} of ${st.played}` : 'New';
    return `<li><button type="button" class="tile" data-id="${g.id}" style="--tile:var(--ml-cat-${g.slot})">
      <span class="tile-ic">${g.glyph}</span>
      <span class="tile-tx"><b>${esc(g.title)}</b><small>${esc(g.blurb)}</small>
      <span class="tile-meta">${resume ? '<span class="pill">Resume</span>' : ''}<span>${esc(line)}</span></span></span>
    </button></li>`;
  };
  $('#home').innerHTML = `
    <p class="lead">Small games that work without signal. Every game is saved, so you can stop any time.</p>
    ${GROUPS.map(([gid, label]) => `<h2 class="section">${esc(label)}</h2>
    <ul class="tiles">${GAMES.filter((g) => g.group === gid).map(tile).join('')}</ul>`).join('')}
    <p class="foot">Pastime ${APP_VERSION} · works offline · no tracking</p>`;
  $('#home').querySelectorAll('.tile').forEach((el) => { el.onclick = () => go(el.dataset.id); });
}

function showHome() {
  if (current) { try { current.inst?.destroy?.(); } catch (e) { console.warn(e); } current = null; }
  document.querySelectorAll('style[data-game]').forEach((s) => s.remove());
  $('#game').innerHTML = ''; $('#game').hidden = true; $('#game').removeAttribute('data-game');
  $('#home').hidden = false; $('#back').hidden = true; $('#title').textContent = 'Pastime';
  document.title = 'Pastime';
  renderHome();
}

async function showGame(id) {
  const g = GAMES.find((x) => x.id === id);
  if (!g) return showHome();
  if (current?.id === id) return;
  if (current) showHome();
  $('#home').hidden = true; $('#back').hidden = false; $('#title').textContent = g.title;
  document.title = `${g.title} · Pastime`;
  const root = $('#game');
  root.hidden = false; root.dataset.game = id; root.innerHTML = '<p class="muted center">Loading…</p>';
  current = {id, inst: null};
  try {
    const mod = await import(`./games/${id}.js`);
    if (current?.id !== id) return;
    root.innerHTML = '';
    current.inst = mod.mount(root, makeApi(g, root)) || null;
  } catch (e) {
    console.error(e);
    root.innerHTML = `<p class="center">This game could not load.</p>`;
  }
  window.scrollTo(0, 0);
}

// Routing: #<id> opens a game. Opening pushes a history entry, so Android's Back returns to the menu.
function go(id) { history.pushState({g: id}, '', `#${id}`); showGame(id); }
function route() { const id = location.hash.slice(1); if (id) showGame(id); else showHome(); }
window.addEventListener('popstate', () => { if ($('#dlg').open) closeDlg(null); route(); });
$('#back').onclick = () => history.back();

/* ---------- theme: system, light, dark (the Matsya theme) and neon ---------- */
const THEMES = ['system', 'light', 'dark', 'neon'];
const THEME_ICON = {
  system: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>'),
  light: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  dark: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  neon: svg('<path d="M13 2 5 13.5h6L10 22l9-12.5h-6.5z" fill="currentColor" fill-opacity=".3"/>'),
};
function applyTheme(t) {
  if (t === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  // The phone's status bar follows the page: the page colour for a picked theme, else the two from index.html.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.dataset.own ??= m.content;
    m.content = t === 'system' ? m.dataset.own : getComputedStyle(document.body).backgroundColor;
  });
  $('#theme').innerHTML = THEME_ICON[t];
  $('#theme').setAttribute('aria-label', `Theme: ${t}. Tap to change`);
}
let theme = load('app', 'theme', 'system');
if (!THEMES.includes(theme)) theme = 'system';
applyTheme(theme);
$('#theme').onclick = () => {
  theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  save('app', 'theme', theme); applyTheme(theme); toast(`Theme: ${theme}`);
};

/* ---------- boot ---------- */
// 2.0.0 removed Solitaire and Four in a Row: drop their saved games and stats once.
try {
  for (const k of Object.keys(localStorage)) if (/^pastime:(solitaire|four):/.test(k)) localStorage.removeItem(k);
} catch { /* storage blocked: nothing to clean */ }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('sw', e));
window.__app = {version: APP_VERSION, GAMES, go, home: () => history.back(), load, save};
// A start on #<id> (a manifest shortcut) still gets the menu underneath, so Back leads there.
const start = location.hash.slice(1);
if (GAMES.some((g) => g.id === start)) { history.replaceState(null, '', location.pathname + location.search); go(start); }
else showHome();
