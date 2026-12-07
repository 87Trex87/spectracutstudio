'use strict';
/* Module: design (Design Studio). A vector editor that works in millimetres from the start, for laser work.
   A design is one sheet (sheet_w x sheet_h mm, by default the default machine's bed) holding objects in `doc`
   (JSON { objs: [...] }). Every object is a box: x, y (top-left before rotation), w, h, rot (degrees about its centre)
   and c, its stroke colour. The colour is its laser layer: LightBurn's palette, with the chosen machine's cut settings
   saying whether that colour cuts (outline) or engraves (filled). Kinds (t): rect (rx), ellipse, line, poly (n sides,
   star 0/1, inner ratio), text (text, font, size mm), image (ref: a media file), svg (sanitised markup + viewBox).
   Lines show at a steady screen width while you work; exports use a 0.1 mm hairline, which is how LightBurn reads cuts. */
const DZ_TOOLS = [['select', 'Select and move', '<path d="M5 3l14 8-6 2-3 6z"/>'], ['rect', 'Rectangle', '<rect x="4" y="6" width="16" height="12" rx="1"/>'],
  ['ellipse', 'Circle or ellipse', '<circle cx="12" cy="12" r="8"/>'], ['line', 'Line', '<path d="M5 19L19 5"/>'],
  ['poly', 'Polygon', '<path d="M12 3l8 6-3 10H7L4 9z"/>'], ['star', 'Star', '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'],
  ['text', 'Text', '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>']];
