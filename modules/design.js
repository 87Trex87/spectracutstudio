'use strict';
/* Module: design (Design Studio). A vector editor that works in millimetres from the start, for laser work.
   A design is one sheet (sheet_w x sheet_h mm, by default the default machine's bed) holding objects in `doc`
   (JSON { objs: [...] }). Every object is a box: x, y (top-left before rotation), w, h, rot (degrees about its centre)
   and c, its stroke colour. The colour is its laser layer: LightBurn's palette, with the chosen machine's cut settings
   saying whether that colour cuts (outline) or engraves (filled). Kinds (t): rect (rx), ellipse, line, poly (n sides,
   star 0/1, inner ratio), text (text, font, size mm), image (ref: a media file), svg (sanitised markup + viewBox).
   Lines show at a steady screen width while you work; exports use a 0.1 mm hairline, which is how LightBurn reads cuts. */
const DZ_TOOLS = [['select', 'Select and move', '<path d="M5 3l14 8-6 2-3 6z"/>'], ['shapes', 'Shapes', ''], ['rect', 'Rectangle', '<rect x="4" y="6" width="16" height="12" rx="1"/>', 1],
  ['ellipse', 'Circle or ellipse', '<circle cx="12" cy="12" r="8"/>', 1], ['line', 'Line', '<path d="M5 19L19 5"/>'],
  ['poly', 'Polygon', '<path d="M12 3l8 6-3 10H7L4 9z"/>', 1], ['star', 'Star', '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>', 1],
  ['text', 'Text', '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>'], ['pen', 'Pen: click for corners, drag for curves (P)', '<path d="M12 19l7-7-3-3-7 7-2 5z"/><path d="M14 7l3 3"/>'],
  ['node', 'Node: move anchors and handles (A)', '<path d="M4 18C8 6 16 18 20 6"/><rect x="2.5" y="16.5" width="3" height="3"/><rect x="18.5" y="4.5" width="3" height="3"/>'],
  ['pencil', 'Pencil: draw freehand; hold still at the end to snap to a shape (N)', '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M3 21c3-2 5 0 8-2"/>'],
  ['corner', 'Corners: round, chamfer or notch picked corners (C)', '<path d="M4 20V10a6 6 0 0 1 6-6h10"/><circle cx="4" cy="20" r="1.5"/>'],
  ['contour', 'Contour: grow or shrink an outline; drag across the board (O)', '<rect x="7" y="7" width="10" height="10" rx="1"/><rect x="3" y="3" width="18" height="18" rx="4" stroke-dasharray="3 2"/>'],
  ['split', 'Split: drag a line across a shape too big for the bed to cut it in two, keyed to lock back together (K)', '<path d="M4 6h7l-2 3 2 3-2 3 2 3H4z"/><path d="M20 6h-6l-2 3 2 3-2 3 2 3h6"/>'],
  ['bend', 'Bend: drag a box over shapes to cut a flex pattern into them (B)', '<path d="M5 4v16M9 4v6M9 14v6M13 4v16M17 4v6M17 14v6"/>'],
  ['joint', 'Joints: tap an edge for a tab or socket, or the panel for a slot (J)', '<path d="M3 15h6v-4h6v4h6"/><path d="M3 19h18"/>'],
  ['measure', 'Measure a distance (M)', '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>']];
