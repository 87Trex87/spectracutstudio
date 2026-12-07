'use strict';
/* Spectra backups: the workspace file, merge, the settings file, section files and the open-a-file viewer.
   Workspace file: MAGIC + 4-byte manifest length + manifest JSON + database bytes + every media file.
   Small JSON files (settings, sections) carry { app, kind, v, ws: { uid, name }, at }. Imports accept every older v. */

const BACKUP_MAGIC = 'SPECTRAWS1';
const MERGE_META_COLS = new Set(['id', 'uid', 'created_at', 'updated_at', 'sort']);

const Backup = {
  /* The open workspace by default; any other workspace's file can be built without opening it. */
  async build(w = WS.cur) {
    const cur = w === WS.cur;
    const db = cur ? await DB.exportBytes() : await DB.exportBytes(WS.dbPath(w)).catch(() => Snapshot.load(w));
    if (!db) throw new Error('That workspace has no data yet.');
    const media = [];
    for await (const [name, h] of (await Media.dir(w)).entries()) if (h.kind === 'file') media.push({ name, file: await h.getFile() });
    const man = { v: 1, app: P.app.ext, name: w.name, mode: w.mode, uid: cur ? await wsUid() : '', at: new Date().toISOString(), build: App.build, db: db.length, media: media.map(m => ({ name: m.name, len: m.file.size })) };
    const mb = new TextEncoder().encode(JSON.stringify(man)), head = new Uint8Array(BACKUP_MAGIC.length + 4);
    head.set(new TextEncoder().encode(BACKUP_MAGIC)); new DataView(head.buffer).setUint32(BACKUP_MAGIC.length, mb.length);
    return new Blob([head, mb, db, ...media.map(m => m.file)]);
  },
  fileName(w = WS.cur) { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${(w.name || 'workspace').replace(/[\\/:*?"<>|]+/g, '_')} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.${P.app.ext}`; },
  async save(w = WS.cur) {
    try { const blob = await this.build(w); download(blob, this.fileName(w)); if (w === WS.cur) await Settings.set('last_backup', new Date().toISOString()); toast(`Saved (${fmtBytes(blob.size)}).`); }
    catch (e) { toast('Could not save: ' + e.message, 5000); }
  },
  /* Reads a backup a piece at a time. Returns { man, db: Uint8Array, media: Map(name -> Blob) }. A bare SQLite file works too. */
  async parse(src) {
    const blob = src instanceof Blob ? src : new Blob([src]), part = async (a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());
    const head = await part(0, BACKUP_MAGIC.length + 4), magic = new TextDecoder().decode(head.slice(0, BACKUP_MAGIC.length));
    if (magic.startsWith('SQLite format 3')) return { man: { name: 'Database' }, db: await part(0, blob.size), media: new Map() };
    if (magic !== BACKUP_MAGIC) throw new Error('That file is not a workspace backup.');
    const mlen = new DataView(head.buffer).getUint32(BACKUP_MAGIC.length); let off = BACKUP_MAGIC.length + 4;
    const man = JSON.parse(new TextDecoder().decode(await part(off, off + mlen))); off += mlen;
    if (man.app && man.app !== P.app.ext) throw new Error(`That backup is from another app (${man.app}).`);
    const db = await part(off, off + man.db); off += man.db;
    const media = new Map(); for (const m of man.media || []) { media.set(m.name, blob.slice(off, off + m.len)); off += m.len; }
    return { man, db, media };
  },
  isBackup: async (f) => { const t = new TextDecoder().decode(new Uint8Array(await f.slice(0, 16).arrayBuffer())); return t.startsWith(BACKUP_MAGIC) || t.startsWith('SQLite format 3'); },
  /* A backup opened as a brand new workspace (the device's other workspaces are untouched). */
  async openAsNew(file, name) {
    const B = await this.parse(file);
    const w = await WS.create(name || B.man.name || 'Restored', B.man.mode);
    await Snapshot.put(w, B.db);
    const dir = await Media.dir(w);
    for (const [n, b] of B.media) { const o = await (await dir.getFileHandle(n, { create: true })).createWritable(); await o.write(b); await o.close(); }
    w.fresh = true; await WS.save(); return w;
  },
  /* Replaces the open workspace with a backup. Media files are added (names are content hashes, so nothing clashes). */
  async replaceHere(file) {
    const B = await this.parse(file);
    if (!await ask(`Replace "${WS.cur.name}" with this backup?\n\nEverything in this workspace now is replaced by "${B.man.name}". Save a backup of it first if you may want it back.`)) return false;
    Snapshot.ready = false;
    for (const [n, b] of B.media) if (!await Media.has(n)) await Media.put(n, b);
    await DB.importBytes(B.db); Snapshot.ready = true; await Snapshot.save();
    WS.switchTo(WS.cur.id); return true;
  },
  /* Merge: ticks sections, then adds what isn't here yet. */
  async merge(file) {
    const B = await this.parse(file), src = await DB.peek(B.db.slice());
    const counts = {}; const T = Merge.tables();
    for (const [t, rows] of Object.entries(src)) { const s = T[t]?.section; if (s) counts[s] = (counts[s] || 0) + rows.length; }
    const items = Merge.sections().filter(([id]) => counts[id]).map(([id, label, note]) => ({ id, label: `${label} (${counts[id]})`, note }));
    if (!items.length) return toast('Nothing in that backup to bring in.');
    const picked = await tickList(`Merge from "${B.man.name}"`, items, 'Merge');
    if (!picked?.length) return;
    const same = B.man.uid && B.man.uid === Settings.get('ws_uid');
    const stats = await mergeTables(src, B.media, new Set(picked));
    const lines = Merge.sections().filter(([id]) => stats[id]).map(([id, label]) => `${label}: ${stats[id].added} added, ${stats[id].skipped} already here`);
    await ask(`Merge done${same ? ' (a backup of this same workspace)' : ''}\n\n${lines.join('\n') || 'Nothing new.'}`);
    Router.render();
  }
};

/* Comparable fingerprint of a row: every shared column except ids, timestamps, sort and skipped ones. */
function mergeFp(cfg, row, cols) {
  const skip = new Set([...(cfg.skip || []), ...MERGE_META_COLS]), o = {};
  for (const k of [...cols].sort()) if (!skip.has(k)) o[k] = row[k] == null ? null : String(row[k]).trim();
  return JSON.stringify(o);
}
/* The merge engine. src: { table: rows } from a backup; media: Map(name -> Blob); picked: Set of section ids.
   Rows match by their table's key columns (e.g. a uid) or by content; ids are remapped through each table's fk map,
   and a linked row from an unticked section is brought along only when a ticked row needs it. */
async function mergeTables(src, media, picked) {
  const T = Merge.tables(), order = Merge.order().filter(t => T[t] && T[t].section), stats = {};
  const idMap = {}, fp = {}, keyIdx = {}, cols = {}, byId = {}, localCols = {};
  for (const t of order) {
    idMap[t] = new Map(); localCols[t] = new Set((await DB.all(`PRAGMA table_info("${t}")`)).map(c => c.name));
    const srcCols = src[t]?.length ? Object.keys(src[t][0]) : [...localCols[t]];
    cols[t] = srcCols.filter(c => localCols[t].has(c));
    const rows = localCols[t].size ? await DB.all(`SELECT * FROM "${t}"`) : [];
    fp[t] = new Map(rows.map(r => [mergeFp(T[t], r, cols[t]), r.id ?? true]));
    const key = T[t].key; if (key) keyIdx[t] = new Map(rows.map(r => [key.map(k => r[k]).join('\u0001'), r.id ?? true]));
    byId[t] = new Map((src[t] || []).filter(r => r.id != null).map(r => [r.id, r]));
  }
  const tally = (t, k) => { const s = T[t].section; (stats[s] ||= { added: 0, skipped: 0 })[k]++; };
  async function bring(t, row) {
    if (row.id != null && idMap[t].has(row.id)) return idMap[t].get(row.id);
    const cfg = T[t], out = { ...row };
    for (const [col, parent] of Object.entries(cfg.fk || {})) {
      if (out[col] == null) continue;
      const pr = byId[parent]?.get(out[col]); out[col] = pr ? await bring(parent, pr) : null;
    }
    let hit = null;
    if (cfg.key) { const k = cfg.key.map(c => out[c]).join('\u0001'); if (keyIdx[t].has(k)) hit = keyIdx[t].get(k); }
    if (hit == null) hit = fp[t].get(mergeFp(cfg, out, cols[t])) ?? null;
    if (hit != null) { if (row.id != null) idMap[t].set(row.id, hit); tally(t, 'skipped'); return hit; }
    const c = cols[t].filter(x => x !== 'id');
    const ins = await DB.all(`INSERT INTO "${t}" (${c.map(x => `"${x}"`).join(', ')}) VALUES (${c.map(() => '?').join(', ')})${localCols[t].has('id') ? ' RETURNING id' : ''}`, c.map(x => out[x]));
    const id = ins[0]?.id ?? true;
    if (row.id != null) idMap[t].set(row.id, id);
    fp[t].set(mergeFp(cfg, out, cols[t]), id); if (cfg.key) keyIdx[t].set(cfg.key.map(x => out[x]).join('\u0001'), id);
    for (const col of [...(cfg.refs || []), ...(cfg.scan || [])]) for (const n of String(out[col] ?? '').match(MEDIA_NAME_RE) || [])
      if (media.has(n) && !await Media.has(n)) await Media.put(n, media.get(n));
    tally(t, 'added'); return id;
  }
  for (const t of order) if (picked.has(T[t].section)) for (const row of src[t] || []) await bring(t, row);
  if (picked.has('settings')) for (const r of src.settings || []) {
    if (Settings.skip.test(r.key) || Settings.get(r.key) !== '') { tally('settings', 'skipped'); continue; }
    await Settings.set(r.key, r.value); tally('settings', 'added');
  }
  Media._cols = null;
  return stats;
}

/* ---------- Small JSON files: settings and section files ---------- */
const JsonFile = {
  async make(kind, v, body) { return { app: P.app.ext, kind, v, ws: { uid: await wsUid(), name: WS.cur.name }, at: new Date().toISOString(), ...body }; },
  save(obj, suffix) { download(new Blob([JSON.stringify(obj)], { type: 'application/json' }), `${(WS.cur.name || 'workspace').replace(/[\\/:*?"<>|]+/g, '_')}.${P.app.ext}${suffix}`); },
  async read(file) { try { const o = JSON.parse(await file.text()); return o && o.app === P.app.ext && o.kind ? o : null; } catch { return null; } }
};
/* Media travels inside section files as data URLs: { name: dataURL }. */
async function packMedia(names) { const out = {}; for (const n of new Set(names.filter(Boolean))) { try { const f = await Media.file(n); out[n] = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); } catch {} } return out; }
async function unpackMedia(map) { for (const [n, d] of Object.entries(map || {})) if (/^[0-9a-f]{32}\.[a-z0-9]{2,5}$/.test(n) && !await Media.has(n)) await Media.put(n, await (await fetch(d)).blob()); }

const SettingsFile = {
  /* Keys this workspace has set, by group (keys in no group and the skip list stay out). */
  present(values) { const out = new Map(); for (const [k, v] of Object.entries(values)) { if (Settings.skip.test(k) || v === '') continue; const g = Settings.groupOf(k); if (g) (out.get(g.id) || out.set(g.id, { g, keys: [] }).get(g.id)).keys.push(k); } return out; },
  async save() {
    const groups = this.present(Settings.cache);
    const picked = await tickList('Save settings', [...groups.values()].map(({ g, keys }) => ({ id: g.id, label: g.label, note: `${keys.length} setting${keys.length > 1 ? 's' : ''}` })), 'Save');
    if (!picked?.length) return;
    const values = {}; for (const id of picked) for (const k of groups.get(id).keys) values[k] = Settings.cache[k];
    JsonFile.save(await JsonFile.make('settings', 1, { values }), 'settings'); toast('Settings saved.');
  },
  async load(o) {
    const groups = this.present(o.values || {});
    if (!groups.size) return toast('No settings in that file.');
    const picked = await tickList(`Load settings from "${o.ws?.name || 'file'}"`, [...groups.values()].map(({ g, keys }) => ({ id: g.id, label: g.label, note: `${keys.length} setting${keys.length > 1 ? 's' : ''}` })), 'Load');
    if (!picked?.length) return;
    for (const id of picked) for (const k of groups.get(id).keys) await Settings.set(k, o.values[k]);
    toast('Settings loaded.'); Router.buildNav(); Router.render();
  }
};

/* Section files: each module (exportKind) or the app registers { kind, ext, label, v, pack(), import(file), summary(file) }.
   pack() returns { data, refs }; import gets the parsed file with media already unpacked. */
const Sections = {
  list() { return [...Modules.active().filter(m => m.exportKind).map(m => ({ module: m.id, label: Modules.label(m), ...m.exportKind })), ...(App.exportKinds || [])]; },
  get(kind) { return this.list().find(k => k.kind === kind); },
  async export(kind) { const k = this.get(kind); if (k.export) return k.export(); const { data, refs } = await k.pack(); const o = await JsonFile.make(kind, k.v || 1, { data, media: await packMedia(refs || []) }); JsonFile.save(o, k.ext || kind); toast(`${k.label} saved.`); },
  async import(o) { const k = this.get(o.kind); if (!k) return toast('That section is switched off or not in this app.'); if (!k.export) await unpackMedia(o.media); await k.import(o); Router.render(); }
};

/* ---------- Open a file: shows what's inside without importing, then Import / Open ---------- */
const Files = {
  async open(file) {
    file = file || await pickFile(`.${P.app.ext},.${P.app.ext}settings,${this.exts()},.sqlite,.db`); if (!file) return;
    if (await Backup.isBackup(file)) return this.backupCard(file);
    const o = await JsonFile.read(file); if (!o) return toast(`That file is not a ${P.app.name} file.`);
    if (o.kind === 'settings') return this.card(o, 'Settings', `${Object.keys(o.values || {}).length} settings`, [['load', 'Load…', () => SettingsFile.load(o)]]);
    const k = Sections.get(o.kind) || Modules.list().map(m => m.exportKind).find(x => x?.kind === o.kind);
    if (!k) return toast('This app does not know that kind of file.');
    const on = !!Sections.get(o.kind);
    this.card(o, k.label, k.summary?.(o) || '', on ? [['imp', 'Import…', () => Sections.import(o)]] : [], on ? '' : 'Its module is switched off in Settings > Modules.');
  },
  exts() { return Modules.list().map(m => m.exportKind).filter(Boolean).map(k => `.${P.app.ext}${k.ext || k.kind}`).join(','); },
  card(o, label, summary, acts, warn) {
    const d = dialog(`<h2>${esc(label)}</h2><p class="muted">From "${esc(o.ws?.name || '?')}" · ${esc(fmtDate(o.at))}${o.ws?.uid === Settings.get('ws_uid') ? ' · this workspace' : ''}</p>
      ${summary ? `<p>${esc(summary)}</p>` : ''}${warn ? `<p class="warn">${esc(warn)}</p>` : ''}
      <div class="row end"><button class="btn" data-a="x">Close</button>${acts.map(([id, l]) => `<button class="btn primary" data-a="${id}">${esc(l)}</button>`).join('')}</div>`);
    d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; const a = acts.find(x => x[0] === b.dataset.a); d.close(); a?.[2](); });
  },
  async backupCard(file) {
    let B; try { B = await Backup.parse(file); } catch (e) { return toast(e.message, 5000); }
    const T = Merge.tables(), src = await DB.peek(B.db.slice()), counts = {};
    for (const [t, rows] of Object.entries(src)) { const s = T[t]?.section; if (s && s !== 'settings') counts[s] = (counts[s] || 0) + rows.length; }
    const parts = Merge.sections().filter(([id]) => counts[id]).map(([id, l]) => `${l}: ${counts[id]}`);
    const d = dialog(`<h2>Workspace backup</h2><p class="muted">"${esc(B.man.name)}"${B.man.at ? ' · ' + esc(fmtDate(B.man.at)) : ''} · ${fmtBytes(file.size)} · ${B.media.size} file${B.media.size === 1 ? '' : 's'}</p>
      <p>${esc(parts.join(' · ') || 'No records yet (settings only).')}</p>
      <div class="col">
        <button class="btn primary" data-a="new">Open as a new workspace</button>
        ${Boot.booted ? `<button class="btn" data-a="merge">Merge into "${esc(WS.cur.name)}"…</button><button class="btn danger-o" data-a="rep">Replace "${esc(WS.cur.name)}"…</button>` : ''}
        <button class="btn" data-a="x">Close</button></div>`);
    d.el.addEventListener('click', async (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close();
      try {
        if (a === 'new') { const name = await askText('Name for the new workspace', B.man.name || 'Restored'); if (name === null) return; const w = await Backup.openAsNew(file, name.trim() || 'Restored'); WS.switchTo(w.id); }
        if (a === 'merge') await Backup.merge(file);
        if (a === 'rep') await Backup.replaceHere(file);
      } catch (err) { toast(err.message, 5000); } });
  }
};
