'use strict';
/* Module: clients. People and companies the business works for; the picker every other module uses.
   Words come from the profile (customer / client / guest). Extra fields per business: P.fields.clients, kept in `extra`.
   Hooks it calls on others: 'client.history' (id) -> [{ title, html }] for the card's history. */
const CLIENT_COLS = ['first_name', 'last_name', 'company', 'phone', 'email', 'address', 'notes', 'tags', 'photo_ref', 'extra'];
const clientName = (r) => [r?.first_name, r?.last_name].filter(Boolean).join(' ').trim() || r?.company || 'No name';
const phoneDigits = (p) => String(p || '').replace(/\D/g, '').slice(-9);

const CLIENT_LIST = {
  kind: 'clients', table: 'clients', get label() { return P.word('Clients'); },
  newRoute: 'client-edit/new', open: (r) => 'client/' + r.id,
  row: (r) => ({ title: clientName(r), sub: [r.first_name || r.last_name ? r.company : '', r.phone, r.email].filter(Boolean).join(' · '), ref: r.photo_ref }),
  search: ['first_name', 'last_name', 'company', 'phone', 'email', 'tags', 'notes'],
  sorts: [['az', 'A–Z', "lower(coalesce(nullif(first_name, ''), company, '')), lower(last_name)"], ['new', 'Newest', 'id DESC']],
  get empty() { return `No ${P.word('clients')} yet. Tap New to add one.`; },
  remove: (r, redraw) => clientRemove(r, redraw),
  exportOne: (r) => clientExport([r])
};
Pick.add(CLIENT_LIST);

async function clientRemove(r, redraw) {
  if (!await ask(`Delete ${clientName(r)}?\n\nYou can undo for a few seconds.`)) return;
  await Rec.remove('clients', r.id, { label: `${clientName(r)} deleted`, refs: [r.photo_ref], redraw: redraw || (() => Router.render()) });
  await redraw?.();
}
async function clientExport(rows) {
  rows = rows || await DB.all('SELECT * FROM clients');
  const o = await JsonFile.make('clients', 1, { data: { rows }, media: await packMedia(rows.map(r => r.photo_ref)) });
  JsonFile.save(o, 'clients'); toast(`${rows.length} ${P.word(rows.length === 1 ? 'client' : 'clients')} saved.`);
}

Modules.define({
  id: 'clients', label: 'Clients', about: 'People and companies you work for', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5"/></svg>',
  migrations: [
    `CREATE TABLE clients (
       id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE,
       first_name TEXT NOT NULL DEFAULT '', last_name TEXT NOT NULL DEFAULT '', company TEXT,
       phone TEXT, email TEXT, address TEXT, notes TEXT, tags TEXT, photo_ref TEXT, extra TEXT,
       created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
     CREATE INDEX idx_clients_name ON clients (last_name COLLATE NOCASE, first_name COLLATE NOCASE);`
  ],
  tables: { clients: { key: ['uid'], refs: ['photo_ref'] } },
  get mergeNote() { return `${P.word('Clients')} and their photos`; },
  views: {
    clients: { nav: true, navOrder: 10, title: () => P.word('Clients'), get icon() { return Modules.get('clients').icon; }, ...listPage(CLIENT_LIST) },
    client: { parent: 'clients', title: () => P.word('Client'), render: (id) => clientCard(id), mount: (id, el) => clientCardMount(id, el) },
    'client-edit': { parent: 'clients', title: (id) => id === 'new' ? 'New ' + P.word('client') : 'Edit ' + P.word('client'), render: (id) => clientForm(id), mount: (id, el) => clientFormMount(id, el) }
  },
  home: [{ route: 'clients', group: 'People' }],
  exportKind: { kind: 'clients', ext: 'clients', v: 1, get label() { return P.word('Clients'); },
    pack: async () => { const rows = await DB.all('SELECT * FROM clients'); return { data: { rows }, refs: rows.map(r => r.photo_ref) }; },
    summary: (o) => `${o.data?.rows?.length || 0} ${P.word('clients')}`,
    import: (o) => importRecords({ table: 'clients', rows: o.data?.rows || [], cols: CLIENT_COLS, label: clientName, title: `Import ${P.word('clients')}`,
      match: async (r) => (r.uid && await DB.one('SELECT * FROM clients WHERE uid = ?', [r.uid]))
        || (phoneDigits(r.phone).length > 6 && (await DB.all('SELECT * FROM clients WHERE phone IS NOT NULL')).find(x => phoneDigits(x.phone) === phoneDigits(r.phone)))
        || (r.email && await DB.one('SELECT * FROM clients WHERE lower(email) = lower(?)', [r.email.trim()])) || null }) },
  tour: [
    { route: 'clients', el: '.list-bar', title: () => P.word('Clients'), text: 'Search by name, company, phone, email or tag. New adds one.' },
    { route: 'clients', el: '#list-chips', title: 'Folders', text: 'Group them in folders and mark favourites. Tap a folder again to rename it.' }
  ],
  seed: async () => {
    for (const [f, l, c, p, e, t] of [['Alex', 'Morgan', 'Morgan Signs', '+44 7700 900101', 'alex@example.com', 'trade, signs'],
      ['Priya', 'Shah', '', '+44 7700 900102', 'priya@example.com', 'wedding'], ['', '', 'Northgate Makerspace', '+44 7700 900103', 'hello@example.com', 'trade']])
      await Rec.insert('clients', { first_name: f, last_name: l, company: c || null, phone: p, email: e, tags: t });
  }
});