const DZ_FONTS = ['Inter', 'Arial', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS', 'Brush Script MT'];
const DZ_HAIR = 0.1;   /* mm: export stroke width */
const dzDoc = (r) => { try { const d = JSON.parse(r?.doc || '{}'); return { objs: Array.isArray(d.objs) ? d.objs : [], ...(d.board ? { board: d.board } : {}), ...(d.asm ? { asm: d.asm } : {}) }; } catch { return { objs: [] }; } };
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
    'design-edit': { parent: 'design', title: () => 'Design', render: () => '<div class="dz" id="dz"></div>', mount: (id, el) => dzOpen(id, el) },
    'design-apps': { nav: true, navOrder: 41, title: () => 'Apps', tip: 'Box maker, cupboard and cabinet maker and other apps that make parts for a design', icon: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><path d="M16.5 13v7M13 16.5h7"/></svg>', render: () => dzAppsPage() },
    'design-app': { parent: 'design-apps', title: (id) => DZ_APPS.find(a => a.id === id)?.name || 'App', render: () => '<div id="dz-appbox"></div>', mount: (id, el) => { $('#dz-appbox', el).innerHTML = dzAppPage(id); dzAppMount(el, id); } }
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
  const drafted = dzDraftTake(rec);
  const S = { rec, doc: dzDoc(rec), sel: [], tool: 'select', colour: '#000000', mach: await dzMachine(rec.machine_id), urls: new Map(), undo: [], redo: [], view: null, el, saved: true };
  for (const o of S.doc.objs) if (o.t === 'image' && o.ref) S.urls.set(o.ref, await Media.url(o.ref));
  dzBuild(S); dzGuard(S); if (drafted) dzSave(S, true);
}
function dzLayers(S) { const L = S.mach ? mchLayers(S.mach) : []; return new Map(L.map(l => [String(l.c).toUpperCase(), l])); }
const dzIsFill = (S, c) => { const l = dzLayers(S).get(String(c).toUpperCase()); return !!l && (l.mode === 'fill' || l.mode === 'offset'); };

/* The editor's layout (dzBuild) lives in modules/design-ui.js. */

/* Colour chips: the machine's colours first (with what they do), then the rest of LightBurn's palette. */
function dzColours(S) {
  const L = dzLayers(S), mine = [...L.keys()], rest = LB_COLORS.map(x => x[1]).filter(c => !L.has(c));
  const job = (l) => ({ cut: 'Cut', engrave: 'Engrave', score: 'Score' })[mchJob(l)];
  $('#dz-cols', S.el).innerHTML = mine.map(c => { const l = L.get(c); return `<button class="dz-col ${c === S.colour.toUpperCase() ? 'on' : ''}" data-c="${c}" data-tip="${esc(mchName(c))}: ${job(l)}${l.out === 0 ? ' (off)' : ''}"><span style="background:${c}"></span><small>${job(l)}</small></button>`; }).join('')
    + `<button class="dz-col more" data-a="morecol" data-tip="More LightBurn colours"><span class="dz-rb"></span><small>More</small></button>`
    + (S.mach ? `<span class="muted tiny dz-mach">${esc(S.mach.name)}</span>` : '<span class="muted tiny dz-mach">Add a machine for cut settings by colour</span>');
  S._rest = rest;
}

/* ---------- View: viewBox in mm, zoom and pan ---------- */
function dzFit(S) { const st = $('#dz-stage', S.el), W = S.rec.sheet_w, H = S.rec.sheet_h, pad = Math.max(W, H) * 0.06;
  const ar = (st.clientWidth || 300) / (st.clientHeight || 300), w = W + pad * 2, h = H + pad * 2;
  S.view = ar > w / h ? { w: h * ar, h, x: -pad - (h * ar - w) / 2, y: -pad } : { w, h: w / ar, x: -pad, y: -pad - (w / ar - h) / 2 }; dzVB(S); }
/* Smooth pan and pinch: while a gesture runs, the drawn svg is slid and scaled as a picture by a CSS transform on a
   layer of its own (cheap on a tablet) and drawn again for real once the move pauses or ends. st holds the state. */
function dzLive(svg, st, v, commit) { const c = st.vc ||= (() => { const r = svg.getBoundingClientRect(); return { x: st.vx, y: st.vy, w: st.vw, h: st.vh, W: svg.clientWidth || r.width, H: svg.clientHeight || r.height, L: r.left, T: r.top, t: performance.now() }; })();
  const k = Math.min(c.W / c.w, c.H / c.h), ox = (c.W - c.w * k) / 2, oy = (c.H - c.h * k) / 2, s = c.w / v.w;
  /* its own layer, so the graphics chip moves it without painting it again */
  if (!svg.classList.contains('dz-live')) { svg.classList.add('dz-live'); svg.style.willChange = 'transform'; }
  svg.style.transformOrigin = '0 0'; svg.style.transform = `translate(${(c.x - v.x) * k * s + ox - s * ox}px,${(c.y - v.y) * k * s + oy - s * oy}px) scale(${s})`;
  clearTimeout(st.t); st.t = setTimeout(commit, 220); }
/* a point on the svg while it is slid: worked out from the view, as the picture is not where the svg says it is */
function dzLivePt(st, v, e) { const c = st.vc, kv = Math.min(c.W / v.w, c.H / v.h), ox = (c.W - v.w * kv) / 2, oy = (c.H - v.h * kv) / 2; return { x: v.x + (e.clientX - c.L - ox) / kv, y: v.y + (e.clientY - c.T - oy) / kv }; }
function dzLiveEnd(svg, st) { clearTimeout(st.t); st.vc = null; svg.style.transform = ''; svg.style.willChange = ''; svg.classList.remove('dz-live'); }
function dzVB(S) { const v = S.view, svg = $('#dz-svg', S.el); if (!svg) return; const L = S._lv ||= {};
  if (S._gest) return dzLive(svg, L, v, () => { dzLiveEnd(svg, L); dzVB(S); });
  dzLiveEnd(svg, L); Object.assign(L, { vx: v.x, vy: v.y, vw: v.w, vh: v.h }); svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); dzHandles(S); dzKerfTagsDraw(S); const pc = $('#dz-pct', S.el); if (pc) pc.textContent = Math.round(100 / dzPx(S) / (96 / 25.4)) + '%'; }
