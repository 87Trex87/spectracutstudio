'use strict';
/* Module: portfolio (called Gallery in ScS). Finished work with photos: a title, kind, the customer it was for, when it
   was made, materials, size, price, tags and notes. Each entry holds several photos (full size plus a small thumb), kept
   as JSON in `photos` [{ ref, thumb, label }]; photo_ref is the cover thumb the grid shows. Folders, favourites, the
   table view and export/import between workspaces (photos and all) work as they do for Customers and Materials. */
const GAL_COLS = ['title', 'kind', 'client_name', 'made_on', 'materials', 'size', 'price', 'tags', 'description', 'photo_ref', 'photos', 'extra'];
const galKinds = () => WordList.get('gal_kinds', P.kinds.portfolio || []);
const galPhotos = (r) => { try { const a = JSON.parse(r?.photos || '[]'); return Array.isArray(a) ? a.filter(p => p && p.ref) : []; } catch { return []; } };
const galRefs = (r) => [...new Set([r.photo_ref, ...galPhotos(r).flatMap(p => [p.ref, p.thumb])].filter(Boolean))];
const galWho = (r) => r.client_name || '';

const GAL_LIST = {
  kind: 'portfolio', table: 'gallery_items', get label() { return P.word('Portfolio'); }, exchange: 'portfolio', grid: true,
  newRoute: 'gallery-edit/new', open: (r) => 'gallery/' + r.id,
  row: (r) => ({ badge: Xchg.badge(r), title: r.title, sub: [r.kind, galWho(r), r.made_on ? fmtDate(r.made_on) : ''].filter(Boolean).join(' · '), ref: r.photo_ref }),
  search: ['title', 'kind', 'client_name', 'materials', 'tags', 'description', 'tag'],
  facet: { col: 'kind', label: 'Kind', all: 'All kinds', values: galKinds },
  sorts: [['new', 'Newest', 'coalesce(made_on, created_at) DESC, id DESC'], ['old', 'Oldest', 'coalesce(made_on, created_at), id'], ['az', 'A–Z', 'title COLLATE NOCASE']],
  get empty() { return `Nothing in your ${P.word('portfolio')} yet. Tap New and add photos of a finished cut.`; },
  remove: (r, redraw) => galRemove(r, redraw)
};
Pick.add(GAL_LIST);

async function galRemove(r, redraw) {
  if (!await ask(`Delete ${r.title || 'this'} and its photos?\n\nYou can undo for a few seconds.`)) return;
  await Rec.remove('gallery_items', r.id, { label: `${r.title || 'Entry'} deleted`, refs: galRefs(r), redraw: redraw || (() => Router.render()) });
  await redraw?.();
}

Xchg.add({ kind: 'portfolio', module: 'portfolio', table: 'gallery_items', ext: 'gallery', v: 1, label: () => P.word('Portfolio'), one: () => 'entry',
  fields: GAL_COLS, photo: 'photo_ref', media: galRefs, name: (r) => r.title || 'Untitled',
  labels: { title: 'Title', kind: 'Kind', client_name: 'Customer', made_on: 'Made on', materials: 'Materials', size: 'Size', price: 'Price', tags: 'Tags', description: 'Notes', photo_ref: 'Cover', photos: 'Photos', extra: 'Details' },
  detail: (r) => [r.kind, galWho(r), r.made_on ? fmtDate(r.made_on) : '', `${galPhotos(r).length} photo${galPhotos(r).length === 1 ? '' : 's'}`].filter(Boolean).join(' · '),
  keys: (r) => r.title ? ['t:' + String(r.title).trim().toLowerCase() + '|' + (r.made_on || '')] : [],
  exportOpts: [{ id: 'price', label: 'Include prices', fields: ['price'] }, { id: 'who', label: 'Include customer names', fields: ['client_name'] }] });

