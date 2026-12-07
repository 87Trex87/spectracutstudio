'use strict';
/* Module: products (called Materials in ScS). Everything the business stocks: items with a category, unit, count,
   minimum, count step, pack size, cost, sell price, supplier, code, buy link and photo. Extra details per business come
   from the profile (P.fields.products; ScS adds sheet material, thickness and size, shown only for sheet stock).
   Like InkForge's inventory: running low first, quick − / + counts, stock takes with history, a shopping list,
   printed stock sheets, the table view, and export/import between workspaces (with tag and read-only). */
const MAT_COLS = ['name', 'category', 'unit', 'qty', 'min_qty', 'step', 'pack', 'cost', 'price', 'supplier', 'code', 'buy_url', 'notes', 'photo_ref', 'active', 'extra'];
const matCats = () => WordList.get('mat_cats', P.kinds.product || []);
const matUnits = () => WordList.get('mat_units', P.kinds.unit || []);
const matLow = (r) => !!r.active && !r.ghost && +r.min_qty > 0 && +r.qty <= +r.min_qty;
const fmtQty = (n) => { const v = +(+n || 0).toFixed(3); return String(v); };
const matQty = (r) => `${fmtQty(r.qty)}${r.unit ? ' ' + r.unit : ''}`;
/* Sheet area in m², and cost per m², when width and height are known. */
const matArea = (r) => { const x = Fields.parse(r.extra); return +x.width > 0 && +x.height > 0 ? (+x.width * +x.height) / 1e6 : 0; };
const matPerM2 = (r) => { const a = matArea(r); return a && +r.cost > 0 ? +r.cost / a : null; };
/* Short spec: "Acrylic 3 mm · 600 × 400 mm · Clear" or "M3 x 12 mm · Brass" */
function matSpec(r) { const x = Fields.parse(r.extra);
  return [[x.material, x.thickness ? x.thickness + ' mm' : ''].filter(Boolean).join(' '), x.width && x.height ? `${x.width} × ${x.height} mm` : '', x.size, x.colour].filter(Boolean).join(' · '); }
/* Number from a box: accepts sums (3x20+4) and commas as decimals. */
function matNum(v) { const t = String(v ?? '').trim().replace(/,/g, '.').replace(/[x×]/gi, '*'); if (t === '') return null; if (!/^[-+*/().\d\s]+$/.test(t)) return null;
  try { const n = Function('"use strict";return (' + t + ')')(); return isFinite(n) ? n : null; } catch { return null; } }
/* The − count + control (data-cid: the item's id). */
const matCount = (r, attr = `data-cid="${r.id}"`) => `<span class="cnt li-own" ${attr}><button type="button" data-d="-1" aria-label="One less">−</button><input class="in cnt-in" inputmode="decimal" value="${fmtQty(r.qty)}" aria-label="Count"><button type="button" data-d="1" aria-label="One more">+</button><small>${esc(r.unit || '')}</small></span>`;

