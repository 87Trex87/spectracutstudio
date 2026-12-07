'use strict';
/* Spectra records: shared pieces every module's records use.
   Fields  - the profile's extra fields per module, kept in a record's `extra` JSON column.
   Rec     - insert / update / delete helpers (uid, timestamps, Undo, media release).
   Lib     - folders and favourites for any list of saved work (kept by uid in settings lib_<kind>).
   ListPage - one list page: search, folders, favourites, sort, + New, tap to open, row menu.
   Pick    - the one picker for choosing saved work (folders + search), from any registered kind.
   Section import between workspaces is Xchg.import (core/exchange.js). */

/* ---------- Profile fields ---------- */
const Fields = {
  list: (module) => P.fields?.[module] || [],
  parse: (json) => { try { return JSON.parse(json || '{}') || {}; } catch { return {}; } },
  /* One input for a field. f = { id, label, type, unit, options | from (kinds key), hint } */
  input(f, v) {
    const id = `fx-${f.id}`, val = esc(v ?? '');
    switch (f.type) {
      case 'long': return `<textarea class="in" rows="3" id="${id}" data-fx="${f.id}">${val}</textarea>`;
      case 'number': case 'money': return `<div class="unit-in"><input class="in" inputmode="decimal" id="${id}" data-fx="${f.id}" value="${val}"><span>${esc(f.type === 'money' ? (Settings.get('currency') || P.units.money || '') : (f.unit || ''))}</span></div>`;
      case 'date': return `<input class="in" type="date" id="${id}" data-fx="${f.id}" value="${val}">`;
      case 'check': return `<input type="checkbox" id="${id}" data-fx="${f.id}" ${v ? 'checked' : ''}>`;
      case 'pick': { const opts = f.options || P.kinds?.[f.from] || [];
        return `<select class="in" id="${id}" data-fx="${f.id}"><option value=""></option>${opts.map(o => `<option ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; }
      default: return `<input class="in" id="${id}" data-fx="${f.id}" value="${val}">`;
    }
  },
  render(module, extra) { const L = this.list(module); if (!L.length) return ''; const x = typeof extra === 'string' ? this.parse(extra) : (extra || {});
    return L.map(f => { const h = f.type === 'check' ? toggle(`fx-${f.id}`, f.label, !!x[f.id], f.hint).replace(`id="fx-${f.id}"`, `id="fx-${f.id}" data-fx="${f.id}"`) : field(f.label, this.input(f, x[f.id]), f.hint);
      return f.when ? `<div class="fx-when" data-when="${esc(f.when.join('|'))}">${h}</div>` : h; }).join(''); },
  /* Fields with `when: [values]` show only while the record's deciding value (e.g. its category) is one of them. */
  when(root, v) { for (const w of $$('.fx-when', root)) w.hidden = !w.dataset.when.split('|').includes(v || ''); },
  read(root, module, old) { const x = typeof old === 'string' ? this.parse(old) : { ...(old || {}) };
    for (const f of this.list(module)) { const el = $(`[data-fx="${f.id}"]`, root); if (!el) continue;
      if (el.closest('.fx-when')?.hidden) { delete x[f.id]; continue; }
      let v = f.type === 'check' ? el.checked : el.value.trim(); if ((f.type === 'number' || f.type === 'money') && v !== '') v = Number(v);
      if (v === '' || v === false) delete x[f.id]; else x[f.id] = v; }
    return JSON.stringify(x); },
  /* Short text of a record's extra fields, for list rows and cards: "Thickness 3 mm · Colour Clear" */
  summary(module, extra) { const x = this.parse(extra); return this.list(module).filter(f => x[f.id] != null && x[f.id] !== '' && f.type !== 'long')
    .map(f => `${f.label} ${f.type === 'check' ? '✓' : x[f.id]}${f.unit ? ' ' + f.unit : ''}`).join(' · '); }
};