Modules.define({
  id: 'portfolio', label: 'Portfolio', about: 'Finished work with photos', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/></svg>',
  migrations: [
    `CREATE TABLE gallery_items (
       id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE, title TEXT NOT NULL DEFAULT '', kind TEXT,
       client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL, client_name TEXT,
       made_on TEXT, materials TEXT, size TEXT, price REAL, tags TEXT, description TEXT,
       photo_ref TEXT, photos TEXT, extra TEXT,
       src_uid TEXT, src_ws TEXT, tag TEXT, tag_color TEXT, ghost INTEGER NOT NULL DEFAULT 0,
       created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
     CREATE INDEX idx_gal_src ON gallery_items (src_ws, src_uid);
     CREATE INDEX idx_gal_client ON gallery_items (client_id);`
  ],
  tables: { gallery_items: { key: ['uid'], fk: { client_id: 'clients' }, refs: ['photo_ref'], scan: ['photos'] } },
  order: ['gallery_items'],
  get mergeNote() { return `${P.word('Portfolio')} entries and their photos`; },
  settings: { group: 'Gallery', keys: ['gal_kinds'] },
  settingsUi: {
    render: () => field('Kinds of work', WordList.render('gal_kinds', P.kinds.portfolio || [])),
    mount: (root) => WordList.mount(root, 'gal_kinds', P.kinds.portfolio || [])
  },
  views: {
    portfolio: { nav: true, navOrder: 14, title: () => P.word('Portfolio'), get icon() { return Modules.get('portfolio').icon; }, ...listPage(GAL_LIST) },
    gallery: { parent: 'portfolio', title: () => P.word('Portfolio'), render: (id) => galView(id), mount: (id, el) => galViewMount(id, el) },
    'gallery-edit': { parent: 'portfolio', title: (id) => id === 'new' ? 'Add to ' + P.word('portfolio') : 'Edit', render: (id) => galForm(id), mount: (id, el) => galFormMount(id, el) }
  },
  home: [{ route: 'portfolio', group: 'Work' }],
  exportKind: Xchg.section('portfolio'),
  tour: [
    { route: 'portfolio', el: '.list-bar', title: () => P.word('Portfolio'), text: 'Photos of finished cuts. Search, filter by kind, export to another workspace or open the table.' },
    { route: 'portfolio', el: '#list-items', title: 'Your work', text: 'Tap a picture to see all its photos and details. ☆ marks a favourite.' }
  ]
});

/* ---------- One entry ---------- */
async function galView(id) {
  const r = await Rec.get('gallery_items', id); if (!r) return '<div class="card">Not found. It may have been deleted.</div>';
  const ph = galPhotos(r);
  return `<div class="page narrow"><div class="card">
    <h2>${esc(r.title || 'Untitled')}</h2>
    <p class="muted">${Xchg.badge(r)}${esc([r.kind, r.made_on ? fmtDate(r.made_on) : ''].filter(Boolean).join(' · '))}</p>
    ${ph.length ? `<div class="gal-photos">${ph.map((p, i) => `<figure><button class="gal-big" data-i="${i}" aria-label="Open photo"><img data-ref="${esc(p.thumb || p.ref)}" alt=""></button>${p.label ? `<figcaption class="muted tiny">${esc(p.label)}</figcaption>` : ''}</figure>`).join('')}</div>` : '<p class="muted">No photos yet.</p>'}
    <dl class="gal-dl">${[['Customer', r.client_id && Modules.on('clients') ? `<a href="#client/${r.client_id}">${esc(galWho(r))}</a>` : esc(galWho(r))], ['Materials', esc(r.materials || '')], ['Size', esc(r.size || '')],
      ['Price', r.price != null ? esc(money(r.price)) : ''], ['Tags', esc(r.tags || '')]].filter(x => x[1]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    ${r.description ? `<p class="pre">${esc(r.description)}</p>` : ''}
    ${r.ghost ? '<p class="muted tiny">Read-only: imported for reference.</p>' : ''}
    <div class="row end"><button class="btn danger-o" id="g-del">Delete</button><button class="tb-btn" id="g-exp" data-tip="Export this entry, photos and all, for another workspace">${ICON.up}</button>
      ${r.ghost ? '<button class="btn primary" id="g-mine">Make editable</button>' : '<button class="btn primary" id="g-edit">Edit</button>'}</div></div></div>`;
}
async function galViewMount(id, el) {
  fillThumbs(el); const r = await Rec.get('gallery_items', id); if (!r) return;
  $('#g-edit', el)?.addEventListener('click', () => Router.go('gallery-edit/' + id));
  $('#g-del', el)?.addEventListener('click', () => galRemove(r, () => Router.go('portfolio')));
  $('#g-exp', el)?.addEventListener('click', () => Xchg.export('portfolio', null, r));
  $('#g-mine', el)?.addEventListener('click', async () => { if (await Xchg.makeMine(Xchg.kinds.portfolio, r)) Router.render(); });
  el.addEventListener('click', async (e) => { const b = e.target.closest('.gal-big'); if (!b) return; const p = galPhotos(r)[+b.dataset.i], u = await Media.url(p.ref);
    if (!u) return toast('That photo isn\'t in this workspace.');
    const d = dialog(`<img class="gal-full" src="${u}" alt="">${p.label ? `<p class="muted center">${esc(p.label)}</p>` : ''}<div class="row end"><button class="btn" data-x>Close</button></div>`, { wide: true });
    d.el.addEventListener('click', (ev) => { if (ev.target.closest('[data-x]')) d.close(); }); });
}

