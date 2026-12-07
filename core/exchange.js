'use strict';
/* Spectra exchange: moving records between workspaces (a co-worker's into the owner's, a phonebook to a new shop).
   Following InkForge's client export/import:
   - Export the ones shown or all of your own, or one from its menu. Records you imported from elsewhere are never
     exported again (they belong to the other workspace).
   - Import shows a preview: New, Changed (what changed), Already here (same phone/email etc.: it gets the tag and its
     blanks filled, and stays yours), and Deleted there (unticked). Importing again updates instead of adding twice:
     each imported row remembers where it came from (src_uid = the record's uid there, src_ws = that workspace's uid).
   - Tag them with a name and colour, and add them for real or read-only (kept for reference: can't be edited, and
     left out of stats and totals).
   A module's table needs the columns src_uid, src_ws, tag, tag_color, ghost. Register with
   Xchg.add({ kind, module, table, ext, v, label(), fields: [cols exchanged], labels: { col: 'Label' }, name(row),
              keys(row) -> [match keys], photo: 'photo_ref', media?(row) -> [every media name when there are several], exportOpts?: [{ id, label, fields, on }] (fields left out when off;
              an import then keeps what's here for them) }) */
const TAG_COLS = ['#ff7a1a', '#1fb5a8', '#4f8cff', '#b45cff', '#e5484d', '#46a758', '#e8b100', '#8a8f98'];
const xNorm = (v) => v == null ? '' : String(v).trim();