const MAT_LIST = {
  kind: 'products', table: 'products', get label() { return P.word('Products'); }, exchange: 'products',
  newRoute: 'product-edit/new', open: (r) => 'product-edit/' + r.id,
  row: (r) => ({ badge: Xchg.badge(r), title: r.name, sub: [r.category, matSpec(r), r.supplier].filter(Boolean).join(' · '), ref: r.photo_ref, cls: matLow(r) ? 'low' : r.active ? '' : 'off' }),
  search: ['name', 'category', 'supplier', 'code', 'notes', 'tag'],
  facet: { col: 'category', label: 'Category', all: 'All categories', values: matCats },
  sorts: [['cat', 'Category', 'category COLLATE NOCASE, name COLLATE NOCASE'], ['az', 'A–Z', 'name COLLATE NOCASE'], ['new', 'Newest', 'id DESC']],
  get empty() { return `No ${P.word('products')} yet. Tap New to add sheets, finishes, glue, hardware…`; },
  groups: (rows) => [[`Running low (${rows.filter(matLow).length})`, rows.filter(matLow), 'low'], ['In stock', rows.filter(r => r.active && !matLow(r))], ['Not stocked', rows.filter(r => !r.active)]],
  rowEnd: (r) => `${r.buy_url ? `<a class="tb-btn buy li-own" href="${esc(r.buy_url)}" target="_blank" rel="noopener" data-tip="Buy more">↗</a>` : ''}${r.active && !r.ghost ? matCount(r) : `<span class="cnt li-own"><small>${esc(matQty(r))}</small></span>`}`,
  remove: (r, redraw) => matRemove(r, redraw),
  actions: [
    ['take', 'Stock take', () => Router.go('stocktake'), 'Count everything and record the differences'],
    ['shop', 'Shopping list', () => matShopping(), 'Everything at or below its minimum, to share or copy'],
    ['print', 'Print stock sheet', () => matPrint(), 'Your current stock, or a blank sheet to count on']
  ],
  /* Counts save as they change, one after another, so quick taps all count; the list regroups once you stop. */
  mount(el, draw) {
    let q = Promise.resolve(), later = 0;
    const regroup = () => { clearTimeout(later); later = setTimeout(() => { if (document.activeElement?.matches?.('.cnt-in')) return regroup(); draw(); }, 1400); };
    const put = (box, v) => { const id = +box.dataset.cid, inp = $('.cnt-in', box); v = Math.max(0, +(+v).toFixed(4)); inp.value = fmtQty(v);
      q = q.then(() => DB.run(`UPDATE products SET qty = ?, updated_at = datetime('now') WHERE id = ?`, [v, id])).then(regroup).catch(e => toast(e.message)); };
    el.addEventListener('click', (e) => { const b = e.target.closest('.cnt[data-cid] button'); if (!b) return; const box = b.parentNode, r = $('#list-items', el)._rows.get(box.dataset.cid);
      put(box, (matNum($('.cnt-in', box).value) ?? 0) + +b.dataset.d * (+r?.step || 1)); });
    el.addEventListener('change', (e) => { const i = e.target.closest('.cnt[data-cid] .cnt-in'); if (!i) return; const v = matNum(i.value); if (v == null) return toast('That count isn\'t a number.'); put(i.parentNode, v); });
  },
  /* Under the list: stock value and the last stock takes. */
  async after(el) {
    const v = await DB.one(`SELECT count(*) AS n, coalesce(sum(qty * coalesce(cost, 0)), 0) AS v FROM products WHERE active = 1 AND ghost = 0`);
    const tk = await DB.all(`SELECT t.id, t.taken_at, t.notes, count(l.id) AS n, coalesce(sum(l.counted <> l.expected), 0) AS diff FROM stock_takes t LEFT JOIN stock_take_lines l ON l.take_id = t.id GROUP BY t.id ORDER BY t.taken_at DESC LIMIT 5`);
    $('#list-after', el).innerHTML = v.n ? `<div class="card mat-sum"><span><b>${v.n}</b> stocked</span><span>Stock value <b>${esc(money(v.v))}</b> ${help('Count × cost of everything stocked. Read-only imports are left out.')}</span></div>
      ${tk.length ? `<h3 class="list-h">Stock takes</h3>${tk.map(t => `<div class="li"><button class="li-open" data-take="${t.id}"><span class="li-t"><b>${esc(fmtDate(t.taken_at))}</b><small class="muted">${t.n} counted · ${t.diff} different${t.notes ? ' · ' + esc(t.notes) : ''}</small></span></button></div>`).join('')}` : ''}` : '';
    $('#list-after', el).onclick = (e) => { const b = e.target.closest('[data-take]'); if (b) Router.go('stocktake-view/' + b.dataset.take); };
  }
};
Pick.add(MAT_LIST);

