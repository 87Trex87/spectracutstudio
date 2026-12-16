'use strict';
/* Module: design-cabinet (build 25). The cupboard, drawer and cabinet maker app. It runs on FORMAthing's engine in
   design-box.js (DZ_BOX), so the carcass, drawers, doors, hinge pins, handles and catches are FORMAthing's own.
   Three tabs: Drawer (a stack of drawers in a carcass sized from them), Cupboard (a grid of openings, each with a
   hinged door) and Cabinet (columns of sections, each open, a door or a drawer). Drawn without kerf: Export adds it.
   Cupboard and Cabinet have a front view as well as the parts: click a section to change it, drag a line between
   two to trade size between them, drag the right or bottom edge to change the whole, drag a shelf to move it.
   Millimetre steps, ten with Shift. Ported from FORMAthing's designer window, without its snapping. */
const DZ_CAB_KEY = 'scs_cab';
/* Starting points for the step-by-step window, across the three kinds. Sizes are mm, outside. */
const DZ_CAB_PRESETS = (() => { const k = (type, h = null, o = {}) => ({ h, type, hinge: 'L', shelves: type === 'drawer' ? 0 : 1, ...o });
  return [
    { id: 'default', name: 'Default', note: 'A single cupboard with one door', s: {} },
    { id: 'drawer1', name: 'Single drawer', note: 'One drawer in its own carcass', s: { kind: 'drawer', w: 300, h: 100, d: 250, drawers: 1 } },
    { id: 'chest3', name: 'Chest of 3 drawers', note: 'Three drawers one above another', s: { kind: 'drawer', w: 400, h: 120, d: 300, drawers: 3 } },
    { id: 'desk', name: 'Desk organiser', note: 'Four small drawers', s: { kind: 'drawer', w: 120, h: 45, d: 150, drawers: 4 } },
    { id: 'wall', name: 'Wall cupboard', note: 'One door, two shelves', s: { kind: 'cupboard', dWidths: [300], dHeights: [450], d: 200, bayShelves: 2, hinge: 'left' } },
    { id: 'double', name: 'Double door cupboard', note: 'Two doors opening outwards', s: { kind: 'cupboard', dWidths: [250, 250], dHeights: [500], d: 250, bayShelves: 1, hinge: 'out' } },
    { id: 'spice', name: 'Spice cupboard', note: 'Four small doors', s: { kind: 'cupboard', dWidths: [150, 150], dHeights: [150, 150], d: 100, bayShelves: 0, hinge: 'out' } },
    { id: 'cabinet', name: 'Drawers and doors', note: 'Two drawers over a door, beside a tall door', s: { kind: 'cabinet', cab: DZ_BOX.cabDefault() } },
    { id: 'bedside', name: 'Bedside cabinet', note: 'A drawer over a door', s: { kind: 'cabinet', cab: { w: 400, h: 500, d: 300, front: 'inset', cols: [{ w: null, cells: [k('drawer', 120), k('door')] }] } } },
    { id: 'bookcase', name: 'Bookcase', note: 'Open, three shelves', s: { kind: 'cabinet', cab: { w: 600, h: 900, d: 250, front: 'inset', cols: [{ w: null, cells: [k('open', null, { shelves: 3 })] }] } } },
    { id: 'sideboard', name: 'Sideboard', note: 'Doors either side of three drawers', s: { kind: 'cabinet', cab: { w: 1200, h: 750, d: 400, front: 'overlay', cols: [{ w: null, cells: [k('door')] }, { w: null, cells: [k('drawer'), k('drawer'), k('drawer')] }, { w: null, cells: [k('door', null, { hinge: 'R' })] }] } } },
    { id: 'drawer2', name: 'Two wide drawers', note: 'Two shallow drawers, for paper or tools', s: { kind: 'drawer', w: 320, h: 60, d: 240, drawers: 2 } },
    { id: 'tower', name: 'Drawer tower', note: 'Six small drawers', s: { kind: 'drawer', w: 150, h: 60, d: 200, drawers: 6 } },
    { id: 'tall', name: 'Tall cupboard', note: 'One tall door, four shelves', s: { kind: 'cupboard', dWidths: [400], dHeights: [1200], d: 300, bayShelves: 4, hinge: 'left' } },
    { id: 'medicine', name: 'Medicine cabinet', note: 'Shallow, one door, two shelves', s: { kind: 'cupboard', dWidths: [300], dHeights: [400], d: 120, bayShelves: 2, hinge: 'right' } },
    { id: 'grid6', name: 'Six door locker', note: 'Three by two small doors', s: { kind: 'cupboard', dWidths: [200, 200, 200], dHeights: [200, 200], d: 200, bayShelves: 0, hinge: 'left' } },
    { id: 'cube', name: 'Cube shelf', note: 'Open, two by two cubes', s: { kind: 'cabinet', cab: { w: 700, h: 700, d: 300, front: 'inset', cols: [{ w: null, cells: [k('open', null, { shelves: 0 }), k('open', null, { shelves: 0 })] }, { w: null, cells: [k('open', null, { shelves: 0 }), k('open', null, { shelves: 0 })] }] } } },
    { id: 'dresser', name: 'Dresser', note: 'Two columns of three drawers', s: { kind: 'cabinet', cab: { w: 900, h: 750, d: 450, front: 'overlay', cols: [{ w: null, cells: [k('drawer'), k('drawer'), k('drawer')] }, { w: null, cells: [k('drawer'), k('drawer'), k('drawer')] }] } } },
    { id: 'wardrobe', name: 'Wardrobe', note: 'Double doors over two drawers', s: { kind: 'cabinet', cab: { w: 900, h: 1800, d: 550, front: 'overlay', cols: [{ w: null, cells: [k('door', null, { hinge: 'D', shelves: 1 }), k('drawer', 200), k('drawer', 200)] }] } } },
    { id: 'kitchen', name: 'Kitchen base unit', note: 'A drawer over a double door', s: { kind: 'cabinet', cab: { w: 600, h: 720, d: 560, front: 'overlay', cols: [{ w: null, cells: [k('drawer', 140), k('door', null, { hinge: 'D' })] }] } } },
    { id: 'hutch', name: 'Display hutch', note: 'Open shelves over doors', s: { kind: 'cabinet', cab: { w: 800, h: 1200, d: 350, front: 'inset', cols: [{ w: null, cells: [k('open', null, { shelves: 2 }), k('door', 450, { hinge: 'D' })] }] } } },
    { id: 'shoe', name: 'Shoe cabinet', note: 'Open, five low shelves', s: { kind: 'cabinet', cab: { w: 800, h: 600, d: 320, front: 'inset', cols: [{ w: null, cells: [k('open', null, { shelves: 2 })] }, { w: null, cells: [k('open', null, { shelves: 2 })] }] } } },
    { id: 'tv', name: 'TV unit', note: 'Low, open either side of two drawers', s: { kind: 'cabinet', cab: { w: 1200, h: 450, d: 400, front: 'inset', cols: [{ w: null, cells: [k('open')] }, { w: null, cells: [k('drawer'), k('drawer')] }, { w: null, cells: [k('open')] }] } } }]; })();