/* ---------- Records ---------- */
const Rec = {
  /* Inserts a row with a new uid and timestamps; returns its id. */
  async insert(table, o) { const row = { uid: newUid(), ...o }; const k = Object.keys(row);
    return (await DB.all(`INSERT INTO "${table}" (${k.map(c => `"${c}"`).join(', ')}) VALUES (${k.map(() => '?').join(', ')}) RETURNING id`, k.map(c => row[c])))[0].id; },
  async update(table, id, o) { const k = Object.keys(o); if (!k.length) return;
    await DB.run(`UPDATE "${table}" SET ${k.map(c => `"${c}" = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`, [...k.map(c => o[c]), id]); },
  get: (table, id) => DB.one(`SELECT * FROM "${table}" WHERE id = ?`, [id]),
  /* Deletes with Undo. parts: extra [table, where, params] rows that go with it (deleted by cascade); refs: media names. */
  async remove(table, id, { label, parts = [], refs = [], redraw } = {}) {
    const snap = await Undel.snap([[table, 'id = ?', [id]], ...parts]);
    await DB.run(`DELETE FROM "${table}" WHERE id = ?`, [id]);
    Undel.offer(`${label || 'Deleted'}.`, snap, refs, redraw);
  }
};
/* Image files from the device are shrunk to a JPEG so phone photos stay small; returns the media name. */
async function savePhoto(file, max = 1600) {
  if (!/^image\//.test(file.type) || /svg/.test(file.type)) return Media.save(file, (file.name.split('.').pop() || 'bin').toLowerCase().slice(0, 5));
  const bmp = await createImageBitmap(file), s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return Media.save(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86)), 'jpg');
}
/* Fills every <img data-ref="name"> inside root from media. */
async function fillThumbs(root) { for (const im of $$('img[data-ref]', root)) { const u = await Media.url(im.dataset.ref); if (u) im.src = u; else im.remove(); } }

/* ---------- Folders and favourites (per kind, by uid) ---------- */
Settings.groups.push({ id: 'lib', label: 'Folders and favourites', keys: [/^lib_/] });
const Lib = {
  get(kind) { const o = Fields.parse(Settings.get('lib_' + kind)); return { folders: o.folders || [], in: o.in || {}, fav: o.fav || {} }; },
  async put(kind, o) { await Settings.set('lib_' + kind, JSON.stringify(o)); },
  async addFolder(kind) { const n = (await askText('Folder name', ''))?.trim(); if (!n) return null; const L = this.get(kind), f = { id: newUid().slice(0, 8), name: n }; L.folders.push(f); await this.put(kind, L); return f.id; },
  async renameFolder(kind, id) { const L = this.get(kind), f = L.folders.find(x => x.id === id); if (!f) return; const n = (await askText('Folder name', f.name))?.trim(); if (!n) return; f.name = n; await this.put(kind, L); },
  async removeFolder(kind, id) { const L = this.get(kind), f = L.folders.find(x => x.id === id); if (!f) return false;
    if (!await ask(`Remove the folder "${f.name}"?\n\nWhat's in it stays; it just leaves the folder.`)) return false;
    L.folders = L.folders.filter(x => x.id !== id); for (const u in L.in) if (L.in[u] === id) delete L.in[u]; await this.put(kind, L); return true; },
  async toggleFav(kind, uid) { const L = this.get(kind); if (L.fav[uid]) delete L.fav[uid]; else L.fav[uid] = 1; await this.put(kind, L); return !!L.fav[uid]; },
  async move(kind, uid, folder) { const L = this.get(kind); if (folder) L.in[uid] = folder; else delete L.in[uid]; await this.put(kind, L); },
  /* Folder pick menu: resolves a folder id, '' for none, or null when cancelled. */
  async pickFolder(kind, cur) { const L = this.get(kind);
    const d = dialog(`<h2>Move to folder</h2><div class="col">${[['', 'No folder'], ...L.folders.map(f => [f.id, f.name])].map(([id, n]) => `<button class="btn ${id === (cur || '') ? 'primary' : ''}" data-f="${id}">${esc(n)}</button>`).join('')}
      <button class="btn" data-f="+">+ New folder</button><button class="btn" data-x>Cancel</button></div>`);
    d.el.addEventListener('click', async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x !== undefined) return d.close(null);
      if (b.dataset.f === '+') { const id = await this.addFolder(kind); if (id) d.close(id); return; } d.close(b.dataset.f); });
    const v = await d.done; return v === false || v == null ? null : v; }
};

/* ---------- List page ----------
   cfg = { kind, table, label, newRoute, open(row) -> route, row(row) -> { title, sub, ref },
           search: [columns], sorts: [[id, label, ORDER BY]], where?, menu?: [[id, label, fn(row)]], remove(row, redraw), exchange?,
           actions?: [[id, label, fn(el, shownRows), tip]] (a row of buttons under the bar), groups?(rows) -> [[heading, rows, cls]],
           rowEnd?(row) -> html before the star, mount?(el, draw) for the module's own wiring, after?(el, rows) once drawn } */
