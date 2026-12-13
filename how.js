// "How this app works": live status, the file list, the building blocks, the journey stepper,
// the sync demo and the encryption demo. Plain DOM, no libraries.
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const kb = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;

// Same theme setting as the games page.
try {
  const t = JSON.parse(localStorage.getItem('pastime:app:theme') || '"system"');
  if (t !== 'system') document.documentElement.dataset.theme = t;
} catch { /* ignore */ }

/* ---------- live status ---------- */
function net() {
  const on = navigator.onLine;
  $('#net').textContent = on ? 'Online right now' : 'Offline right now, still working';
  $('#netDot').className = `dot ${on ? 'ok' : 'warn'}`;
}
addEventListener('online', net); addEventListener('offline', net); net();

async function status() {
  const sw = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
  $('#sw').textContent = sw ? 'Offline keeper is on' : 'Offline keeper starts on the next visit';
  $('#swDot').className = `dot ${sw ? 'ok' : 'warn'}`;
  const files = await cachedFiles();
  const total = files.reduce((a, f) => a + f.size, 0);
  $('#cache').textContent = files.length ? `${files.length} files kept on this phone · ${kb(total)}` : 'Files not saved yet';
  renderFiles(files);
  renderBars(total);
}

async function cachedFiles() {
  if (!('caches' in window)) return [];
  const out = new Map();
  for (const name of await caches.keys()) {
    if (!name.startsWith('pastime-')) continue;
    const c = await caches.open(name);
    for (const req of await c.keys()) {
      const path = new URL(req.url).pathname.split('/').pop() || 'index.html';
      const sub = new URL(req.url).pathname.includes('/games/') ? `games/${path}` : path;
      if (out.has(sub)) continue;
      const res = await c.match(req);
      const size = res ? (await res.clone().blob()).size : 0;
      out.set(sub, {path: sub, size});
    }
  }
  return [...out.values()];
}