const dzCabDefault = () => Object.assign(DZ_BOX.defaults(), { kind: 'cupboard', w: 300, h: 120, d: 250, dWidths: [300], dHeights: [400], view: 'front', cab: DZ_BOX.cabDefault() });
/* a template over the defaults: the material stays as it was, unless starting fresh from the Apps page */
function dzCabPreset(el, s, id, keepMat = true) { const P = DZ_CAB_PRESETS.find(x => x.id === id) || DZ_CAB_PRESETS[0], mat = keepMat ? Object.fromEntries(['t', 'finger', 'fit'].filter(k => s[k] != null).map(k => [k, s[k]])) : {}, view = s.view;
  Object.keys(s).forEach(k => delete s[k]); Object.assign(s, dzCabDefault(), JSON.parse(JSON.stringify(P.s)), mat, { preset: P.id }, view ? { view } : {}); if (s.kind === 'drawer' && s.view === 'front') s.view = 'parts'; el._sel = null; }
const dzCabPresetSize = (P) => { const q = P.s; if (q.kind === 'cabinet') return `${q.cab.w} × ${q.cab.h} × ${q.cab.d}`; if (q.kind === 'drawer') return `${q.drawers} × ${q.w} × ${q.h} × ${q.d}`;
  const W = q.dWidths || [300], H = q.dHeights || [400]; return `${W.length} × ${H.length} doors · ${q.d || 250} deep`; };
function dzCabWizSteps(el, s) { const kind = s.kind || 'cupboard';
  const pick = () => { const sel = dzCabSel(el, s); return `<div class="dz-shg dz-aphd">Pick a section</div><div class="dz-wzcab">${s.cab.cols.map((c, ci) => `<div class="dz-wzcol">${c.cells.map((k, ki) => `<button type="button" class="dz-wzcell ${ci === sel.c && ki === sel.k ? 'on' : ''}" style="flex:${k.h || 160}" data-cbpick="${ci},${ki}">${esc({ open: 'Open', door: 'Door', drawer: 'Drawer' }[k.type] || k.type)}</button>`).join('')}</div>`).join('')}</div>`; };
  return [{ k: 'size', t: 'Type and size', secs: [kind === 'drawer' ? 'cab-drw' : kind === 'cupboard' ? 'cab-cup' : 'cab-size'], kind: true }]
    .concat(kind === 'cabinet' ? [{ k: 'layout', t: 'Sections', secs: ['cab-col', 'cab-cell'] }] : [])
    .concat([{ k: 'hw', t: 'Handles', secs: ['cab-hw'] }, { k: 'extra', t: 'Base and top', secs: ['cab-extra'] }, { k: 'mat', t: 'Material', secs: ['cab-mat'] }]); }
function dzCabSpec() { let s = {}; try { s = JSON.parse(localStorage.getItem(DZ_CAB_KEY) || '{}'); } catch {}
  const d = Object.assign(DZ_BOX.defaults(), { kind: 'cupboard', w: 300, h: 120, d: 250, dWidths: [300], dHeights: [400], view: 'front' }, s);
  if (!d.cab || !Array.isArray(d.cab.cols)) d.cab = DZ_BOX.cabDefault(); return d; }
const dzCabSave = (s) => localStorage.setItem(DZ_CAB_KEY, JSON.stringify(s));
const dzCabList = (v) => String(v || '').split(/[,;\s]+/).map(x => matNum(x)).filter(x => x != null && x > 0);
function dzCabEngineSpec(s) { const e = { ...s, kerf: 0, shape: s.kind || 'cupboard' };
  /* drawers: the same size each, in columns side by side and rows one above another */
  if (e.shape === 'drawer') { e.dWidths = dzCabDrwWidths(s); e.dHeights = dzCabDrwHeights(s); }
  return e; }
const dzCabFrontOn = (s) => (s.view || 'front') === 'front';
function dzCabSetShelfRow(s, r, v) { const rows = Array.isArray(s.shelfRows) ? s.shelfRows.slice() : [];
  while (rows.length <= r) rows.push(null); rows[r] = v; s.shelfRows = rows.some(Boolean) ? rows : null; }
/* What the front view draws: the cabinet itself, or the cupboard as columns of door sections. real holds the sizes
   the engine worked out (Auto ones filled in), or null when the sizes do not add up. */
/* each column's drawer width: set one by one in Widths, or Width for any not set */
function dzCabDrwWidths(s) { const n = Math.max(1, Math.min(6, Math.round(+s.dCols || 1))), L = Array.isArray(s.dColW) ? s.dColW : [];
  return Array.from({ length: n }, (_, i) => +L[i] > 0 ? +L[i] : +s.w); }
/* each row's drawer height, top to bottom: set one by one in Heights, or Height for any not set */
function dzCabDrwHeights(s) { const n = Math.max(1, Math.min(8, Math.round(+s.drawers || 1))), L = Array.isArray(s.dRowH) ? s.dRowH : [];
  return Array.from({ length: n }, (_, i) => +L[i] > 0 ? +L[i] : +s.h); }
function dzCabFront(s) { const T = +s.t || 3; let pl = null; try { pl = DZ_BOX.plan(dzCabEngineSpec(s)); } catch {}
  const ok = pl && !pl.error;
  if (s.kind === 'cabinet') return { cab: s.cab, real: ok ? pl : null, T };
  /* drawers: the grid of drawer sizes, each a drawer; the carcass is built round them */
  if (s.kind === 'drawer') { const W = dzCabDrwWidths(s), H = dzCabDrwHeights(s);
    const cab = { cupboard: true, drawers: true, w: W.reduce((a, w) => a + w, 0) + (W.length + 1) * T, h: H.reduce((a, h) => a + h, 0) + (H.length + 1) * T, cols: W.map(w => ({ w, cells: H.map(h => ({ h, type: 'drawer', hinge: 'L', shelves: 0 })) })) };
    return { cab, real: { cols: cab.cols.map(c => ({ w: c.w, cells: c.cells.map(k => ({ h: k.h })) })) }, T }; }
  const { widths, heights } = DZ_BOX.drawerLists(s), C = widths.length;
  const sides = ok && pl.sides ? pl.sides : widths.map((_, c) => s.hinge === 'left' ? 'L' : s.hinge === 'right' ? 'R' : (c > (C - 1) / 2 ? 'R' : 'L'));
  const n = Math.max(0, Math.min(6, Math.round(+(s.bayShelves ?? 1) || 0)));
  const cab = { cupboard: true, w: widths.reduce((a, w) => a + w, 0) + (C + 1) * T, h: heights.reduce((a, h) => a + h, 0) + (heights.length + 1) * T,
    cols: widths.map((w, c) => ({ w, cells: heights.map((h, r) => ({ h, type: 'door', hinge: sides[c], shelves: n, shelfAt: Array.isArray(s.shelfRows) ? s.shelfRows[r] || null : null })) })) };
  return { cab, real: { cols: cab.cols.map(c => ({ w: c.w, cells: c.cells.map(k => ({ h: k.h })) })) }, T }; }