const ListState = {};   /* per kind: { q, folder, sort } kept while the app is open */
function listPage(cfg) {
  const st = ListState[cfg.kind] ||= { q: '', folder: '', facet: '', src: '', sort: cfg.sorts?.[0]?.[0] || '' };
  return {
    render: () => `<div class="page"><div class="list-bar">
        <input class="in list-q" type="search" placeholder="Search" value="${esc(st.q)}" aria-label="Search">
        ${cfg.facet ? `<select class="in list-facet" aria-label="${esc(cfg.facet.label)}"><option value="">${esc(cfg.facet.all || 'All')}</option>${cfg.facet.values().map(v => `<option ${v === st.facet ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>` : ''}
        ${cfg.sorts?.length > 1 ? seg('list-sort', cfg.sorts.map(s => [s[0], s[1]]), st.sort) : ''}
        ${cfg.exchange ? `<button class="tb-btn list-exp" data-tip="Export to another workspace: the ones shown or all of yours">${ICON.up}</button><button class="tb-btn list-imp" data-tip="Import from another workspace's file">${ICON.down}</button>` : ''}
        <select class="in list-src" hidden aria-label="Where from"></select>
        ${Table.kinds[cfg.kind] ? `<button class="tb-btn list-table" data-tip="Table: pick columns and filters, export CSV, print or save as PDF">${ICON.table}</button>` : ''}
        ${cfg.newRoute ? `<button class="btn primary list-new">${ICON.plus}<span>New</span></button>` : ''}</div>
      ${cfg.actions?.length ? `<div class="list-acts">${cfg.actions.map(([id, l, , tip]) => `<button class="btn" data-act="${id}" ${tip ? `data-tip="${esc(tip)}"` : ''}>${esc(l)}</button>`).join('')}</div>` : ''}
      <div class="chips" id="list-chips"></div><div class="list${cfg.grid ? ' grid' : ''}" id="list-items"></div><div id="list-after"></div></div>`,
    async mount(_, el) {
      const draw = async () => {
        const L = Lib.get(cfg.kind);
        $('#list-chips', el).innerHTML = [['', 'All'], ['*', '★ Favourites'], ...L.folders.map(f => [f.id, f.name])].map(([id, n]) => `<button class="chip ${st.folder === id ? 'on' : ''}" data-folder="${id}">${esc(n)}</button>`).join('') +
          `<button class="chip add" data-folder="+" data-tip="New folder">+ Folder</button>`;
        const order = cfg.sorts?.find(s => s[0] === st.sort)?.[2] || 'id DESC';
        let rows = await DB.all(`SELECT * FROM "${cfg.table}" ${cfg.where ? 'WHERE ' + cfg.where : ''} ORDER BY ${order}`);
        const q = st.q.trim().toLowerCase();
        if (q) rows = rows.filter(r => cfg.search.some(c => String(r[c] ?? '').toLowerCase().includes(q)) || Fields.summary(cfg.kind, r.extra).toLowerCase().includes(q));
        if (st.folder === '*') rows = rows.filter(r => L.fav[r.uid]); else if (st.folder) rows = rows.filter(r => L.in[r.uid] === st.folder);
        if (cfg.facet && st.facet) rows = rows.filter(r => (r[cfg.facet.col] || '') === st.facet);
        if (cfg.exchange) { const tags = await Xchg.sources(Xchg.kinds[cfg.exchange]), sel = $('.list-src', el); sel.hidden = !tags;
          if (tags) { sel.innerHTML = [['', 'All sources'], ['mine', 'Mine'], ['imported', 'Imported'], ['ghost', 'Read-only'], ...tags.map(t => ['tag:' + t, 'Tag: ' + t])].map(([v, l]) => `<option value="${esc(v)}" ${v === st.src ? 'selected' : ''}>${esc(l)}</option>`).join('');
            rows = rows.filter(r => Xchg.srcTest(st.src, r)); } }
        el._shown = rows;
        const box = $('#list-items', el);
        const one = (r) => { const v = cfg.row(r);
          return `<div class="li ${v.cls || ''}" data-id="${r.id}"><button class="li-open">${v.ref ? `<img data-ref="${esc(v.ref)}" alt="">` : `<span class="li-ph">${esc((v.title || '?').trim().slice(0, 1).toUpperCase())}</span>`}
            <span class="li-t"><b>${esc(v.title || 'Untitled')}</b>${v.sub || v.badge ? `<small class="muted">${v.badge || ''}${esc(v.sub || '')}</small>` : ''}</span></button>
            ${cfg.rowEnd ? cfg.rowEnd(r) : ''}<button class="tb-btn li-fav ${L.fav[r.uid] ? 'on' : ''}" data-tip="Favourite">${L.fav[r.uid] ? '★' : '☆'}</button>
            <button class="tb-btn li-more" data-tip="Folder, export, delete">${ICON.dots}</button></div>`; };
        const groups = cfg.groups ? cfg.groups(rows).filter(g => g[1].length) : [['', rows]];
        box.innerHTML = rows.length ? groups.map(([h, list, cls]) => `${h ? `<h3 class="list-h ${cls || ''}">${esc(h)}</h3>` : ''}${list.map(one).join('')}`).join('')
          : `<p class="muted center list-empty">${q || st.folder ? 'Nothing matches.' : esc(cfg.empty || 'Nothing here yet.')}</p>`;
        fillThumbs(box);
        box._rows = new Map(rows.map(r => [String(r.id), r]));
        await cfg.after?.(el, rows);
      };
      const rowOf = (e) => $('#list-items', el)._rows.get(e.target.closest('.li')?.dataset.id);
      $('.list-q', el).oninput = (e) => { st.q = e.target.value; clearTimeout(draw._t); draw._t = setTimeout(draw, 150); };
      el.addEventListener('seg', (e) => { st.sort = e.detail; draw(); });
      $('.list-new', el)?.addEventListener('click', () => Router.go(cfg.newRoute));
      $('.list-facet', el)?.addEventListener('change', (e) => { st.facet = e.target.value; draw(); });
      $('.list-src', el).addEventListener('change', (e) => { st.src = e.target.value; draw(); });
      $('.list-exp', el)?.addEventListener('click', () => Xchg.export(cfg.exchange, el._shown));
      $('.list-imp', el)?.addEventListener('click', async () => { const f = await pickFile(`.${P.app.ext}${Xchg.kinds[cfg.exchange].ext},application/json`); if (!f) return;
        const o = await JsonFile.read(f); if (o?.kind !== cfg.exchange) return toast(`That isn't a ${Xchg.kinds[cfg.exchange].label().toLowerCase()} file.`); if (await Xchg.import(cfg.exchange, o)) draw(); });
      $('.list-table', el)?.addEventListener('click', () => Router.go('table/' + cfg.kind));
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); const a = b && cfg.actions?.find(x => x[0] === b.dataset.act); if (a) a[2](el, el._shown || []); });
      cfg.mount?.(el, draw);
      el.addEventListener('click', async (e) => {
        const chip = e.target.closest('[data-folder]');
        if (chip) { const f = chip.dataset.folder;
          if (f === '+') { const id = await Lib.addFolder(cfg.kind); if (id) st.folder = id; }
          else if (f && f !== '*' && st.folder === f) { const d = dialog(`<h2>${esc(chip.textContent)}</h2><div class="col"><button class="btn" data-a="ren">Rename</button><button class="btn danger-o" data-a="del">Remove folder</button><button class="btn" data-a="x">Close</button></div>`);
            d.el.addEventListener('click', async (ev) => { const a = ev.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close();
              if (a === 'ren') await Lib.renameFolder(cfg.kind, f); if (a === 'del' && await Lib.removeFolder(cfg.kind, f)) st.folder = ''; draw(); }); return; }
          else st.folder = f;
          return draw(); }
        const r = rowOf(e); if (!r || e.target.closest('.li-own')) return;
        if (e.target.closest('.li-open')) return Router.go(cfg.open(r));
        if (e.target.closest('.li-fav')) { await Lib.toggleFav(cfg.kind, r.uid); return draw(); }
        if (e.target.closest('.li-more')) {
          const acts = [['folder', 'Move to folder…'], ...(cfg.menu || []).map(m => [m[0], m[1]]), ...(cfg.exchange && !r.src_uid ? [['exp', 'Export this one']] : []), ['del', 'Delete']];
          const d = dialog(`<h2>${esc(cfg.row(r).title || 'Untitled')}</h2><div class="col">${acts.map(([id, l]) => `<button class="btn ${id === 'del' ? 'danger-o' : ''}" data-a="${id}">${esc(l)}</button>`).join('')}<button class="btn" data-a="x">Close</button></div>`);
          d.el.addEventListener('click', async (ev) => { const a = ev.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close();
            if (a === 'folder') { const f = await Lib.pickFolder(cfg.kind, Lib.get(cfg.kind).in[r.uid]); if (f !== null) { await Lib.move(cfg.kind, r.uid, f); draw(); } }
            if (a === 'exp') Xchg.export(cfg.exchange, null, r);
            if (a === 'del') cfg.remove(r, draw);
            const m = cfg.menu?.find(x => x[0] === a); if (m) await m[2](r, draw); });
        }
      });
      await draw();
    }
  };
}

