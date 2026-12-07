'use strict';
/* Design Studio, Phase 4b part 1: laser part tools. Kerf, repeat, nest, flex cuts, finger joints on a line, part labels,
   clean outline and a check for pieces that drop out or places too thin to survive. Each works on the selection. */

/* A small settings form. fields: [id, label, value, unit?] or [id, label, [[v, l], ...], 'select']. Returns values or null. */
async function dzForm(title, fields, note = '') {
  const row = ([id, l, v, u]) => u === 'select' ? field(l, `<select class="in" id="pf-${id}">${v.map(([k, t]) => `<option value="${k}" ${k === dzForm.last[id] ? 'selected' : ''}>${t}</option>`).join('')}</select>`)
    : field(l, `<div class="unit-in"><input class="in" inputmode="decimal" id="pf-${id}" value="${esc(String(dzForm.last[id] ?? v))}"><span>${u || ''}</span></div>`);
  const d = dialog(`<h2>${esc(title)}</h2>${note ? `<p class="muted tiny">${note}</p>` : ''}<div class="two">${fields.map(row).join('')}</div>
    <div class="row end"><button class="btn" data-x="0">Cancel</button><button class="btn primary" data-x="1">Make</button></div>`);
  d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b) d.close(b.dataset.x === '1'); });
  if (!await d.done) return null; const out = {};
  for (const [id, , , u] of fields) { const v = $(`#pf-${id}`, d.el).value; out[id] = u === 'select' ? v : matNum(v); dzForm.last[id] = v; }
  return out;
}
dzForm.last = {};
const dzUnits = (L) => { const m = new Map(); for (const o of L) { const k = o.g || o.id; if (!m.has(k)) m.set(k, []); m.get(k).push(o); } return [...m.values()]; };
const dzClosed = (o) => { const s = dzToSubs(o); return s ? dzFlatten(s).filter(p => p.z) : []; };
const dzPip = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j];
  if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
const dzCopyUnit = (S, list, dx, dy) => { const g = list.length > 1 || list[0].g ? dzId() : null; return list.map(o => { const c = JSON.parse(JSON.stringify(o)); c.id = dzId(); if (g) c.g = g; else delete c.g; dzMoveObj(c, o, dx, dy); S.doc.objs.push(c); return c; }); };