/* A layout that never refuses, for the picture: sizes that do not add up are drawn scaled to fit. */
function dzCabLoose(cab, T) { const X = +cab.w || 600, Y = +cab.h || 720, C = cab.cols.length;
  const share = (list, total) => { const fixed = list.filter(v => v != null).reduce((a, v) => a + v, 0), autos = list.filter(v => v == null).length;
    const sz = list.map(v => v == null ? Math.max(10, (total - fixed) / Math.max(1, autos)) : v), sum = sz.reduce((a, v) => a + v, 0);
    return sum > 0 ? sz.map(v => v * total / sum) : sz; };
  const ws = share(cab.cols.map(c => c.w), Math.max(10, X - (C + 1) * T)); let x = T;
  const cols = cab.cols.map((col, c) => { const n = col.cells.length, hs = share(col.cells.map(k => k.h), Math.max(10, Y - 2 * T - (n - 1) * T));
    let y = T; const cells = col.cells.map((k, i) => { const r = { ...k, x, y, w: ws[c], h: hs[i] }; y += hs[i] + T; return r; });
    const o = { x, w: ws[c], cells }; x += ws[c] + T; return o; });
  return { X, Y, T, cols }; }
function dzCabSvg(F, L, sel, drag) { const { cab, real } = F, X = L.X, Y = L.Y, T = L.T, fs = Math.max(X, Y) / 40, grip = fs * 0.9;
  const rw = (c) => real ? real.cols[c].w : null, rh = (c, i) => real ? real.cols[c].cells[i].h : null;
  let s = `<rect x="0" y="0" width="${X}" height="${Y}" fill="#b98a55" stroke="#5c4128" stroke-width="${fs * 0.08}"/>`; const grips = [];
  L.cols.forEach((col, c) => {
    s += `<text x="${col.x + col.w / 2}" y="${-fs * 0.8}" font-size="${fs * 0.75}" text-anchor="middle" class="dz-cabtop">${cab.cols[c].w == null ? 'auto ' : ''}${rw(c) == null ? '' : Math.round(rw(c))}</text>`;
    col.cells.forEach((k, i) => { const on = !cab.cupboard && sel && c === sel.c && i === sel.k, x = k.x, y = k.y, w = k.w, h = k.h, m = Math.min(w, h) * 0.05;
      s += `<g data-cell="${c},${i}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${k.type === 'door' ? '#e9c99a' : k.type === 'drawer' ? '#dcb483' : '#2a2622'}"/>`;
      if ((k.type === 'open' || k.type === 'door') && k.shelves) { const H = rh(c, i) || h, sc = h / H;
        DZ_BOX.shelfYs(H, k.shelves, k.shelfAt, T).forEach((yv, j) => { const top = y + h - (yv + T) * sc;
          s += k.type === 'open' ? `<rect x="${x}" y="${top}" width="${w}" height="${T * sc}" fill="#b98a55"/>`
            : `<line x1="${x + m * 1.5}" y1="${top + T * sc / 2}" x2="${x + w - m * 1.5}" y2="${top + T * sc / 2}" stroke="#a88760" stroke-width="${fs * 0.12}" stroke-dasharray="${fs * 0.5} ${fs * 0.3}"/>`;
          const hot = drag && drag.kind === 'shelf' && drag.c === c && drag.k === i && drag.j === j;
          grips.push(`<rect class="dz-cabgrip${hot ? ' on' : ''}" data-drag="shelf:${c}:${i}:${j}" x="${x + m}" y="${top + T * sc / 2 - fs * 0.45}" width="${w - 2 * m}" height="${fs * 0.9}" style="cursor:ns-resize"><title>Shelf ${j + 1}: ${Math.round(yv)} mm up. Drag to move it</title></rect>`); }); }
      if (k.type === 'door') { const leaves = k.hinge === 'D' ? [[x + m, x + w / 2 - m * 0.3, 'L'], [x + w / 2 + m * 0.3, x + w - m, 'R']] : [[x + m, x + w - m, k.hinge === 'R' ? 'R' : 'L']];
        for (const [a, b, sd] of leaves) { const hx = sd === 'L' ? a + m * 0.9 : b - m * 0.9, kx = sd === 'L' ? b - m * 1.6 : a + m * 1.6;
          s += `<rect x="${a}" y="${y + m}" width="${b - a}" height="${h - 2 * m}" fill="none" stroke="#8a6238" stroke-width="${fs * 0.12}"/>
            <circle cx="${hx}" cy="${y + h * 0.14}" r="${fs * 0.22}" fill="#5c4128"/><circle cx="${hx}" cy="${y + h * 0.86}" r="${fs * 0.22}" fill="#5c4128"/><circle cx="${kx}" cy="${y + h / 2}" r="${fs * 0.32}" fill="#3a2a1a"/>`; }
        if (k.shelves) s += `<text x="${x + w / 2}" y="${y + h * 0.3}" font-size="${fs * 0.62}" text-anchor="middle" fill="#6b4c2c">${k.shelves} shel${k.shelves === 1 ? 'f' : 'ves'} inside</text>`; }
      if (k.type === 'drawer') s += `<rect x="${x + m}" y="${y + m}" width="${w - 2 * m}" height="${h - 2 * m}" fill="none" stroke="#8a6238" stroke-width="${fs * 0.12}"/>
        <line x1="${x + w * 0.38}" y1="${y + h * 0.32}" x2="${x + w * 0.62}" y2="${y + h * 0.32}" stroke="#3a2a1a" stroke-width="${fs * 0.3}" stroke-linecap="round"/>`;
      const hh = rh(c, i), label = (k.type === 'door' ? (k.hinge === 'D' ? 'Double door' : 'Door') : k.type === 'drawer' ? 'Drawer' : 'Open') + ' · ' + (cab.cols[c].cells[i].h == null ? 'auto ' : '') + (hh == null ? '' : Math.round(hh));
      s += `<text x="${x + w / 2}" y="${y + h - Math.min(h * 0.1, fs * 0.7)}" font-size="${Math.min(fs * 0.7, h * 0.2)}" text-anchor="middle" fill="${k.type === 'open' ? '#d8cbb8' : '#3a2a1a'}">${label}</text>`;
      if (on) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(232,154,69,.12)" stroke="#e89a45" stroke-width="${fs * 0.25}"/>`;
      s += '</g>'; }); });
  const hot = (id) => drag && drag.key === id ? ' on' : '';
  L.cols.forEach((col, c) => {
    if (c < L.cols.length - 1) s += `<rect class="dz-cabgrip${hot('col:' + c)}" data-drag="col:${c}" x="${col.x + col.w + T / 2 - grip / 2}" y="0" width="${grip}" height="${Y}" style="cursor:ew-resize"><title>Drag to share width between these columns</title></rect>`;
    col.cells.forEach((k, i) => { if (i < col.cells.length - 1 && !(cab.cupboard && c)) s += `<rect class="dz-cabgrip${hot('cell:' + c + ':' + i)}" data-drag="cell:${c}:${i}" x="${cab.cupboard ? 0 : col.x}" y="${k.y + k.h + T / 2 - grip / 2}" width="${cab.cupboard ? X : col.w}" height="${grip}" style="cursor:ns-resize"><title>Drag to share height between these sections</title></rect>`; }); });
  s += grips.join('') + `<rect class="dz-cabgrip${hot('W')}" data-drag="W" x="${X - grip / 2}" y="0" width="${grip}" height="${Y}" style="cursor:ew-resize"><title>Drag to change the width</title></rect>
    <rect class="dz-cabgrip${hot('H')}" data-drag="H" x="0" y="${Y - grip / 2}" width="${X}" height="${grip}" style="cursor:ns-resize"><title>Drag to change the height</title></rect>`;
  return s; }