/* ---------- Add / edit ---------- */
async function galForm(id) {
  const r = id === 'new' ? { made_on: new Date().toISOString().slice(0, 10) } : await Rec.get('gallery_items', id); if (!r) return '<div class="card">Not found.</div>';
  if (r.ghost) return '<div class="card">Read-only: make it editable first.</div>';
  const v = (k) => esc(r[k] ?? ''), kinds = [...new Set([...galKinds(), ...(r.kind ? [r.kind] : [])])];
  const mats = Modules.on('products') ? (await DB.all(`SELECT name FROM products WHERE ghost = 0 ORDER BY name COLLATE NOCASE`)).map(x => x.name) : [];
  return `<form class="page narrow" id="g-form" autocomplete="off">
    ${fsec('Photos', `<div class="gal-edit" id="g-ph" data-drop></div><button type="button" class="btn" id="g-add">${ICON.plus}<span>Add photos</span></button> ${help('Pick several at once, or drop them here. The first photo is the cover; use ← → to reorder.')}`)}
    ${fsec('Details', `${field('Title', `<input class="in" name="title" value="${v('title')}" placeholder="e.g. Wedding cake topper">`)}
      <div class="two">${field('Kind', `<select class="in" name="kind"><option value=""></option>${kinds.map(k => `<option ${k === r.kind ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`)}${field('Made on', `<input class="in" type="date" name="made_on" value="${v('made_on')}">`)}</div>
      ${Modules.on('clients') ? field(P.word('Client'), `<div class="row"><input class="in" name="client_name" value="${v('client_name')}" placeholder="Name"><button type="button" class="btn" id="g-pick">Choose</button></div>`, 'Choose links it to their card. Typing a name just keeps the name.') : field('For', `<input class="in" name="client_name" value="${v('client_name')}">`)}
      ${field('Materials', `<input class="in" name="materials" list="g-mats" value="${v('materials')}" placeholder="e.g. Birch ply 3 mm, clear acrylic"><datalist id="g-mats">${mats.map(m => `<option value="${esc(m)}">`).join('')}</datalist>`)}
      <div class="two">${field('Size', `<input class="in" name="size" value="${v('size')}" placeholder="e.g. 300 × 200 mm">`)}${field('Price', `<div class="unit-in"><input class="in" inputmode="decimal" name="price" value="${v('price')}"><span>${esc(Region.symbol())}</span></div>`)}</div>
      ${field('Tags', `<input class="in" name="tags" value="${v('tags')}" placeholder="e.g. wedding, engraved, gift">`)}
      ${field('Notes', `<textarea class="in" rows="3" name="description">${v('description')}</textarea>`, 'Settings, finish, anything worth remembering for next time.')}`)}
    <div class="form-foot"><button type="button" class="btn" id="g-cancel">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
}
async function galFormMount(id, el) {
  const form = $('#g-form', el); if (!form) return;
  const old = id === 'new' ? null : await Rec.get('gallery_items', id);
  let photos = galPhotos(old), clientId = old?.client_id || null;
  const box = $('#g-ph', form);
  const draw = () => { box.innerHTML = photos.map((p, i) => `<div class="gal-tile" data-i="${i}"><img data-ref="${esc(p.thumb || p.ref)}" alt="">
      <input class="in" placeholder="Label" value="${esc(p.label || '')}" aria-label="Photo label">
      <div class="row"><button type="button" class="tb-btn" data-mv="-1" aria-label="Move left" ${i ? '' : 'disabled'}>←</button><button type="button" class="tb-btn" data-mv="1" aria-label="Move right" ${i < photos.length - 1 ? '' : 'disabled'}>→</button><button type="button" class="tb-btn" data-rm aria-label="Remove">✕</button></div>
      ${i ? '' : '<small class="muted">Cover</small>'}</div>`).join(''); fillThumbs(box); };
  const add = async (files) => { files = [...files].filter(f => /^image\//.test(f.type)); if (!files.length) return; toast(`Adding ${files.length} photo${files.length === 1 ? '' : 's'}…`, 1500);
    for (const f of files) photos.push({ ref: await savePhoto(f, 1600), thumb: await savePhoto(f, 400), label: '' }); Dirty.set(true); draw(); };
  draw();
  $('#g-add', form).onclick = async () => add(await pickFile('image/*', true));
  box.addEventListener('dragover', (e) => e.preventDefault());
  box.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); add(e.dataTransfer.files); });
  box.addEventListener('input', (e) => { const t = e.target.closest('.gal-tile'); if (t) photos[+t.dataset.i].label = e.target.value; });
  box.addEventListener('click', (e) => { const t = e.target.closest('.gal-tile'); if (!t) return; const i = +t.dataset.i;
    const mv = e.target.closest('[data-mv]'); if (mv) { const j = i + +mv.dataset.mv; [photos[i], photos[j]] = [photos[j], photos[i]]; Dirty.set(true); draw(); }
    if (e.target.closest('[data-rm]')) { photos.splice(i, 1); Dirty.set(true); draw(); } });
  $('#g-pick', form)?.addEventListener('click', async () => { const c = await Pick.open('clients'); if (!c) return; clientId = c.id; form.client_name.value = clientName(c); Dirty.set(true); });
  form.client_name.addEventListener('input', () => { clientId = null; });
  form.addEventListener('input', () => Dirty.set(true));
  $('#g-cancel', form).onclick = () => history.back();
  const save = async () => {
    const f = form, title = f.title.value.trim(); if (!title) { toast('Give it a title.'); return f.title.focus(); }
    const pr = f.price.value.trim(), price = pr === '' ? null : matNum(pr); if (pr !== '' && price == null) { toast('Check the price.'); return f.price.focus(); }
    const o = { title, kind: f.kind.value || null, made_on: f.made_on.value || null, client_id: clientId, client_name: f.client_name.value.trim() || null, materials: f.materials.value.trim() || null,
      size: f.size.value.trim() || null, price, tags: f.tags.value.trim() || null, description: f.description.value.trim() || null,
      photos: photos.length ? JSON.stringify(photos) : null, photo_ref: photos[0] ? photos[0].thumb || photos[0].ref : null };
    let nid = id; if (old) await Rec.update('gallery_items', id, o); else nid = await Rec.insert('gallery_items', o);
    if (old) { const keep = new Set(galRefs(o)); for (const ref of galRefs(old)) if (!keep.has(ref)) await Media.release(ref); }
    Dirty.set(false); toast('Saved.', 1200); location.replace('#gallery/' + nid);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  form.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
}

/* ---------- Table view ---------- */
Table.add({
  kind: 'portfolio', module: 'portfolio', title: () => P.word('Portfolio'), table: 'gallery_items', open: (r) => 'gallery/' + r.id,
  cols: [
    { id: 'title', label: 'Title' }, { id: 'kind', label: 'Kind', type: 'pick', options: galKinds }, { id: 'client_name', label: 'Customer' },
    { id: 'made_on', label: 'Made on', type: 'date' }, { id: 'materials', label: 'Materials' }, { id: 'size', label: 'Size' }, { id: 'price', label: 'Price', type: 'money' },
    { id: 'tags', label: 'Tags' }, { id: 'n', label: 'Photos', type: 'number', get: (r) => galPhotos(r).length }, { id: 'description', label: 'Notes' },
    { id: 'tag', label: 'Tag' }, { id: 'source', label: 'Source', type: 'pick', get: Xchg.source, options: () => ['Mine', 'Imported', 'Read-only'] },
    { id: 'updated_at', label: 'Changed', type: 'date' }
  ],
  show: ['title', 'kind', 'client_name', 'made_on', 'materials', 'price', 'n']
});
