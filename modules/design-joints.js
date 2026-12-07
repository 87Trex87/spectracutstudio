'use strict';
/* Design Studio, Phase 4b part 2: tab, socket or slot at a click (joint tool), kerf test sheet, waffle grid,
   split a part along a line with a key, and merging overlapping straight lines. */
const dzJoint = (S) => ({ type: 'tab', w: 10, t: 3, ...(S.doc.board?.joint || {}) });
function dzClipOp(subj, clip, op) {
  const C = ClipperLib, c = new C.Clipper(), out = new C.Paths(), F = C.PolyFillType.pftNonZero;
  c.AddPaths(C.Clipper.SimplifyPolygons(subj, C.PolyFillType.pftEvenOdd), C.PolyType.ptSubject, true); c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute({ union: C.ClipType.ctUnion, diff: C.ClipType.ctDifference, int: C.ClipType.ctIntersection }[op], out, F, F); return C.Clipper.CleanPolygons(out, 0.005 * DZ_CS);
}
const dzCP = (pts) => [pts.map(([x, y]) => ({ X: Math.round(x * DZ_CS), Y: Math.round(y * DZ_CS) }))];
const dzRectPts = (c, u, n, w, a, b) => [[c[0] - u[0] * w / 2 + n[0] * a, c[1] - u[1] * w / 2 + n[1] * a], [c[0] + u[0] * w / 2 + n[0] * a, c[1] + u[1] * w / 2 + n[1] * a],
  [c[0] + u[0] * w / 2 + n[0] * b, c[1] + u[1] * w / 2 + n[1] * b], [c[0] - u[0] * w / 2 + n[0] * b, c[1] - u[1] * w / 2 + n[1] * b]];
const dzEvenOdd = (pt, polys) => polys.reduce((k, p) => k ^ dzPip(pt, p.pts), false);
const dzAddPath = (S, subs, c, name) => { const o = { id: dzId(), t: 'path', c, ...(name ? { name } : {}) }; dzSetSubs(o, subs); S.doc.objs.push(o); return o; };

/* Joint tool: a tab welded onto, or a socket cut into, the nearest edge; or a slot through the panel where you tap. */
function dzJointAt(S, p) {
  if (typeof ClipperLib === 'undefined') return toast('The shape tools didn\'t load. Reload the app.');
  const J = dzJoint(S), w = Math.max(0.5, J.w), t = Math.max(0.1, J.t);
  if (J.type === 'slot' || J.type === 'slotv') { const u = J.type === 'slot' ? [1, 0] : [0, 1], n = [-u[1], u[0]];
    dzPush(S); const o = dzAddPath(S, [{ z: true, p: dzRectPts([p.x, p.y], u, n, w, -t / 2, t / 2).map(([x, y]) => N(r2(x), r2(y))) }], S.colour, 'Slot'); S.sel = [o.id]; return dzChanged(S); }
  let best = null, bd = Math.max(3, 14 * dzPx(S));
  for (const o of S.doc.objs) { if (o.lock) continue; const polys = dzClosed(o);
    for (const pl of polys) for (let i = 0; i < pl.pts.length; i++) { const a = pl.pts[i], b = pl.pts[(i + 1) % pl.pts.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; if (!L2) continue;
      const k = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / L2)), q = [a[0] + dx * k, a[1] + dy * k], d = Math.hypot(p.x - q[0], p.y - q[1]);
      if (d < bd) { bd = d; const L = Math.sqrt(L2); best = { o, polys, q, u: [dx / L, dy / L] }; } } }
  if (!best) return toast('Tap on the edge of a closed shape, where the tab or socket goes.', 3000);
  const { o, polys, q, u } = best; let n = [-u[1], u[0]]; if (dzEvenOdd([q[0] + n[0] * 0.05, q[1] + n[1] * 0.05], polys)) n = [-n[0], -n[1]];   /* n points out of the part */
  const pts = J.type === 'tab' ? dzRectPts(q, u, n, w, -0.3, t) : dzRectPts(q, u, n, w, -t, 0.3);
  const res = dzClipOp(dzToC(polys), dzCP(pts), J.type === 'tab' ? 'union' : 'diff'), subs = dzFromC(res); if (!subs.length) return;
  dzPush(S); const r = { id: o.id, t: 'path', c: o.c, g: o.g }; dzSetSubs(r, subs); S.doc.objs[S.doc.objs.indexOf(o)] = r; S.sel = [r.id]; dzChanged(S);
}