/* The selected column and section, kept inside the cabinet. */
function dzCabSel(el, s) { const cols = s.cab.cols, sel = el._sel ||= { c: 0, k: 0 };
  sel.c = Math.max(0, Math.min(sel.c, cols.length - 1)); sel.k = Math.max(0, Math.min(sel.k, cols[sel.c].cells.length - 1)); return sel; }
const dzCabHas = (s, type) => s.cab.cols.some(c => c.cells.some(k => k.type === type));
function dzCabForm(el, s) {
  const kind = s.kind || 'cupboard', cab = s.cab, sec = dzAf.sec, seg = (k, v, o) => dzAf.seg('cb', k, v, o), hd = dzAf.hd, D0 = Object.assign(DZ_BOX.defaults(), { w: 300, h: 120, d: 250, dCols: 1, plinthH: 60, topOver: 0, glassW: 40, pegD: 5, railH: 60, screwHead: 10 }), C0 = DZ_BOX.cabDefault();
  const num = (k, l, v, t, a, b, st = 1, u = 'mm') => dzAf.stp('cbn', k, l, v, t, a, b, st, u, k.startsWith('cab.') ? C0[k.slice(4)] : D0[k]);
  /* how close doors and drawers sit in their openings, with the sizes; loose shelves with their pegs */
  const jf = Math.max(0.5, (+s.fit || 0) + 0.3), fit = (k, l, what, m) => dzAf.fit('cbn', k, l, s[k], what, jf, m);
  const drwF = () => fit('drawerFit', 'Drawer fit', 'How tight each drawer fits its opening', 0);
  const doorF = (over) => fit('doorFit', 'Door fit', over ? 'How close the doors and drawer fronts sit to each other' : 'How tight each door fits its opening. The hinge side and the pin holes close up with it', over ? 0.2 : 0.1);
  let h = seg('kind', kind, [['drawer', 'Drawer', 'Drawers that slide into a carcass sized from them, one above another'], ['cupboard', 'Cupboard', 'Openings in a grid, each with its own hinged door'], ['cabinet', 'Cabinet', 'Columns of sections, each open, a door or a drawer']]);
  if (kind === 'drawer') h += sec('cab-drw', 'Drawers', num('w', 'Width', s.w, 'Each drawer, outside, left to right', 20, 2400) + num('h', 'Height', s.h, 'Each drawer, outside', 10, 1000) + num('d', 'Depth', s.d, 'Front to back', 20, 1000) + num('drawers', 'Rows', s.drawers || 1, 'Drawers one above another', 1, 8, 1, '') + num('dCols', 'Columns', s.dCols || 1, 'Drawers side by side', 1, 6, 1, '') + drwF()
      + ((s.drawers || 1) > 1 ? `<div class="dz-af dz-aftxt" data-tip="Each row of drawers, top to bottom, in mm, separated by commas. Height sets them all the same again"><span>Heights</span><input class="in" data-cbt="dRowH" value="${esc(dzCabDrwHeights(s).join(', '))}"></div>` : '')
      + ((s.dCols || 1) > 1 ? `<div class="dz-af dz-aftxt" data-tip="Each column of drawers, left to right, in mm, separated by commas. Width sets them all the same again"><span>Widths</span><input class="in" data-cbt="dColW" value="${esc(dzCabDrwWidths(s).join(', '))}"></div>` : ''));
  if (kind === 'cupboard') { const txt = (k, l, v, t) => `<div class="dz-af dz-aftxt" data-tip="${esc(t)}"><span>${l}</span><input class="in" data-cbt="${k}" value="${esc(v)}"></div>`;
    h += sec('cab-cup', 'Openings', txt('dWidths', 'Widths', (s.dWidths || [s.w]).join(', '), 'Each column of openings, left to right, in mm, up to 6, separated by commas. Or drag the lines in the front view')
      + txt('dHeights', 'Heights', (s.dHeights || [s.h]).join(', '), 'Each row of openings, top to bottom, in mm, up to 8. Or drag the lines in the front view')
      + num('d', 'Depth', s.d, 'Outside, front to back', 20, 1000) + num('bayShelves', 'Shelves', s.bayShelves ?? 1, 'Shelves inside each opening', 0, 6, 1, '') + doorF(false)
      + seg('hinge', ['left', 'right', 'out'].includes(s.hinge) ? s.hinge : 'out', [['left', 'Left', 'Every door hinged on its left'], ['right', 'Right', 'Every door hinged on its right'], ['out', 'Outward', 'Left-hand columns hinged left, right-hand columns right; two columns make a double door']])); }
  if (kind === 'cabinet') { const sel = dzCabSel(el, s), col = cab.cols[sel.c], cell = col.cells[sel.k], F = dzCabFront(s), r = F.real;
    const auto = (f, l, v, shown, t) => `<div class="dz-af dz-afauto" data-tip="${esc(t)}"><span>${l}</span><span class="dz-afv"><input class="in" inputmode="decimal" data-cbs="${f}" value="${v == null ? '' : r2(v)}" placeholder="${shown == null ? 'auto' : 'auto · ' + Math.round(shown)}"><em>mm</em></span><button type="button" class="dz-tb ${v == null ? 'on' : ''}" data-cbx="auto${f}" data-tip="Auto: let this one share whatever room is left" aria-label="Auto">${dzAsmI('auto')}</button></div>`;
    const btn = (x, l, t, off) => `<button type="button" class="dz-tb" data-cbx="${x}" data-tip="${esc(l + ': ' + t)}" aria-label="${esc(l)}" ${off ? 'disabled' : ''}>${dzAfIc('x', x) ? dzAfIc('x', x) + `<span class="dz-tbl">${esc(l)}</span>` : l}</button>`;
    h += sec('cab-size', 'Cabinet', num('cab.w', 'Width', cab.w, 'Outside, left to right. Or drag the right edge in the front view', 100, 2400) + num('cab.h', 'Height', cab.h, 'Outside. Or drag the bottom edge in the front view', 100, 2400) + num('cab.d', 'Depth', cab.d, 'Outside, front to back', 60, 1000)
      + (dzCabHas(s, 'drawer') ? drwF() : '') + (dzCabHas(s, 'door') || cab.front === 'overlay' ? doorF(cab.front === 'overlay') : '')
      + seg('cab.front', cab.front === 'overlay' ? 'overlay' : 'inset', [['inset', 'Inset', 'Doors and drawer fronts sit inside the openings, doors on laser-cut pins'], ['overlay', 'Overlay', 'Doors and drawer faces sit in front of the carcass and cover its edges']]));
    h += sec('cab-col', `Column ${sel.c + 1} of ${cab.cols.length}`, auto('colw', 'Width', col.w, r?.cols[sel.c]?.w, 'Inside width of this column. Blank or Auto shares what is left')
      + `<div class="dz-seg dz-segic">${btn('addleft', '+ Left', 'A new column to the left of this one', cab.cols.length >= 8)}${btn('addright', '+ Right', 'A new column to the right of this one', cab.cols.length >= 8)}${btn('delcol', 'Remove', 'Remove this column', cab.cols.length < 2)}</div>`);
    h += sec('cab-cell', `Section ${sel.k + 1} of ${col.cells.length}`, seg('sel.type', cell.type, [['open', 'Open', 'Open shelving'], ['door', 'Door', 'A door, with shelves behind it'], ['drawer', 'Drawer', 'A drawer']])
      + auto('cellh', 'Height', cell.h, r?.cols[sel.c]?.cells[sel.k]?.h, 'Inside height of this section. Blank or Auto shares what is left')
      + (cell.type !== 'drawer' ? dzAf.stp('cbs', 'shelves', 'Shelves', cell.shelves || 0, 'Shelves in this section. Drag one in the front view to move it', 0, 6, 1, '', 1) : '')
      + (cell.type === 'door' ? seg('sel.hinge', cell.hinge, [['L', 'Left', 'Hinged on the left'], ['R', 'Right', 'Hinged on the right'], ['D', 'Double', 'Two doors, hinged on the outer edges']]) : '')
      + `<div class="dz-seg dz-segic">${btn('split', 'Split', 'Divide this section into two', col.cells.length >= 10)}${btn('mergeup', 'Merge up', 'Join this section with the one above', !sel.k)}${btn('mergedown', 'Merge down', 'Join this section with the one below', sel.k >= col.cells.length - 1)}</div>`); }
  /* base, top and doors */
  { const base = s.cabBase === 'plinth' ? 'plinth' : 'none', gl = s.cabGlass === 'window' ? 'window' : 'none';
    h += sec('cab-extra', 'Base, top, hanging and doors', `${hd('Base', 'What it stands on')}${seg('cabBase', base, [['none', 'None', 'It stands on its bottom'], ['plinth', 'Plinth', 'An open frame of four walls under it, set back a little at the front, glued on']])}`
      + (base === 'plinth' ? num('plinthH', 'Plinth', s.plinthH || 60, 'How tall the plinth is', 12, 200) : '')
      + `${hd('Wall hanging', 'A rail across the back for hanging it on a wall')}${seg('cabHang', s.cabHang === 'rail' ? 'rail' : 'none', [['none', 'None', 'Not for hanging'], ['rail', 'Rail', 'A rail glued across the back at the top, outside, with two keyhole slots: hang it over two screws in the wall']])}`
      + (s.cabHang === 'rail' ? num('railH', 'Rail', s.railH || 60, 'How tall the hanging rail is', 20, 200) + num('screwHead', 'Screw', s.screwHead || 10, 'The screw head the keyholes go over: the round end is this wide, the slot about half', 5, 16, 0.5) : '')
      + num('topOver', 'Top', s.topOver || 0, 'A top board glued on, standing this far past the sides and the front. 0 leaves it off', 0, 100)
      + (kind === 'cabinet' ? `${hd('Back', 'A back panel, or open at the back')}${seg('cabNoBack', s.cabNoBack ? '1' : '0', [['0', 'Back', 'A back panel, jointed in: keeps it square'], ['1', 'No back', 'Open at the back, for a room divider or a shelf against a wall. Less rigid: a top board or plinth helps']])}`
        + `${hd('Shelves', 'Fixed shelves, or loose ones on pegs')}${seg('cabPegs', s.cabPegs ? '1' : '0', [['0', 'Fixed', 'Shelves tabbed into the walls'], ['1', 'Pegs', 'Loose shelves on pegs, in rows of holes every 32 mm either side, so they can be moved']])}`
        + (s.cabPegs ? num('pegD', 'Peg', s.pegD || 5, 'The pegs you have: the holes are cut a hair bigger. 5 mm is the usual shelf peg', 2, 10, 0.5) + dzAf.fit('cbn', 'shelfFit', 'Shelf fit', s.shelfFit, 'How tight each loose shelf fits between the walls', Math.max(0.5, (+s.fit || 0) + 0.4), 0.1) : '') : '')
      + (kind !== 'drawer' ? `${hd('Doors', 'Solid, or with a window cut in each')}${seg('cabGlass', gl, [['none', 'Solid', 'Plain solid doors'], ['window', 'Window', 'A window cut in every door, leaving a frame. Glue acrylic behind it for a glass door']])}`
        + (gl === 'window' ? num('glassW', 'Frame', s.glassW || 40, 'How wide the frame round each window is', 15, 150) : '') : ''), false); }
  h += sec('cab-hw', 'Handles and catches', `${hd('Handle', 'The pull on every door and drawer front')}${seg('handle', s.handle || 'cutout', DZ_BOX.handles)}`
    + (kind !== 'drawer' ? `${hd('Door catch', 'What keeps a door shut')}${seg('doorCatch', s.doorCatch || 'none', DZ_BOX.doorCatches)}` : '')
    + (kind !== 'cupboard' ? `${hd('Drawer catch', 'What keeps a drawer shut')}${seg('drawerCatch', s.drawerCatch === 'grip' ? 'grip' : 'none', [['none', 'None', 'The drawers just slide'], ['grip', 'Catch', 'Two tabs off each drawer press into notches a hair narrower than them, so it stays shut']])}` : '')
    + ((kind !== 'drawer' && s.doorCatch === 'grip') || (kind !== 'cupboard' && s.drawerCatch === 'grip') ? dzAf.grip('cbn', s) : ''), false);
  h += sec('cab-mat', 'Material', num('t', 'Thick', s.t, 'The sheet thickness', 1, 12, 0.5) + num('finger', 'Finger', s.finger, 'About how wide each finger is', 3, 40) + num('fit', 'Fit', s.fit, 'Extra gap in every joint. Kerf is added at Export, not here', 0, 1, 0.05), false, `${r2(s.t)} mm`);
  h += hd(kind === 'cabinet' ? 'Click a section in the front view' : 'Drag the lines in the front view', 'Drag a line between two sections to trade size between them, the right or bottom edge to change the whole, or a shelf to move it. Shift moves 10 mm at a time');
  return h; }
