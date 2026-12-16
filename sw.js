/* Offline cache for the app shell. Bump VERSION whenever shipped files change. */
const VERSION = 'scs-v183';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'core/core.js', 'core/ui.js', 'core/backup.js', 'core/tour.js', 'core/start.js', 'core/records.js', 'core/region.js', 'core/table.js', 'core/exchange.js', 'core/core.css',
  'modules/bookings.js', 'modules/clients.js', 'modules/design.js', 'modules/design-fit.js', 'modules/design-outline.js', 'modules/design-time.js', 'modules/design-lbrn.js', 'modules/design-board.js', 'modules/design-node.js', 'modules/design-pen.js', 'modules/design-corner.js', 'modules/design-contour.js', 'modules/design-bend.js', 'modules/design-split.js', 'modules/design-shapes.js', 'modules/design-apps.js', 'modules/design-box.js', 'modules/design-cabinet.js', 'modules/design-3d.js', 'modules/design-asm.js', 'modules/design-ui.js', 'modules/design-tools.js', 'modules/design-parts.js', 'modules/design-joints.js', 'modules/forms.js', 'modules/loyalty.js', 'modules/machines.js', 'modules/portfolio.js', 'modules/products.js', 'modules/quotes.js', 'modules/recipes.js', 'modules/reel.js', 'modules/stats.js', 'modules/team.js', 'modules/till.js', 'modules/vouchers.js',
  'app/profile.js', 'app/news.js', 'app/app.js', 'app/app.css',
  'lib/sqlite3.js', 'lib/sqlite3.wasm', 'lib/db-worker.js', 'lib/clipper.js'];
self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's HTTP cache so the new version is cached, not an older copy.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first so updates show up immediately; cache when offline. cache: 'no-cache' makes the browser
// check every file with the server, so a new script is never paired with a stale one.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    const copy = r.clone();
    caches.open(VERSION).then(c => c.put(e.request, copy));
    return r;
  /* offline or a dropped request: the cached copy, or, if there is none yet (just after an update), one more try,
     so a single failed script does not leave the app half loaded */
  }).catch(() => caches.match(e.request).then(m => m || fetch(e.request, { cache: 'no-cache' }))));
});

