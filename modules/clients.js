'use strict';
/* Module: clients. People and companies the business works for; the picker every other module uses.
   Words come from the profile (customer / client / guest). Extra fields per business: P.fields.clients, kept in `extra`.
   Hooks it calls on others: 'client.history' (id) -> [{ title, html }] for the card's history. */
const CLIENT_COLS = ['type', 'first_name', 'last_name', 'company', 'phone', 'email', 'address', 'notes', 'tags', 'photo_ref', 'extra'];
const clientName = (r) => [r?.first_name, r?.last_name].filter(Boolean).join(' ').trim() || r?.company || 'No name';
const clientTypes = () => WordList.get('client_types', P.kinds.client || []);
const phoneDigits = (p) => String(p || '').replace(/\D/g, '').slice(-9);

const CLIENT_LIST = {
  kind: 'clients', table: 'clients', get label() { return P.word('Clients'); },
  newRoute: 'client-edit/new', open: (r) => 'client/' + r.id,
  row: (r) => ({ badge: Xchg.badge(r), title: clientName(r), sub: [r.type, r.first_name || r.last_name ? r.company : '', r.phone, r.email].filter(Boolean).join(' · '), ref: r.photo_ref }),
  search: ['first_name', 'last_name', 'company', 'phone', 'email', 'tags', 'notes', 'type'],
  facet: { col: 'type', label: 'Type', all: 'All types', values: clientTypes },
  sorts: [['az', 'A–Z', "lower(coalesce(nullif(first_name, ''), company, '')), lower(last_name)"], ['new', 'Newest', 'id DESC']],
  get empty() { return `No ${P.word('clients')} yet. Tap New to add one.`; },
  remove: (r, redraw) => clientRemove(r, redraw),
  exchange: 'clients'
};
Pick.add(CLIENT_LIST);

async function clientRemove(r, redraw) {
  if (!await ask(`Delete ${clientName(r)}?\n\nYou can undo for a few seconds.`)) return;
  await Rec.remove('clients', r.id, { label: `${clientName(r)} deleted`, refs: [r.photo_ref], redraw: redraw || (() => Router.render()) });
  await redraw?.();
}
/* Moving customers between workspaces (whole list, the ones shown, or one), with tag and read-only. */
Xchg.add({ kind: 'clients', module: 'clients', table: 'clients', ext: 'clients', v: 1, label: () => P.word('Clients'), one: () => P.word('client'),
  fields: CLIENT_COLS.filter(k => k !== 'extra').concat('extra'), photo: 'photo_ref', name: clientName,
  labels: { type: 'Type', first_name: 'First name', last_name: 'Last name', company: 'Company', phone: 'Phone', email: 'Email', address: 'Address', notes: 'Notes', tags: 'Tags', photo_ref: 'Photo', extra: 'More' },
  detail: (r) => [r.type, r.company, r.phone, r.email].filter(Boolean).join(' · '),
  keys: (r) => [phoneDigits(r.phone).length > 6 && 'p:' + phoneDigits(r.phone), r.email && 'e:' + String(r.email).trim().toLowerCase()].filter(Boolean) });

Modules.define({
  id: 'clients', label: 'Clients', about: 'People and companies you work for', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5"/></svg>',
  migrations: [
    `CREATE TABLE clients (
       id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE,
       first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', company TEXT,
       phone TEXT, email TEXT, address TEXT, notes TEXT, tags TEXT, photo_ref TEXT, extra TEXT,
       created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
     CREATE INDEX idx_clients_name ON clients (last_name COLLATE NOCASE, first_name COLLATE NOCASE);`,
    /* 2: customer type (Trade, Retail, School, Supplier by default; the list is editable in Settings). */
    `ALTER TABLE clients ADD COLUMN type TEXT;`,
    /* 3: where an imported customer came from, its tag and colour, and read-only (kept out of stats). */
    `ALTER TABLE clients ADD COLUMN src_uid TEXT; ALTER TABLE clients ADD COLUMN src_ws TEXT; ALTER TABLE clients ADD COLUMN tag TEXT;
     ALTER TABLE clients ADD COLUMN tag_color TEXT; ALTER TABLE clients ADD COLUMN ghost INTEGER NOT NULL DEFAULT 0;
     CREATE INDEX idx_clients_src ON clients (src_ws, src_uid);`
  ],
  settings: { group: 'Customers', keys: ['client_types'] },
  settingsUi: { render: () => field('Types', WordList.render('client_types', P.kinds.client || [], 'Shown as a choice on each one and as a filter on the list.')), mount: (root) => WordList.mount(root, 'client_types', P.kinds.client || []) },
  tables: { clients: { key: ['uid'], refs: ['photo_ref'] } },
  get mergeNote() { return `${P.word('Clients')} and their photos`; },
  views: {
    clients: { nav: true, navOrder: 10, title: () => P.word('Clients'), get icon() { return Modules.get('clients').icon; }, ...listPage(CLIENT_LIST) },
    client: { parent: 'clients', title: () => P.word('Client'), render: (id) => clientCard(id), mount: (id, el) => clientCardMount(id, el) },
    'client-edit': { parent: 'clients', title: (id) => id === 'new' ? 'New ' + P.word('client') : 'Edit ' + P.word('client'), render: (id) => clientForm(id), mount: (id, el) => clientFormMount(id, el) }
  },
  home: [{ route: 'clients', group: 'People' }],
  exportKind: Xchg.section('clients'),
  tour: [
    { route: 'clients', el: '.list-bar', title: () => P.word('Clients'), text: 'Search by name, company, phone, email or tag. New adds one.' },
    { route: 'clients', el: '#list-chips', title: 'Folders', text: 'Group them in folders and mark favourites. Tap a folder again to rename it.' }
  ],
  seed: async () => {
    for (const [ty, f, l, c, p, e, t] of [['Trade', 'Thabo', 'Nkosi', 'Nkosi Signs', '+27 82 000 0101', 'thabo@example.com', 'signage'],
      ['Retail', 'Lerato', 'van Wyk', '', '+27 83 000 0102', 'lerato@example.com', 'wedding'], ['School', '', '', 'Hillcrest High', '+27 21 000 0103', 'office@example.com', 'prize-giving'],
      ['Supplier', 'Pieter', 'Botha', 'Acrylic Supplies', '+27 11 000 0104', 'sales@example.com', 'acrylic, mdf']])
      await Rec.insert('clients', { type: ty, first_name: f, last_name: l, company: c || null, phone: p, email: e, tags: t });
  }
});

