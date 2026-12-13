'use strict';
/* Spectra core: data layer, workspaces, settings, media, module registry, migrations, router, boot.
   Generic for every app on the platform (see SpectraPlatform/PLATFORM.md). No trade words in here:
   names and words come from the app's profile (app/profile.js). */

/* ---------- Small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newUid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const isLocal = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

/* ---------- Profile: the business adapter (filled by app/profile.js) ---------- */
const Profile = {
  app: { name: 'App', short: 'App', ext: 'app', accent: '#888' }, words: {}, units: {}, modes: [], fields: {}, kinds: {}, home: [], modules: {},
  set(p) { Object.assign(this, p); document.title = this.app.name; },
  /* word('customer') -> 'customer'; word('Customers') keeps the capital. Unknown words come back as given. */
  word(k) { const low = k.toLowerCase(), w = this.words[low] ?? low; return k[0] !== low[0] ? w[0].toUpperCase() + w.slice(1) : w; },
  has: (id) => !!Profile.modules[id],
  mode: (id) => Profile.modes.find(m => m.id === id) || Profile.modes[0]
};
const P = Profile;

/* ---------- Database (talks to lib/db-worker.js) ---------- */
const DB = (() => {
  const worker = new Worker('lib/db-worker.js');
  const pending = new Map(); let seq = 0;
  worker.onmessage = (e) => { const { id, ok, res, error } = e.data, p = pending.get(id); pending.delete(id); ok ? p.resolve(res) : p.reject(new Error(error)); };
  const call = (op, args, transfer) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); worker.postMessage({ id, op, args }, transfer || []); });
  return {
    info: () => call('info'),
    all: async (sql, params) => (await call('exec', { sql, params })).rows,
    one: async (sql, params) => (await call('exec', { sql, params })).rows[0],
    run: (sql, params) => call('exec', { sql, params }).finally(() => Snapshot.soon()),
    tx: (items) => call('tx', { items }).finally(() => Snapshot.soon()),
    open: (path) => call('open', { path }),
    drop: (path) => call('drop', { path }),
    exportBytes: async (path) => (await call('export', { path })).bytes,
    importBytes: (bytes) => call('import', { bytes }, [bytes.buffer]).finally(() => Snapshot.soon()),
    peek: async (bytes) => (await call('peek', { bytes }, [bytes.buffer])).tables,
    release: () => worker.terminate()
  };
})();
const dbTables = async () => (await DB.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map(r => r.name);

/* Safety copy of the open database as a plain OPFS file, restored only if the database ever comes up empty.
   An empty database is never snapshotted, so a good copy can't be overwritten by a blank one. */
const Snapshot = {
  ready: false, _t: null,
  async handle(create, w = WS.cur) { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('snapshots', { create: true }); return d.getFileHandle(WS.snapName(w), { create }); },
  soon() { if (!this.ready) return; clearTimeout(this._t); this._t = setTimeout(() => this.save(), 4000); },
  async save() {
    clearTimeout(this._t); if (!this.ready) return;
    try { if (!(await hasData())) return; const bytes = await DB.exportBytes(); const w = await (await this.handle(true)).createWritable(); await w.write(bytes); await w.close(); }
    catch (e) { console.warn('Snapshot failed:', e); }
  },
  async load(w) { try { const f = await (await this.handle(false, w)).getFile(); return f.size ? new Uint8Array(await f.arrayBuffer()) : null; } catch { return null; } },
  async put(w, bytes) { const h = await this.handle(true, w), o = await h.createWritable(); await o.write(bytes); await o.close(); }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) Snapshot.save(); });
/* A database "has data" once it holds any settings or any row in a module or app table. */
async function hasData() {
  try { for (const t of await dbTables()) { if (t === 'app_meta') continue; if (await DB.one(`SELECT 1 AS x FROM "${t}" LIMIT 1`)) return true; } } catch {}
  return false;
}

/* ---------- Workspaces ----------
   Each workspace is one database file, one media folder and one snapshot. The list is workspaces.json in OPFS.
   w = { id, name, mode, created, opened, practice? } */