/* ---------- The one picker for saved work ----------
   Kinds register { kind, label, table, row(row), search, where?, sort } (usually the same cfg as their list page).
   Pick.open(kind) resolves the chosen row, or null. */
const Pick = {
  kinds: {},
  add(cfg) { this.kinds[cfg.kind] = cfg; },
  async open(kind, title) {
    const cfg = this.kinds[kind]; if (!cfg) return null;
    const L = Lib.get(kind), all = await DB.all(`SELECT * FROM "${cfg.table}" ${cfg.where ? 'WHERE ' + cfg.where : ''} ORDER BY ${cfg.sorts?.[0]?.[2] || 'id DESC'}`);
    let folder = '', q = '';
    const d = dialog(`<h2>${esc(title || 'Choose ' + cfg.label.toLowerCase())}</h2><input class="in" type="search" placeholder="Search" id="pk-q">
      <div class="chips" id="pk-chips"></div><div class="list pick-list" id="pk-list"></div><div class="row end"><button class="btn" data-x>Cancel</button></div>`, { wide: true });
    const draw = () => {
      $('#pk-chips', d.el).innerHTML = [['', 'All'], ['*', '★ Favourites'], ...L.folders.map(f => [f.id, f.name])].map(([id, n]) => `<button class="chip ${folder === id ? 'on' : ''}" data-folder="${id}">${esc(n)}</button>`).join('');
      let rows = all; const s = q.trim().toLowerCase();
      if (s) rows = rows.filter(r => cfg.search.some(c => String(r[c] ?? '').toLowerCase().includes(s)) || Fields.summary(kind, r.extra).toLowerCase().includes(s));
      if (folder === '*') rows = rows.filter(r => L.fav[r.uid]); else if (folder) rows = rows.filter(r => L.in[r.uid] === folder);
      $('#pk-list', d.el).innerHTML = rows.map(r => { const v = cfg.row(r); return `<div class="li"><button class="li-open" data-id="${r.id}">${v.ref ? `<img data-ref="${esc(v.ref)}" alt="">` : `<span class="li-ph">${esc((v.title || '?').slice(0, 1).toUpperCase())}</span>`}<span class="li-t"><b>${esc(v.title || 'Untitled')}</b>${v.sub ? `<small class="muted">${esc(v.sub)}</small>` : ''}</span></button></div>`; }).join('') || '<p class="muted center">Nothing matches.</p>';
      fillThumbs($('#pk-list', d.el));
    };
    $('#pk-q', d.el).oninput = (e) => { q = e.target.value; draw(); };
    d.el.addEventListener('click', (e) => { const c = e.target.closest('[data-folder]'); if (c) { folder = c.dataset.folder; return draw(); }
      const b = e.target.closest('[data-id]'); if (b) return d.close(all.find(r => String(r.id) === b.dataset.id)); if (e.target.closest('[data-x]')) d.close(null); });
    draw(); setTimeout(() => $('#pk-q', d.el).focus(), 30);
    return (await d.done) || null;
  }
};