const Xchg = {
  kinds: {},
  add(cfg) { this.kinds[cfg.kind] = cfg; },
  get(kind) { const c = this.kinds[kind]; return c && (!c.module || Modules.on(c.module)) ? c : null; },
  /* What Sections and Files use: the section-file entry of a kind. */
  section(kind) { const X = this.kinds[kind]; return { kind, ext: X.ext, v: X.v, get label() { return X.label(); },
    summary: (o) => `${o.rows?.length || 0} from "${o.ws?.name || '?'}"`, export: () => Xchg.export(kind), import: (o) => Xchg.import(kind, o) }; },
  own: (X) => DB.all(`SELECT * FROM "${X.table}" WHERE src_uid IS NULL ORDER BY id`),

  /* shown: rows on screen (a filtered list or table); one: a single record (exports it straight away). */
  async export(kind, shown, one) {
    const X = this.kinds[kind], own = await this.own(X); let list;
    if (one) list = one.src_uid ? [] : [one];
    else {
      const vis = (shown || []).filter(r => !r.src_uid); let photos = true;
      const d = dialog(`<h2>Export ${esc(X.label().toLowerCase())}</h2><p class="muted">A file to load into another workspace, for example the owner's. Ones you imported from elsewhere are left out.</p>
        <div class="col">${shown && vis.length < own.length ? `<button class="btn primary" data-a="shown">The ${vis.length} shown</button>` : ''}
        <button class="btn ${shown && vis.length < own.length ? '' : 'primary'}" data-a="all">All ${own.length} of yours</button></div>
        ${X.photo ? toggle('xp-photos', 'Include photos', true, 'Photos make the file bigger.') : ''}
        ${(X.exportOpts || []).map(o => toggle('xp-' + o.id, o.label, o.on !== false, o.hint)).join('')}
        <div class="row end"><button class="btn" data-a="x">Cancel</button></div>`);
      const drop = new Set((X.exportOpts || []).filter(o => o.on === false).flatMap(o => o.fields));
      d.el.addEventListener('change', (e) => { if (e.target.id === 'xp-photos') photos = e.target.checked;
        const o = X.exportOpts?.find(x => 'xp-' + x.id === e.target.id); if (o) for (const f of o.fields) e.target.checked ? drop.delete(f) : drop.add(f); });
      X._drop = drop;
      d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) d.close(a === 'x' ? null : a); });
      const pick = await d.done; if (!pick) return;
      list = pick === 'all' ? own : vis; X._photos = photos;
    }
    if (!list.length) return toast(one ? 'That one was imported from another workspace, so it isn\'t exported again.' : 'Nothing of yours to export.', 4000);
    const media = X.photo && (one || X._photos !== false) ? await packMedia(list.flatMap(r => X.media ? X.media(r) : [r[X.photo]])) : {};
    const o = await JsonFile.make(kind, X.v, { all: own.map(r => r.uid), rows: list.map(r => ({ uid: r.uid, ...Object.fromEntries(X.fields.filter(k => one || !X._drop?.has(k)).map(k => [k, r[k] ?? null])) })), media });
    JsonFile.save(o, X.ext); toast(`Saved ${list.length} ${list.length === 1 ? X.one() : X.label().toLowerCase()}.`);
  },

  async import(kind, P0) {
    const X = this.get(kind); if (!X) return toast('That section is switched off.');
    const self = P0.ws?.uid === Settings.get('ws_uid'), F = X.fields.filter(k => P0.rows.some(x => x && k in x));   /* older files lack newer fields: yours stay */
    const all = await DB.all(`SELECT * FROM "${X.table}"`);
    const mine = self ? all.filter(r => !r.src_uid) : all.filter(r => r.src_ws === P0.ws.uid);
    const byUid = new Map(mine.map(r => [self ? r.uid : r.src_uid, r]));
    const byKey = new Map(); for (const r of all) if (!r.src_ws || r.src_ws !== P0.ws.uid) for (const k of X.keys(r)) if (!byKey.has(k)) byKey.set(k, r);
    const items = P0.rows.map(x => { const h = byUid.get(x.uid);
      if (h) { const diff = F.filter(k => xNorm(h[k]) !== xNorm(x[k])); return { x, h, st: diff.length ? 'changed' : 'same', diff }; }
      const m = X.keys(x).map(k => byKey.get(k)).find(Boolean);
      if (!m) return { x, st: 'new' };
      const diff = F.filter(k => !xNorm(m[k]) && xNorm(x[k]));   /* yours stays yours: only the tag and its blanks */
      return { x, h: m, st: diff.length || !m.tag ? 'match' : 'same', diff }; });
    const allSet = new Set(P0.all || []), gone = self ? [] : mine.filter(r => !allSet.has(r.src_uid)).map(h => ({ h, st: 'gone' }));
    const last = mine.find(r => r.tag);
    const st = { tagOn: !self, tag: last?.tag || P0.ws.name || 'Imported', col: last?.tag_color || TAG_COLS[1], ghost: !!last?.ghost, skip: new Set(gone.map(g => g.h.src_uid)) };
    const key = (it) => it.x?.uid || it.h.src_uid;
    const label = (k) => X.labels?.[k] || k.replace(/_/g, ' ');
    const d = dialog('', { wide: true }); const card = $('.dlg-card', d.el);
    const draw = () => {
      const L = [...items, ...gone].filter(it => it.st !== 'same'), n = (s) => items.filter(i => i.st === s && !st.skip.has(i.x.uid)).length;
      const k = { n: n('new'), c: n('changed'), m: n('match'), g: gone.filter(i => !st.skip.has(i.h.src_uid)).length, same: items.filter(i => i.st === 'same').length };
      card.innerHTML = `<h2>Import ${esc(X.label().toLowerCase())}</h2>
        <p class="muted">From <b>${esc(P0.ws.name)}</b>, saved ${esc(fmtDate(P0.at))}. ${P0.rows.length} in the file${k.same ? `, ${k.same} already here and the same` : ''}.</p>
        <div class="xi-opts">${toggle('xi-tag', 'Tag them', st.tagOn, 'A coloured label showing where they came from.')}
          ${st.tagOn ? `<div class="row xi-tag"><input class="in" id="xi-tagn" value="${esc(st.tag)}" placeholder="Name"><span class="dots">${TAG_COLS.map(c => `<button class="dot ${st.col === c ? 'on' : ''}" data-col="${c}" style="background:${c}" aria-label="Colour"></button>`).join('')}</span></div>` : ''}
          ${self ? '' : field('Add them', seg('xi-mode', [['full', 'For real'], ['ghost', 'Read-only']], st.ghost ? 'ghost' : 'full'), 'Read-only: kept for reference, can\'t be edited here, and left out of stats and totals.')}</div>
        ${L.length ? `<div class="tbl-wrap xi-list"><table class="tbl xi"><thead><tr><th></th><th>What</th><th>Name</th><th>Details</th></tr></thead><tbody>${L.map(it => {
          const r = it.x || it.h, kk = key(it);
          const what = { new: '<span class="xb new">New</span>', changed: '<span class="xb chg">Changed</span>', match: '<span class="xb chg">Already here</span>', gone: '<span class="xb gone">Deleted there</span>' }[it.st];
          const det = it.st === 'changed' ? it.diff.map(f => `<div><b>${esc(label(f))}:</b> <s>${esc(xNorm(it.h[f]) || '—')}</s> → ${esc(xNorm(it.x[f]) || '—')}</div>`).join('')
            : it.st === 'match' ? `<span class="muted">Same as ${esc(X.name(it.h))}: tag it${it.diff.length ? ' and fill in ' + it.diff.map(label).join(', ') : ''}</span>`
            : it.st === 'gone' ? '<span class="muted">Remove it here too?</span>' : esc(X.detail?.(r) || '');
          return `<tr><td><input type="checkbox" data-k="${esc(kk)}" ${st.skip.has(kk) ? '' : 'checked'}></td><td>${what}</td><td>${esc(X.name(r))}</td><td class="xi-d">${det}</td></tr>`; }).join('')}</tbody></table></div>`
          : '<p class="muted center">Nothing to add or change: everything matches.</p>'}
        <div class="row end"><span class="muted tiny xi-sum">${k.n} new · ${k.c} changed · ${k.m} tagged · ${k.g} to remove</span>
          <button class="btn" data-a="x">Cancel</button><button class="btn primary" data-a="go" ${k.n + k.c + k.m + k.g ? '' : 'disabled'}>Import</button></div>`;
    };
    card.addEventListener('click', (e) => { const c = e.target.closest('[data-col]'); if (c) { st.col = c.dataset.col; return draw(); }
      const a = e.target.closest('[data-a]')?.dataset.a; if (a) d.close(a === 'go'); });
    card.addEventListener('change', (e) => { const t = e.target;
      if (t.dataset.k) { t.checked ? st.skip.delete(t.dataset.k) : st.skip.add(t.dataset.k); return draw(); }
      if (t.id === 'xi-tag') { st.tagOn = t.checked; draw(); } });
    card.addEventListener('seg', (e) => { st.ghost = e.detail === 'ghost'; });
    card.addEventListener('input', (e) => { if (e.target.id === 'xi-tagn') st.tag = e.target.value; });
    draw();
    if (!await d.done) return 0;
    const g = gone.filter(i => !st.skip.has(i.h.src_uid));
    if (g.length && !await ask(`Remove ${g.length} deleted in ${P0.ws.name}?\n\nThey're removed here; you can undo for a few seconds.`)) return 0;
    const tag = st.tagOn && st.tag.trim() ? st.tag.trim() : null, col = tag ? st.col : null, ghost = !self && st.ghost ? 1 : 0, ops = [];
    /* Required columns (NOT NULL with a default, e.g. a name) get an empty string rather than null. */
    const req = new Set((await DB.all(`PRAGMA table_info("${X.table}")`)).filter(c => c.notnull && c.dflt_value != null).map(c => c.name));
    for (const it of items) {
      if (st.skip.has(it.x.uid) || it.st === 'same') continue; const x = it.x, v = (f) => xNorm(x[f]) || (req.has(f) ? '' : null);
      if (it.st === 'new') { const cols = [...F, 'uid', 'src_uid', 'src_ws', 'tag', 'tag_color', 'ghost'];
        ops.push({ sql: `INSERT INTO "${X.table}" (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, params: [...F.map(v), self ? x.uid : newUid(), self ? null : x.uid, self ? null : P0.ws.uid, tag, col, ghost] }); }
      else if (it.st === 'changed') ops.push({ sql: `UPDATE "${X.table}" SET ${F.map(f => f + ' = ?').join(', ')}, tag = ?, tag_color = ?, ghost = ?, updated_at = datetime('now') WHERE id = ?`, params: [...F.map(v), tag, col, self ? it.h.ghost || 0 : ghost, it.h.id] });
      else if (it.st === 'match') ops.push({ sql: `UPDATE "${X.table}" SET ${it.diff.map(f => f + ' = ?, ').join('')}tag = COALESCE(tag, ?), tag_color = COALESCE(tag_color, ?), updated_at = datetime('now') WHERE id = ?`, params: [...it.diff.map(v), tag, col, it.h.id] });
    }
    for (const r of g) ops.push({ sql: `DELETE FROM "${X.table}" WHERE id = ?`, params: [r.h.id] });
    const snap = g.length ? await Undel.snap(g.map(r => [X.table, 'id = ?', [r.h.id]])) : null;   /* removed ones can be put back */
    if (ops.length) await DB.tx(ops);
    await unpackMedia(P0.media);
    const msg = `Imported: ${ops.length} change${ops.length === 1 ? '' : 's'}.`;
    if (snap) Undel.offer(`${msg} ${g.length} removed.`, snap, X.photo ? g.flatMap(r => X.media ? X.media(r.h) : [r.h[X.photo]]) : [], () => Router.render());
    else toast(msg, 3000);
    return ops.length;
  },

  /* For list rows, cards and the table: the tag chip and the read-only mark. */
  badge(r) { return (r.tag ? `<span class="xtag" style="--tc:${esc(r.tag_color || TAG_COLS[1])}" data-tip="Imported${r.ghost ? ', read-only' : ''}">${esc(r.tag)}</span>` : '') + (r.ghost && !r.tag ? '<span class="xtag ro" data-tip="Read-only: kept for reference">read-only</span>' : ''); },
  source: (r) => r.ghost ? 'Read-only' : r.src_uid ? 'Imported' : 'Mine',
  /* The "where from" filter a list page offers once anything was imported. */
  async sources(X) { const tags = (await DB.all(`SELECT DISTINCT tag FROM "${X.table}" WHERE tag IS NOT NULL ORDER BY tag`)).map(r => r.tag);
    const any = await DB.one(`SELECT 1 AS x FROM "${X.table}" WHERE src_uid IS NOT NULL OR ghost = 1 LIMIT 1`); return any || tags.length ? tags : null; },
  srcTest(f, r) { return !f || (f === 'mine' ? !r.src_uid : f === 'imported' ? !!r.src_uid : f === 'ghost' ? !!r.ghost : r.tag === f.slice(4)); },
  /* Turns a read-only record into a normal one of yours (it keeps its tag). */
  async makeMine(X, r) { if (!await ask(`Make ${X.name(r)} editable?\n\nIt stops being read-only here and counts like your own. It still updates if you import from ${r.tag || 'that workspace'} again.`)) return false;
    await DB.run(`UPDATE "${X.table}" SET ghost = 0 WHERE id = ?`, [r.id]); return true; },
  /* Every table column set a module needs for exchange, as one migration. */
  cols: (t) => `ALTER TABLE ${t} ADD COLUMN src_uid TEXT; ALTER TABLE ${t} ADD COLUMN src_ws TEXT; ALTER TABLE ${t} ADD COLUMN tag TEXT;
    ALTER TABLE ${t} ADD COLUMN tag_color TEXT; ALTER TABLE ${t} ADD COLUMN ghost INTEGER NOT NULL DEFAULT 0; CREATE INDEX idx_${t}_src ON ${t} (src_ws, src_uid);`
};