/* Kerf test: a comb with slots from the material thickness down by each kerf figure, numbered, and a test tab to try in each. */
async function dzKerfTest(S) {
  const v = await dzForm('Kerf test sheet', [['t', 'Material thickness', 3, 'mm'], ['from', 'Smallest kerf', 0.05, 'mm'], ['step', 'Step', 0.05, 'mm'], ['n', 'How many', 6, '']],
    'Cut it, push the test tab into each slot, and use the kerf printed under the snuggest one.'); if (!v) return;
  const t = Math.max(0.5, v.t || 3), n = Math.max(2, Math.min(12, Math.round(v.n) || 6)), pitch = Math.max(12, t + 8), W = n * pitch + 6, H = 34, x0 = 10, y0 = 10, d = 12;
  let plate = dzCP([[x0, y0], [x0 + W, y0], [x0 + W, y0 + H], [x0, y0 + H]]);
  for (let i = 0; i < n; i++) { const k = (v.from || 0) + i * (v.step || 0.05), sw = Math.max(0.1, t - k), cx = x0 + 3 + pitch * (i + 0.5);
    plate = dzClipOp(plate, dzCP([[cx - sw / 2, y0 - 1], [cx + sw / 2, y0 - 1], [cx + sw / 2, y0 + d], [cx - sw / 2, y0 + d]]), 'diff'); }
  dzPush(S); const ids = [], g = dzId(), P = dzAddPath(S, dzFromC(plate), S.colour, 'Kerf test'); P.g = g; ids.push(P.id);
  for (let i = 0; i < n; i++) { const k = r2((v.from || 0) + i * (v.step || 0.05)), o = { id: dzId(), t: 'text', text: String(k), font: 'Inter', size: 3.5, x: x0 + 3 + pitch * (i + 0.5), y: y0 + 24, w: 0, h: 0, rot: 0, c: '#0000FF', name: 'Label', g };
    dzTextFit(S, o); S.doc.objs.push(o); ids.push(o.id); }
  const tab = dzAddPath(S, [{ z: true, p: [N(x0, y0 + H + 6), N(x0 + 30, y0 + H + 6), N(x0 + 30, y0 + H + 6 + t), N(x0, y0 + H + 6 + t)] }], S.colour, 'Test tab'); ids.push(tab.id);
  S.sel = ids; dzChanged(S); toast('Kerf test made at the top left. The numbers engrave in blue.', 3000);
}

/* Waffle grid: strips that slot into each other halfway, for a lattice box insert or a stand. */
async function dzWaffle(S) {
  const v = await dzForm('Waffle grid', [['w', 'Width', 200, 'mm'], ['d', 'Depth', 150, 'mm'], ['h', 'Height', 40, 'mm'], ['t', 'Material thickness', 3, 'mm'], ['cols', 'Cells across', 4, ''], ['rows', 'Cells deep', 3, '']],
    'Makes the strips laid out flat: the across strips have slots from the top, the deep strips from the bottom.'); if (!v) return;
  const t = Math.max(0.5, v.t || 3), H = Math.max(5, v.h || 40), cols = Math.max(1, Math.round(v.cols) || 4), rows = Math.max(1, Math.round(v.rows) || 3), W = Math.max(20, v.w || 200), D = Math.max(20, v.d || 150);
  const strip = (len, n, fromTop, x, y) => { let s = dzCP([[x, y], [x + len, y], [x + len, y + H], [x, y + H]]);
    for (let i = 1; i < n; i++) { const cx = x + len * i / n; s = dzClipOp(s, dzCP(fromTop ? [[cx - t / 2, y - 1], [cx + t / 2, y - 1], [cx + t / 2, y + H / 2], [cx - t / 2, y + H / 2]] : [[cx - t / 2, y + H / 2], [cx + t / 2, y + H / 2], [cx + t / 2, y + H + 1], [cx - t / 2, y + H + 1]]), 'diff'); }
    return dzFromC(s); };
  dzPush(S); const ids = [], gap = 4; let y = 10;
  for (let i = 0; i < rows - 1; i++, y += H + gap) ids.push(dzAddPath(S, strip(W, cols, true, 10, y), S.colour, 'Waffle across').id);
  for (let i = 0; i < cols - 1; i++, y += H + gap) ids.push(dzAddPath(S, strip(D, rows, false, 10, y), S.colour, 'Waffle deep').id);
  if (!ids.length) { S.undo.pop(); return toast('Use two or more cells one way.'); }
  S.sel = ids; dzChanged(S); if (y > S.rec.sheet_h || W + 10 > S.rec.sheet_w) toast('Some strips run off the sheet. Try Pack.', 3000);
}