/* ---------- Card ---------- */
async function clientCard(id) {
  const r = await Rec.get('clients', id); if (!r) return `<div class="card">Not found. It may have been deleted.</div>`;
  const wa = waDigits(r.phone);
  const hist = (await Modules.hook('client.history', r.id)).flat().filter(Boolean);
  const extra = Fields.summary('clients', r.extra);
  return `<div class="page narrow"><div class="card c-card">
      <div class="c-head">${r.photo_ref ? `<img class="c-photo" data-ref="${esc(r.photo_ref)}" alt="">` : `<span class="c-photo li-ph">${esc(clientName(r).slice(0, 1).toUpperCase())}</span>`}
        <div><h2>${esc(clientName(r))}</h2>${r.company && (r.first_name || r.last_name) ? `<p class="muted">${esc(r.company)}</p>` : ''}
        ${r.type ? `<span class="tag type">${esc(r.type)}</span>` : ''}${r.tags ? `<div class="tags">${r.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</div></div>
      <div class="c-acts">${r.phone ? `<a class="btn" href="tel:${esc(r.phone)}">Call</a><a class="btn" href="sms:${esc(r.phone)}">Text</a>${wa ? `<a class="btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}` : ''}
        ${r.email ? `<a class="btn" href="mailto:${esc(r.email)}">Email</a>` : ''}</div>
      <dl class="c-info">${r.phone ? `<dt>Phone</dt><dd>${esc(r.phone)}</dd>` : ''}${r.email ? `<dt>Email</dt><dd>${esc(r.email)}</dd>` : ''}
        ${r.address ? `<dt>Address</dt><dd class="pre">${esc(r.address)}</dd>` : ''}${extra ? `<dt>More</dt><dd>${esc(extra)}</dd>` : ''}
        ${r.notes ? `<dt>Notes</dt><dd class="pre">${esc(r.notes)}</dd>` : ''}</dl>
      ${r.src_uid ? `<p class="muted tiny c-src">${Xchg.badge(r)} ${r.ghost ? 'Read-only: imported for reference, kept out of stats.' : 'Imported from another workspace.'}</p>` : ''}
      <div class="row end">${r.src_uid ? '' : '<button class="btn" id="c-exp">Export</button>'}<button class="btn danger-o" id="c-del">Delete</button>${r.ghost ? '<button class="btn primary" id="c-mine">Make editable</button>' : '<button class="btn primary" id="c-edit">Edit</button>'}</div></div>
    ${hist.map(h => `<div class="card c-hist"><h3>${esc(h.title)}</h3>${h.html}</div>`).join('')}</div>`;
}
async function clientCardMount(id, el) {
  fillThumbs(el); const r = await Rec.get('clients', id); if (!r) return;
  $('#c-edit', el)?.addEventListener('click', () => Router.go('client-edit/' + id));
  $('#c-exp', el)?.addEventListener('click', () => Xchg.export('clients', null, r));
  $('#c-mine', el)?.addEventListener('click', async () => { if (await Xchg.makeMine(Xchg.kinds.clients, r)) Router.render(); });
  $('#c-del', el).onclick = () => clientRemove(r, () => Router.go('clients'));
}

/* ---------- Form (new and edit) ---------- */
async function clientForm(id) {
  const r = id === 'new' ? {} : await Rec.get('clients', id); if (!r) return `<div class="card">Not found.</div>`;
  if (r.ghost) return `<div class="card">This one is read-only. Open it and tap Make editable first.</div>`;
  const v = (k) => esc(r[k] ?? '');
  return `<form class="page narrow" id="c-form" autocomplete="off">
    ${fsec('Name', `<div class="photo-pick" data-drop>${r.photo_ref ? `<img data-ref="${esc(r.photo_ref)}" alt="">` : '<span class="li-ph">+</span>'}<button type="button" class="btn small" id="c-photo">Photo</button>${r.photo_ref ? '<button type="button" class="btn small" id="c-photo-x">Remove</button>' : ''}</div>
      <div class="two">${field('First name', `<input class="in" name="first_name" value="${v('first_name')}">`)}${field('Last name', `<input class="in" name="last_name" value="${v('last_name')}">`)}</div>
      <div class="two">${field('Company', `<input class="in" name="company" value="${v('company')}">`)}${field('Type', `<select class="in" name="type"><option value=""></option>${[...new Set([...clientTypes(), ...(r.type ? [r.type] : [])])].map(t => `<option ${t === r.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`)}</div>`)}
    ${fsec('Contact', `<div class="two">${field('Phone', `<input class="in" type="tel" name="phone" value="${v('phone')}">`)}${field('Email', `<input class="in" type="email" name="email" value="${v('email')}">`)}</div>
      ${field('Address', `<textarea class="in" rows="2" name="address">${v('address')}</textarea>`)}`)}
    ${Fields.list('clients').length ? fsec('More', Fields.render('clients', r.extra)) : ''}
    ${fsec('Notes', `${field('Tags', `<input class="in" name="tags" value="${v('tags')}" placeholder="trade, wedding">`, 'Words to find them by, separated by commas.')}
      ${field('Notes', `<textarea class="in" rows="3" name="notes">${v('notes')}</textarea>`)}`)}
    <div class="form-foot"><button type="button" class="btn" id="c-cancel">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
}
function clientFormMount(id, el) {
  const form = $('#c-form', el); if (!form) return; fillThumbs(el);
  let photo = undefined;   /* undefined: unchanged; '' removed; name: new photo */
  form.addEventListener('input', () => Dirty.set(true)); form.addEventListener('change', () => Dirty.set(true));
  const setPhoto = async (file) => { if (!file) return; photo = await savePhoto(file, 800); const box = $('.photo-pick', form); const old = $('img, .li-ph', box);
    const im = document.createElement('img'); im.src = await Media.url(photo); old.replaceWith(im); Dirty.set(true); };
  $('#c-photo', form).onclick = async () => setPhoto(await pickFile('image/*'));
  $('#c-photo-x', form)?.addEventListener('click', (e) => { photo = ''; const ph = document.createElement('span'); ph.className = 'li-ph'; ph.textContent = '+'; $('img', form)?.replaceWith(ph); e.target.remove(); Dirty.set(true); });
  $('.photo-pick', form).addEventListener('drop', (e) => { e.preventDefault(); setPhoto(e.dataTransfer.files[0]); });
  $('#c-cancel', form).onclick = () => history.back();
  const save = async () => {
    const fd = new FormData(form), o = {}; for (const k of ['type', 'first_name', 'last_name', 'company', 'phone', 'email', 'address', 'notes', 'tags']) o[k] = String(fd.get(k) || '').trim() || null;
    o.first_name ||= ''; o.last_name ||= '';
    if (!o.first_name && !o.last_name && !o.company) { toast('Add a name or company.'); return $('[name=first_name]', form).focus(); }
    const old = id === 'new' ? null : await Rec.get('clients', id);
    o.extra = Fields.read(form, 'clients', old?.extra);
    if (photo !== undefined) o.photo_ref = photo || null;
    let newId = id;
    if (old) await Rec.update('clients', id, o); else newId = await Rec.insert('clients', o);
    if (old && photo !== undefined && old.photo_ref && old.photo_ref !== photo) Media.release(old.photo_ref);
    Dirty.set(false); toast('Saved.', 1200); location.replace('#client/' + newId);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  form.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
}

/* ---------- Table view ---------- */
Table.add({
  kind: 'clients', module: 'clients', title: () => P.word('Clients'), table: 'clients', open: (r) => 'client/' + r.id,
  cols: [
    { id: 'type', label: 'Type', type: 'pick', options: clientTypes },
    { id: 'name', label: 'Name', get: clientName },
    { id: 'first_name', label: 'First name' }, { id: 'last_name', label: 'Last name' }, { id: 'company', label: 'Company' },
    { id: 'phone', label: 'Phone' }, { id: 'email', label: 'Email' }, { id: 'address', label: 'Address' },
    { id: 'tags', label: 'Tags' }, { id: 'notes', label: 'Notes' },
    { id: 'tag', label: 'Tag' }, { id: 'source', label: 'Source', type: 'pick', get: Xchg.source, options: () => ['Mine', 'Imported', 'Read-only'] },
    { id: 'created_at', label: 'Added', type: 'date' }, { id: 'updated_at', label: 'Changed', type: 'date' }
  ],
  show: ['type', 'name', 'company', 'phone', 'email']
});