/* The front, drawn into the preview. fit re-frames the view; a drag leaves it where it is. */
/* svgEl: another drawing to draw it into (the step-by-step window's), framed to fit there */
function dzCabDrawFront(el, s, fit, svgEl) { const svg = svgEl || $('#dz-appsvg', el), F = dzCabFront(s), L = dzCabLoose(F.cab, F.T), pad = Math.max(L.X, L.Y) * 0.08;
  el._front = { F, L }; svg.innerHTML = dzCabSvg(F, L, s.kind === 'cabinet' ? dzCabSel(el, s) : null, el._drag);
  const fr = [-pad, -pad * 1.4, L.X + 2 * pad, L.Y + 2.4 * pad]; if (svgEl) return svgEl.setAttribute('viewBox', fr.map(r2).join(' ')); el._fit = fr; if (fit) el._zoomFit?.(); }
function dzCabPreview(el, s, fit = true) { const svg = $('#dz-appsvg', el), st = $('#dz-bxstat', el), P = dzBoxLay(dzCabEngineSpec(s)); el._box = P;
  const v3 = s.view === '3d', vs = $('#dz-cabview', el); if (vs) vs.querySelectorAll('[data-v]').forEach(b => { b.classList.toggle('on', b.dataset.v === (v3 ? '3d' : dzCabFrontOn(s) ? 'front' : 'parts')); if (b.dataset.v === 'front') b.hidden = false; });
  dzApp3d(el, v3, () => P.error ? { error: P.error } : { src: [{ e: dzCabEngineSpec(s) }] });
  $('#dz-bxsend', el).disabled = !!P.error;
  if (dzCabFrontOn(s)) dzCabDrawFront(el, s, fit);
  else if (P.error) svg.innerHTML = '';
  else { const big = Math.max(P.W, P.H), pad = big * 0.05, fs = big / 55;
    svg.innerHTML = P.items.map(it => `<path d="${it.rings.map(r => 'M' + r.map(q => r2(q.x + it.dx) + ' ' + r2(q.y + it.dy)).join('L') + 'Z').join('')}" class="dz-bxpart" fill-rule="evenodd" vector-effect="non-scaling-stroke"/>
      <text x="${r2(it.bb.x0 + it.dx + it.bb.w / 2)}" y="${r2(it.bb.y0 + it.dy + it.bb.h / 2)}" font-size="${r2(Math.max(fs * 0.4, Math.min(fs, it.bb.h * 0.16, it.bb.w * 0.1)))}" class="dz-bxlbl">${esc(it.name)}</text>`).join('');
    el._fit = [-pad, -pad, P.W + 2 * pad, P.H + 2 * pad]; if (fit) el._zoomFit?.(); }
  /* with turn buttons the top board stops level with the front (boxCabExtras), so the buttons can swing up */
  const tb = !P.error && +s.topOver > 0 && P.items.find(i => i.name === 'Top board'), flush = tb && Math.abs(tb.bb.h - P.pl.Z) < 0.01;
  st.innerHTML = P.error ? `<p class="dz-bxerr">${esc(P.error)}</p>` : (flush ? '<p class="dz-bxwarn">The top board stops level with the front, so the turn buttons can swing up past it. Pick another door catch to have it stand out at the front.</p>' : '') + `<p class="muted tiny">${P.items.length} parts · laid out ${r2(P.W)} × ${r2(P.H)} mm · ${r2(P.pl.T)} mm stock</p>`; el._strip?.(); }