const DZ_FONTS = ['Inter', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS', 'Brush Script MT'];
const DZ_HAIR = 0.1;   /* mm: export stroke width */
const dzDoc = (r) => { try { const d = JSON.parse(r?.doc || '{}'); return { objs: Array.isArray(d.objs) ? d.objs : [] }; } catch { return { objs: [] }; } };
const dzRefs = (r) => [...new Set([r.thumb_ref, ...dzDoc(r).objs.filter(o => o.t === 'image').map(o => o.ref)].filter(Boolean))];
const dzId = () => Math.random().toString(36).slice(2, 9);
const r2 = (n) => Math.round(n * 100) / 100;

/* ---------- List ---------- */
const DZ_LIST = {
  kind: 'designs', table: 'designs', label: 'Designs', exchange: 'designs', grid: true,
  newRoute: 'design-edit/new', open: (r) => 'design-edit/' + r.id,
  row: (r) => ({ badge: Xchg.badge(r), title: r.name, sub: [`${r2(r.sheet_w)} × ${r2(r.sheet_h)} mm`, `${dzDoc(r).objs.length} object${dzDoc(r).objs.length === 1 ? '' : 's'}`].join(' · '), ref: r.thumb_ref }),
  search: ['name', 'notes', 'tag'],
  sorts: [['new', 'Recent', 'updated_at DESC'], ['az', 'A–Z', 'name COLLATE NOCASE']],
  empty: 'No designs yet. Tap New to start one on your machine\'s bed size.',
  remove: async (r, redraw) => { if (!await ask(`Delete ${r.name}?\n\nYou can undo for a few seconds.`)) return;
    await Rec.remove('designs', r.id, { label: `${r.name} deleted`, refs: dzRefs(r), redraw: redraw || (() => Router.render()) }); await redraw?.(); },
  menu: [['dup', 'Make a copy', async (r) => { const { id, uid, created_at, updated_at, src_uid, src_ws, tag, tag_color, ghost, ...rest } = r;
    await Rec.insert('designs', { ...rest, name: r.name + ' copy' }); Router.render(); }]]
};
Pick.add(DZ_LIST);

Xchg.add({ kind: 'designs', module: 'design', table: 'designs', ext: 'designs', v: 1, label: () => 'Designs', one: () => 'design',
  fields: ['name', 'sheet_w', 'sheet_h', 'doc', 'notes', 'thumb_ref'], photo: 'thumb_ref', media: dzRefs, name: (r) => r.name || 'Untitled',
  labels: { name: 'Name', sheet_w: 'Sheet width', sheet_h: 'Sheet height', doc: 'Drawing', notes: 'Notes', thumb_ref: 'Preview' },
  detail: (r) => `${r2(r.sheet_w)} × ${r2(r.sheet_h)} mm · ${dzDoc(r).objs.length} objects`, keys: (r) => r.name ? ['n:' + String(r.name).trim().toLowerCase()] : [] });

Modules.define({
  id: 'design', label: 'Design', about: 'Vector design studio in mm, with laser colour layers', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><path d="M14 3l7 7-9 9H5v-7z"/><path d="M11 6l7 7M5 19l-2 2"/></svg>',
  migrations: [
    `CREATE TABLE designs (
       id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '',
       sheet_w REAL NOT NULL DEFAULT 400, sheet_h REAL NOT NULL DEFAULT 400, machine_id INTEGER REFERENCES machines(id) ON DELETE SET NULL,
       doc TEXT, notes TEXT, thumb_ref TEXT,
       src_uid TEXT, src_ws TEXT, tag TEXT, tag_color TEXT, ghost INTEGER NOT NULL DEFAULT 0,
       created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
     CREATE INDEX idx_dz_src ON designs (src_ws, src_uid);`
  ],
  tables: { designs: { key: ['uid'], fk: { machine_id: 'machines' }, refs: ['thumb_ref'], scan: ['doc'] } },
  order: ['designs'],
  mergeNote: 'Designs and their pictures',
  views: {
    design: { nav: true, navOrder: 40, title: () => Modules.label(Modules.get('design')), get icon() { return Modules.get('design').icon; }, ...listPage(DZ_LIST) },
    'design-edit': { parent: 'design', title: () => 'Design', render: () => '<div class="dz" id="dz"></div>', mount: (id, el) => dzOpen(id, el) }
  },
  home: [{ route: 'design', group: 'Work' }],
  exportKind: Xchg.section('designs'),
  tour: [{ route: 'design', el: '.list-bar', title: 'Design Studio', text: 'Designs for the laser, drawn in millimetres on your machine\'s bed. Tap New to start one.' }]
});

/* ---------- Editor ---------- */
async function dzMachine(id) {
  if (!Modules.on('machines')) return null;
  return (id && await DB.one('SELECT * FROM machines WHERE id = ?', [id])) || await DB.one('SELECT * FROM machines WHERE ghost = 0 ORDER BY is_default DESC, id LIMIT 1');
}
async function dzOpen(id, el) {
  if (id === 'new') {
    const m = await dzMachine();
    const nid = await Rec.insert('designs', { name: 'Design ' + new Date().toLocaleDateString(), sheet_w: +m?.bed_w || 400, sheet_h: +m?.bed_h || 400, machine_id: m?.id || null, doc: '{"objs":[]}' });
    location.replace('#design-edit/' + nid); return;
  }
  const rec = await Rec.get('designs', id); if (!rec) { $('#dz', el).innerHTML = '<div class="card">Not found.</div>'; return; }
  const S = { rec, doc: dzDoc(rec), sel: null, tool: 'select', colour: '#000000', mach: await dzMachine(rec.machine_id), urls: new Map(), undo: [], redo: [], view: null, el, saved: true };
  for (const o of S.doc.objs) if (o.t === 'image' && o.ref) S.urls.set(o.ref, await Media.url(o.ref));
  dzBuild(S);
}
function dzLayers(S) { const L = S.mach ? mchLayers(S.mach) : []; return new Map(L.map(l => [String(l.c).toUpperCase(), l])); }
const dzIsFill = (S, c) => { const l = dzLayers(S).get(String(c).toUpperCase()); return !!l && (l.mode === 'fill' || l.mode === 'offset'); };

function dzBuild(S) {
  const box = $('#dz', S.el), ro = !!S.rec.ghost;
  box.innerHTML = `<div class="dz-bar">
      ${DZ_TOOLS.map(([k, tip, ic]) => `<button class="tb-btn dz-tool ${k === S.tool ? 'on' : ''}" data-tool="${k}" data-tip="${tip}"><svg viewBox="0 0 24 24">${ic}</svg></button>`).join('')}
      <button class="tb-btn" data-a="image" data-tip="Picture (engraves)"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/></svg></button>
      <button class="tb-btn" data-a="svg" data-tip="Import an SVG file">SVG</button>
      <span class="dz-sp"></span>
      <button class="tb-btn" data-a="undo" data-tip="Undo (Ctrl+Z)"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>
      <button class="tb-btn" data-a="redo" data-tip="Redo (Ctrl+Y)"><svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg></button>
      <button class="tb-btn" data-a="fit" data-tip="Fit the sheet on screen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <button class="tb-btn" data-a="export" data-tip="Export SVG or PNG">${ICON.up}</button>
      <span class="dz-st muted tiny" id="dz-st">Saved</span></div>
    <div class="dz-cols" id="dz-cols"></div>
    <div class="dz-stage" id="dz-stage"><svg id="dz-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
    <div class="dz-panel" id="dz-panel"></div>`;
  if (ro) toast('Read-only: imported for reference. Make a copy from the list to edit.', 4000);
  dzColours(S); dzFit(S); dzDraw(S); dzPanel(S); dzWire(S);
}

/* Colour chips: the machine's colours first (with what they do), then the rest of LightBurn's palette. */
function dzColours(S) {
  const L = dzLayers(S), mine = [...L.keys()], rest = LB_COLORS.map(x => x[1]).filter(c => !L.has(c));
  const job = (l) => l.mode === 'fill' || l.mode === 'offset' ? 'Engrave' : l.power != null && l.power <= 40 && l.passes <= 1 ? 'Score' : 'Cut';
  $('#dz-cols', S.el).innerHTML = mine.map(c => { const l = L.get(c); return `<button class="dz-col ${c === S.colour.toUpperCase() ? 'on' : ''}" data-c="${c}" data-tip="${esc(mchName(c))}: ${job(l)}${l.out === 0 ? ' (off)' : ''}"><span style="background:${c}"></span><small>${job(l)}</small></button>`; }).join('')
    + `<button class="dz-col more" data-a="morecol" data-tip="More LightBurn colours"><span class="dz-rb"></span><small>More</small></button>`
    + (S.mach ? `<span class="muted tiny dz-mach">${esc(S.mach.name)}</span>` : '<span class="muted tiny dz-mach">Add a machine for cut settings by colour</span>');
  S._rest = rest;
}

/* ---------- View: viewBox in mm, zoom and pan ---------- */
function dzFit(S) { const st = $('#dz-stage', S.el), W = S.rec.sheet_w, H = S.rec.sheet_h, pad = Math.max(W, H) * 0.06;
  const ar = (st.clientWidth || 300) / (st.clientHeight || 300), w = W + pad * 2, h = H + pad * 2;
  S.view = ar > w / h ? { w: h * ar, h, x: -pad - (h * ar - w) / 2, y: -pad } : { w, h: w / ar, x: -pad, y: -pad - (w / ar - h) / 2 }; dzVB(S); }
function dzVB(S) { const v = S.view; $('#dz-svg', S.el).setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); dzHandles(S); }
function dzZoom(S, k, cx, cy) { S.moved = true; const v = S.view, nw = Math.min(Math.max(v.w * k, 2), 20000), nk = nw / v.w;
  v.x = cx - (cx - v.x) * nk; v.y = cy - (cy - v.y) * nk; v.w = nw; v.h *= nk; dzVB(S); }