/* Kerf: the beam burns away about its own width, so outlines grow by half of it and holes shrink by half. */
async function dzKerf(S, L) {
  const v = await dzForm('Kerf', [['kerf', 'Kerf', 0.15, 'mm']], 'Outlines grow by half the kerf and holes shrink by half, so parts come out the size you drew. Use a minus number to undo.'); if (!v || !v.kerf) return;
  const C = ClipperLib; dzPush(S); let n = 0;
  for (const o of L) { const polys = dzClosed(o); if (!polys.length) continue;
    const clean = C.Clipper.SimplifyPolygons(dzToC(polys), C.PolyFillType.pftEvenOdd), co = new C.ClipperOffset(2, 0.005 * DZ_CS), sol = new C.Paths();
    co.AddPaths(clean, C.JoinType.jtMiter, C.EndType.etClosedPolygon); co.Execute(sol, v.kerf / 2 * DZ_CS); const subs = dzFromC(sol); if (!subs.length) continue;
    const r = { id: o.id, t: 'path', c: o.c, g: o.g }; dzSetSubs(r, subs); S.doc.objs[S.doc.objs.indexOf(o)] = r; n++; }
  if (!n) { S.undo.pop(); return toast('Kerf works on closed shapes.'); }
  dzChanged(S); toast(`Kerf of ${r2(v.kerf)} mm added to ${n} shape${n === 1 ? '' : 's'}. They are now paths.`);
}
/* Repeat in a row, a column or a grid, with a gap between copies. */
async function dzRepeat(S, L) {
  const v = await dzForm('Repeat', [['cols', 'Across', 3, ''], ['rows', 'Down', 1, ''], ['gx', 'Gap across', 5, 'mm'], ['gy', 'Gap down', 5, 'mm']]); if (!v) return;
  const cols = Math.max(1, Math.min(100, Math.round(v.cols) || 1)), rows = Math.max(1, Math.min(100, Math.round(v.rows) || 1)); if (cols * rows < 2) return;
  if (cols * rows * L.length > 3000) return toast('That is too many copies.');
  const b = dzBoxOf(L), ids = L.map(o => o.id), units = dzUnits(L); dzPush(S);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { if (!r && !c) continue;
    for (const u of units) ids.push(...dzCopyUnit(S, u, c * (b.w + (v.gx || 0)), r * (b.h + (v.gy || 0))).map(x => x.id)); }
  S.sel = ids; dzChanged(S); const B = dzBoxOf(dzObjs(S)); if (B.x + B.w > S.rec.sheet_w || B.y + B.h > S.rec.sheet_h) toast('Some copies run off the sheet.', 3000);
}
/* Nest: pack the picked parts in rows from the top left, tallest first. Simple and quick, not true shape nesting. */
async function dzNest(S, L) {
  const v = await dzForm('Pack close together', [['gap', 'Gap between parts', 3, 'mm'], ['edge', 'Edge margin', 5, 'mm']], 'Packs by each part\'s box, tallest first, in rows across the sheet.'); if (!v) return;
  const gap = Math.max(0, v.gap || 0), m = Math.max(0, v.edge || 0), W = S.rec.sheet_w;
  const U = dzUnits(L).map(list => ({ list, b: dzBoxOf(list) })).sort((a, b) => b.b.h - a.b.h); dzPush(S);
  let x = m, y = m, rowH = 0, off = 0;
  for (const u of U) { if (x > m && x + u.b.w > W - m) { x = m; y += rowH + gap; rowH = 0; }
    for (const o of u.list) dzMoveObj(o, JSON.parse(JSON.stringify(o)), x - u.b.x, y - u.b.y);
    if (y + u.b.h > S.rec.sheet_h - m) off++; x += u.b.w + gap; rowH = Math.max(rowH, u.b.h); }
  dzChanged(S); if (off) toast(`${off} part${off === 1 ? '' : 's'} didn't fit on the sheet.`, 3000);
}
/* Flex cut (living hinge): staggered rows of cuts over the selected box, so thin wood bends. */
async function dzFlex(S, L) {
  const v = await dzForm('Flex cut', [['dir', 'Bends', [['v', 'Round a vertical edge (cuts up and down)'], ['h', 'Round a horizontal edge (cuts across)']], 'select'],
    ['len', 'Cut length', 20, 'mm'], ['gap', 'Gap between cuts', 3, 'mm'], ['step', 'Space between rows', 1.5, 'mm']], 'The cuts fill the box round what you selected. Draw a rectangle where the bend goes and select it.'); if (!v) return;
  const b = dzBoxOf(L), len = Math.max(1, v.len || 20), gap = Math.max(0.5, v.gap || 3), step = Math.max(0.3, v.step || 1.5), vert = v.dir !== 'h';
  const [a0, a1, c0, c1] = vert ? [b.y, b.y + b.h, b.x, b.x + b.w] : [b.x, b.x + b.w, b.y, b.y + b.h], subs = []; let i = 0;
  for (let c = c0 + step / 2; c < c1 - step / 4; c += step, i++) { const ph = i % 2 ? -(len + gap) / 2 : gap / 2;
    for (let s = a0 + ph; s < a1; s += len + gap) { const p = Math.max(a0, s), q = Math.min(a1, s + len); if (q - p < 1) continue;
      subs.push({ z: false, p: vert ? [N(r2(c), r2(p)), N(r2(c), r2(q))] : [N(r2(p), r2(c)), N(r2(q), r2(c))] }); } }
  if (!subs.length) return toast('The box is too small for those settings.'); if (subs.length > 4000) return toast('That makes too many cuts. Widen the spacing.');
  dzPush(S); const o = { id: dzId(), t: 'path', c: S.colour, name: 'Flex cut' }; dzSetSubs(o, subs); S.doc.objs.push(o); S.sel = [o.id]; dzChanged(S);
  toast(`${subs.length} cuts. The box you drew is still there: delete it if it was only a guide.`, 3500);
}
/* Finger joints along a straight line: an odd number of fingers, the gaps cut in by the material thickness. */
async function dzFingers(S, L) {
  const lines = L.filter(o => (o.t === 'line') || (o.t === 'path' && o.subs.length === 1 && o.subs[0].p.length === 2 && !o.subs[0].z));
  if (!lines.length) return toast('Select a straight line (draw it with the Line or Pen tool) for the joint edge.', 3500);
  const v = await dzForm('Finger joint', [['t', 'Material thickness', 3, 'mm'], ['fw', 'Finger width', 10, 'mm'], ['side', 'Gaps go', [['l', 'To the left of the line'], ['r', 'To the right']], 'select'],
    ['start', 'Ends with', [['tab', 'Fingers at both ends'], ['gap', 'Gaps at both ends (the mating side)']], 'select']], 'Make one side with fingers at both ends and its partner with gaps, at the same length and finger width.'); if (!v) return;
  dzPush(S); const ids = [];
  for (const o of lines) { const s = dzToSubs(o)[0].p, A = s[0], B = s[1], len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < 1) continue;
    let n = Math.max(3, Math.round(len / Math.max(1, v.fw || 10))); if (n % 2 === 0) n++; const fw = len / n, ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len;
    const sg = v.side === 'r' ? 1 : -1, nx = -uy * sg, ny = ux * sg, t = Math.max(0.1, v.t || 3), pts = [];
    for (let i = 0; i < n; i++) { const gapSeg = (i % 2 === 1) !== (v.start === 'gap'), off = gapSeg ? t : 0;
      for (const d of [i * fw, (i + 1) * fw]) { const q = [r2(A[0] + ux * d + nx * off), r2(A[1] + uy * d + ny * off)]; const last = pts.at(-1); if (!last || last[0] !== q[0] || last[1] !== q[1]) pts.push(q); } }
    const r = { id: o.id, t: 'path', c: o.c, g: o.g, name: 'Finger joint' }; dzSetSubs(r, [{ z: false, p: pts.map(([x, y]) => N(x, y)) }]); S.doc.objs[S.doc.objs.indexOf(o)] = r; ids.push(r.id); }
  S.sel = ids; dzChanged(S);
}
/* Labels: numbers in reading order (rows, top to bottom, then left to right), engraved on their own colour. */
async function dzLabels(S, L) {
  const v = await dzForm('Part labels', [['start', 'First number', 1, ''], ['size', 'Text height', 4, 'mm'], ['pre', 'In front of each', '', '']], 'Numbers go in the middle of each part, in reading order, on the colour picked now in the toolbar. Pick an engrave colour first.'); if (!v) return;
  const pre = String(dzForm.last.pre || '').trim(), U = dzUnits(L).filter(u => !u.every(o => o.name === 'Label')).map(list => ({ list, b: dzBoxOf(list) }));
  const rowTol = Math.max(5, (v.size || 4) * 2); U.sort((a, b) => Math.abs(a.b.y - b.b.y) < rowTol ? a.b.x - b.b.x : a.b.y - b.b.y);
  dzPush(S); let n = Math.round(v.start) || 1; const ids = [];
  for (const u of U) { const sz = Math.max(1, v.size || 4), o = { id: dzId(), t: 'text', text: pre + n++, font: 'Inter', size: sz, x: u.b.x + u.b.w / 2, y: u.b.y + u.b.h / 2, w: 0, h: 0, rot: 0, c: S.colour, name: 'Label' };
    dzTextFit(S, o); S.doc.objs.push(o); ids.push(o.id); }
  S.sel = ids; dzChanged(S); toast(`${ids.length} labels. Select them all to change their colour or size.`);
}
/* Clean: drop nodes closer together than a cuttable length on straight runs, tiny leftovers, and exact copies stacked on top. */
async function dzClean(S, L) {
  const v = await dzForm('Clean outlines', [['min', 'Shortest segment to keep', 0.2, 'mm']], 'Also removes shapes stacked exactly on top of an identical one, which would be cut twice.'); if (!v) return;
  const min = Math.max(0.01, v.min || 0.2); dzPush(S); let nodes = 0, bits = 0, dupes = 0; const seen = new Set();
  for (const o of L) { const key = JSON.stringify({ ...o, id: 0, g: 0 }); if (seen.has(key)) { S.doc.objs.splice(S.doc.objs.indexOf(o), 1); dupes++; continue; } seen.add(key);
    if (o.t !== 'path') continue; const subs = [];
    for (const s of o.subs) { const p = [];
      for (const n of s.p) { const q = p.at(-1), straight = q && q[4] === q[0] && q[5] === q[1] && n[2] === n[0] && n[3] === n[1];
        if (q && straight && Math.hypot(n[0] - q[0], n[1] - q[1]) < min) { nodes++; continue; } p.push(n); }
      if (s.z && p.length > 2) { const a = p[0], z = p.at(-1); if (Math.hypot(a[0] - z[0], a[1] - z[1]) < min) { p.pop(); nodes++; } }
      const box = dzSubsBox([{ z: s.z, p }]); if (p.length < 2 || Math.max(box.w, box.h) < min) { bits++; continue; } subs.push({ z: s.z, p }); }
    if (!subs.length) { S.doc.objs.splice(S.doc.objs.indexOf(o), 1); bits++; } else dzSetSubs(o, subs); }
  const lines = dzMergeLines(S, L.filter(o => S.doc.objs.includes(o)));
  if (!nodes && !bits && !dupes && !lines) { S.undo.pop(); return toast('Nothing needed cleaning.'); }
  S.sel = S.sel.filter(id => S.doc.objs.some(o => o.id === id)); dzChanged(S);
  toast([nodes && `${nodes} tiny segment${nodes === 1 ? '' : 's'}`, bits && `${bits} leftover bit${bits === 1 ? '' : 's'}`, dupes && `${dupes} stacked cop${dupes === 1 ? 'y' : 'ies'}`, lines && `${lines} overlapping line${lines === 1 ? '' : 's'}`].filter(Boolean).join(', ') + ' removed.', 3500);
}
/* Check: islands inside holes drop out when cut (like the middle of an O); places narrower than the minimum may snap or burn. */
async function dzCheck(S, L) {
  const v = await dzForm('Check the parts', [['min', 'Thinnest that survives', 1.5, 'mm']], 'Marks pieces that drop out (an island inside a hole) and thin places, in red. The marks go when you change anything.'); if (!v) return;
  const C = ClipperLib, rings = []; for (const o of L) for (const p of dzClosed(o)) rings.push({ o, p: p.pts });
  const drop = new Set(); for (const r of rings) { const depth = rings.filter(q => q !== r && q.p.length > 2 && dzPip(r.p[0], q.p)).length; if (depth >= 2 && depth % 2 === 0) drop.add(r); }
  let thin = []; const h = Math.max(0.05, v.min / 2) * DZ_CS;
  for (const o of L) { const polys = dzClosed(o); if (!polys.length) continue; const base = C.Clipper.SimplifyPolygons(dzToC(polys), C.PolyFillType.pftEvenOdd);
    const a = new C.Paths(), b = new C.Paths(), c1 = new C.ClipperOffset(), c2 = new C.ClipperOffset();
    c1.AddPaths(base, C.JoinType.jtRound, C.EndType.etClosedPolygon); c1.Execute(a, -h); c2.AddPaths(a, C.JoinType.jtRound, C.EndType.etClosedPolygon); c2.Execute(b, h);
    const cl = new C.Clipper(), d = new C.Paths(); cl.AddPaths(base, C.PolyType.ptSubject, true); cl.AddPaths(b, C.PolyType.ptClip, true); cl.Execute(C.ClipType.ctDifference, d, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
    /* Rounding the outline also shaves each sharp outside corner, a sliver of about 0.21 h² (Clipper may join a pair along an edge);
       a real thin place is at least as long as it is wide, so its area is well over that. */
    thin.push(...d.filter(p => Math.abs(C.Clipper.Area(p)) > 1.5 * h * h)); }
  const g = $('#dz-pen', S.el), k = dzPx(S), P = (pts) => 'M' + pts.map(q => `${r2(q.X / DZ_CS)} ${r2(q.Y / DZ_CS)}`).join('L') + 'Z';
  g.innerHTML = thin.map(p => `<path class="dz-warn" d="${P(p)}"/>`).join('') + [...drop].map(r => `<path class="dz-warn drop" d="M${r.p.map(q => q.map(r2).join(' ')).join('L')}Z"/>`).join('');
  S.checkMarks = true;
  const msg = [drop.size && `${drop.size} piece${drop.size === 1 ? '' : 's'} will drop out`, thin.length && `${thin.length} place${thin.length === 1 ? '' : 's'} thinner than ${r2(v.min)} mm`].filter(Boolean);
  toast(msg.length ? msg.join(', ') + '. Marked in red.' : 'All clear: nothing drops out and nothing is too thin.', 4000);
}
function dzPartAct(S, a) {
  const L = dzObjs(S); if (!L.length) return; if (typeof ClipperLib === 'undefined' && ['p-kerf', 'p-check', 'p-split'].includes(a)) return toast('The shape tools didn\'t load. Reload the app.');
  return ({ 'p-kerf': dzKerf, 'p-repeat': dzRepeat, 'p-nest': dzNest, 'p-flex': dzFlex, 'p-fingers': dzFingers, 'p-labels': dzLabels, 'p-clean': dzClean, 'p-check': dzCheck, 'p-split': dzSplit })[a]?.(S, L);
}
