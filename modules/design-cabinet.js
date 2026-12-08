'use strict';
/* Module: design-cabinet (build 23). The cupboard, drawer and cabinet maker app. It runs on FORMAthing's engine in
   design-box.js (DZ_BOX), so the carcass, drawers, doors, hinge pins, handles and catches are FORMAthing's own.
   Three tabs: Drawer (a stack of drawers in a carcass sized from them), Cupboard (a grid of openings, each with a
   hinged door) and Cabinet (columns of sections, each open, a door or a drawer). Drawn without kerf: Export adds it. */
const DZ_CAB_KEY = 'scs_cab';
function dzCabSpec() { let s = {}; try { s = JSON.parse(localStorage.getItem(DZ_CAB_KEY) || '{}'); } catch {}
  const d = Object.assign(DZ_BOX.defaults(), { kind: 'cupboard', w: 300, h: 120, d: 250, dWidths: [300], dHeights: [400] }, s);
  if (!d.cab || !Array.isArray(d.cab.cols)) d.cab = DZ_BOX.cabDefault(); return d; }
const dzCabSave = (s) => localStorage.setItem(DZ_CAB_KEY, JSON.stringify(s));
const dzCabList = (v) => String(v || '').split(/[,;\s]+/).map(x => matNum(x)).filter(x => x != null && x > 0);
function dzCabEngineSpec(s) { const e = { ...s, kerf: 0, shape: s.kind || 'cupboard' };
  if (e.shape === 'drawer') { e.dWidths = null; e.dHeights = null; }
  return e; }