/* Split: the closed shape at the back is cut in two along the line selected with it, with an optional key so the halves lock. */
async function dzSplit(S, L) {
  const line = L.find(o => o.t === 'line' || (o.t === 'path' && o.subs.length === 1 && o.subs[0].p.length === 2 && !o.subs[0].z)), part = L.find(o => o !== line && dzClosed(o).length);
  if (!line || !part) return toast('Select a closed shape and a straight line across it.', 3000);
  const v = await dzForm('Split', [['key', 'Key', [['none', 'Straight cut'], ['dove', 'Dovetail'], ['jig', 'Jigsaw']], 'select'], ['size', 'Key size', 12, 'mm']], 'The key sits in the middle of the line, so the two halves lock together.'); if (!v) return;
  const s = dzToSubs(line)[0].p, A = s[0], B = s[1], len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < 1) return;
  const u = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], n = [-u[1], u[0]], R = 1e4, m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], k = Math.max(2, v.size || 12);
  const at = (a, b) => [m[0] + u[0] * a + n[0] * b, m[1] + u[1] * a + n[1] * b];
  let half = dzCP([at(-R, 0), at(R, 0), at(R, R), at(-R, R)]);
  if (dzForm.last.key === 'dove') half = dzClipOp(half, dzCP([at(-k * 0.35, 0.01), at(k * 0.35, 0.01), at(k * 0.55, -k * 0.6), at(-k * 0.55, -k * 0.6)]), 'union');
  if (dzForm.last.key === 'jig') { const r = k * 0.32, c = at(0, -k * 0.45), circ = []; for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI; circ.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
    half = dzClipOp(dzClipOp(half, dzCP(circ), 'union'), dzCP([at(-r * 0.55, 0.01), at(r * 0.55, 0.01), at(r * 0.55, -k * 0.45), at(-r * 0.55, -k * 0.45)]), 'union'); }
  const base = dzToC(dzClosed(part)), one = dzFromC(dzClipOp(base, half, 'int')), two = dzFromC(dzClipOp(base, half, 'diff'));
  if (!one.length || !two.length) return toast('The line has to cross the shape.');
  dzPush(S); const i = S.doc.objs.indexOf(part); S.doc.objs = S.doc.objs.filter(o => o !== part && o !== line);
  const a = { id: dzId(), t: 'path', c: part.c }, b = { id: dzId(), t: 'path', c: part.c }; dzSetSubs(a, one); dzSetSubs(b, two); S.doc.objs.splice(Math.min(i, S.doc.objs.length), 0, a, b);
  S.sel = [a.id, b.id]; dzChanged(S);
}

/* Overlapping straight lines (one on top of another, partly or fully) become one, so the laser doesn't cut the same place twice. */
function dzMergeLines(S, L) {
  const segs = L.filter(o => o.t === 'line' || (o.t === 'path' && o.subs.length === 1 && o.subs[0].p.length === 2 && !o.subs[0].z && o.subs[0].p.every(n => n[2] === n[0] && n[3] === n[1] && n[4] === n[0] && n[5] === n[1])))
    .map(o => { const p = dzToSubs(o)[0].p; return { o, a: [p[0][0], p[0][1]], b: [p[1][0], p[1][1]] }; });
  const used = new Set(); let merged = 0;
  for (const s of segs) { if (used.has(s)) continue; const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); if (len < 0.01) continue; const u = [(s.b[0] - s.a[0]) / len, (s.b[1] - s.a[1]) / len];
    const off = (q) => (q[0] - s.a[0]) * -u[1] + (q[1] - s.a[1]) * u[0], along = (q) => (q[0] - s.a[0]) * u[0] + (q[1] - s.a[1]) * u[1];
    let lo = 0, hi = len, grew = true; const run = [s];
    while (grew) { grew = false; for (const q of segs) { if (used.has(q) || run.includes(q) || q.o.c !== s.o.c) continue;
      if (Math.abs(off(q.a)) > 0.02 || Math.abs(off(q.b)) > 0.02) continue; const t0 = Math.min(along(q.a), along(q.b)), t1 = Math.max(along(q.a), along(q.b));
      if (t1 < lo - 0.01 || t0 > hi + 0.01) continue; lo = Math.min(lo, t0); hi = Math.max(hi, t1); run.push(q); grew = true; } }
    if (run.length < 2) continue; run.forEach(q => used.add(q)); merged += run.length - 1;
    const r = { id: s.o.id, t: 'path', c: s.o.c, g: s.o.g }; dzSetSubs(r, [{ z: false, p: [N(r2(s.a[0] + u[0] * lo), r2(s.a[1] + u[1] * lo)), N(r2(s.a[0] + u[0] * hi), r2(s.a[1] + u[1] * hi))] }]);
    S.doc.objs[S.doc.objs.indexOf(s.o)] = r; S.doc.objs = S.doc.objs.filter(o => !run.slice(1).some(q => q.o === o)); }
  return merged;
}