function dzZoom(S, k, cx, cy) { S.moved = true; const v = S.view, nw = Math.min(Math.max(v.w * k, 2), 20000), nk = nw / v.w;
  v.x = cx - (cx - v.x) * nk; v.y = cy - (cy - v.y) * nk; v.w = nw; v.h *= nk; dzVB(S); }
function dzPt(S, e) { if (S._lv?.vc) return dzLivePt(S._lv, S.view, e); const svg = $('#dz-svg', S.el), p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y }; }
const dzPx = (S) => S.view.w / ($('#dz-stage', S.el).clientWidth || 300);   /* mm per screen pixel */

/* Drawing, selection, tools and the panel live in modules/design-board.js. */

/* ---------- Changes, undo and saving ---------- */
function dzPush(S) { S.undo.push(JSON.stringify(S.doc)); if (S.undo.length > 100) S.undo.shift(); S.redo = []; }
function dzChanged(S, redraw = true) { if (redraw) dzDraw(S); dzPanel(S); dzSave(S); }
function dzSave(S, now) {
  if (S.rec.ghost) return; S.saved = false; const v = S.ver = (S.ver || 0) + 1; const st = $('#dz-st', S.el); if (st) st.textContent = 'Saving…';
  clearTimeout(S._t); const run = async () => { await Rec.update('designs', S.rec.id, { doc: JSON.stringify(S.doc), name: S.rec.name, sheet_w: S.rec.sheet_w, sheet_h: S.rec.sheet_h, machine_id: S.rec.machine_id || null });
    if (v !== S.ver) return; S.saved = true; dzDraftClear(S); if ($('#dz-st', S.el)) $('#dz-st', S.el).textContent = 'Saved'; clearTimeout(S._tt); S._tt = setTimeout(() => dzThumb(S), 1500); };
  S._run = run; if (now) return run(); S._t = setTimeout(run, 700);
}
/* Leaving, hiding or closing the app: save what is still waiting at once. A closing page may be gone before the database
   has written it, so a draft is also set down on the spot and picked up the next time the design opens. */