function dzPt(S, e) { const svg = $('#dz-svg', S.el), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y }; }
const dzPx = (S) => S.view.w / ($('#dz-stage', S.el).clientWidth || 300);   /* mm per screen pixel */

/* ---------- Drawing ---------- */
function dzPolyPts(o) { const n = Math.max(3, o.n || (o.star ? 5 : 6)), k = o.star ? 2 : 1, R = 0.5, ri = o.star ? (o.inner || 0.45) * 0.5 : R, out = [];
  for (let i = 0; i < n * k; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / (n * k), r = o.star && i % 2 ? ri : R; out.push([(0.5 + r * Math.cos(a)) * o.w, (0.5 + r * Math.sin(a)) * o.h]); }
  return out.map(p => p.map(r2).join(',')).join(' '); }
function dzShape(S, o, out) {
  const fill = o.t === 'image' ? '' : (o.t === 'text' || dzIsFill(S, o.c)) ? (out ? o.c : o.c) : 'none', fo = out ? '' : fill !== 'none' && o.t !== 'text' ? ' fill-opacity=".35"' : '';
  const a = `stroke="${esc(o.c)}" fill="${fill}"${fo}${out ? ` stroke-width="${DZ_HAIR}"` : ' vector-effect="non-scaling-stroke"'}`;
  switch (o.t) {
    case 'rect': return `<rect width="${o.w}" height="${o.h}" rx="${Math.min(o.rx || 0, o.w / 2, o.h / 2)}" ${a}/>`;
    case 'ellipse': return `<ellipse cx="${o.w / 2}" cy="${o.h / 2}" rx="${o.w / 2}" ry="${o.h / 2}" ${a}/>`;
    case 'line': return `<line x1="0" y1="${o.flip ? o.h : 0}" x2="${o.w}" y2="${o.flip ? 0 : o.h}" ${a}/>`;
    case 'poly': return `<polygon points="${dzPolyPts(o)}" ${a}/>`;
    case 'text': return `<text x="0" y="${o.size * 0.8}" font-family="${esc(o.font || 'Inter')}" font-size="${o.size}" ${out ? `fill="${esc(o.c)}" stroke="none"` : `fill="${esc(o.c)}"`} transform="scale(${o.sx || 1} 1)">${esc(o.text)}</text>`;
    case 'image': { const u = out ? S._data?.get(o.ref) : S.urls.get(o.ref); return u ? `<image href="${u}" width="${o.w}" height="${o.h}" preserveAspectRatio="none"/>` : `<rect width="${o.w}" height="${o.h}" fill="#888" fill-opacity=".3"/>`; }
    case 'svg': return `<svg viewBox="${esc(o.vb)}" width="${o.w}" height="${o.h}" preserveAspectRatio="none" overflow="visible">${o.markup}</svg>`;
  } return '';
}
const dzTf = (o) => `translate(${r2(o.x + o.w / 2)} ${r2(o.y + o.h / 2)}) rotate(${o.rot || 0}) translate(${r2(-o.w / 2)} ${r2(-o.h / 2)})`;
function dzDraw(S) {
  const W = S.rec.sheet_w, H = S.rec.sheet_h, g = Math.max(W, H) > 600 ? 50 : 10;
  const svg = $('#dz-svg', S.el);
  svg.innerHTML = `<defs><pattern id="dz-grid" width="${g}" height="${g}" patternUnits="userSpaceOnUse"><path d="M${g} 0H0V${g}" fill="none" stroke="#000" stroke-opacity=".08" vector-effect="non-scaling-stroke"/></pattern></defs>
    <rect class="dz-sheet" width="${W}" height="${H}"/><rect width="${W}" height="${H}" fill="url(#dz-grid)"/>
    <g id="dz-objs">${S.doc.objs.map(o => `<g class="dz-o" data-id="${o.id}" transform="${dzTf(o)}">${dzShape(S, o)}<rect class="dz-hit" width="${Math.max(o.w, 0.01)}" height="${Math.max(o.h, 0.01)}"/></g>`).join('')}</g>
    <g id="dz-h"></g>`;
  dzHandles(S);
}
function dzHandles(S) {
  const h = $('#dz-h', S.el); if (!h) return; const o = S.doc.objs.find(x => x.id === S.sel); if (!o) { h.innerHTML = ''; return; }
  const k = dzPx(S), hs = 7 * k, w = o.w, hh = o.h;
  h.setAttribute('transform', dzTf(o));
  h.innerHTML = `<rect class="dz-sel" width="${w}" height="${hh}" vector-effect="non-scaling-stroke"/>
    <line x1="${w / 2}" y1="0" x2="${w / 2}" y2="${-22 * k}" class="dz-sel" vector-effect="non-scaling-stroke"/>
    <circle class="dz-hd" data-h="rot" cx="${w / 2}" cy="${-22 * k}" r="${hs * 0.8}" vector-effect="non-scaling-stroke"/>
    ${[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => `<rect class="dz-hd" data-h="${x}${y}" x="${x * w - hs / 2}" y="${y * hh - hs / 2}" width="${hs}" height="${hs}" vector-effect="non-scaling-stroke"/>`).join('')}`;
}