/* ---------- 1. files ---------- */
const ROLE = [
  [/^index\.html$/, '📄', 'The page: header, menu and the empty space where a game is drawn.'],
  [/^how\.html$/, '📄', 'This page.'],
  [/^shell\.js$/, '⚙️', 'The brain of the menu: opens games, saves your moves, the theme button.'],
  [/^how\.js$/, '⚙️', 'Makes the demos on this page move.'],
  [/^games\//, '🎲', 'One file per game: its board, its rules and how it saves.'],
  [/^matsya\.css$/, '🎨', 'The colours of all Matsya Labs apps, light and dark.'],
  [/^app\.css$/, '🎨', 'Shapes, sizes and spacing: buttons, cards, dialogs.'],
  [/^manifest\.webmanifest$/, '🪪', 'The ID card: name, icon and colours. Lets Android install it like an app.'],
  [/^sw\.js$/, '🧑‍💼', 'The service worker: keeps a copy of every file so the app opens offline.'],
  [/^icon/, '🖼️', 'The home-screen icon in different sizes.'],
];
function renderFiles(files) {
  const order = (p) => ROLE.findIndex(([re]) => re.test(p));
  const list = files.length ? files : [{path: 'index.html', size: 0}, {path: 'shell.js', size: 0}, {path: 'manifest.webmanifest', size: 0}, {path: 'sw.js', size: 0}];
  const groups = new Map();
  for (const f of list.filter((f) => f.path)) {
    // games and icons are shown as one row each
    const g = f.path.startsWith('games/') ? 'games/' : f.path.startsWith('icon') ? 'icon' : f.path;
    const cur = groups.get(g) || {path: g, size: 0, n: 0};
    cur.size += f.size; cur.n++; groups.set(g, cur);
  }
  const rows = [...groups.values()].sort((a, b) => order(a.path) - order(b.path));
  $('#files').innerHTML = rows.map((f) => {
    const [, icon, text] = ROLE.find(([re]) => re.test(f.path)) || [null, '📄', ''];
    const name = f.path === 'games/' ? `games/ (${f.n} files)` : f.path === 'icon' ? `icons (${f.n} files)` : f.path;
    return `<li><span class="fi">${icon}</span><span><b>${esc(name)}</b><small>${esc(text)}</small></span><span class="size">${f.size ? kb(f.size) : ''}</span></li>`;
  }).join('');
}

/* ---------- 2. building blocks ---------- */
const BLOCKS = [
  {id: 'html', e: '🏠', t: 'HTML, CSS, JS', s: 'the screens and the logic',
    like: 'Like a house: HTML builds the rooms, CSS paints them, JavaScript is the wiring that makes things happen.',
    text: 'The same three languages every website uses. Spends keeps all three in one file. When you tap "Add", JavaScript reads the form, makes a new spend and redraws the month.',
    code: `<span class="c">// a new spend, as Spends stores it</span>\n{ id: "k3x9", cur: "EUR", date: "2026-12-13",\n  amt: 420, title: "Groceries", cat: "groc",\n  updated: 1765620000000 }`},
  {id: 'manifest', e: '🪪', t: 'Manifest', s: 'makes it installable',
    like: 'Like an ID card for the app.',
    text: 'A small text file with the name, icon, colours and start page. Chrome reads it and offers "Install app". Android then gives it a home-screen icon and its own window without an address bar.',
    code: `{ "name": "Spends", "start_url": "./",\n  "display": "standalone",\n  "icons": [{ "src": "icon-512.png" }] }`},
  {id: 'sw', e: '🧑‍💼', t: 'Service worker', s: 'works offline',
    like: 'Like a librarian who keeps a copy of every page.',
    text: 'A small script Chrome keeps running in the background for this app. The first visit saves all files. After that, every time the app asks for a file, the service worker hands out its saved copy straight away, signal or not, and fetches a fresh one quietly when it can.',
    code: `<span class="c">// sw.js: answer from the saved copy first</span>\nself.addEventListener('fetch', e => {\n  e.respondWith(caches.match(e.request)\n    .then(saved => saved || fetch(e.request)));\n});`},
  {id: 'db', e: '🗄️', t: 'IndexedDB', s: 'keeps your data',
    like: 'Like a cupboard inside Chrome, one per app.',
    text: 'A database built into Chrome. Spends keeps all spends there as one object; Notes keeps your notes. It survives closing the app and restarting the phone. Other websites and apps can\'t open this cupboard.',
    code: `<span class="c">// open the cupboard and put the state in</span>\nconst db = indexedDB.open('spends', 1);\nstore.put(state, 'state');`},
  {id: 'folder', e: '📁', t: 'Folder access', s: 'sync via your cloud',
    like: 'Like a shared mailbox: each device drops its own letter in.',
    text: 'Chrome can be given one folder on the phone. Spends writes its file there after each change; the Mega app copies the folder to the cloud and to the laptop. No server of our own is needed.',
    code: `<span class="c">// you pick the folder once</span>\nconst dir = await showDirectoryPicker();\nconst f = await dir.getFileHandle('spends-pixel.json', {create: true});`},
  {id: 'crypto', e: '🔐', t: 'Web Crypto', s: 'locks the file',
    like: 'Like a safe with a combination only you know.',
    text: 'Chrome has strong encryption built in. Your passphrase is turned into a key, and the key locks the sync file before it leaves the app. The key never leaves the phone. Try it in step 5.',
    code: `const key = await crypto.subtle.deriveKey(\n  {name: 'PBKDF2', iterations: 600000, ...},\n  pass, {name: 'AES-GCM', length: 256}, ...);`},
  {id: 'lock', e: '👆', t: 'Fingerprint', s: 'the app lock',
    like: 'Like a door with a fingerprint reader.',
    text: 'The same passkey system websites use for logins. When the app opens, it asks Android to check your fingerprint or PIN. Only a yes or no comes back, never the fingerprint itself.',
    code: `await navigator.credentials.get({ publicKey: {\n  challenge, userVerification: 'required' } });`},
  {id: 'pages', e: '🌐', t: 'GitHub Pages', s: 'hands out the files',
    like: 'Like a shop window that hands out free copies.',
    text: 'The only place on the internet involved: it serves the app files for installs and updates. It never sees your spends or notes, because those never leave your devices and your own cloud folder.',
    code: `matsya-labs.github.io/spends/\n  index.html  sw.js  manifest  icons`},
];
function renderBlocks(sel) {
  $('#blocks').innerHTML = BLOCKS.map((b) => `<button type="button" class="blk" data-id="${b.id}" aria-pressed="${b.id === sel}"><span class="e">${b.e}</span><b>${esc(b.t)}</b><small>${esc(b.s)}</small></button>`).join('');
  const b = BLOCKS.find((x) => x.id === sel);
  $('#blkinfo').innerHTML = `<h3>${b.e} ${esc(b.t)}</h3><p class="like">${esc(b.like)}</p><p>${esc(b.text)}</p><pre class="code">${b.code}</pre>`;
  $('#blocks').querySelectorAll('.blk').forEach((el) => { el.onclick = () => renderBlocks(el.dataset.id); });
}
renderBlocks('html');

/* ---------- 3. journey ---------- */
const STEPS = [
  {n: ['icon', 'window'], t: '<b>You tap the icon.</b> Android opens Chrome in its own window, with the name and colours from the manifest. It looks and feels like any app.'},
  {n: ['window', 'sw', 'cache'], t: '<b>Chrome asks for the page.</b> The service worker answers from the saved files on the phone. No internet needed, so it opens in a blink, even in airplane mode.'},
  {n: ['cache', 'code'], t: '<b>The code starts.</b> index.html loads its design and JavaScript, all from the same saved copy.'},
  {n: ['code', 'db'], t: '<b>Your data comes out of the cupboard.</b> The code reads all your spends from IndexedDB and draws this month.'},
  {n: ['code', 'folder'], t: '<b>It looks into the cloud folder.</b> It reads the laptop\'s file, unlocks it with the key, and merges anything new into the cupboard.'},
  {n: ['db', 'folder', 'code'], t: '<b>You add a spend.</b> It goes into IndexedDB at once. Less than a second later the app writes its own file, locked, into the cloud folder.'},
  {n: ['folder', 'mega', 'laptop'], t: '<b>The Mega app takes over.</b> When there is signal, it uploads the file. The laptop\'s Mega copy downloads it, and the laptop\'s Spends merges it the next time it opens.'},
  {n: ['pages', 'sw'], t: '<b>Updates, now and then.</b> In the background the service worker checks GitHub Pages for a new version. GitHub only ever sends app files, never your data.'},
];
let step = 0, playing = null;
function showStep(i) {
  step = (i + STEPS.length) % STEPS.length;
  document.querySelectorAll('#map .node').forEach((n) => n.classList.toggle('lit', STEPS[step].n.includes(n.dataset.n)));
  $('#caption').innerHTML = STEPS[step].t;
  $('#count').textContent = `${step + 1} / ${STEPS.length}`;
}
function stopPlay() { clearInterval(playing); playing = null; $('#play').textContent = '▶ Play'; }
$('#next').onclick = () => { stopPlay(); showStep(step + 1); };
$('#prev').onclick = () => { stopPlay(); showStep(step - 1); };
$('#play').onclick = () => {
  if (playing) return stopPlay();
  $('#play').textContent = '⏸ Pause';
  showStep(step + 1);
  playing = setInterval(() => { if (step === STEPS.length - 1) stopPlay(); else showStep(step + 1); }, 3200);
};
showStep(0);

/* ---------- 4. sync demo ---------- */
let clock, P, L, lastNew;
function resetSync() {
  clock = 100;
  const base = [{id: 'a1', title: 'Rent', amt: 900, t: 90}, {id: 'b2', title: 'Groceries', amt: 42, t: 91}];
  P = base.map((x) => ({...x})); L = base.map((x) => ({...x}));
  lastNew = new Set();
  $('#syncLog').textContent = 'Both devices start with the same two spends.';
  renderSync();
}
const tm = (t) => `10:${String(t - 60).padStart(2, '0')}`;
function renderList(el, list) {
  el.innerHTML = list.map((x) => `<li class="${x.del ? 'gone' : ''}${lastNew.has(`${el.id}:${x.id}:${x.t}`) ? ' new' : ''}"><span>${esc(x.title)}${x.del ? ' (deleted)' : ''}<br><small>changed ${tm(x.t)}</small></span><span class="amt">€${x.amt}</span></li>`).join('');
}
function renderSync() {
  renderList($('#entP'), P); renderList($('#entL'), L);
  $('#fP').textContent = `spends-pixel.json · ${P.length} entries`;
  $('#fL').textContent = `spends-laptop.json · ${L.length} entries`;
}
function upsert(list, id, patch) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) list.push({id, ...patch, t: ++clock}); else list[i] = {...list[i], ...patch, t: ++clock};
}
function merge(mine, theirs, tag) {
  const out = mine.map((x) => ({...x}));
  for (const o of theirs) {
    const i = out.findIndex((x) => x.id === o.id);
    if (i < 0 || o.t > out[i].t) {
      if (i < 0) out.push({...o}); else out[i] = {...o};
      lastNew.add(`${tag}:${o.id}:${o.t}`);
    }
  }
  return out;
}
$('#sync').addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  lastNew = new Set();
  if (act === 'addP') { upsert(P, `c${clock}`, {title: 'Coffee', amt: 3}); $('#syncLog').textContent = 'Pixel added a coffee. The laptop doesn\'t know yet.'; }
  if (act === 'delP') { upsert(P, 'b2', {del: true}); $('#syncLog').textContent = 'Pixel deleted Groceries: it keeps a "deleted" note with the time.'; }
  if (act === 'editL') { upsert(L, 'a1', {amt: 950}); $('#syncLog').textContent = 'Laptop changed the rent.'; }
  if (act === 'editLg') { upsert(L, 'b2', {amt: 64, del: false}); $('#syncLog').textContent = 'Laptop changed Groceries. If Pixel deleted it earlier, this newer change wins on Sync.'; }
  renderSync();
});
$('#doSync').onclick = () => {
  lastNew = new Set();
  const np = merge(P, L, 'entP'), nl = merge(L, P, 'entL');
  const changed = lastNew.size;
  P = np; L = nl;
  $('#syncLog').textContent = changed ? `Synced: ${changed} change${changed > 1 ? 's' : ''} copied across (green). Both devices now agree.` : 'Nothing new: both files already agree.';
  renderSync();
};
$('#resetSync').onclick = resetSync;
resetSync();