async function matRemove(r, redraw) {
  if (!await ask(`Delete ${r.name}?\n\nPast stock takes keep its name. You can undo for a few seconds.`)) return;
  await Rec.remove('products', r.id, { label: `${r.name} deleted`, refs: [r.photo_ref], redraw: redraw || (() => Router.render()) });
  await redraw?.();
}
async function matShopping() {
  const low = (await DB.all(`SELECT * FROM products WHERE active = 1 AND ghost = 0 ORDER BY supplier COLLATE NOCASE, name COLLATE NOCASE`)).filter(matLow);
  if (!low.length) return toast('Nothing is running low.');
  const text = 'Shopping list\n\n' + low.map(i => `• ${i.name}${matSpec(i) ? ' (' + matSpec(i) + ')' : ''}: have ${matQty(i)}, min ${fmtQty(i.min_qty)}${i.supplier ? ' – ' + i.supplier : ''}`).join('\n');
  const d = dialog(`<h2>Shopping list</h2><textarea class="in" rows="10" readonly>${esc(text)}</textarea>
    <div class="row end"><button class="btn" data-a="x">Close</button><button class="btn" data-a="copy">Copy</button>${navigator.share ? '<button class="btn primary" data-a="share">Share</button>' : ''}</div>`);
  d.el.addEventListener('click', async (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'copy') { try { await navigator.clipboard.writeText(text); toast('Copied.'); } catch { toast('Could not copy.'); } }
    if (a === 'share') try { await navigator.share({ title: 'Shopping list', text }); } catch {}
    if (a === 'x') d.close(); });
}
async function matPrint() {
  const d = dialog(`<h2>Print stock sheet</h2><div class="col"><button class="btn primary" data-a="cur">Current stock</button><button class="btn" data-a="blank">Blank sheet to count on</button><button class="btn" data-a="x">Cancel</button></div>`);
  d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) d.close(a === 'x' ? null : a); });
  const k = await d.done; if (!k) return;
  const rows = await DB.all(`SELECT * FROM products WHERE active = 1 AND ghost = 0 ORDER BY category COLLATE NOCASE, name COLLATE NOCASE`);
  const C = (id, label, get, type) => ({ id, label, get, type });
  const cols = k === 'cur'
    ? [C('name', 'Item', r => r.name), C('cat', 'Category', r => r.category), C('spec', 'Spec', matSpec), C('qty', 'Count', r => matQty(r)), C('min', 'Min', r => +r.min_qty ? fmtQty(r.min_qty) : ''), C('cost', 'Cost', r => r.cost, 'money'), C('val', 'Value', r => (+r.qty || 0) * (+r.cost || 0), 'money')]
    : [C('name', 'Item', r => r.name), C('cat', 'Category', r => r.category), C('spec', 'Spec', matSpec), C('exp', 'Expected', r => matQty(r)), C('cnt', 'Counted', () => ''), C('note', 'Notes', () => '')];
  Table.print({ title: () => k === 'cur' ? 'Stock' : 'Stock count sheet' }, cols, rows, { filters: [] });
}

Xchg.add({ kind: 'products', module: 'products', table: 'products', ext: 'materials', v: 1, label: () => P.word('Products'), one: () => P.word('product'),
  fields: MAT_COLS, photo: 'photo_ref', name: (r) => r.name || 'Untitled',
  labels: { name: 'Name', category: 'Category', unit: 'Unit', qty: 'Count', min_qty: 'Minimum', step: 'Count step', pack: 'Pack size', cost: 'Cost', price: 'Sell price', supplier: 'Supplier', code: 'Code', buy_url: 'Buy link', notes: 'Notes', photo_ref: 'Photo', active: 'Stocked', extra: 'Details' },
  detail: (r) => [r.category, matSpec(r), r.qty != null ? matQty(r) : '', r.supplier].filter(Boolean).join(' · '),
  keys: (r) => r.name ? ['n:' + String(r.name).trim().toLowerCase()] : [],
  exportOpts: [{ id: 'qty', label: 'Include counts', fields: ['qty'], hint: 'Off: a list to stock from. Counts already in the other workspace are kept.' },
    { id: 'cost', label: 'Include costs and prices', fields: ['cost', 'price'] }] });

