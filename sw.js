// Pastime service worker: keeps a copy of every file, so the app opens without signal.
// Bump VERSION (and APP_VERSION in shell.js) on every release, or phones keep the old build.
const VERSION = 'pastime-v2.1.0';
const ASSETS = ['./', './index.html', './shell.js', './arcade.js', './app.css', './matsya.css',
  './manifest.webmanifest', './sw.js', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png',
  './games/bricks.js', './games/race.js',
  './games/sudoku.js', './games/mines.js', './games/slide.js', './games/code.js', './games/lights.js',
  './games/pairs.js', './games/reversi.js', './games/boxes.js', './games/xo.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pastime-v') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache first, refresh in the background. A page navigation falls back to index.html.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    let cached = await cache.match(req, {ignoreSearch: true});
    if (!cached && req.mode === 'navigate') cached = await cache.match('./index.html');
    const fresh = fetch(req).then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});