/* ---------- 5. crypto demo (the same calls Spends and Notes use) ---------- */
const te = new TextEncoder(), td = new TextDecoder();
const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8)));
let box = null;
async function keyFrom(pass, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
$('#lock').onclick = async () => {
  if (!crypto.subtle) { $('#locked').textContent = 'This browser has no Web Crypto here (it needs https).'; return; }
  $('#lock').disabled = true; $('#locked').textContent = 'Locking…';
  const t0 = performance.now();
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom($('#pass').value, salt);
  const data = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, te.encode($('#secret').value));
  box = {salt, iv, data};
  $('#locked').textContent = b64(data);
  $('#lockTime').textContent = `Took ${Math.round(performance.now() - t0)} ms. Lock it again and the result looks completely different: a fresh random salt and starting point every time.`;
  $('#opened').textContent = 'Now type a passphrase below and tap Open.';
  $('#lock').disabled = false;
};
$('#unlock').onclick = async () => {
  if (!box) { $('#opened').textContent = 'Lock something first.'; return; }
  $('#opened').textContent = 'Trying…';
  try {
    const key = await keyFrom($('#pass2').value, box.salt);
    const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: box.iv}, key, box.data);
    $('#opened').textContent = `✅ Opened: ${td.decode(plain)}`;
  } catch {
    $('#opened').textContent = '❌ Wrong passphrase: the box stays shut. There is no back door.';
  }
};

/* ---------- 7. size bars ---------- */
function renderBars(total) {
  const rows = [
    ['Spends', 150 * 1024], ['Lists', 176 * 1024], ['Notes', 184 * 1024],
    ['Pastime', total || 200 * 1024], ['A photo', 3 * 1048576], ['Typical store app', 60 * 1048576],
  ];
  const max = Math.log10(rows[rows.length - 1][1]);
  $('#bars').innerHTML = rows.map(([n, v], i) => `<div class="bar"><span>${esc(n)}</span><span class="track"><span class="fill${i > 3 ? ' alt' : ''}" style="width:${Math.max(3, (Math.log10(v) - 4) / (max - 4) * 100).toFixed(1)}%"></span><span class="v">${kb(v)}</span></span></div>`).join('') +
    '<p class="hint">Log scale: each step to the right is ten times bigger. "Typical store app" is a rough figure; many are much larger.</p>';
}

status();
navigator.serviceWorker?.addEventListener?.('controllerchange', status);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