const WS = {
  list: [], last: null, auto: false, cur: null, read: false,
  dbPath: (w) => `/ws-${w.id}.db`, mediaName: (w) => `media-${w.id}`, snapName: (w) => `ws-${w.id}.sqlite`,
  async file(create) { return (await navigator.storage.getDirectory()).getFileHandle('workspaces.json', { create }); },
  async load() { try { Object.assign(this, JSON.parse(await (await (await this.file(false)).getFile()).text())); this.read = true; } catch {} },
  async save() { const w = await (await this.file(true)).createWritable(); await w.write(JSON.stringify({ list: this.list, last: this.last, auto: this.auto })); await w.close(); },
  get: (id) => WS.list.find(w => w.id === id),
  own: () => WS.list.filter(w => !w.practice),
  async create(name, mode, extra) {
    const w = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, mode: mode || P.modes[0]?.id, created: new Date().toISOString(), opened: null, ...extra };
    this.list.push(w); await this.save(); return w;
  },
  async open(w) { this.cur = w; await DB.open(this.dbPath(w)); w.opened = new Date().toISOString(); if (!w.practice) this.last = w.id; await this.save(); },
  async rename(w, name) { w.name = name; await this.save(); },
  async remove(w) {
    if (w === this.cur) throw new Error('Switch to another workspace before deleting this one.');
    await DB.drop(this.dbPath(w));
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry(this.mediaName(w), { recursive: true }); } catch {}
    try { await (await root.getDirectoryHandle('snapshots')).removeEntry(this.snapName(w)); } catch {}
    this.list = this.list.filter(x => x !== w); if (this.last === w.id) this.last = null; await this.save();
  },
  /* A copy under a new name: its database goes in as the new one's snapshot (restored the first time it opens,
     because the new database starts empty) and its media files are copied across. */
  async duplicate(src, name) {
    const bytes = src === this.cur ? await DB.exportBytes() : await DB.exportBytes(this.dbPath(src)).catch(() => Snapshot.load(src));
    const w = await this.create(name, src.mode);
    if (bytes) await Snapshot.put(w, bytes);
    const from = await Media.dir(src), to = await Media.dir(w);
    for await (const [n, h] of from.entries()) if (h.kind === 'file') { const o = await (await to.getFileHandle(n, { create: true })).createWritable(); await o.write(await h.getFile()); await o.close(); }
    w.fresh = true; await this.save(); return w;
  },
  /* Switching reloads the page into the other workspace: the cleanest way to drop every cached view and URL. */
  switchTo(id) { try { sessionStorage.setItem('ws-open', id); } catch {} location.hash = ''; location.reload(); },
  toStart() { try { sessionStorage.setItem('ws-start', '1'); } catch {} location.hash = ''; location.reload(); },
  async tidyFolders() {
    if (!this.read) return; const root = await navigator.storage.getDirectory(), keep = new Set(this.list.map(w => this.mediaName(w)));
    for await (const [n, h] of root.entries()) { if (h.kind !== 'directory' || !/^media-/.test(n) || keep.has(n)) continue;
      let empty = true; for await (const _ of h.entries()) { empty = false; break; } if (empty) try { await root.removeEntry(n); } catch {} }
  }
};
/* The workspace's permanent id, so a merge knows a backup of this same workspace from another device. */
async function wsUid() { let u = Settings.get('ws_uid'); if (!u) { u = newUid(); await Settings.set('ws_uid', u); } return u; }

/* ---------- One tab owns the database ---------- */
const TabLock = {
  bc: 'BroadcastChannel' in self ? new BroadcastChannel('scs-tabs') : null, gone: false,
  card(html) { let o = $('#tab-lock'); if (!o) { o = document.createElement('div'); o.id = 'tab-lock'; o.className = 'lock-cover'; document.body.appendChild(o); }
    o.innerHTML = `<div class="card dlg-card">${html}</div>`; return o; },
  async claim() {
    this.bc?.addEventListener('message', (e) => { if (e.data === 'takeover' && !this.gone) this.leave(); });
    if (!navigator.locks) return;
    let mine = false; const ready = DB.info().then(() => { mine = true; }, () => { mine = true; });
    for (let i = 0; i < 80 && !mine; i++) { let q = null; try { q = await navigator.locks.query(); } catch { return; }
      if (q.pending.some(l => l.name === 'scs-db')) break; await sleep(100); }
    if (mine) return;
    await new Promise((done) => {
      const o = this.card(`<h2>Open in another tab</h2><p class="muted">${esc(P.app.name)} runs in one tab at a time, and it's open in another one.</p>
        <div class="row end"><button class="btn primary" id="tl-take">Take over</button></div>`);
      ready.then(() => { o.remove(); done(); });
      $('#tl-take', o).onclick = () => { this.bc?.postMessage('takeover'); $('.card', o).innerHTML = '<h2>Taking over…</h2><p class="muted">Waiting for the other tab. If nothing happens, close it.</p>'; };
    });
  },
  leave() { this.gone = true; Boot.booted = false; try { DB.release(); } catch {}
    $('#tl-back', this.card(`<h2>Moved to another tab</h2><p class="muted">This tab has stopped. You can close it.</p>
      <div class="row end"><button class="btn primary" id="tl-back">Use it here</button></div>`)).onclick = () => location.reload(); }
};