/* ---------- Card ---------- */
async function clientCard(id) {
  const r = await Rec.get('clients', id); if (!r) return `<div class="card">Not found. It may have been deleted.</div>`;
  const wa = phoneDigits(r.phone) ? String(r.phone).replace(/[^\d]/g, '') : '';
  const hist = (await Modules.hook('client.history', r.id)).flat().filter(Boolean);
  const extra = Fields.summary('clients', r.extra);
  return `<div class="page narrow"><div class="card c-card">
      <div class="c-head">${r.photo_ref ? `<img class="c-photo" data-ref="${esc(r.photo_ref)}" alt="">` : `<span class="c-photo li-ph">${esc(clientName(r).slice(0, 1).toUpperCase())}</span>`}
        <div><h2>${esc(clientName(r))}</h2>${r.company && (r.first_name || r.last_name) ? `<p class="muted">${esc(r.company)}</p>` : ''}
        ${r.tags ? `<div class="tags">${r.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</div></div>
      <div class="c-acts">${r.phone ? `<a class="btn" href="tel:${esc(r.phone)}">Call</a><a class="btn" href="sms:${esc(r.phone)}">Text</a>${wa ? `<a class="btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}` : ''}
        ${r.email ? `<a class="btn" href="mailto:${esc(r.email)}">Email</a>` : ''}</div>
      <dl class="c-info">${r.phone ? `<dt>Phone</dt><dd>${esc(r.phone)}</dd>` : ''}${r.email ? `<dt>Email</dt><dd>${esc(r.email)}</dd>` : ''}
        ${r.address ? `<dt>Address</dt><dd class="pre">${esc(r.address)}</dd>` : ''}${extra ? `<dt>More</dt><dd>${esc(extra)}</dd>` : ''}
        ${r.notes ? `<dt>Notes</dt><dd class="pre">${esc(r.notes)}</dd>` : ''}</dl>
      <div class="row end"><button class="btn" id="c-exp">Export</button><button class="btn danger-o" id="c-del">Delete</button><button class="btn primary" id="c-edit">Edit</button></div></div>
    ${hist.map(h => `<div class="card c-hist"><h3>${esc(h.title)}</h3>${h.html}</div>`).join('')}</div>`;
}
async function clientCardMount(id, el) {
  fillThumbs(el); const r = await Rec.get('clients', id); if (!r) return;
  $('#c-edit', el).onclick = () => Router.go('client-edit/' + id);
  $('#c-exp', el).onclick = () => clientExport([r]);
  $('#c-del', el).onclick = () => clientRemove(r, () => Router.go('clients'));
}

/* ---------- Form (new and edit) ---------- */
async function clientForm(id) {
  const r = id === 'new' ? {} : await Rec.get('clients', id); if (!r) return `<div class="card">Not found.</div>`;
  const v = (k) => esc(r[k] ?? '');
  return `<form class="page narrow" id="c-form" autocomplete="off">
    ${fsec('Name', `<div class="photo-pick" data-drop>${r.photo_ref ? `<img data-ref="${esc(r.photo_ref)}" alt="">` : '<span class="li-ph">+</span>'}<button type="button" class="btn small" id="c-photo">Photo</button>${r.photo_ref ? '<button type="button" class="btn small" id="c-photo-x">Remove</button>' : ''}</div>
      <div class="two">${field('First name', `<input class="in" name="first_name" value="${v('first_name')}">`)}${field('Last name', `<input class="in" name="last_name" value="${v('last_name')}">`)}</div>
      ${field('Company', `<input class="in" name="company" value="${v('company')}">`)}`)}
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
    const fd = new FormData(form), o = {}; for (const k of ['first_name', 'last_name', 'company', 'phone', 'email', 'address', 'notes', 'tags']) o[k] = String(fd.get(k) || '').trim() || null;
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