/* ---------- Changes, undo and saving ---------- */
function dzPush(S) { S.undo.push(JSON.stringify(S.doc)); if (S.undo.length > 100) S.undo.shift(); S.redo = []; }
function dzChanged(S, redraw = true) { if (redraw) dzDraw(S); dzPanel(S); dzSave(S); }
function dzSave(S, now) {
  if (S.rec.ghost) return; S.saved = false; const st = $('#dz-st', S.el); if (st) st.textContent = 'Saving…';
  clearTimeout(S._t); const run = async () => { await Rec.update('designs', S.rec.id, { doc: JSON.stringify(S.doc), name: S.rec.name, sheet_w: S.rec.sheet_w, sheet_h: S.rec.sheet_h, machine_id: S.rec.machine_id || null });
    S.saved = true; if ($('#dz-st', S.el)) $('#dz-st', S.el).textContent = 'Saved'; clearTimeout(S._tt); S._tt = setTimeout(() => dzThumb(S), 1500); };
  if (now) return run(); S._t = setTimeout(run, 700);
}
async function dzThumb(S) {
  try { const png = await dzRaster(S, 320); if (!png) return; const old = S.rec.thumb_ref, ref = await Media.save(png, 'png');
    if (ref === old) return; await DB.run('UPDATE designs SET thumb_ref = ? WHERE id = ?', [ref, S.rec.id]); S.rec.thumb_ref = ref; if (old) Media.release(old); } catch (e) { console.warn(e); }
}

/* ---------- Export ---------- */
async function dzDataUrls(S) { S._data = new Map();
  for (const o of S.doc.objs) if (o.t === 'image' && o.ref && !S._data.has(o.ref)) { try { const f = await Media.file(o.ref); S._data.set(o.ref, await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); })); } catch {} } }
async function dzSvgOut(S) { await dzDataUrls(S); const W = S.rec.sheet_w, H = S.rec.sheet_h;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">\n` +
    S.doc.objs.map(o => `<g transform="${dzTf(o)}">${dzShape(S, o, true)}</g>`).join('\n') + '\n</svg>'; }
async function dzRaster(S, maxPx, bg = '#ffffff') {
  const W = S.rec.sheet_w, H = S.rec.sheet_h, k = Math.min(maxPx / Math.max(W, H), 300 / 25.4), cw = Math.max(1, Math.round(W * k)), ch = Math.max(1, Math.round(H * k));
  const src = (await dzSvgOut(S)).replace(` width="${W}mm" height="${H}mm"`, ` width="${cw}" height="${ch}"`).replace(new RegExp(`stroke-width="${DZ_HAIR}"`, 'g'), `stroke-width="${Math.max(DZ_HAIR, 1.2 / k)}"`);
  const im = new Image(); im.src = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
  try { await im.decode(); } catch { return null; } finally { setTimeout(() => URL.revokeObjectURL(im.src), 1000); }
  const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, cw, ch); } x.drawImage(im, 0, 0, cw, ch);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function dzExport(S) {
  const d = dialog(`<h2>Export</h2><p class="muted tiny">SVG keeps true millimetre sizes and the LightBurn colours, ready to open in LightBurn. Cuts use a ${DZ_HAIR} mm hairline.</p>
    <div class="col"><button class="btn primary" data-a="svg">SVG for the laser</button><button class="btn" data-a="png">PNG picture (300 dpi)</button><button class="btn" data-a="x">Cancel</button></div>`);
  d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) d.close(a === 'x' ? null : a); });
  const k = await d.done; if (!k) return; const fn = (S.rec.name || 'design').replace(/[^\w -]+/g, '').trim() || 'design';
  if (k === 'svg') download(new Blob([await dzSvgOut(S)], { type: 'image/svg+xml' }), fn + '.svg');
  else { toast('Making the picture…', 1500); const b = await dzRaster(S, 8000, null); if (b) download(b, fn + '.png'); else toast('Could not make the picture.'); }
}

/* ---------- SVG import: sanitised, kept as one object sized in mm ---------- */
function dzMm(v, vbSize) { const m = String(v || '').trim().match(/^([\d.]+)\s*(mm|cm|in|pt|pc|px)?$/); if (!m) return null; const n = +m[1];
  return { mm: n, cm: n * 10, in: n * 25.4, pt: n * 25.4 / 72, pc: n * 25.4 / 6, px: n * 25.4 / 96 }[m[2] || 'px'] ?? (vbSize || null); }