/* ---------- An editable list of words kept in one setting (customer types, payment types...) ----------
   Stored as a JSON array; an unset setting gives the defaults. */
const WordList = {
  get(key, defaults) { const v = Settings.get(key); if (!v) return [...(defaults || [])]; try { const a = JSON.parse(v); return Array.isArray(a) ? a : [...defaults]; } catch { return [...(defaults || [])]; } },
  render(key, defaults, hint) { return `<div class="wl" data-wl="${key}"><div class="chips wl-chips">${this.get(key, defaults).map(w => `<span class="chip">${esc(w)} <button type="button" class="wl-x" data-w="${esc(w)}" aria-label="Remove">×</button></span>`).join('')}</div>
    <div class="row"><input class="in wl-in" placeholder="Add another"><button type="button" class="btn small wl-add">Add</button></div>${hint ? `<p class="muted tiny">${esc(hint)}</p>` : ''}</div>`; },
  mount(root, key, defaults) { const box = $(`[data-wl="${key}"]`, root); if (!box) return;
    const redraw = () => { const t = document.createElement('div'); t.innerHTML = this.render(key, defaults); box.replaceWith(t.firstElementChild); this.mount(root, key, defaults); };
    $('.wl-add', box).onclick = async () => { const v = $('.wl-in', box).value.trim(); if (!v) return; const a = this.get(key, defaults); if (!a.includes(v)) a.push(v); await Settings.set(key, JSON.stringify(a)); redraw(); };
    $('.wl-in', box).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('.wl-add', box).click(); } };
    box.onclick = async (e) => { const x = e.target.closest('.wl-x'); if (!x) return; await Settings.set(key, JSON.stringify(this.get(key, defaults).filter(w => w !== x.dataset.w))); redraw(); }; }
};