/* ---------- Settings (key/value per workspace, cached) ---------- */
const Settings = {
  cache: {},
  async load() { this.cache = {}; for (const r of await DB.all('SELECT key, value FROM settings')) this.cache[r.key] = r.value; },
  get(k, d = '') { return this.cache[k] ?? d; },
  async set(k, v) { v = v == null ? '' : String(v); this.cache[k] = v; await DB.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [k, v]); },
  /* Groups for the settings file and merge. Each: { id, label, keys: [names or RegExp] }. Core, modules and the app add theirs. */
  groups: [
    { id: 'general', label: 'General', keys: ['biz_name', 'biz_phone', 'biz_email', 'biz_address', 'units_inch', 'vat_rate', 'currency'] },
    { id: 'modules', label: 'Module switches', keys: [/^mod_/] }
  ],
  /* Never copied between workspaces: this workspace's own identity and bookkeeping. */
  skip: /^(ws_uid|ws_mode|last_backup|tour_|news_seen)/,
  groupOf(k) { for (const g of this.allGroups()) if (g.keys.some(x => x instanceof RegExp ? x.test(k) : x === k)) return g; return null; },
  allGroups() { return [...this.groups, ...Modules.list().filter(m => m.settings).map(m => ({ id: m.id, label: m.settings.group || m.label, keys: m.settings.keys })), ...(App.settings || [])]; }
};

/* ---------- Media: content-hash files in the workspace's OPFS folder; rows hold the name ---------- */
const MEDIA_NAME_RE = /[0-9a-f]{32}\.[a-z0-9]{2,5}/g;
const Media = {
  urls: new Map(), _cols: null, _for: null,
  async dir(w = WS.cur) { return (await navigator.storage.getDirectory()).getDirectoryHandle(WS.mediaName(w), { create: true }); },
  async hash(buf) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join(''); },
  async save(blob, ext) {
    const name = `${await this.hash(await blob.arrayBuffer())}.${ext}`;
    const dir = await this.dir(); try { await dir.getFileHandle(name); return name; } catch {}
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); return name;
  },
  /* Big files: named from their size and samples through them, so they're never read into memory whole. */
  async saveBig(blob, ext) {
    if (blob.size < 24e6) return this.save(blob, ext);
    const parts = [new TextEncoder().encode(String(blob.size))], step = blob.size / 8;
    for (let i = 0; i < 8; i++) parts.push(new Uint8Array(await blob.slice(Math.floor(i * step), Math.floor(i * step) + 65536).arrayBuffer()));
    parts.push(new Uint8Array(await blob.slice(blob.size - 65536).arrayBuffer()));
    const name = `${await this.hash(await new Blob(parts).arrayBuffer())}.${ext}`, dir = await this.dir();
    try { await dir.getFileHandle(name); return name; } catch {}
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(blob); await w.close(); return name;
  },
  async put(name, data) { const w = await (await (await this.dir()).getFileHandle(name, { create: true })).createWritable(); await w.write(data); await w.close(); },
  async has(name) { try { await (await this.dir()).getFileHandle(name); return true; } catch { return false; } },
  async file(name) { return (await (await this.dir()).getFileHandle(name)).getFile(); },
  async url(name) {
    if (!name) return ''; if (this.urls.has(name)) return this.urls.get(name);
    try { let f = await this.file(name); if (name.endsWith('.svg')) f = new Blob([f], { type: 'image/svg+xml' });
      const u = URL.createObjectURL(f); this.urls.set(name, u); return u; } catch { return ''; }
  },
  drop(name) { const u = this.urls.get(name); if (u) { URL.revokeObjectURL(u); this.urls.delete(name); } },
  /* Every text column of every table: a file is only judged unused after looking everywhere a name could be kept. */
  async cols() { if (this._cols && this._for === WS.cur) return this._cols; const out = [];
    for (const t of await dbTables()) for (const c of await DB.all(`PRAGMA table_info("${t}")`)) if (!/INT|REAL|NUM|BLOB/i.test(c.type || '')) out.push([t, c.name]);
    this._for = WS.cur; return this._cols = out; },
  async used(name) { const C = await this.cols();
    for (let k = 0; k < C.length; k += 60) if (await DB.one(C.slice(k, k + 60).map(([t, c]) => `SELECT 1 AS x FROM "${t}" WHERE instr("${c}", ?1) > 0`).join(' UNION ALL ') + ' LIMIT 1', [name])) return true;
    return false; },
  /* Removes a file only if no row still names it. */
  async release(name) { if (!name || await this.used(name)) return; try { await (await this.dir()).removeEntry(name); } catch {} this.drop(name); },
  /* Files nothing references (left by a delete or a replaced photo). Files younger than 10 minutes are kept. */
  async sweep(dry) {
    const dir = await this.dir(), files = [];
    for await (const [n, h] of dir.entries()) if (h.kind === 'file' && /^[0-9a-f]{32}\.[a-z0-9]{2,5}$/.test(n)) files.push(n);
    if (!files.length) return { n: 0, bytes: 0 };
    const used = new Set();
    for (const [t, c] of await this.cols()) for (const r of await DB.all(`SELECT "${c}" AS v FROM "${t}" WHERE "${c}" GLOB '*[0-9a-f][0-9a-f][0-9a-f][0-9a-f].*'`)) for (const m of String(r.v).match(MEDIA_NAME_RE) || []) used.add(m);
    let n = 0, bytes = 0;
    for (const name of files) { if (used.has(name)) continue;
      let f = null; try { f = await (await dir.getFileHandle(name)).getFile(); } catch {}
      if (f && Date.now() - f.lastModified < 6e5) continue;
      n++; bytes += f?.size || 0; if (dry) continue; try { await dir.removeEntry(name); } catch {} this.drop(name); }
    return { n, bytes };
  }
};