Modules.define({
  id: 'products', label: 'Products', about: 'Stock, materials and items for sale', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5 9 5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>',
  migrations: [
    `CREATE TABLE products (
       id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', category TEXT, unit TEXT,
       qty REAL NOT NULL DEFAULT 0, min_qty REAL NOT NULL DEFAULT 0, step REAL NOT NULL DEFAULT 1, pack REAL,
       cost REAL, price REAL, supplier TEXT, code TEXT, buy_url TEXT, notes TEXT, photo_ref TEXT,
       active INTEGER NOT NULL DEFAULT 1, sort INTEGER, extra TEXT,
       src_uid TEXT, src_ws TEXT, tag TEXT, tag_color TEXT, ghost INTEGER NOT NULL DEFAULT 0,
       created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
     CREATE INDEX idx_products_src ON products (src_ws, src_uid);
     CREATE TABLE stock_takes (
       id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE, taken_at TEXT NOT NULL DEFAULT (datetime('now')), notes TEXT,
       created_at TEXT NOT NULL DEFAULT (datetime('now')));
     CREATE TABLE stock_take_lines (
       id INTEGER PRIMARY KEY AUTOINCREMENT, take_id INTEGER NOT NULL REFERENCES stock_takes(id) ON DELETE CASCADE,
       item_id INTEGER REFERENCES products(id) ON DELETE SET NULL, item_name TEXT NOT NULL, unit TEXT, expected REAL, counted REAL NOT NULL);
     CREATE INDEX idx_stl_take ON stock_take_lines (take_id);`
  ],
  tables: {
    products: { key: ['uid'], refs: ['photo_ref'] },
    stock_takes: { key: ['uid'] },
    stock_take_lines: { fk: { take_id: 'stock_takes', item_id: 'products' } }
  },
  order: ['products', 'stock_takes', 'stock_take_lines'],
  get mergeNote() { return `${P.word('Products')}, counts and stock takes`; },
  settings: { group: 'Materials', keys: ['mat_cats', 'mat_units'] },
  settingsUi: {
    render: () => field('Categories', WordList.render('mat_cats', P.kinds.product || [], 'Sheet details show for "Sheet material".')) + field('Units', WordList.render('mat_units', P.kinds.unit || [])),
    mount: (root) => { WordList.mount(root, 'mat_cats', P.kinds.product || []); WordList.mount(root, 'mat_units', P.kinds.unit || []); }
  },
  views: {
    products: { nav: true, navOrder: 12, title: () => P.word('Products'), get icon() { return Modules.get('products').icon; }, ...listPage(MAT_LIST) },
    'product-edit': { parent: 'products', title: (id) => id === 'new' ? 'New ' + P.word('product') : P.word('Product'), render: (id) => matForm(id), mount: (id, el) => matFormMount(id, el) },
    stocktake: { parent: 'products', title: 'Stock take', render: () => '<div class="page narrow" id="stk"></div>', mount: (_, el) => stockTake(el) },
    'stocktake-view': { parent: 'products', title: 'Stock take', render: (id) => stockTakeView(id), mount: (id, el) => stockTakeViewMount(id, el) }
  },
  home: [{ route: 'products', group: 'Work' }],
  exportKind: Xchg.section('products'),
  tour: [
    { route: 'products', el: '.list-bar', title: () => P.word('Products'), text: 'Sheets, finishes, glue, hardware: everything you stock. Search, filter by category, or open the table.' },
    { route: 'products', el: '.list-acts', title: 'Stock', text: 'Count everything with Stock take, share what\'s running low, or print a sheet to count on.' },
    { route: 'products', el: '#list-items', title: 'Quick counts', text: 'Tap − or + (or type a number) to change a count. Running low items come first.' }
  ],
  seed: async () => {
    const S = (name, mat, t, w, h, colour, qty, min, cost, sup) => Rec.insert('products', { name, category: 'Sheet material', unit: 'sheet', qty, min_qty: min, cost, supplier: sup, extra: JSON.stringify({ material: mat, thickness: t, width: w, height: h, ...(colour ? { colour } : {}) }) });
    const I = (name, category, unit, qty, min, cost, size, sup, step = 1, pack = null) => Rec.insert('products', { name, category, unit, qty, min_qty: min, cost, supplier: sup, step, pack, extra: size ? JSON.stringify({ size }) : null });
    await S('MDF 3 mm', 'MDF', 3, 600, 400, '', 24, 10, 45, 'Acrylic Supplies');
    await S('Clear acrylic 3 mm', 'Acrylic', 3, 600, 400, 'Clear', 6, 8, 180, 'Acrylic Supplies');
    await S('Birch ply 3 mm', 'Birch ply', 3, 600, 400, '', 12, 6, 95, 'Timber City');
    await S('Black acrylic 3 mm', 'Acrylic', 3, 600, 400, 'Gloss black', 4, 3, 190, 'Acrylic Supplies');
    await I('Wood glue', 'Adhesive', 'ml', 350, 250, 0.12, 'PVA', 'Builders Warehouse', 50);
    await I('Clear varnish', 'Finish', 'L', 0.75, 0.5, 210, 'Water-based, satin', 'Builders Warehouse', 0.25);
    await I('Walnut wood stain', 'Finish', 'ml', 500, 250, 0.3, '', 'Builders Warehouse', 50);
    await I('M3 x 12 mm screws', 'Hardware', 'piece', 180, 100, 0.6, 'M3 x 12 mm, zinc', 'Fasteners SA', 1, 100);
    await I('Brass hinges 25 mm', 'Hardware', 'pair', 8, 10, 14, '25 mm brass', 'Fasteners SA');
    await I('Neodymium magnets', 'Hardware', 'piece', 40, 20, 3.5, '10 x 2 mm', 'Fasteners SA', 1, 20);
    await I('Masking tape 48 mm', 'Consumable', 'roll', 3, 2, 65, '48 mm x 50 m', 'Builders Warehouse');
  }
});