async function dzImportSvg(S, file) {
  const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml'), root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg') return toast('That isn\'t an SVG file.');
  for (const n of [...root.querySelectorAll('script, foreignObject, iframe, object, embed, audio, video')]) n.remove();
  for (const n of [root, ...root.querySelectorAll('*')]) for (const at of [...n.attributes]) { const nm = at.name.toLowerCase(), v = at.value.trim().toLowerCase();
    if (nm.startsWith('on') || ((nm === 'href' || nm === 'xlink:href') && !v.startsWith('#') && !v.startsWith('data:image/'))) n.removeAttribute(at.name); }
  let vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const w0 = parseFloat(root.getAttribute('width')) || vb[2] || 100, h0 = parseFloat(root.getAttribute('height')) || vb[3] || 100;
  if (vb.length !== 4 || vb.some(isNaN)) vb = [0, 0, w0, h0];
  let w = dzMm(root.getAttribute('width')) ?? vb[2] * 25.4 / 96, h = dzMm(root.getAttribute('height')) ?? vb[3] * 25.4 / 96;
  const fit = Math.min(1, (S.rec.sheet_w * 0.95) / w, (S.rec.sheet_h * 0.95) / h); w *= fit; h *= fit;
  dzPush(S); const o = { id: dzId(), t: 'svg', x: r2((S.rec.sheet_w - w) / 2), y: r2((S.rec.sheet_h - h) / 2), w: r2(w), h: r2(h), rot: 0, c: '#000000', vb: vb.join(' '), markup: root.innerHTML, name: file.name };
  S.doc.objs.push(o); S.sel = o.id; dzChanged(S);
  toast(fit < 1 ? `Imported and shrunk to fit the sheet (${r2(w)} × ${r2(h)} mm).` : `Imported at ${r2(w)} × ${r2(h)} mm.`, 3500);
}
async function dzAddImage(S, file) {
  if (!file || !/^image\//.test(file.type)) return; if (/svg/.test(file.type)) return dzImportSvg(S, file);
  const ref = await savePhoto(file, 2400), url = await Media.url(ref); S.urls.set(ref, url);
  const im = new Image(); im.src = url; try { await im.decode(); } catch {}
  const ar = (im.naturalHeight || 1) / (im.naturalWidth || 1), w = Math.min(S.rec.sheet_w * 0.6, 100), h = w * ar;
  dzPush(S); const o = { id: dzId(), t: 'image', ref, x: r2((S.rec.sheet_w - w) / 2), y: r2((S.rec.sheet_h - h) / 2), w: r2(w), h: r2(h), rot: 0, c: '#000000' };
  S.doc.objs.push(o); S.sel = o.id; dzChanged(S);
}

/* ---------- Properties panel ---------- */
function dzPanel(S) {
  const p = $('#dz-panel', S.el), o = S.doc.objs.find(x => x.id === S.sel), n = (k, v, l, u = 'mm') => `<label><span>${l}</span><div class="unit-in"><input class="in" inputmode="decimal" data-p="${k}" value="${r2(v ?? 0)}"><span>${u}</span></div></label>`;
  if (!o) { p.innerHTML = `<div class="dz-pg"><label class="wide"><span>Name</span><input class="in" data-s="name" value="${esc(S.rec.name)}"></label>
      ${n('sheet_w', S.rec.sheet_w, 'Sheet width').replace('data-p', 'data-s')}${n('sheet_h', S.rec.sheet_h, 'Sheet height').replace('data-p', 'data-s')}
      ${Modules.on('machines') ? `<label class="wide"><span>Machine</span><select class="in" data-s="machine_id" id="dz-mach"><option value="">None</option></select></label>` : ''}</div>
      <p class="muted tiny">${S.doc.objs.length} object${S.doc.objs.length === 1 ? '' : 's'}. Tap a shape tool, then tap or drag on the sheet.</p>`;
    if ($('#dz-mach', p)) DB.all('SELECT id, name, bed_w, bed_h FROM machines WHERE ghost = 0 ORDER BY is_default DESC, name').then(ms => { const s = $('#dz-mach', p); if (!s) return;
      s.innerHTML += ms.map(m => `<option value="${m.id}" ${m.id === S.rec.machine_id ? 'selected' : ''}>${esc(m.name)} (${r2(m.bed_w || 0)} × ${r2(m.bed_h || 0)})</option>`).join(''); });
    return; }
  const kind = { rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', poly: o.star ? 'Star' : 'Polygon', text: 'Text', image: 'Picture', svg: o.name || 'Imported SVG' }[o.t];
  p.innerHTML = `<div class="dz-ph"><b>${esc(kind)}</b><span class="dz-sw" style="background:${esc(o.c)}"></span><small class="muted">${esc(mchName(o.c))}</small>
      <span class="dz-sp"></span><button class="tb-btn" data-a="dup" data-tip="Duplicate (Ctrl+D)"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12"/></svg></button>
      <button class="tb-btn" data-a="front" data-tip="Bring to front">⤒</button><button class="tb-btn" data-a="back" data-tip="Send to back">⤓</button>
      <button class="tb-btn" data-a="del" data-tip="Delete (Del)">✕</button></div>
    <div class="dz-pg">${n('x', o.x, 'X')}${n('y', o.y, 'Y')}${n('w', o.w, 'Width')}${n('h', o.h, 'Height')}${n('rot', o.rot, 'Rotate', '°')}
      ${o.t === 'rect' ? n('rx', o.rx, 'Corners') : ''}${o.t === 'poly' ? n('n', o.n || (o.star ? 5 : 6), o.star ? 'Points' : 'Sides', '') : ''}${o.t === 'poly' && o.star ? n('inner', (o.inner || 0.45) * 100, 'Inner', '%') : ''}
      ${o.t === 'text' ? `<label class="wide"><span>Text</span><input class="in" data-p="text" value="${esc(o.text)}"></label>
        <label><span>Font</span><select class="in" data-p="font">${DZ_FONTS.map(f => `<option ${f === o.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label>${n('size', o.size, 'Size')}` : ''}
      <label class="dz-lock"><input type="checkbox" id="dz-lock" ${S.lock !== false ? 'checked' : ''}> Keep proportions</label></div>`;
}

/* ---------- Interaction ---------- */
function dzWire(S) {
  const el = S.el, svg = $('#dz-svg', el), st = $('#dz-stage', el), ro = !!S.rec.ghost; let drag = null; const ptrs = new Map();
  const sel = (id) => { S.sel = id; dzHandles(S); dzPanel(S); };
  const obj = () => S.doc.objs.find(x => x.id === S.sel);
  const setTool = (t) => { S.tool = t; $$('.dz-tool', el).forEach(b => b.classList.toggle('on', b.dataset.tool === t)); st.classList.toggle('drawing', t !== 'select'); };
  const act = async (a, b) => {
    const o = obj();
    if (a === 'undo' || a === 'redo') { const from = a === 'undo' ? S.undo : S.redo, to = a === 'undo' ? S.redo : S.undo; if (!from.length) return; to.push(JSON.stringify(S.doc)); S.doc = JSON.parse(from.pop()); if (!S.doc.objs.some(x => x.id === S.sel)) S.sel = null; dzChanged(S); }
    if (a === 'fit') { S.moved = false; dzFit(S); }
    if (a === 'export') dzExport(S);
    if (a === 'image') { if (ro) return; dzAddImage(S, await pickFile('image/*')); }
    if (a === 'svg') { if (ro) return; const f = await pickFile('.svg,image/svg+xml'); if (f) dzImportSvg(S, f); }
    if (a === 'morecol') { const d = dialog(`<h2>LightBurn colours</h2><div class="lb-pal">${LB_COLORS.map(([nn, c, nm]) => `<button type="button" data-c="${c}" data-tip="${nn} ${nm}"><span style="background:${c}"></span><small>${nn}</small></button>`).join('')}</div><div class="row end"><button class="btn" data-x>Cancel</button></div>`);
      d.el.addEventListener('click', (e) => { const c = e.target.closest('[data-c]'); if (c) d.close(c.dataset.c); else if (e.target.closest('[data-x]')) d.close(null); }); const c = await d.done; if (c) act('col', { dataset: { c } }); }
    if (a === 'col') { S.colour = b.dataset.c; dzColours(S); if (o && !ro) { dzPush(S); o.c = S.colour; dzChanged(S); } }
    if (!o || ro) return;
    if (a === 'del') { dzPush(S); S.doc.objs = S.doc.objs.filter(x => x !== o); S.sel = null; dzChanged(S); }
    if (a === 'dup') { dzPush(S); const c = { ...JSON.parse(JSON.stringify(o)), id: dzId(), x: r2(o.x + 5), y: r2(o.y + 5) }; S.doc.objs.push(c); S.sel = c.id; dzChanged(S); }
    if (a === 'front' || a === 'back') { dzPush(S); S.doc.objs = S.doc.objs.filter(x => x !== o); a === 'front' ? S.doc.objs.push(o) : S.doc.objs.unshift(o); dzChanged(S); }
  };
  el.addEventListener('click', (e) => { const t = e.target.closest('[data-tool]'); if (t) return setTool(t.dataset.tool);
    const c = e.target.closest('.dz-col[data-c]'); if (c) return act('col', c);
    const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a, b); });
  /* Panel edits: sheet settings (data-s) or the selected object (data-p). */
  const panel = $('#dz-panel', el);
  panel.addEventListener('change', async (e) => {
    if (e.target.id === 'dz-lock') { S.lock = e.target.checked; return; }
    const s = e.target.dataset.s, p = e.target.dataset.p, o = obj(); if (ro) return;
    if (s) { if (s === 'name') S.rec.name = e.target.value.trim() || 'Untitled';
      else if (s === 'machine_id') { S.rec.machine_id = +e.target.value || null; S.mach = await dzMachine(S.rec.machine_id); const m = S.mach;
        if (m && +m.bed_w && (m.bed_w !== S.rec.sheet_w || m.bed_h !== S.rec.sheet_h) && await ask(`Use ${m.name}'s bed size, ${r2(m.bed_w)} × ${r2(m.bed_h)} mm, for the sheet?`)) { S.rec.sheet_w = +m.bed_w; S.rec.sheet_h = +m.bed_h; dzFit(S); }
        dzColours(S); }
      else { const v = matNum(e.target.value); if (!(v > 0)) return toast('Check that size.'); S.rec[s] = v; dzFit(S); }
      return dzChanged(S); }
    if (!p || !o) return; dzPush(S);
    if (p === 'text' || p === 'font') { o[p] = e.target.value; if (p === 'text' && !o.text.trim()) o.text = 'Text'; dzTextFit(S, o); return dzChanged(S); }
    const v = matNum(e.target.value); if (v == null) return toast('That isn\'t a number.');
    if (p === 'w' || p === 'h') { const nv = Math.max(0.1, v), r = o.h / o.w || 1, cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      if (S.lock !== false && o.t !== 'line') { if (p === 'w') { o.w = nv; o.h = nv * r; } else { o.h = nv; o.w = nv / r; } } else o[p] = nv;
      if (o.t === 'text') { o.size = r2(o.h / (o._lh || 1.2)); o.sx = 1; dzTextFit(S, o); }
      o.x = r2(cx - o.w / 2); o.y = r2(cy - o.h / 2); }
    else if (p === 'n') o.n = Math.min(60, Math.max(3, Math.round(v)));
    else if (p === 'inner') o.inner = Math.min(0.95, Math.max(0.05, v / 100));
    else if (p === 'size') { o.size = Math.max(0.5, v); o.sx = 1; dzTextFit(S, o); }
    else o[p] = v;
    for (const k of ['x', 'y', 'w', 'h', 'rot']) o[k] = r2(o[k]);
    dzChanged(S);
  });
  /* Pointer: one finger or the mouse acts with the tool; two fingers pan and pinch; the wheel zooms. */
  st.addEventListener('wheel', (e) => { e.preventDefault(); const p = dzPt(S, e); dzZoom(S, Math.exp(e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
  svg.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); svg.setPointerCapture(e.pointerId);
    if (ptrs.size === 2) { if (drag?.moved && drag.snap) { S.doc = JSON.parse(drag.snap); dzDraw(S); } drag = { pinch: true }; return; }
    if (ptrs.size > 2) return;
    const p = dzPt(S, e), h = e.target.closest('[data-h]'), g = e.target.closest('.dz-o'), o = obj();
    if (e.button === 1 || e.button === 2) { drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...S.view } }; return; }
    if (h && o && !ro) { drag = { h: h.dataset.h, o0: { ...o }, p0: p, snap: JSON.stringify(S.doc) }; return; }
    if (S.tool !== 'select' && !ro) { drag = { make: S.tool, p0: p }; return; }
    if (g) { const id = g.dataset.id; if (id !== S.sel) sel(id); drag = ro ? null : { move: true, p0: p, o0: { ...obj() }, snap: JSON.stringify(S.doc) }; return; }
    if (S.sel) sel(null);
    drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...S.view } };
  });
  svg.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return; const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag?.pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()], other = [...ptrs.entries()].find(([k]) => k !== e.pointerId)[1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(a.x - b.x, a.y - b.y), k = dzPx(S);
      S.view.x -= (e.clientX - prev.x) / 2 * k; S.view.y -= (e.clientY - prev.y) / 2 * k;
      const c = dzPt(S, { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }); if (d1 > 0) dzZoom(S, d0 / d1, c.x, c.y); else dzVB(S); return; }
    if (!drag) return;
    if (drag.pan) { S.moved = true; const k = dzPx(S); S.view.x = drag.v.x - (e.clientX - drag.sx) * k; S.view.y = drag.v.y - (e.clientY - drag.sy) * k; dzVB(S); return; }
    const p = dzPt(S, e), o = obj(); drag.moved = drag.moved || Math.hypot(p.x - drag.p0.x, p.y - drag.p0.y) > 2 * dzPx(S);
    if (drag.make) { if (!drag.moved) return; drag.cur = p; dzGhost(S, drag); return; }
    if (!drag.moved || !o) return;
    const o0 = drag.o0;
    if (drag.move) { let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0; o.x = r2(o0.x + dx); o.y = r2(o0.y + dy); }
    else if (drag.h === 'rot') { const cx = o0.x + o0.w / 2, cy = o0.y + o0.h / 2; let a = Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI + 90; a = e.shiftKey ? Math.round(a / 15) * 15 : r2(a); o.rot = r2(((a % 360) + 360) % 360); }
    else { const hx = +drag.h[0], hy = +drag.h[1], a = (o0.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cx = o0.x + o0.w / 2, cy = o0.y + o0.h / 2;
      const lx = (1 - hx - 0.5) * o0.w, ly = (1 - hy - 0.5) * o0.h, F = { x: cx + lx * ca - ly * sa, y: cy + lx * sa + ly * ca };
      const vx = p.x - F.x, vy = p.y - F.y, dx = vx * ca + vy * sa, dy = -vx * sa + vy * ca, sx = hx ? 1 : -1, sy = hy ? 1 : -1;
      let w = Math.max(0.5, sx * dx), h = Math.max(o0.t === 'line' ? 0 : 0.5, sy * dy);
      if ((S.lock !== false && !e.altKey && o0.t !== 'line') || o0.t === 'text') { const r = o0.h / o0.w || 1, k = Math.max(w / o0.w, h / (o0.h || 1)); w = o0.w * k; h = o0.w * k * r; }
      const mx = sx * w / 2, my = sy * h / 2, ncx = F.x + mx * ca - my * sa, ncy = F.y + mx * sa + my * ca;
      o.w = r2(w); o.h = r2(h); o.x = r2(ncx - w / 2); o.y = r2(ncy - h / 2); if (o.t === 'text') o.size = r2(o0.size * w / o0.w); }
    const g = $(`.dz-o[data-id="${o.id}"]`, svg); if (g) { g.setAttribute('transform', dzTf(o)); g.innerHTML = dzShape(S, o) + `<rect class="dz-hit" width="${Math.max(o.w, 0.01)}" height="${Math.max(o.h, 0.01)}"/>`; }
    dzHandles(S);
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size) return; const d = drag; drag = null; if (!d || d.pinch || d.pan) return;
    if (d.make) { $('#dz-ghost', svg)?.remove(); dzMake(S, d.make, d.p0, d.moved ? d.cur : null); setTool('select'); return; }
    if (d.moved && d.snap) { S.undo.push(d.snap); S.redo = []; dzPanel(S); dzSave(S); } };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('contextmenu', (e) => e.preventDefault());
  /* Keys */
  const key = (e) => { if (!document.body.contains(svg)) return removeEventListener('keydown', key); if (e.target.matches('input, textarea, select') || DlgStack.length) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), o = obj();
    if (c && k === 'z') { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo'); } else if (c && k === 'y') { e.preventDefault(); act('redo'); }
    else if (c && k === 'd') { e.preventDefault(); act('dup'); }
    else if ((k === 'delete' || k === 'backspace') && o) { e.preventDefault(); act('del'); }
    else if (k === 'escape') { setTool('select'); sel(null); }
    else if (o && !ro && k.startsWith('arrow')) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; dzPush(S); if (k === 'arrowleft') o.x -= s; if (k === 'arrowright') o.x += s; if (k === 'arrowup') o.y -= s; if (k === 'arrowdown') o.y += s; o.x = r2(o.x); o.y = r2(o.y); dzChanged(S); } };
  addEventListener('keydown', key);
  st.addEventListener('dragover', (e) => e.preventDefault());
  st.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); if (!ro) dzAddImage(S, e.dataTransfer.files[0]); });
  st.dataset.drop = '1';
  /* Until you zoom or pan, the sheet stays fitted as the panel and window change size. */
  new ResizeObserver(() => { if (!S.view || !st.clientWidth) return; if (!S.moved) return dzFit(S); S.view.h = S.view.w * st.clientHeight / st.clientWidth; dzVB(S); }).observe(st);
}
function dzGhost(S, d) { const svg = $('#dz-svg', S.el); let g = $('#dz-ghost', svg); if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); g.id = 'dz-ghost'; g.setAttribute('class', 'dz-sel'); g.setAttribute('vector-effect', 'non-scaling-stroke'); svg.appendChild(g); }
  const x = Math.min(d.p0.x, d.cur.x), y = Math.min(d.p0.y, d.cur.y); g.setAttribute('x', x); g.setAttribute('y', y); g.setAttribute('width', Math.abs(d.cur.x - d.p0.x)); g.setAttribute('height', Math.abs(d.cur.y - d.p0.y)); }