/* ---------- Modules registry (contract: PLATFORM.md section 4) ---------- */
const Modules = {
  defs: new Map(),
  define(def) { if (this.defs.has(def.id)) throw new Error('Module defined twice: ' + def.id); this.defs.set(def.id, { version: 1, defaultOn: true, views: {}, tables: {}, order: [], migrations: [], home: [], tour: [], hooks: {}, ...def }); },
  /* The modules this app includes (the profile lists them), in definition order. */
  list() { return [...this.defs.values()].filter(m => P.has(m.id)); },
  get(id) { const m = this.defs.get(id); return m && P.has(id) ? m : null; },
  label(m) { return P.moduleText?.[m.id]?.label || m.label; },
  about(m) { return P.moduleText?.[m.id]?.about || m.about || ''; },
  /* Switched on in this workspace? Unset switches follow the module's default. */
  on(id) { const m = this.get(id); if (!m) return false; const v = Settings.get('mod_' + id); return v === '' ? !!m.defaultOn : v === '1'; },
  async set(id, on) { await Settings.set('mod_' + id, on ? '1' : '0'); Router.buildNav(); },
  /* Sets every switch from a mode (on workspace creation). */
  async applyMode(modeId) { const mode = P.mode(modeId); await Settings.set('ws_mode', mode?.id || '');
    for (const m of this.list()) await Settings.set('mod_' + m.id, (mode?.off || []).includes(m.id) ? '0' : (m.defaultOn ? '1' : '0')); },
  active() { return this.list().filter(m => this.on(m.id)); },
  /* Calls a hook on every switched-on module that has it. */
  async hook(name, ...args) { const out = []; for (const m of this.active()) if (m.hooks[name]) out.push(await m.hooks[name](...args)); return out; }
};

/* ---------- Migrations: per owner, append-only, counted in app_meta as mig:<owner> ---------- */
const CORE_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`
];
async function migrate() {
  await DB.run(CORE_MIGRATIONS[0]);
  const meta = new Map((await DB.all('SELECT key, value FROM app_meta')).map(r => [r.key, r.value]));
  const owners = [['core', CORE_MIGRATIONS], ...Modules.list().map(m => [m.id, m.migrations]), ['app', App.migrations || []]];
  /* Every module the app includes is migrated, on or off, so switching one on never finds missing tables. */
  for (const [owner, list] of owners) {
    const done = +(meta.get('mig:' + owner) || 0);
    for (let i = done; i < list.length; i++) {
      try { await DB.tx([{ sql: list[i] }, { sql: 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', params: ['mig:' + owner, String(i + 1)] }]); }
      catch (e) { throw new Error(`Migration ${owner} #${i + 1} failed: ${e.message}`); }
    }
  }
  Media._cols = null;
}