/* ---------- Item form (new and edit) ---------- */
async function matForm(id) {
  const r = id === 'new' ? { active: 1, step: 1, unit: 'piece' } : await Rec.get('products', id); if (!r) return '<div class="card">Not found. It may have been deleted.</div>';
  if (r.ghost) return `<div class="page narrow"><div class="card"><h2>${esc(r.name)}</h2><p class="muted">${Xchg.badge(r)} Read-only: imported for reference, kept out of stock value.</p>
    <p>${esc([r.category, matSpec(r), matQty(r), r.supplier].filter(Boolean).join(' · '))}</p><div class="row end"><button class="btn danger-o" id="m-del">Delete</button><button class="btn primary" id="m-mine">Make editable</button></div></div></div>`;
  const v = (k) => esc(r[k] ?? ''), opts = (list, cur) => [...new Set([...list, ...(cur ? [cur] : [])])].map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('');
  const sups = Modules.on('clients') ? (await DB.all(`SELECT company, first_name, last_name FROM clients WHERE type = 'Supplier' AND ghost = 0`)).map(c => c.company || clientName(c)) : [];
  const knownSup = (await DB.all(`SELECT DISTINCT supplier FROM products WHERE supplier IS NOT NULL AND supplier <> ''`)).map(x => x.supplier);
  return `<form class="page narrow" id="m-form" autocomplete="off">
    ${r.src_uid ? `<p class="muted tiny c-src">${Xchg.badge(r)} Imported from another workspace.</p>` : ''}
    ${fsec('Item', `<div class="photo-pick" data-drop>${r.photo_ref ? `<img data-ref="${esc(r.photo_ref)}" alt="">` : '<span class="li-ph">+</span>'}<button type="button" class="btn small" id="m-photo">Photo</button>${r.photo_ref ? '<button type="button" class="btn small" id="m-photo-x">Remove</button>' : ''}</div>
      ${field('Name', `<input class="in" name="name" value="${v('name')}" placeholder="e.g. Clear acrylic 3 mm">`)}
      <div class="two">${field('Category', `<select class="in" name="category"><option value=""></option>${opts(matCats(), r.category)}</select>`)}${field('Unit', `<select class="in" name="unit"><option value=""></option>${opts(matUnits(), r.unit)}</select>`, 'What you count it in: a sheet, a piece, ml, a roll…')}</div>
      ${Fields.render('products', r.extra)}<p class="muted tiny" id="m-m2"></p>`)}
    ${fsec('Stock', `<div class="two">${field('Count', `<input class="in" inputmode="decimal" name="qty" value="${esc(fmtQty(r.qty ?? 0))}">`)}${field('Running low at', `<input class="in" inputmode="decimal" name="min_qty" value="${+r.min_qty ? esc(fmtQty(r.min_qty)) : ''}">`, 'It shows under Running low and on the shopping list at or below this.')}</div>
      <div class="two">${field('Count step', `<input class="in" inputmode="decimal" name="step" value="${esc(fmtQty(r.step || 1))}">`, 'How much − and + change it, e.g. 50 for ml of glue.')}${field('Pack size', `<input class="in" inputmode="decimal" name="pack" value="${+r.pack ? esc(fmtQty(r.pack)) : ''}">`, 'How many come in a pack you buy, if it\'s sold in packs.')}</div>
      ${toggle('m-active', 'Stocked', r.active !== 0, 'Off: kept on file but not counted or listed as running low.')}`)}
    ${fsec('Money', `<div class="two">${field('Cost', `<div class="unit-in"><input class="in" inputmode="decimal" name="cost" value="${v('cost')}"><span id="m-per">per ${esc(r.unit || 'unit')}</span></div>`, 'What one unit costs you, before your markup.')}${field('Sell price', `<div class="unit-in"><input class="in" inputmode="decimal" name="price" value="${v('price')}"><span>${esc(Region.symbol())}</span></div>`, 'If you sell it as it is.')}</div>`)}
    ${fsec('Supplier', `${field('Supplier', `<input class="in" name="supplier" list="m-sups" value="${v('supplier')}"><datalist id="m-sups">${[...new Set([...sups, ...knownSup])].map(s => `<option value="${esc(s)}">`).join('')}</datalist>`, 'Your customers marked Supplier are offered here.')}
      <div class="two">${field('Code', `<input class="in" name="code" value="${v('code')}" placeholder="SKU or part number">`)}${field('Buy link', `<input class="in" type="url" name="buy_url" value="${v('buy_url')}" placeholder="https://">`)}</div>
      ${field('Notes', `<textarea class="in" rows="2" name="notes">${v('notes')}</textarea>`)}`)}
    <div class="form-foot">${id === 'new' ? '' : '<button type="button" class="btn danger-o" id="m-del">Delete</button>'}<button type="button" class="btn" id="m-cancel">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
}
async function matFormMount(id, el) {
  fillThumbs(el); const old = id === 'new' ? null : await Rec.get('products', id);
  $('#m-del', el)?.addEventListener('click', () => matRemove(old, () => Router.go('products')));
  $('#m-mine', el)?.addEventListener('click', async () => { if (await Xchg.makeMine(Xchg.kinds.products, old)) Router.render(); });
  const form = $('#m-form', el); if (!form) return;
  let photo;
  const sync = () => { Fields.when(form, form.category.value); $('#m-per', form).textContent = 'per ' + (form.unit.value || 'unit');
    const x = JSON.parse(Fields.read(form, 'products', old?.extra)), cost = matNum(form.cost.value), a = +x.width > 0 && +x.height > 0 ? x.width * x.height / 1e6 : 0;
    $('#m-m2', form).textContent = a ? `${a.toFixed(3)} m² a sheet${cost ? ' · ' + money(cost / a) + ' per m²' : ''}` : ''; };
  form.addEventListener('input', () => { Dirty.set(true); sync(); }); form.addEventListener('change', () => { Dirty.set(true); sync(); }); sync();
  const setPhoto = async (file) => { if (!file) return; photo = await savePhoto(file, 800); const im = document.createElement('img'); im.src = await Media.url(photo); $('.photo-pick img, .photo-pick .li-ph', form).replaceWith(im); Dirty.set(true); };
  $('#m-photo', form).onclick = async () => setPhoto(await pickFile('image/*'));
  $('#m-photo-x', form)?.addEventListener('click', (e) => { photo = ''; const ph = document.createElement('span'); ph.className = 'li-ph'; ph.textContent = '+'; $('.photo-pick img', form)?.replaceWith(ph); e.target.remove(); Dirty.set(true); });
  $('.photo-pick', form).addEventListener('drop', (e) => { e.preventDefault(); setPhoto(e.dataTransfer.files[0]); });
  $('#m-cancel', form).onclick = () => history.back();
  const save = async () => {
    const f = form, o = { name: f.name.value.trim(), category: f.category.value || null, unit: f.unit.value || null, supplier: f.supplier.value.trim() || null, code: f.code.value.trim() || null,
      buy_url: f.buy_url.value.trim() || null, notes: f.notes.value.trim() || null, active: $('#m-active', f).checked ? 1 : 0 };
    if (!o.name) { toast('Give it a name.'); return f.name.focus(); }
    for (const [k, def] of [['qty', 0], ['min_qty', 0], ['step', 1], ['pack', null], ['cost', null], ['price', null]]) {
      const raw = f[k].value.trim(), n = raw === '' ? def : matNum(raw); if (n == null && raw !== '') { toast('Check the number in ' + k.replace('_qty', '').replace('qty', 'count') + '.'); return f[k].focus(); }
      o[k] = n == null ? def : Math.max(0, n); }
    if (!o.step) o.step = 1;
    o.extra = Fields.read(f, 'products', old?.extra);
    if (photo !== undefined) o.photo_ref = photo || null;
    let newId = id;
    if (old) await Rec.update('products', id, o); else newId = await Rec.insert('products', o);
    if (old && photo !== undefined && old.photo_ref && old.photo_ref !== photo) Media.release(old.photo_ref);
    Dirty.set(false); toast('Saved.', 1200); location.replace('#products'); return newId;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  form.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
}

/* ---------- Stock take: count everything, record what differed, set the new counts ---------- */
async function stockTake(el) {
  const items = await DB.all(`SELECT * FROM products WHERE active = 1 AND ghost = 0 ORDER BY category COLLATE NOCASE, name COLLATE NOCASE`);
  const box = $('#stk', el);
  if (!items.length) { box.innerHTML = `<div class="card"><p class="muted">Add some ${esc(P.word('products'))} first.</p></div>`; return; }
  const groups = new Map(); for (const i of items) { const k = i.category || 'No category'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
  box.innerHTML = `${fsec('How it works', '<p class="muted tiny">Each count starts at what\'s expected. Change the ones that differ with − and +, or type (sums like 3x20+4 work). Changed counts are highlighted.</p>')}
    ${[...groups].map(([g, list]) => fsec(`${g} (${list.length})`, list.map(i => `<div class="stk-row"><span class="li-t"><b>${esc(i.name)}</b><small class="muted">Expected ${esc(matQty(i))}${matSpec(i) ? ' · ' + esc(matSpec(i)) : ''}</small></span>${matCount(i, `data-sid="${i.id}"`)}</div>`).join(''))).join('')}
    ${fsec('Notes', `<input class="in" id="stk-notes" placeholder="Optional">`)}
    <div class="form-foot"><span class="muted tiny" id="stk-n"></span><button type="button" class="btn" id="stk-cancel">Cancel</button><button type="button" class="btn primary" id="stk-save">Save stock take</button></div>`;
  const byId = new Map(items.map(i => [String(i.id), i]));
  const mark = (c) => { const i = byId.get(c.dataset.sid), v = matNum($('.cnt-in', c).value); $('.cnt-in', c).classList.toggle('diff', v !== +i.qty); $('#stk-n', box).textContent = `${$$('.cnt-in.diff', box).length} different`; };
  box.addEventListener('click', (e) => { const b = e.target.closest('.cnt[data-sid] button'); if (!b) return; const c = b.parentNode, i = byId.get(c.dataset.sid), inp = $('.cnt-in', c);
    inp.value = fmtQty(Math.max(0, (matNum(inp.value) ?? 0) + +b.dataset.d * (+i.step || 1))); Dirty.set(true); mark(c); });
  box.addEventListener('input', (e) => { const c = e.target.closest('.cnt[data-sid]'); if (c) { Dirty.set(true); mark(c); } });
  $('#stk-cancel', box).onclick = () => history.back();
  $('#stk-save', box).onclick = async () => {
    const lines = []; for (const c of $$('.cnt[data-sid]', box)) { const i = byId.get(c.dataset.sid), v = matNum($('.cnt-in', c).value);
      if (v == null) { toast(`Check the count for ${i.name}.`); return $('.cnt-in', c).focus(); } lines.push({ i, v: Math.max(0, v) }); }
    const diff = lines.filter(l => l.v !== +l.i.qty).length;
    if (!await ask(`Save this stock take?\n\n${lines.length} counted, ${diff} different. Counts are set to what you counted.`)) return;
    const tid = await Rec.insert('stock_takes', { notes: $('#stk-notes', box).value.trim() || null });
    await DB.tx([...lines.map(l => ({ sql: 'INSERT INTO stock_take_lines (take_id, item_id, item_name, unit, expected, counted) VALUES (?, ?, ?, ?, ?, ?)', params: [tid, l.i.id, l.i.name, l.i.unit, +l.i.qty, l.v] })),
      ...lines.filter(l => l.v !== +l.i.qty).map(l => ({ sql: `UPDATE products SET qty = ?, updated_at = datetime('now') WHERE id = ?`, params: [l.v, l.i.id] }))]);
    Dirty.set(false); toast('Stock take saved.'); location.replace('#stocktake-view/' + tid);
  };
}
async function stockTakeView(id) {
  const t = await DB.one('SELECT * FROM stock_takes WHERE id = ?', [id]); if (!t) return '<div class="card">Not found.</div>';
  const L = await DB.all('SELECT * FROM stock_take_lines WHERE take_id = ? ORDER BY (counted <> expected) DESC, item_name COLLATE NOCASE', [id]);
  const d = L.filter(l => l.counted !== l.expected).length;
  return `<div class="page narrow"><div class="card"><h2>${esc(fmtDate(t.taken_at))}</h2><p class="muted">${L.length} counted · ${d} different${t.notes ? ' · ' + esc(t.notes) : ''}</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Item</th><th class="n">Expected</th><th class="n">Counted</th><th class="n">Difference</th></tr></thead><tbody>
    ${L.map(l => { const df = +(l.counted - (l.expected ?? 0)).toFixed(3); return `<tr class="${df ? 'stk-d' : ''}"><td>${esc(l.item_name)}</td><td class="n">${esc(fmtQty(l.expected))} ${esc(l.unit || '')}</td><td class="n">${esc(fmtQty(l.counted))} ${esc(l.unit || '')}</td><td class="n">${df > 0 ? '+' : ''}${df || ''}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="row end"><button class="btn danger-o" id="tk-del">Delete record</button><button class="btn" id="tk-back">Back</button></div></div></div>`;
}
function stockTakeViewMount(id, el) {
  $('#tk-back', el)?.addEventListener('click', () => Router.go('products'));
  $('#tk-del', el)?.addEventListener('click', async () => { if (!await ask('Delete this stock take?\n\nOnly the record goes. The counts it set stay as they are.')) return;
    await Rec.remove('stock_takes', +id, { label: 'Stock take deleted', parts: [['stock_take_lines', 'take_id = ?', [+id]]] }); Router.go('products'); });
}

/* ---------- Table view ---------- */
Table.add({
  kind: 'products', module: 'products', title: () => P.word('Products'), table: 'products', open: (r) => 'product-edit/' + r.id,
  cols: [
    { id: 'name', label: 'Name' }, { id: 'category', label: 'Category', type: 'pick', options: matCats },
    { id: 'spec', label: 'Spec', get: matSpec }, { id: 'sheet', label: 'Sheet size', get: (r) => { const x = Fields.parse(r.extra); return x.width && x.height ? `${x.width} × ${x.height}` : ''; } },
    { id: 'unit', label: 'Unit', type: 'pick', options: matUnits }, { id: 'qty', label: 'Count', type: 'number' }, { id: 'min_qty', label: 'Running low at', type: 'number' },
    { id: 'low', label: 'Running low', type: 'pick', get: (r) => matLow(r) ? 'Yes' : 'No', options: () => ['Yes', 'No'] },
    { id: 'cost', label: 'Cost', type: 'money' }, { id: 'per_m2', label: 'Cost per m²', type: 'money', get: matPerM2 },
    { id: 'value', label: 'Stock value', type: 'money', get: (r) => r.ghost ? null : (+r.qty || 0) * (+r.cost || 0) }, { id: 'price', label: 'Sell price', type: 'money' },
    { id: 'supplier', label: 'Supplier' }, { id: 'code', label: 'Code' }, { id: 'pack', label: 'Pack size', type: 'number' }, { id: 'step', label: 'Count step', type: 'number' },
    { id: 'active', label: 'Stocked', type: 'pick', get: (r) => r.active ? 'Yes' : 'No', options: () => ['Yes', 'No'] }, { id: 'buy_url', label: 'Buy link' }, { id: 'notes', label: 'Notes' },
    { id: 'tag', label: 'Tag' }, { id: 'source', label: 'Source', type: 'pick', get: Xchg.source, options: () => ['Mine', 'Imported', 'Read-only'] },
    { id: 'updated_at', label: 'Changed', type: 'date' }
  ],
  show: ['name', 'category', 'spec', 'qty', 'unit', 'cost', 'value', 'supplier']
});