function dzTextFit(S, o) {
  const svg = $('#dz-svg', S.el), t = document.createElementNS('http://www.w3.org/2000/svg', 'text'); t.setAttribute('font-family', o.font || 'Inter'); t.setAttribute('font-size', o.size); t.textContent = o.text;
  svg.appendChild(t); const b = t.getBBox(); t.remove(); const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  o.w = r2(Math.max(1, b.width)); o._lh = 1.2; o.h = r2(o.size * 1.2); o.x = r2(cx - o.w / 2); o.y = r2(cy - o.h / 2);
}
async function dzMake(S, t, p0, p1) {
  let x, y, w, h, flip = false;
  if (p1) { x = Math.min(p0.x, p1.x); y = Math.min(p0.y, p1.y); w = Math.abs(p1.x - p0.x); h = Math.abs(p1.y - p0.y); flip = (p1.x - p0.x) * (p1.y - p0.y) < 0; }
  else { w = t === 'line' ? 40 : 40; h = t === 'line' ? 0 : 40; x = p0.x - w / 2; y = p0.y - h / 2; }
  const o = { id: dzId(), t: t === 'star' ? 'poly' : t, x: r2(x), y: r2(y), w: r2(Math.max(w, t === 'line' ? 0.5 : 1)), h: r2(Math.max(h, t === 'line' ? 0 : 1)), rot: 0, c: S.colour };
  if (t === 'star') { o.star = 1; o.n = 5; o.inner = 0.45; } if (t === 'poly') o.n = 6; if (t === 'line' && flip) o.flip = 1;
  if (t === 'text') { const s = await askText('Text', ''); if (!s?.trim?.()) return; Object.assign(o, { text: s.trim(), font: 'Inter', size: p1 ? Math.max(2, r2(h / 1.2)) : 10 }); o.x = r2(p0.x); o.y = r2(p0.y); o.w = 1; o.h = 1; dzTextFit(S, o); o.x = r2(p0.x); o.y = r2(p0.y); }
  dzPush(S); S.doc.objs.push(o); S.sel = o.id; dzChanged(S);
}

/* ---------- Table view ---------- */
Table.add({
  kind: 'designs', module: 'design', title: () => 'Designs', table: 'designs', open: (r) => 'design-edit/' + r.id,
  cols: [{ id: 'name', label: 'Name' }, { id: 'sheet_w', label: 'Width mm', type: 'number' }, { id: 'sheet_h', label: 'Height mm', type: 'number' },
    { id: 'objs', label: 'Objects', type: 'number', get: (r) => dzDoc(r).objs.length },
    { id: 'colours', label: 'Colours', get: (r) => [...new Set(dzDoc(r).objs.map(o => mchName(o.c)))].join(', ') },
    { id: 'notes', label: 'Notes' }, { id: 'tag', label: 'Tag' }, { id: 'source', label: 'Source', type: 'pick', get: Xchg.source, options: () => ['Mine', 'Imported', 'Read-only'] },
    { id: 'updated_at', label: 'Changed', type: 'date' }],
  show: ['name', 'sheet_w', 'sheet_h', 'objs', 'colours', 'updated_at']
});