/* ---------- Merge registry: every table belongs to a section (a module id, the app's sections, or null) ----------
   table -> { section, key?, fk: { column: parentTable }, refs: [media columns], scan: [JSON columns naming media], skip: [], permanent? } */
const Merge = {
  coreTables: { app_meta: { section: null }, settings: { section: 'settings' } },
  tables() {
    const out = { ...this.coreTables };
    for (const m of Modules.list()) for (const [t, c] of Object.entries(m.tables)) out[t] = { section: m.id, ...c };
    for (const [t, c] of Object.entries(App.tables || {})) out[t] = { section: 'app', ...c };
    return out;
  },
  order() { return [...Modules.list().flatMap(m => m.order.length ? m.order : Object.keys(m.tables)), ...(App.order?.length ? App.order : Object.keys(App.tables || {}))]; },
  sections() {
    const s = Modules.list().filter(m => Object.keys(m.tables).length).map(m => [m.id, Modules.label(m), m.mergeNote || '']);
    for (const x of App.sections || []) s.push(x);
    s.push(['settings', 'Settings', 'Only where yours are still blank']);
    return s;
  },
  /* Tables in the database that no one registered: shown as a warning on localhost so none is ever left out of backups. */
  async unmapped() { const T = this.tables(); return (await dbTables()).filter(t => !(t in T)); }
};