const DZ_DRAFT = 'scs_dz_draft';
const dzDraftKey = (id) => WS.cur?.id + '/' + id;
function dzDraftClear(S) { try { if (JSON.parse(localStorage.getItem(DZ_DRAFT) || 'null')?.k === S.key) localStorage.removeItem(DZ_DRAFT); } catch {} }
function dzDraftTake(rec) {
  let d = null; try { d = JSON.parse(localStorage.getItem(DZ_DRAFT) || 'null'); } catch {} if (!d || d.k !== dzDraftKey(rec.id) || d.uid !== rec.uid) return false;
  localStorage.removeItem(DZ_DRAFT); if (rec.ghost || Date.parse(String(rec.updated_at).replace(' ', 'T') + 'Z') > d.t) return false;   /* saved or changed since */
  Object.assign(rec, d.rec); return true;
}
function dzGuard(S) {
  S.key = dzDraftKey(S.rec.id); const evs = [[document, 'visibilitychange'], [window, 'pagehide'], [window, 'hashchange']];
  const go = (e) => { if (e.type === 'visibilitychange' && !document.hidden) return;
    if (!S.saved && S._run) { if (e.type !== 'hashchange') { const r = S.rec; try { localStorage.setItem(DZ_DRAFT, JSON.stringify({ k: S.key, uid: r.uid, t: Date.now(), rec: { doc: JSON.stringify(S.doc), name: r.name, sheet_w: r.sheet_w, sheet_h: r.sheet_h, machine_id: r.machine_id || null } })); } catch {} }
      clearTimeout(S._t); S._run(); }
    else if (!document.body.contains(S.el) || !$('#dz-svg', S.el)) evs.forEach(([t, n]) => t.removeEventListener(n, go, true)); };
  evs.forEach(([t, n]) => t.addEventListener(n, go, true));
}
async function dzThumb(S) {
  try { const png = await dzRaster(S, 320); if (!png) return; const old = S.rec.thumb_ref, ref = await Media.save(png, 'png');
    if (ref === old) return; await DB.run('UPDATE designs SET thumb_ref = ? WHERE id = ?', [ref, S.rec.id]); S.rec.thumb_ref = ref; if (old) Media.release(old); } catch (e) { console.warn(e); }
}

/* ---------- Export ---------- */
async function dzDataUrls(S) { S._data = new Map();
  for (const o of S.doc.objs) if (o.t === 'image' && o.ref && !S._data.has(o.ref)) { try { const f = await Media.file(o.ref); S._data.set(o.ref, await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); })); } catch {} } }
async function dzSvgOut(S, objs = S.doc.objs) { await dzDataUrls(S); await dzTextFonts(objs); const W = S.rec.sheet_w, H = S.rec.sheet_h;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">\n` +
    objs.map(o => `<g transform="${dzTf(o)}">${dzShape(S, o, true)}</g>`).join('\n') + '\n</svg>'; }