function dzCabMount(el) { const s = dzCabSpec(), host = $('#dz-bxform', el), svg = $('#dz-appsvg', el); let hist = null, t = null;
  /* opened from the Apps page: a fresh start from the Default template, and the step-by-step window */
  const fresh = dzAppFresh(); if (fresh) { dzCabPreset(el, s, 'default', false); dzCabSave(s); }
  const redo = (form, fit = true) => { dzCabSave(s); if (form) host.innerHTML = dzCabForm(el, s); dzCabPreview(el, s, fit); hist?.note(); el._wiz?.redo(form); };
  $('#dz-appstage', el).insertAdjacentHTML('beforeend', `<div class="dz-viewseg" id="dz-cabview">${dzAf.seg('view', 'view', '', [['front', 'Front', 'From the front: click a section to change it, drag a line to resize'], ['parts', 'Parts', 'The parts laid out flat, as they will be cut'], ['3d', '3D', 'It put together: drag to turn it, open the doors and pull the drawers out']])}</div>`);
  $('#dz-cabview', el).addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; s.view = b.dataset.v; redo(false); });
  /* the rail on the left is the tool strip: the views, and zoom for the flat ones */
  const rail = $('.dz-apprail', el), ib = (a, ic, tip, on) => `<button type="button" class="dz-ib ${on ? 'on' : ''}" ${a} data-tip="${esc(tip)}" aria-label="${esc(tip)}">${ic}</button>`;
  el._strip = () => { const v = s.view === '3d' ? '3d' : dzCabFrontOn(s) ? 'front' : 'parts';
    rail.innerHTML = (ib('data-cbview="front"', dzAfIc('view', 'front'), 'Front: click a section to change it, drag a line to resize', v === 'front')) + ib('data-cbview="parts"', dzAfIc('view', 'parts'), 'Parts: laid out flat, as they will be cut', v === 'parts')
      + ib('data-cbview="3d"', dzAfIc('view', '3d'), '3D: put together. Drag to turn it, open the doors and pull the drawers out', v === '3d')
      + (v === '3d' ? '' : '<span class="dz-asmstripd"></span>' + ib('data-z="0.8"', dzAsmI('plus'), 'Zoom in') + ib('data-z="1.25"', dzAsmI('minus'), 'Zoom out') + ib('data-z="0"', dzAsmI('fit'), 'Fit'))
      + '<span class="dz-asmstripd"></span>' + ib('data-cbsplit', dzAppSplitIc, 'Split: the front or parts view and the 3D side by side. Drag the bar between them to share the room', dzAppSplit().on && v !== '3d') + ib('data-cbwiz', dzAsmI('steps'), 'Step by step: back to the step-by-step window, with everything as it is now'); };
  el.classList.add('dz-appstrip');
  el._splitOk = true;
  rail.addEventListener('click', (e) => { if (e.target.closest('[data-cbwiz]')) return el._cbWiz?.();
    if (e.target.closest('[data-cbsplit]')) { const on = !(dzAppSplit().on && s.view !== '3d'); dzAppSplitSet({ on }); if (on && s.view === '3d') s.view = s.kind === 'drawer' ? 'parts' : 'front'; return redo(false); } const b = e.target.closest('[data-cbview]'); if (!b) return; s.view = b.dataset.cbview; redo(false); });
  { const d = $('#dz-bxreset', el); d.className = 'dz-ib'; d.innerHTML = dzAsmI('reset'); d.setAttribute('aria-label', 'Every setting back to its default'); }
  redo(true); hist = dzAppHist(el, s, () => { clearTimeout(t); el._drag = null; redo(true, false); });
  const onClick = (e) => { const pk = e.target.closest('[data-cbpick]'); if (pk) { const [c, k] = pk.dataset.cbpick.split(',').map(Number); el._sel = { c, k }; return redo(true, false); }
    const b = e.target.closest('[data-cb]'), x = e.target.closest('[data-cbx]');
    if (b) { const k = b.dataset.cb, v = b.dataset.v;
      if (k.startsWith('sel.')) { const sel = dzCabSel(el, s); s.cab.cols[sel.c].cells[sel.k][k.slice(4)] = v; }
      else if (k.startsWith('cab.')) s.cab[k.slice(4)] = v; else s[k] = ['cabNoBack', 'cabPegs'].includes(k) ? v === '1' : v;
      return redo(true, k === 'kind'); }
    if (!x || x.disabled) return; const cols = s.cab.cols, sel = dzCabSel(el, s), col = cols[sel.c], cells = col.cells, T = +s.t || 3, a = x.dataset.cbx;
    const blank = () => ({ w: null, cells: [{ h: null, type: 'door', hinge: 'L', shelves: 1 }] });
    if (a === 'addleft') { cols.splice(sel.c, 0, blank()); sel.k = 0; }
    if (a === 'addright') { cols.splice(sel.c + 1, 0, blank()); sel.c++; sel.k = 0; }
    if (a === 'delcol') cols.splice(sel.c, 1);
    if (a === 'autocolw') col.w = null;
    if (a === 'autocellh') cells[sel.k].h = null;
    if (a === 'split') { const k = cells[sel.k], half = k.h == null ? null : Math.max(5, (k.h - T) / 2); k.h = half; k.shelfAt = null; cells.splice(sel.k + 1, 0, { ...k, h: half, shelfAt: null }); }
    if (a === 'mergeup' || a === 'mergedown') { const o = a === 'mergeup' ? sel.k - 1 : sel.k + 1, k = cells[sel.k], n = cells[o];
      k.h = k.h != null && n.h != null ? k.h + n.h + T : null; k.shelfAt = null; cells.splice(o, 1); if (a === 'mergeup') sel.k--; }
    redo(true, false); };
  host.addEventListener('click', onClick);
  const later = (form) => { clearTimeout(t); t = setTimeout(() => redo(form, false), 200); };
  const onField = (e) => { const d = e.target.dataset, raw = e.target.value;
    if (d.cbn) { const v = matNum(raw); if (v == null) return; if (d.cbn.startsWith('cab.')) s.cab[d.cbn.slice(4)] = v; else s[d.cbn] = v;
      /* Width puts every drawer column back to the same; Columns redraws the Widths list */
      /* redrawn at once from the arrows; while typing, when the box is left (change), so it keeps the cursor */
      const typing = document.activeElement === e.target; if (d.cbn === 'w' && s.kind === 'drawer') { s.dColW = null; return later(!typing); } if (d.cbn === 'h' && s.kind === 'drawer') { s.dRowH = null; return later(!typing); } if (d.cbn === 'dCols' || d.cbn === 'drawers') return later(!typing); return later(false); }
    if (d.cbt) { const L = dzCabList(raw); if (!L.length) return; if (d.cbt === 'dColW') { s.dColW = L.slice(0, 6); s.dCols = s.dColW.length; } else if (d.cbt === 'dRowH') { s.dRowH = L.slice(0, 8); s.drawers = s.dRowH.length; } else s[d.cbt] = L; return later(false); }
    if (d.cbs) { const sel = dzCabSel(el, s), col = s.cab.cols[sel.c], k = col.cells[sel.k], v = raw.trim() === '' ? null : matNum(raw);
      if (d.cbs === 'colw') col.w = v; if (d.cbs === 'cellh') k.h = v;
      if (d.cbs === 'shelves') { const n = Math.max(0, Math.min(6, Math.round(v || 0))); if (n !== k.shelves) k.shelfAt = null; k.shelves = n; }
      return later(false); } };
  const onChange = (e) => { if ((e.target.dataset.cbs || (s.kind === 'drawer' && ['w', 'h', 'dCols', 'drawers'].includes(e.target.dataset.cbn))) && e.target.type !== 'range') redo(true, false); };
  host.addEventListener('input', onField); host.addEventListener('change', onChange);
  el._cbWiz = () => { if (el._wiz) return; dzAppWizard(el, { title: 'New cupboard, drawer or cabinet', app: 'Cabinet maker', steps: () => dzCabWizSteps(el, s), form: () => dzCabForm(el, s), presets: DZ_CAB_PRESETS,
    presetOn: () => s.preset || 'default', presetSize: dzCabPresetSize, preset: (id) => { dzCabPreset(el, s, id); redo(true); }, model: () => ({ src: [{ e: dzCabEngineSpec(s) }] }), onClick, onInput: onField, onChange,
    flat: (svg) => { dzCabDrawFront(el, s, false, svg); return s.kind === 'drawer' ? 'Drag a line between drawers, or the right or bottom edge, to size them' : s.kind === 'cabinet' ? 'Tap a section to pick it. Drag a line between sections, the right or bottom edge, or a shelf' : 'Drag a line between doors, the right or bottom edge, or a shelf'; },
    bindFlat: (svg) => bindFront(svg, true), flatName: 'Front view',
    /* ScS: shortcut buttons under the front view. A cabinet adds and removes beside the picked section; a cupboard
       shares its width or height out evenly again */
    grid: { can: () => { if (s.kind === 'cabinet') { const sel = dzCabSel(el, s), cols = s.cab.cols, n = cols[sel.c].cells.length;
          return { 'col+': cols.length < 8, 'col-': cols.length > 1, 'row+': n < 10, 'row-': n > 1, tips: { 'col+': 'A new column to the right of the picked one', 'col-': 'Remove the picked column', 'row+': 'Split the picked section in two', 'row-': 'Join the picked section to the one below it (or above, at the bottom)' } }; }
        if (s.kind === 'drawer') { const c = dzCabDrwWidths(s).length, r = dzCabDrwHeights(s).length;
          return { 'col+': c < 6, 'col-': c > 1, 'row+': r < 8, 'row-': r > 1, tips: { 'col+': 'One more column of drawers', 'col-': 'One fewer column of drawers', 'row+': 'One more drawer in each column', 'row-': 'One fewer drawer in each column' } }; }
        const c = (s.dWidths || [s.w]).length, r = (s.dHeights || [s.h]).length;
        return { 'col+': c < 6, 'col-': c > 1, 'row+': r < 8, 'row-': r > 1, tips: { 'col+': 'One more column of doors, all the same width', 'col-': 'One fewer column, the rest the same width', 'row+': 'One more row of doors, all the same height', 'row-': 'One fewer row, the rest the same height' } }; },
      go: (op) => { const add = op[3] === '+';
        if (s.kind === 'cabinet') { const sel = dzCabSel(el, s), cols = s.cab.cols, col = cols[sel.c], cells = col.cells, T = +s.t || 3;
          if (op === 'col+') { cols.splice(sel.c + 1, 0, { w: null, cells: [{ h: null, type: 'door', hinge: 'L', shelves: 1 }] }); sel.c++; sel.k = 0; }
          if (op === 'col-') { cols.splice(sel.c, 1); sel.c = Math.min(sel.c, cols.length - 1); sel.k = 0; }
          if (op === 'row+') { const k = cells[sel.k], half = k.h == null ? null : Math.max(5, (k.h - T) / 2); k.h = half; k.shelfAt = null; cells.splice(sel.k + 1, 0, { ...k, h: half, shelfAt: null }); }
          if (op === 'row-') { const o = sel.k < cells.length - 1 ? sel.k + 1 : sel.k - 1, k = cells[sel.k], n = cells[o];
            k.h = k.h != null && n.h != null ? k.h + n.h + T : null; k.shelfAt = null; cells.splice(o, 1); if (o < sel.k) sel.k--; }
          return redo(true, false); }
        if (s.kind === 'drawer') { const col = op[0] === 'c', L = col ? dzCabDrwWidths(s) : dzCabDrwHeights(s), n = Math.max(1, L.length + (add ? 1 : -1)), nl = add ? [...L, L[L.length - 1]] : L.slice(0, n);
          if (col) { s.dCols = n; s.dColW = nl; } else { s.drawers = n; s.dRowH = nl; } return redo(true, false); }
        const key = op[0] === 'c' ? 'dWidths' : 'dHeights', L = s[key] || [op[0] === 'c' ? s.w : s.h], tot = L.reduce((a, b) => a + +b, 0), n = L.length + (add ? 1 : -1);
        s[key] = Array.from({ length: n }, () => Math.round(tot / n * 10) / 10); redo(true, false); } } }); };
  /* the front view: click a section to pick it, drag a line to resize */
  /* the front, here and in the step-by-step window (wiz) */
  const bindFront = (svg, wiz) => {
  let down = null;
  svg.addEventListener('pointerdown', (e) => { if (!(wiz || dzCabFrontOn(s)) || !el._front) return; const g = e.target.closest('[data-drag]'), cell = e.target.closest('[data-cell]');
    if (cell && !g) { down = { x: e.clientX, y: e.clientY, cell: cell.dataset.cell }; return; }
    if (!g) return; e.preventDefault();
    const { F, L } = el._front, cab = F.cab, T = F.T, cup = !!cab.cupboard, real = F.real;
    const colW = (c) => real ? real.cols[c].w : L.cols[c].w, cellH = (c, k) => real ? real.cols[c].cells[k].h : L.cols[c].cells[k].h;
    const [kind, s1, s2, s3] = g.dataset.drag.split(':'), c = +s1, k = +s2, inv = svg.getScreenCTM().inverse();
    const d = el._drag = { kind, key: g.dataset.drag, c, k, T, cup, inv, id: e.pointerId, p0: new DOMPoint(e.clientX, e.clientY).matrixTransform(inv),
      a: kind === 'col' ? colW(c) : kind === 'cell' ? cellH(c, k) : kind === 'W' ? +cab.w : kind === 'H' ? +cab.h : 0,
      b: kind === 'col' ? colW(c + 1) : kind === 'cell' ? cellH(c, k + 1) : 0,
      widths: cab.cols.map((_, i) => colW(i)), heights: cab.cols.map((col, i) => col.cells.map((_, j) => cellH(i, j))) };
    if (kind === 'shelf') { const cl = cab.cols[c].cells[k], rh = cellH(c, k); Object.assign(d, { j: +s3, n: cl.shelves, h: rh, sc: L.cols[c].cells[k].h / rh, ys: DZ_BOX.shelfYs(rh, cl.shelves, cl.shelfAt, T) }); }
    if (!cup && (kind === 'cell' || kind === 'shelf')) el._sel = { c, k };
    try { svg.setPointerCapture(e.pointerId); } catch {} });
  svg.addEventListener('pointermove', (e) => { const d = el._drag; if (!d || e.pointerId !== d.id) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(d.inv), delta = (d.kind === 'col' || d.kind === 'W') ? p.x - d.p0.x : p.y - d.p0.y;
    const step = e.shiftKey ? 10 : 1, snap = (v) => Math.round(v / step) * step, min = 3 * d.T + 10, pair = (raw) => Math.max(min, Math.min(d.a + d.b - min, snap(raw)));
    if (d.kind === 'shelf') { const lo = (d.j ? d.ys[d.j - 1] + d.T : 0) + 10, hi = (d.j < d.n - 1 ? d.ys[d.j + 1] : d.h) - d.T - 10, ys = d.ys.slice();
      ys[d.j] = Math.max(lo, Math.min(hi, snap(d.ys[d.j] - (p.y - d.p0.y) / d.sc)));
      if (d.cup) dzCabSetShelfRow(s, d.k, ys); else s.cab.cols[d.c].cells[d.k].shelfAt = ys; }
    else if (d.cup) { const W = d.widths.slice(), H = d.heights[0].slice();
      if (d.kind === 'col') { const na = pair(d.a + delta); W[d.c] = na; W[d.c + 1] = d.a + d.b - na; }
      else if (d.kind === 'cell') { const na = pair(d.a + delta); H[d.k] = na; H[d.k + 1] = d.a + d.b - na; }
      else if (d.kind === 'W') { const i = W.length - 1; W[i] = Math.max(min, snap(d.widths[i] + delta)); }
      else { const i = H.length - 1; H[i] = Math.max(min, snap(d.heights[0][i] + delta)); }
      if (s.kind === 'drawer') { s.dColW = W; s.dRowH = H; s.dCols = W.length; s.drawers = H.length; } else { s.dWidths = W; s.dHeights = H; } }
    else { const cab = s.cab;
      if (d.kind === 'col') { const na = pair(d.a + delta); cab.cols[d.c].w = na; cab.cols[d.c + 1].w = d.a + d.b - na; }
      else if (d.kind === 'cell') { const na = pair(d.a + delta), cells = cab.cols[d.c].cells; cells[d.k].h = na; cells[d.k + 1].h = d.a + d.b - na; }
      else if (d.kind === 'W') { const nw = Math.max(40, snap(d.a + delta)); cab.w = nw;
        /* with no Auto column to take it up, the last column does */
        if (!cab.cols.some(c => c.w == null)) { const i = cab.cols.length - 1; cab.cols[i].w = Math.max(min, d.widths[i] + nw - d.a); } }
      else { const nh = Math.max(40, snap(d.a + delta)); cab.h = nh;
        cab.cols.forEach((col, i) => { if (!col.cells.some(k => k.h == null)) { const j = col.cells.length - 1; col.cells[j].h = Math.max(min, d.heights[i][j] + nh - d.a); } }); } }
    dzCabDrawFront(el, s, false, wiz ? svg : null); });
  const end = (e) => { if (down && e.type === 'pointerup' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 && s.kind === 'cabinet') { const [c, k] = down.cell.split(',').map(Number); el._sel = { c, k }; down = null; return redo(true, false); }
    down = null; const d = el._drag; if (!d || e.pointerId !== d.id) return; el._drag = null; redo(true, false); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  };
  bindFront(svg, false); el._cbBindFront = bindFront;
  /* opened from the Apps page: the step-by-step window, once the front is wired */
  if (fresh) el._cbWiz();
  $('#dz-bxsend', el).addEventListener('click', () => { clearTimeout(t); dzCabSave(s); dzCabPreview(el, s, false); dzCabSend(el, s); });
  $('#dz-bxreset', el).addEventListener('click', async () => { if (!await ask('Put every cupboard, drawer and cabinet setting back to its default?')) return; localStorage.removeItem(DZ_CAB_KEY); Object.keys(s).forEach(k => delete s[k]); Object.assign(s, dzCabSpec()); el._sel = null; redo(true); }); }