/* ---------- Router ---------- */
const CORE_VIEWS = {};   /* filled by start.js (home, settings) */
const Router = {
  views() {
    const v = { ...CORE_VIEWS };
    for (const m of Modules.list()) for (const [k, d] of Object.entries(m.views)) v[k] = { ...d, module: m.id };
    for (const [k, d] of Object.entries(App.views || {})) v[k] = { ...d, module: d.module || null };
    return v;
  },
  title(view, arg) { return typeof view?.title === 'function' ? view.title(arg) : (view?.title || ''); },
  parse() { const h = decodeURIComponent(location.hash.slice(1)), i = h.indexOf('/'); return i < 0 ? [h || 'home', ''] : [h.slice(0, i), h.slice(i + 1)]; },
  allowed(view) { return view && (!view.module || Modules.on(view.module)); },
  /* The nav button a page belongs to: its own key, or its parent's chain. */
  navKey(key, views) { let k = key, n = 0; while (views[k]?.parent && n++ < 8) k = views[k].parent; return k; },
  buildNav() {
    const nav = $('#nav'); if (!nav) return; const V = this.views();
    const items = Object.entries(V).filter(([, d]) => d.nav && this.allowed(d)).sort((a, b) => (a[1].navOrder ?? 50) - (b[1].navOrder ?? 50));
    nav.innerHTML = `<div class="brand"><img src="icon.svg" alt=""><span>${esc(P.app.name)}</span></div>` +
      items.map(([k, d], i) => { const t = d.navLabel || this.title(d), x = items.length > 5 && i >= 4;
        return `<button class="nav-btn ${x ? 'nav-x' : ''}" data-view="${k}" data-tip="${esc(d.tip || t)}">${d.icon || ''}<span>${esc(t)}</span></button>`; }).join('') +
      (items.length > 5 ? `<button class="nav-btn nav-more" data-tip="Everything else">${ICON.dots}<span>More</span></button>` : '');
    this.mark();
  },
  mark() { const V = this.views(), k = this.navKey(this.parse()[0], V); $$('#nav .nav-btn').forEach(b => b.classList.toggle('on', b.dataset.view === k));
    $('#nav .nav-more')?.classList.toggle('on', !!$(`#nav .nav-x[data-view="${k}"]`)); },
  /* Phones: the bottom bar holds the first four sections; More lists the rest in a sheet that scrolls when long. */
  more() { const list = $$('#nav .nav-x');
    const d = dialog(`<h2>More</h2><div class="nav-sheet">${list.map(b => `<button class="nav-sheet-btn ${b.classList.contains('on') ? 'on' : ''}" data-view="${b.dataset.view}">${b.innerHTML}</button>`).join('')}</div>
      <div class="row end"><button class="btn" data-x>Close</button></div>`);
    d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) { d.close(); setTimeout(() => this.go(b.dataset.view), 0); } else if (e.target.closest('[data-x]')) d.close(); }); },
  go(route) { if (location.hash === '#' + route) this.render(); else location.hash = route; },
  async render() {
    if (!Boot.booted) return;
    const V = this.views(); let [key, arg] = this.parse(); let view = V[key];
    if (!this.allowed(view)) { if (location.hash && location.hash !== '#home') { location.hash = 'home'; return; } key = 'home'; view = V.home; }
    if (typeof Tour !== 'undefined' && !Tour.on) Tour.close?.();
    $('#view-title').textContent = this.title(view, arg);
    document.body.dataset.view = key; this.mark();
    /* A fresh #view each time, so listeners a page's mount added never pile up across visits. */
    const old = $('#view'), el = old.cloneNode(false); old.replaceWith(el);
    try { el.innerHTML = await view.render(arg); await view.mount?.(arg, el); }
    catch (e) { console.error(e); el.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="muted">${esc(e.message)}</p></div>`; }
    el.scrollTop = 0;
  }
};
addEventListener('hashchange', () => { if (Dirty.guard()) Router.render(); });
document.addEventListener('click', (e) => { const b = e.target.closest('#nav .nav-btn'); if (!b) return; if (b.classList.contains('nav-more')) Router.more(); else Router.go(b.dataset.view); });

/* ---------- Boot ---------- */
const Boot = {
  booted: false,
  async run() {
    /* A browser can keep an old stylesheet while the scripts come in new: the CSS carries the build number. */
    const cssB = getComputedStyle(document.documentElement).getPropertyValue('--app-build').trim(), link = $('link[href^="app/app.css"]');
    if (link && cssB && cssB !== String(App.build)) link.href = 'app/app.css?v=' + App.build + '-' + Date.now();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
    UI.init();
    await TabLock.claim();
    try { await WS.load(); } catch (e) { console.error(e); }
    WS.tidyFolders().catch(() => {});
    if (navigator.storage?.persist) try { await navigator.storage.persist(); } catch {}
    let openId = '', forceStart = false;
    try { openId = sessionStorage.getItem('ws-open') || ''; forceStart = sessionStorage.getItem('ws-start') === '1'; sessionStorage.removeItem('ws-open'); sessionStorage.removeItem('ws-start'); } catch {}
    const w = WS.get(openId) || (!forceStart && WS.auto && WS.get(WS.last));
    if (w) this.start(w); else Start.show();
  },
  /* Opens a workspace: database, snapshot recovery, migrations, settings, then the first page. */
  async start(w, opts = {}) {
    Start.hide(); document.body.classList.add('booting');
    try {
      await WS.open(w);
      if (!(await hasData())) { const snap = await Snapshot.load(w); if (snap) { await DB.importBytes(snap); if (!w.fresh) toast('Restored from the safety copy.', 4000); } }
      const isNew = !!w.fresh; if (w.fresh) { delete w.fresh; await WS.save(); }
      await migrate();
      await Settings.load();
      /* a locked workspace asks for its password; giving up goes back to the start screen */
      if (!w.practice && !(await WsPass.unlock(w))) { try { sessionStorage.setItem('ws-start', '1'); } catch {} location.hash = ''; return location.reload(); }
      await Region.ensure();
      if (opts.mode || !Settings.get('ws_mode')) await Modules.applyMode(opts.mode || w.mode);
      if (!Settings.get('biz_name') && !w.practice) await Settings.set('biz_name', w.name);
      await wsUid();
      if (w.practice) await Practice.seed(); else Practice.tidy().catch(() => {});
      Snapshot.ready = true;
      if (isLocal()) { const miss = await Merge.unmapped(); if (miss.length) console.warn('Tables not in merge:', miss); if (miss.length) setTimeout(() => toast('Dev: tables not in merge: ' + miss.join(', '), 6000), 800); }
      this.booted = true; document.body.classList.remove('booting');
      UI.wsBadge(); Router.buildNav(); await Router.render();
      setTimeout(() => { Media.sweep().catch(() => {}); }, 8000);
      await App.started?.(w);
      if (isNew && !w.practice && Settings.get('setup_done') !== '1') setTimeout(() => Setup.run(), 400);
      if (w.practice && typeof Tour !== 'undefined') Tour.resume();
    } catch (e) {
      console.error(e); document.body.classList.remove('booting');
      Start.show(`Could not open "${w.name}": ${e.message}`);
    }
  }
};