function dzCabForm(s) {
  const kind = s.kind || 'cupboard', cab = s.cab;
  const seg = (k, v, opts) => `<div class="dz-seg">${opts.map(([id, l, t]) => `<button type="button" class="dz-tb ${String(v) === id ? 'on' : ''}" data-cb="${k}" data-v="${id}" data-tip="${esc(t)}">${l}</button>`).join('')}</div>`;
  const num = (k, l, v, t, u = 'mm') => `<label class="dz-bxf" data-tip="${esc(t)}"><span>${l}</span><span class="unit-in"><input class="in" inputmode="decimal" data-cbn="${k}" value="${v ?? ''}"><span>${u}</span></span></label>`;
  const txt = (k, l, v, t) => `<label class="dz-bxf dz-bxwide" data-tip="${esc(t)}"><span>${l}</span><input class="in" data-cbt="${k}" value="${esc(v)}"></label>`;
  let h = seg('kind', kind, [['drawer', 'Drawer', 'Drawers that slide into a carcass sized from them, one above another'], ['cupboard', 'Cupboard', 'Openings in a grid, each with its own hinged door'], ['cabinet', 'Cabinet', 'Columns of sections, each open, a door or a drawer']]);
  if (kind === 'drawer') h += `<div class="dz-shg">Drawers</div><div class="dz-bxgrid">${num('w', 'Width', s.w, 'Each drawer, outside, left to right')}${num('h', 'Height', s.h, 'Each drawer, outside')}${num('d', 'Depth', s.d, 'Front to back')}${num('drawers', 'How many', s.drawers || 1, 'Drawers one above another, 1 to 8', '')}</div>`;
  if (kind === 'cupboard') h += `<div class="dz-shg">Openings</div><div class="dz-bxgrid">${txt('dWidths', 'Widths', (s.dWidths || [s.w]).join(', '), 'Each column of openings, left to right, in mm, up to 6, separated by commas')}${txt('dHeights', 'Heights', (s.dHeights || [s.h]).join(', '), 'Each row of openings, top to bottom, in mm, up to 8')}${num('d', 'Depth', s.d, 'Outside, front to back')}${num('bayShelves', 'Shelves', s.bayShelves ?? 1, 'Shelves inside each opening, 0 to 6', '')}</div>
    <div class="dz-shg">Hinges</div>${seg('hinge', ['left', 'right', 'out'].includes(s.hinge) ? s.hinge : 'out', [['left', 'Left', 'Every door hinged on its left'], ['right', 'Right', 'Every door hinged on its right'], ['out', 'Outward', 'Left-hand columns hinged left, right-hand columns right; two columns make a double door']])}`;
  if (kind === 'cabinet') {
    h += `<div class="dz-shg">Cabinet</div><div class="dz-bxgrid">${num('cab.w', 'Width', cab.w, 'Outside, left to right')}${num('cab.h', 'Height', cab.h, 'Outside')}${num('cab.d', 'Depth', cab.d, 'Outside, front to back')}</div>
      ${seg('cab.front', cab.front === 'overlay' ? 'overlay' : 'inset', [['inset', 'Inset', 'Doors and drawer fronts sit inside the openings, doors on laser-cut pins'], ['overlay', 'Overlay', 'Doors and drawer faces sit in front of the carcass and cover its edges']])}
      <div class="dz-shg">Columns and sections</div><p class="muted tiny">Leave a width or height blank for Auto: the Auto ones share what is left. Sections run top to bottom.</p>`;
    cab.cols.forEach((col, c) => {
      h += `<div class="dz-cabcol"><div class="dz-cabhead"><b>Column ${c + 1}</b><label class="dz-bxf" data-tip="Blank for Auto"><span>Width</span><span class="unit-in"><input class="in" inputmode="decimal" data-cbc="${c}" data-f="w" value="${col.w ?? ''}" placeholder="auto"><span>mm</span></span></label>
        ${cab.cols.length > 1 ? `<button type="button" class="dz-tb" data-cbx="delcol" data-c="${c}" data-tip="Remove this column">Remove</button>` : ''}</div>`;
      col.cells.forEach((k, i) => {
        h += `<div class="dz-cabcell"><span class="dz-cabn">${i + 1}</span><span class="unit-in" data-tip="Height, blank for Auto"><input class="in" inputmode="decimal" data-cbc="${c}" data-ci="${i}" data-f="h" value="${k.h ?? ''}" placeholder="auto"><span>mm</span></span>
          <select class="in" data-cbc="${c}" data-ci="${i}" data-f="type" data-tip="What this section is">${[['open', 'Open'], ['door', 'Door'], ['drawer', 'Drawer']].map(([v, l]) => `<option value="${v}" ${k.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
          ${k.type === 'door' ? `<select class="in" data-cbc="${c}" data-ci="${i}" data-f="hinge" data-tip="Which side the door hinges on">${[['L', 'Hinge left'], ['R', 'Hinge right'], ['D', 'Double door']].map(([v, l]) => `<option value="${v}" ${k.hinge === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
          ${k.type !== 'drawer' ? `<span class="unit-in" data-tip="Shelves in this section, 0 to 6"><input class="in" inputmode="decimal" data-cbc="${c}" data-ci="${i}" data-f="shelves" value="${k.shelves || 0}"><span>shelves</span></span>` : ''}
          ${col.cells.length > 1 ? `<button type="button" class="dz-tb" data-cbx="delcell" data-c="${c}" data-i="${i}" data-tip="Remove this section">×</button>` : ''}</div>`; });
      h += `${col.cells.length < 10 ? `<button type="button" class="dz-tb" data-cbx="addcell" data-c="${c}" data-tip="Add a section at the bottom of this column">Add section</button>` : ''}</div>`; });
    if (cab.cols.length < 8) h += `<button type="button" class="dz-tb" data-cbx="addcol" data-tip="Add a column on the right">Add column</button>`;
  }
  h += `<div class="dz-shg">Material</div><div class="dz-bxgrid">${num('t', 'Thickness', s.t, 'The sheet thickness')}${num('finger', 'Finger', s.finger, 'About how wide each finger is')}${num('fit', 'Fit', s.fit, 'Extra gap in every joint. Kerf is added at Export, not here')}</div>`;
  h += `<div class="dz-shg">Handles</div>${seg('handle', s.handle || 'cutout', DZ_BOX.handles)}`;
  if (kind !== 'drawer') h += `<div class="dz-shg">Door catch</div>${seg('doorCatch', s.doorCatch || 'none', DZ_BOX.doorCatches)}`;
  if (kind !== 'cupboard') h += `<div class="dz-shg">Drawer catch</div>${seg('drawerCatch', s.drawerCatch === 'grip' ? 'grip' : 'none', [['none', 'No catch', 'The drawers just slide'], ['grip', 'Catch', 'Two tabs off each drawer press into notches a hair narrower than them, so it stays shut']])}`;
  return h;
}
function dzCabPreview(el, s) { const svg = $('#dz-appsvg', el), st = $('#dz-bxstat', el), P = dzBoxLay(dzCabEngineSpec(s)); el._box = P;
  if (P.error) { svg.innerHTML = ''; st.innerHTML = `<p class="dz-bxerr">${esc(P.error)}</p>`; $('#dz-bxsend', el).disabled = true; return; }
  const big = Math.max(P.W, P.H), pad = big * 0.05, fs = big / 55;
  svg.innerHTML = P.items.map(it => `<path d="${it.rings.map(r => 'M' + r.map(q => r2(q.x + it.dx) + ' ' + r2(q.y + it.dy)).join('L') + 'Z').join('')}" class="dz-bxpart" fill-rule="evenodd" vector-effect="non-scaling-stroke"/>
    <text x="${r2(it.bb.x0 + it.dx + it.bb.w / 2)}" y="${r2(it.bb.y0 + it.dy + it.bb.h / 2)}" font-size="${r2(Math.max(fs * 0.4, Math.min(fs, it.bb.h * 0.16, it.bb.w * 0.1)))}" class="dz-bxlbl">${esc(it.name)}</text>`).join('');
  el._fit = [-pad, -pad, P.W + 2 * pad, P.H + 2 * pad]; el._zoomFit?.();
  st.innerHTML = `<p class="muted tiny">${P.items.length} parts · laid out ${r2(P.W)} × ${r2(P.H)} mm · ${r2(P.pl.T)} mm stock</p>`; $('#dz-bxsend', el).disabled = false; }
function dzCabMount(el) { const s = dzCabSpec(), host = $('#dz-bxform', el);
  const redo = (form) => { dzCabSave(s); if (form) host.innerHTML = dzCabForm(s); dzCabPreview(el, s); };
  host.innerHTML = dzCabForm(s); dzCabPreview(el, s);
  host.addEventListener('click', (e) => { const b = e.target.closest('[data-cb]'), x = e.target.closest('[data-cbx]');
    if (b) { const k = b.dataset.cb, v = b.dataset.v; if (k.startsWith('cab.')) s.cab[k.slice(4)] = v; else s[k] = v; return redo(true); }
    if (!x) return; const cols = s.cab.cols, c = +x.dataset.c;
    if (x.dataset.cbx === 'addcol') cols.push({ w: null, cells: [{ h: null, type: 'door', hinge: 'R', shelves: 1 }] });
    if (x.dataset.cbx === 'delcol') cols.splice(c, 1);
    if (x.dataset.cbx === 'addcell') cols[c].cells.push({ h: null, type: 'open', hinge: 'L', shelves: 0 });
    if (x.dataset.cbx === 'delcell') cols[c].cells.splice(+x.dataset.i, 1);
    redo(true); });
  let t = null; const later = (form) => { clearTimeout(t); t = setTimeout(() => redo(form), 250); };
  const onField = (e) => { const d = e.target.dataset;
    if (d.cbn) { const v = matNum(e.target.value); if (v == null) return; if (d.cbn.startsWith('cab.')) s.cab[d.cbn.slice(4)] = v; else s[d.cbn] = v; return later(false); }
    if (d.cbt) { const L = dzCabList(e.target.value); if (!L.length) return; s[d.cbt] = L; return later(false); }
    if (d.cbc != null) { const col = s.cab.cols[+d.cbc], f = d.f, raw = e.target.value;
      if (d.ci == null) { col.w = raw.trim() === '' ? null : matNum(raw); return later(false); }
      const k = col.cells[+d.ci];
      if (f === 'type' || f === 'hinge') { k[f] = raw; return redo(true); }
      if (f === 'h') k.h = raw.trim() === '' ? null : matNum(raw);
      if (f === 'shelves') k.shelves = Math.max(0, Math.min(6, Math.round(matNum(raw) || 0)));
      return later(false); } };
  host.addEventListener('input', onField); host.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') onField(e); });
  $('#dz-bxsend', el).addEventListener('click', () => dzCabSend(el, s));
  $('#dz-bxreset', el).addEventListener('click', async () => { if (!await ask('Put every cupboard, drawer and cabinet setting back to its default?')) return; localStorage.removeItem(DZ_CAB_KEY); Object.keys(s).forEach(k => delete s[k]); Object.assign(s, dzCabSpec()); redo(true); }); }
async function dzCabSend(el, s) { const P = el._box; if (!P || P.error) return;
  const m = await dzMachine(), W = Math.max(+m?.bed_w || 400, P.W + 10), H = Math.max(+m?.bed_h || 400, P.H + 10), ox = (W - P.W) / 2, oy = (H - P.H) / 2, g = dzId();
  const objs = P.items.map(it => { const o = { id: dzId(), t: 'path', c: '#000000', name: it.name, g };
    dzSetSubs(o, it.rings.map(r => ({ z: true, p: r.map(q => N(r2(q.x + it.dx + ox), r2(q.y + it.dy + oy))) }))); return o; });
  const kind = s.kind || 'cupboard', name = kind === 'cabinet' ? `Cabinet ${r2(s.cab.w)}×${r2(s.cab.h)}×${r2(s.cab.d)}` : kind === 'drawer' ? `Drawers ${s.drawers || 1} × ${r2(s.w)}×${r2(s.h)}` : `Cupboard ${(s.dWidths || []).length}×${(s.dHeights || []).length}`;
  const id = await Rec.insert('designs', { name, sheet_w: W, sheet_h: H, machine_id: m?.id || null, doc: JSON.stringify({ objs }) });
  toast(`${name}: ${objs.length} parts sent to a new design.${W > (+m?.bed_w || 400) || H > (+m?.bed_h || 400) ? ' The sheet was made bigger than your bed to fit them all.' : ''}`, 3200);
  location.hash = '#design-edit/' + id; }