async function dzRaster(S, maxPx, bg = '#ffffff') {
  const W = S.rec.sheet_w, H = S.rec.sheet_h, k = Math.min(maxPx / Math.max(W, H), 300 / 25.4), cw = Math.max(1, Math.round(W * k)), ch = Math.max(1, Math.round(H * k));
  const src = (await dzSvgOut(S)).replace(` width="${W}mm" height="${H}mm"`, ` width="${cw}" height="${ch}"`).replace(new RegExp(`stroke-width="${DZ_HAIR}"`, 'g'), `stroke-width="${Math.max(DZ_HAIR, 1.2 / k)}"`);
  const im = new Image(); im.src = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
  try { await im.decode(); } catch { return null; } finally { setTimeout(() => URL.revokeObjectURL(im.src), 1000); }
  const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, cw, ch); } x.drawImage(im, 0, 0, cw, ch);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function dzExport(S) {
  const K = dzKerfOpt(S), n = S.doc.objs.filter(o => dzKerfable(S, o)).length, baked = S.doc.objs.filter(o => o.kerf).length, sel = dzObjs(S).filter(o => dzKerfable(S, o)).length;
  const off = dzOffCols(S);
  const d = dialog(`<h2>Export</h2><p class="muted tiny">A LightBurn project carries the shapes and the speed, power, passes, interval and air of every colour${S.mach ? ` on ${esc(S.mach.name)}` : ' (add a machine first, or every layer arrives switched off)'}. An SVG carries the shapes and colours only: its cuts use a ${DZ_HAIR} mm hairline. Text goes out as outlines, so the laser computer needs no fonts.</p>
    <div class="dz-kerfbox"><label class="chk"><input type="checkbox" id="ex-kon" ${K.on ? 'checked' : ''}> Apply kerf (LightBurn and SVG)</label>
      <div class="unit-in"><input class="in" inputmode="decimal" id="ex-kmm" value="${K.mm}"><span>mm</span></div>
      <p class="muted tiny">Your design stays as drawn. The exported copy grows ${n} cut outline${n === 1 ? '' : 's'} by half the kerf and shrinks holes by half, so parts come out the size you drew. Engraves, scores, text and pictures are left alone.${baked ? ` ${baked} shape${baked === 1 ? ' has' : 's have'} kerf baked in already and ${baked === 1 ? 'is' : 'are'} skipped.` : ''}</p>
      ${sel ? `<button class="btn small" data-a="bake" data-tip="Put the kerf into the drawing itself, tagged so it is never applied twice">Bake into the ${sel} selected shape${sel === 1 ? '' : 's'} instead</button>` : ''}</div>
    ${off.length ? `<label class="chk"><input type="checkbox" id="ex-off" checked> Leave out ${esc(off.map(mchName).join(', '))}, switched off on the machine (LightBurn and SVG)</label>` : ''}
    <div class="col"><button class="btn primary" data-a="lbrn">LightBurn project with settings (.lbrn2)</button><button class="btn" data-a="svg">SVG, shapes and colours only</button><button class="btn" data-a="png">PNG picture (300 dpi, no kerf)</button><button class="btn" data-a="x">Cancel</button></div>`);
  d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) d.close(a === 'x' ? null : a); });
  const xoff = $('#ex-off', d.el), kon = $('#ex-kon', d.el), kmm = $('#ex-kmm', d.el);
  const k = await d.done; if (!k) return; const fn = (S.rec.name || 'design').replace(/[^\w -]+/g, '').trim() || 'design';
  const mm = Math.max(0, matNum(kmm.value) ?? K.mm), on = kon.checked; localStorage.setItem('scs_dz_kerf', mm);
  if (on !== K.on || mm !== K.mm) { S.doc.board = { ...(S.doc.board || {}), kerf: { on, mm } }; dzSave(S); }
  if (k === 'bake') return mm ? dzKerfBake(S, mm) : toast('Type a kerf first.');
  if (k === 'svg' || k === 'lbrn') { if (on && mm && typeof ClipperLib === 'undefined') return toast('The shape tools didn\'t load. Reload the app.');
    const objs = dzWithoutOff(S, xoff?.checked ? off : [], () => on ? dzKerfObjs(S, mm) : S.doc.objs);
    if (k === 'lbrn') { const r = await dzLbrnOut(S, objs); if (!r.n) return toast('There is nothing to export.'); download(new Blob([r.xml], { type: 'application/xml' }), fn + '.lbrn2');
      if (r.notes.length) { const i = dialog(`<h2>LightBurn project saved</h2>${r.notes.map(t => `<p>${esc(t)}</p>`).join('')}<div class="row end"><button class="btn primary" data-a="x">OK</button></div>`); i.el.addEventListener('click', (e) => { if (e.target.closest('[data-a]')) i.close(); }); return; } }
    else download(new Blob([await dzSvgOut(S, objs)], { type: 'image/svg+xml' }), fn + '.svg');
    if (on && mm && n) toast(`Exported with ${r2(mm)} mm kerf on ${n} outline${n === 1 ? '' : 's'}.`, 2600); }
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
  S.doc.objs.push(o); S.sel = [o.id]; dzChanged(S);
  toast(fit < 1 ? `Imported and shrunk to fit the sheet (${r2(w)} × ${r2(h)} mm).` : `Imported at ${r2(w)} × ${r2(h)} mm.`, 3500);
}
async function dzAddImage(S, file) {
  if (!file || !/^image\//.test(file.type)) return; if (/svg/.test(file.type)) return dzImportSvg(S, file);
  const ref = await savePhoto(file, 2400), url = await Media.url(ref); S.urls.set(ref, url);
  const im = new Image(); im.src = url; try { await im.decode(); } catch {}
  const ar = (im.naturalHeight || 1) / (im.naturalWidth || 1), w = Math.min(S.rec.sheet_w * 0.6, 100), h = w * ar;
  dzPush(S); const o = { id: dzId(), t: 'image', ref, x: r2((S.rec.sheet_w - w) / 2), y: r2((S.rec.sheet_h - h) / 2), w: r2(w), h: r2(h), rot: 0, c: '#000000' };
  S.doc.objs.push(o); S.sel = [o.id]; dzChanged(S);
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