async function dzCabSend(el, s) { const P = el._box; if (!P || P.error) return;
  const m = await dzMachine(), W = Math.max(+m?.bed_w || 400, P.W + 10), H = Math.max(+m?.bed_h || 400, P.H + 10), ox = (W - P.W) / 2, oy = (H - P.H) / 2, g = dzId();
  const objs = P.items.map(it => { const o = { id: dzId(), t: 'path', c: '#000000', name: it.name, g };
    dzSetSubs(o, it.rings.map(r => ({ z: true, p: r.map(q => N(r2(q.x + it.dx + ox), r2(q.y + it.dy + oy))) }))); return o; });
  const kind = s.kind || 'cupboard', name = kind === 'cabinet' ? `Cabinet ${r2(s.cab.w)}×${r2(s.cab.h)}×${r2(s.cab.d)}` : kind === 'drawer' ? `Drawers ${s.drawers || 1} × ${r2(s.w)}×${r2(s.h)}` : `Cupboard ${(s.dWidths || []).length}×${(s.dHeights || []).length}`;
  /* the parts arrive joined up on Assemble's map, as the app's 3D view has them */
  let asm = null; try { asm = await dzAsmFromModel(objs, { src: [{ e: dzCabEngineSpec(s) }] }); } catch (err) { console.warn(err); }
  if (asm) try { dzAsmAutoStacks(objs, asm); } catch (err) { console.warn(err); }
  const id = await Rec.insert('designs', { name, sheet_w: W, sheet_h: H, machine_id: m?.id || null, doc: JSON.stringify(asm ? { objs, asm } : { objs }) });
  toast(`${name}: ${objs.length} parts sent to a new design.${W > (+m?.bed_w || 400) || H > (+m?.bed_h || 400) ? ' The sheet was made bigger than your bed to fit them all.' : ''}`, 3200);
  location.hash = '#design-edit/' + id; }
