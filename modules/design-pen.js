'use strict';
/* Pen and pencil, following InkForge's and FormaThing's drawing board (both modelled on Affinity Designer 2).
   Pen:    click for a corner node; drag to pull out curve handles (an even node, both handles mirrored).
           While dragging: Shift turns the handle in 45 degree steps; Alt breaks the pair so only the outgoing handle
           follows (a sharp turn); Space moves the node itself. Shift + click keeps the new node at 45 degree steps
           from the last one. Click the node just laid to drop its outgoing handle, so the next segment starts
           straight. Click the first node to close (drag there to shape the closing curve). Start on an end of the
           selected open path to carry it on. Enter, double-click or Esc finish it open; Backspace takes the last
           node back. The preview line shows where the next segment goes.
   Pencil: draws freehand, fitted into smooth curves (Smoothing: higher is fewer nodes). Steady makes the line
           trail the pointer on a string, so wobbles don't show. A stroke that comes back to its start closes.
           Start on an end of the selected open path to carry it on. Hold still at the end to snap to a shape
           (Alt: no snapping). Shift draws a straight line. */
const dzPenOpt = () => { try { return { steady: 1, smooth: 4, close: true, ...JSON.parse(localStorage.getItem('scs_dz_pcl') || '{}') }; } catch { return { steady: 1, smooth: 4, close: true }; } };
const dzPenOptSet = (k, v) => { const o = dzPenOpt(); o[k] = v; localStorage.setItem('scs_dz_pcl', JSON.stringify(o)); };
const DZ_STEADY = [0, 8, 18, 32];   /* screen px of string, Off / Low / Medium / High */
const dzRevNodes = (p) => p.slice().reverse().map(q => [q[0], q[1], q[4], q[5], q[2], q[3], q[6]]);

/* The end of the selected open path under p (in screen px), to carry it on: { id, si, start }. */
function dzOpenEndAt(S, p) {
  const o = dzOne(S); if (!o || o.t !== 'path' || o.lock) return null; const k = dzPx(S);
  for (let si = 0; si < o.subs.length; si++) { const s = o.subs[si]; if (s.z) continue;
    for (const start of [true, false]) { const n = start ? s.p[0] : s.p.at(-1); if (Math.hypot(n[0] - p.x, n[1] - p.y) < 9 * k) return { id: o.id, si, start }; } }
  return null;
}
/* Lays a finished sub-path down: back into the path it carried on from, or as a new path (mirrored by symmetry). */
function dzLayPath(S, sub, from, pcl) {
  const o = from && S.doc.objs.find(x => x.id === from.id);
  if (o) { dzPush(S); o.subs[from.si] = sub; dzSetSubs(o, o.subs); S.sel = [o.id]; return dzChanged(S); }
  if ((sub.z || pcl) && sub.p.length > 2 && dzDrawBool(S, sub)) return;
  const r = { id: dzId(), t: 'path', c: S.colour }; dzSetSubs(r, [sub]); S._addDrawn(r);
}

/* ---------- Pen ---------- */
function dzPenDown(S, e, p, raw) {
  const k = dzPx(S); let P = S.pen;
  if (!P) { const from = dzOpenEndAt(S, raw); P = S.pen = { p: [], from };
    if (from) { const s = dzOne(S).subs[from.si]; P.p = from.start ? dzRevNodes(s.p) : s.p.map(q => [...q]); toast('Carrying on the path.', 1400); return null; } }
  const f = P.p[0], last = P.p.at(-1);
  if (f && P.p.length > 2 && Math.hypot(raw.x - f[0], raw.y - f[1]) < 9 * k) return { pen: true, close: true, p0: raw };
  if (last && P.p.length && Math.hypot(raw.x - last[0], raw.y - last[1]) < 7 * k) return { pen: true, onLast: true, i: P.p.length - 1, p0: raw };
  let q = p; if (last && dzMod(S, e, 'shift')) { const [dx, dy] = dz45(raw.x - last[0], raw.y - last[1]); q = { x: last[0] + dx, y: last[1] + dy }; }
  P.p.push(N(r2(q.x), r2(q.y))); dzPenDraw(S); if (P.p.length === 1) dzCtx(S); return { pen: true, i: P.p.length - 1, p0: q, last: q };
}
function dzPenMove(S, e, p, d) {
  const P = S.pen; if (!P) return; const n = d.close ? P.p[0] : P.p[d.i];
  if (S._space && !d.close) { const dx = p.x - d.last.x, dy = p.y - d.last.y; for (const j of [0, 2, 4]) { n[j] = r2(n[j] + dx); n[j + 1] = r2(n[j + 1] + dy); } d.last = p; return dzPenDraw(S); }
  d.last = p; let hx = p.x - n[0], hy = p.y - n[1]; if (dzMod(S, e, 'shift')) [hx, hy] = dz45(hx, hy);
  if (dzMod(S, e, 'alt')) d.cusp = true;
  if (d.close) { n[2] = r2(n[0] - hx); n[3] = r2(n[1] - hy); if (!d.cusp) { n[4] = r2(n[0] + hx); n[5] = r2(n[1] + hy); n[6] = 2; } else n[6] = 0; return dzPenDraw(S, null, true); }
  n[4] = r2(n[0] + hx); n[5] = r2(n[1] + hy);
  if (d.onLast || d.cusp) n[6] = 0; else { n[2] = r2(n[0] - hx); n[3] = r2(n[1] - hy); n[6] = 2; }
  dzPenDraw(S);
}
function dzPenUp(S, d) {
  const P = S.pen; if (!P) return;
  if (d.close) return dzPenFinish(S, true);
  if (d.onLast && !d.moved) { const n = P.p[d.i]; n[4] = n[0]; n[5] = n[1]; n[6] = 0; toast('The next segment starts straight.', 1200); }
  dzPenDraw(S);
}
function dzPenFinish(S, close) {
  const P = S.pen; S.pen = null; dzPenDraw(S); if (!P || P.p.length < 2) return;
  const p = P.p.map(q => [...q]); if (close && p.length > 2) { const f = p[0], l = p.at(-1); if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.05) { f[2] = l[2]; f[3] = l[3]; p.pop(); } }
  dzLayPath(S, { z: !!close && p.length > 2, p }, P.from); S._setTool('pen');
}
function dzPenHover(S, e, p) { if (S.pen) { S._penHover = { p, shift: dzMod(S, e, 'shift') }; dzPenDraw(S); } }
function dzPenKey(S, e, k) {
  if (S.qs && (k === 'escape' || k === 'enter')) { dzQsDone(S, k === 'enter'); return true; }
  if (S.tool !== 'pen' || !S.pen) return false;
  if (k === 'enter' || k === 'escape') { dzPenFinish(S, false); return true; }
  if (k === 'backspace' || k === 'delete') { S.pen.p.pop(); if (!S.pen.p.length) S.pen = null; dzPenDraw(S); return true; }
  return false;
}
/* The path so far, its nodes (the first ringed once it can close), the last node's handles and the next segment. */
function dzPenDraw(S, cur, closing) {
  const g = $('#dz-pen', S.el); if (!g) return; const P = S.pen; if (!P || !P.p.length) { g.innerHTML = ''; return; }
  const s = P.p, k = dzPx(S), last = s.at(-1), hs = 7 * k, col = esc(S.colour), hv = S._penHover;
  let out = `<path d="${dzPathD([{ z: !!closing, p: s }])}" fill="none" stroke="${col}" vector-effect="non-scaling-stroke" stroke-width="1.5"/>`;
  if (hv && !closing) { let q = hv.p; if (hv.shift) { const [dx, dy] = dz45(q.x - last[0], q.y - last[1]); q = { x: last[0] + dx, y: last[1] + dy }; }
    const f = s[0], shut = s.length > 2 && Math.hypot(q.x - f[0], q.y - f[1]) < 9 * k, t = shut ? { x: f[0], y: f[1] } : q, ih = shut ? [f[2], f[3]] : [t.x, t.y];
    out += `<path d="M${last[0]} ${last[1]}C${last[4]} ${last[5]} ${ih[0]} ${ih[1]} ${t.x} ${t.y}" fill="none" stroke="${col}" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" stroke-width="1" opacity=".8"/>`;
    if (shut) out += `<circle class="dz-end" cx="${f[0]}" cy="${f[1]}" r="${hs * 1.2}"/>`; }
  for (const n of [last, closing ? s[0] : null]) if (n) for (const [hx, hy] of [[n[2], n[3]], [n[4], n[5]]]) if (hx !== n[0] || hy !== n[1])
    out += `<line class="dz-hl" x1="${n[0]}" y1="${n[1]}" x2="${hx}" y2="${hy}"/><circle class="dz-hd hnd" cx="${hx}" cy="${hy}" r="${hs * 0.5}"/>`;
  out += s.map((n, i) => n[6] ? `<circle class="dz-hd node ${i === 0 && s.length > 2 ? 'first' : ''} ${n === last ? 'on' : ''}" cx="${n[0]}" cy="${n[1]}" r="${hs * 0.58}"/>`
    : `<rect class="dz-hd node ${i === 0 && s.length > 2 ? 'first' : ''} ${n === last ? 'on' : ''}" x="${n[0] - hs / 2}" y="${n[1] - hs / 2}" width="${hs}" height="${hs}"/>`).join('');
  g.innerHTML = out;
}

/* ---------- Pencil ---------- */
function dzPclDown(S, e, p) { if (S.qs) dzQsDone(S, true); return { pencil: true, p0: p, pts: [[p.x, p.y]], lp: p, from: dzOpenEndAt(S, p) }; }
function dzPclMove(S, e, p, d) {
  if (d.base) { d.cur = p; dzQsDrag(S, d, p); return dzPencilDraw(S, d); }
  d.cur = p; d.line = dzMod(S, e, 'shift');
  if (!d.line) { const L = DZ_STEADY[dzPenOpt().steady] * dzPx(S), dx = p.x - d.lp.x, dy = p.y - d.lp.y, dist = Math.hypot(dx, dy);
    if (dist > L) { const t = L ? (dist - L) / dist : 1; d.lp = { x: d.lp.x + dx * t, y: d.lp.y + dy * t }; const l = d.pts.at(-1); if (Math.hypot(d.lp.x - l[0], d.lp.y - l[1]) > 0.8 * dzPx(S)) d.pts.push([d.lp.x, d.lp.y]); } }
  clearTimeout(d.hold); if (!dzMod(S, e, 'alt') && !d.line && !d.from) d.hold = setTimeout(() => { if (d.done) return; dzQsFire(S, d); dzPencilDraw(S, d); }, 550);
  dzPencilDraw(S, d);
}
function dzPclUp(S, d) {
  d.done = true; clearTimeout(d.hold); $('#dz-pen', S.el).innerHTML = '';
  if (d.shape) return dzQsCommit(S, d);
  const k = dzPx(S), O = dzPenOpt();
  if (d.line) { if (!d.cur || Math.hypot(d.cur.x - d.p0.x, d.cur.y - d.p0.y) < 3 * k) return; return dzPclLay(S, d, { z: false, p: [N(r2(d.p0.x), r2(d.p0.y)), N(r2(d.cur.x), r2(d.cur.y))] }); }
  const pts = d.pts; if (d.cur) pts.push([d.cur.x, d.cur.y]); if (pts.length < 3) return;
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), D = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); if (D < 4 * k) return;
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const loop = O.close && !d.from && Math.hypot(pts.at(-1)[0] - pts[0][0], pts.at(-1)[1] - pts[0][1]) < Math.max(12 * k, D * 0.15) && len > D * 1.5;
  const nodes = dzFitPts(pts, loop, (0.3 + O.smooth * 0.45) * k); if (nodes.length < 2) return;
  dzPclLay(S, d, { z: loop && nodes.length > 2, p: nodes });
}
/* A pencil stroke laid down: carrying on the path it started on (its end snapped onto that end), or a new path. */
function dzPclLay(S, d, sub) {
  if (!d.from) return dzLayPath(S, sub, null, true);
  const o = S.doc.objs.find(x => x.id === d.from.id), s = o.subs[d.from.si], base = d.from.start ? dzRevNodes(s.p) : s.p.map(q => [...q]), end = base.at(-1);
  end[4] = sub.p[0][4] - sub.p[0][0] + end[0]; end[5] = sub.p[0][5] - sub.p[0][1] + end[1];
  dzLayPath(S, { z: false, p: [...base, ...sub.p.slice(1)] }, d.from);
}
function dzPencilDraw(S, d) {
  const g = $('#dz-pen', S.el); if (!g) return;
  if (d.shape) { g.innerHTML = `<g transform="${dzTf(d.shape)}">${dzShape(S, d.shape)}</g>`; return; }
  const pts = d.line ? [[d.p0.x, d.p0.y], [d.cur.x, d.cur.y]] : d.pts, col = esc(S.colour);
  g.innerHTML = `<polyline points="${pts.map(p => p.map(r2).join(',')).join(' ')}" fill="none" stroke="${col}" vector-effect="non-scaling-stroke" stroke-width="1.5"/>`
    + (!d.line && d.cur && DZ_STEADY[dzPenOpt().steady] ? `<line x1="${d.lp.x}" y1="${d.lp.y}" x2="${d.cur.x}" y2="${d.cur.y}" stroke="${col}" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" opacity=".6"/><circle cx="${d.cur.x}" cy="${d.cur.y}" r="${2 * dzPx(S)}" fill="${col}" opacity=".6"/>` : '');
}

/* Add and Subtract, as in FORMAthing: what a NEW shape does to the ones already there, shared by the pen (a shape
   once it is closed) and the pencil (every stroke, closed across its ends, since an open arc has no inside).
   Add welds it into whatever it overlaps most and anything else of that colour it touches; touching nothing it is
   just a shape. Subtract cuts it out of every shape of that colour it overlaps and leaves nothing behind itself;
   over nothing it does nothing. Locked shapes are left alone. Returns true when it took the shape. */
function dzDrawBool(S, sub) {
  const mode = dzPenOpt().mode || 'own'; if (mode === 'own') return false;
  if (typeof ClipperLib === 'undefined') { toast('The shape tools didn\'t load, so that was drawn on its own.'); return false; }
  const C = ClipperLib, NZ = C.PolyFillType.pftNonZero, EO = C.PolyFillType.pftEvenOdd, T = C.ClipType;
  const run = (type, a, b, fa = EO, fb = EO) => { const c = new C.Clipper(), r = new C.Paths(); c.AddPaths(a, C.PolyType.ptSubject, true); if (b.length) c.AddPaths(b, C.PolyType.ptClip, true); c.Execute(type, r, fa, fb); return r; };
  const area = (p) => Math.abs(p.reduce((s, x) => s + C.Clipper.Area(x), 0));
  const mine = run(T.ctUnion, dzToC(dzFlatten([{ ...sub, z: true }])), [], NZ, NZ); if (!area(mine)) return false;
  const hits = [];
  for (const o of S.doc.objs) { if (o.lock) continue; let pc; try { pc = dzClosed(o); } catch { continue; } if (!pc.length) continue;
    const qc = dzToC(pc), a = area(run(T.ctIntersection, qc, mine, EO, NZ)); if (a > DZ_CS * DZ_CS * 0.01) hits.push({ o, a, qc }); }
  if (!hits.length) { if (mode === 'cut') { toast('Nothing under that to take away.'); return true; } return false; }
  hits.sort((a, b) => b.a - a.a); const col = hits[0].o.c, use = hits.filter(h => h.o.c === col);
  const keep = (o, paths) => { const subs = dzFromC(C.Clipper.CleanPolygons(paths, 0.01 * DZ_CS)); if (!subs.length) return null;
    const r = { id: o.id, t: 'path', c: o.c }; if (o.g) r.g = o.g; if (o.name) r.name = o.name; dzSetSubs(r, subs); return r; };
  dzPush(S);
  if (mode === 'add') { let acc = mine; for (const h of use) acc = run(T.ctUnion, acc, h.qc, NZ, EO);
    const at = S.doc.objs.indexOf(use[0].o), r = keep(use[0].o, acc); S.doc.objs = S.doc.objs.filter(o => !use.some(h => h.o === o));
    if (r) { S.doc.objs.splice(Math.min(at, S.doc.objs.length), 0, r); S.sel = [r.id]; } else S.sel = [];
  } else { const out = [];
    S.doc.objs = S.doc.objs.flatMap(o => { const h = use.find(x => x.o === o); if (!h) return [o]; const r = keep(o, run(T.ctDifference, h.qc, mine, EO, NZ)); if (r) out.push(r.id); return r ? [r] : []; });
    S.sel = out; }
  dzChanged(S); return true;
}
const dzDrawModeBar = () => { const m = dzPenOpt().mode || 'own';
  return `<span class="dz-seg dz-dmode">${[['own', 'Own', 'Each shape stays its own outline'], ['add', 'Add', 'A closed shape welds into whatever it overlaps, so an outline can be drawn in several goes'], ['cut', 'Subtract', 'A closed shape is cut out of whatever is under it, then disappears']].map(([v, l, t]) => `<button class="dz-tb ${m === v ? 'on' : ''}" data-a="dmode-${v}" data-tip="${t}">${l}</button>`).join('')}</span>`; };
/* The context bar for the pen and pencil. */
function dzPenBar(S) {
  if (S.tool === 'pen') return `<span class="dz-lbl">Pen</span>${dzDrawModeBar()}${S.pen ? `<button class="dz-tb" data-a="pen-done" data-tip="Finish the path open (Enter)">Finish</button><button class="dz-tb" data-a="pen-close" data-tip="Close the path">Close</button><button class="dz-tb" data-a="pen-back" data-tip="Take the last node back (Backspace)">Undo node</button>` : ''}
    <span class="dz-hint">Click: corner. Drag: curve. Shift: 45°. Alt while dragging: sharp turn. Space while dragging: move the node. Click the last node: straight on.</span>`;
  if (S.tool === 'pencil') { const O = dzPenOpt();
    return `<span class="dz-lbl">Pencil</span>${dzDrawModeBar()}<label class="dz-num" data-tip="Steady: the line trails the pointer, so wobbles don't show"><span>Steady</span><select class="dz-in" id="pcl-steady">${['Off', 'Low', 'Medium', 'High'].map((l, i) => `<option value="${i}" ${i === O.steady ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="dz-num" data-tip="Smoothing: higher is fewer nodes and smoother curves"><span>Smooth</span><input type="range" id="pcl-smooth" min="1" max="10" value="${O.smooth}"></label>
      <label class="dz-chk" data-tip="A stroke that comes back to its start closes"><input type="checkbox" id="pcl-close" ${O.close ? 'checked' : ''}><span>Close loops</span></label>
      <span class="dz-hint">Shift: straight line. Hold still: snap to a shape (Alt: don't). Start on a path's end to carry it on.</span>`; }
  return '';
}

/* ---------- Hold to snap (FormaThing's quick shapes) ----------
   Hold still at the end of a stroke and it becomes the shape it was aiming at (a line, circle, box or polygon; if
   none fits, a much smoother curve). The kind is then fixed and, still holding, moving away from or toward its
   middle makes it bigger or smaller. On letting go a bar under the shape has a slider: the middle is the snap as
   it is, left follows what was drawn more closely, right makes it plainer (an ellipse toward a circle, a box
   toward a square, a polygon toward a regular one). Accept keeps it; Reset goes back to the snap. */
const dzQsLabel = (o) => o.kind === 'smooth' ? 'Smoothed' : o.t === 'ellipse' ? (Math.abs(o.w - o.h) < Math.max(o.w, o.h) * 0.01 ? 'Circle' : 'Ellipse')
  : o.t === 'rect' ? (Math.abs(o.w - o.h) < Math.max(o.w, o.h) * 0.01 ? 'Square' : 'Rectangle')
  : !o.subs[0].z ? 'Line' : ({ 3: 'Triangle', 4: 'Four-sided shape', 5: 'Pentagon', 6: 'Hexagon' })[o.subs[0].p.length] || o.subs[0].p.length + '-sided shape';
const dzQsMid = (o) => ({ x: o.x + o.w / 2, y: o.y + o.h / 2 });
/* The stroke smoothed into curves, tol times the pencil's own smoothing (the shape of last resort, and the left of the slider). */
function dzQsSmooth(S, pts, mul) {
  if (pts.length < 3) return null; const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), D = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const loop = dzPenOpt().close && Math.hypot(pts.at(-1)[0] - pts[0][0], pts.at(-1)[1] - pts[0][1]) < D * 0.25 && len > D * 1.6;
  const nodes = dzFitPts(pts, loop, Math.max(0.005, (0.3 + dzPenOpt().smooth * 0.45) * dzPx(S) * mul)); if (nodes.length < 2) return null;
  const o = { id: dzId(), t: 'path', c: S.colour, kind: 'smooth' }; dzSetSubs(o, [{ z: loop && nodes.length > 2, p: nodes }]); return o;
}
/* A shape scaled about its own middle. */
function dzQsScale(o, k) {
  const c = JSON.parse(JSON.stringify(o)); if (Math.abs(k - 1) < 1e-6) return c; const m = dzQsMid(o);
  if (c.t === 'path') dzSetSubs(c, dzMapSubs(c.subs, (x, y) => [r2(m.x + (x - m.x) * k), r2(m.y + (y - m.y) * k)]));
  else { c.w = r2(c.w * k); c.h = r2(c.h * k); c.x = r2(m.x - c.w / 2); c.y = r2(m.y - c.h / 2); }
  c.kind = o.kind; return c;
}
/* Plainer by u (0 to 1): toward equal width and height, or a polygon toward its regular form. */
function dzQsPlainer(o, u) {
  const c = JSON.parse(JSON.stringify(o)); u = Math.min(1, Math.max(0, u));
  if (c.t === 'ellipse' || c.t === 'rect') { const m = dzQsMid(c), a = (c.w + c.h) / 2; c.w = r2(c.w + (a - c.w) * u); c.h = r2(c.h + (a - c.h) * u); c.x = r2(m.x - c.w / 2); c.y = r2(m.y - c.h / 2); return c; }
  const n = c.subs[0].p; if (!c.subs[0].z || n.length < 3) return c;
  let cx = 0, cy = 0; for (const q of n) { cx += q[0]; cy += q[1]; } cx /= n.length; cy /= n.length;
  let R = 0, ar = 0; for (const q of n) R += Math.hypot(q[0] - cx, q[1] - cy); R /= n.length;
  n.forEach((p, i) => { const q = n[(i + 1) % n.length]; ar += p[0] * q[1] - q[0] * p[1]; });
  const st = (ar < 0 ? -1 : 1) * 2 * Math.PI / n.length, a0 = Math.atan2(n[0][1] - cy, n[0][0] - cx);
  dzSetSubs(c, [{ z: true, p: n.map((q, i) => { const a = a0 + st * i, x = r2(q[0] + (cx + Math.cos(a) * R - q[0]) * u), y = r2(q[1] + (cy + Math.sin(a) * R - q[1]) * u); return N(x, y); }) }]);
  return c;
}
/* The hold fires: read the stroke, fix the kind, and size from where the pointer stands. */
function dzQsFire(S, d) {
  const g = dzRecognise(S, d.pts) || dzQsSmooth(S, d.pts, 2.5); if (!g) return;
  const m = dzQsMid(g), here = d.cur || d.p0, d0 = Math.hypot(here.x - m.x, here.y - m.y);
  d.base = { g, d0, lock: !(d0 > Math.hypot(g.w, g.h) * 0.08) }; d.k = 1; d.shape = g;
  toast(dzQsLabel(g) + ': keep holding and drag to resize, then let go.', 2200);
}
function dzQsDrag(S, d, p) {
  const b = d.base; if (b.lock) return; const m = dzQsMid(b.g);
  d.k = Math.max(0.12, Math.min(10, Math.hypot(p.x - m.x, p.y - m.y) / b.d0)); d.shape = dzQsScale(b.g, d.k);
}
/* Let go: the shape goes down and the bar comes up under it (not with symmetry on, which makes copies). */
function dzQsCommit(S, d) {
  const o = d.shape; o.name = dzQsLabel(o); const raw = d.pts.slice(), kind = o.kind; delete o.kind; S._addDrawn(o);
  if (dzGrid(S).sym !== 'none') return;
  S.qs = { id: o.id, raw, base: { ...d.base.g, kind }, snap: JSON.parse(JSON.stringify(o)), k: d.k, t: 0.5 }; dzQsBar(S);
}
/* The shape at slider position t (0 to 1; 0.5 is the snap). */
function dzQsAt(S, t) {
  const Q = S.qs; if (Math.abs(t - 0.5) < 1e-9) return JSON.parse(JSON.stringify(Q.snap));
  const tol = Math.exp((t - 0.5) * 4.4); let g;
  if (t < 0.5 || Q.base.kind === 'smooth') g = dzQsSmooth(S, Q.raw, Q.base.kind === 'smooth' ? 2.5 * tol : tol * 1.4);
  else g = dzQsPlainer(Q.base, (t - 0.5) * 2);
  return g ? dzQsScale(g, Q.k) : null;
}
function dzQsApply(S, t) {
  const Q = S.qs, i = S.doc.objs.findIndex(x => x.id === Q?.id); if (i < 0) return dzQsHide(S); const g = dzQsAt(S, t); if (!g) return;
  const old = S.doc.objs[i]; g.name = dzQsLabel(g); delete g.kind; g.id = old.id; g.c = old.c; if (old.g) g.g = old.g; else delete g.g; g.rot = 0;
  S.doc.objs[i] = g; Q.t = t; dzDraw(S); dzPanel(S); dzSave(S); dzQsBar(S);
}
function dzQsDone(S, keep) {
  const Q = S.qs; if (!Q) return; if (!keep && Math.abs(Q.t - 0.5) > 1e-9) dzQsApply(S, 0.5);
  const o = S.doc.objs.find(x => x.id === Q.id); dzQsHide(S); if (o) toast(keep ? (o.name || 'Shape') + ' kept.' : 'Back to the shape it snapped to.', 1400);
}
function dzQsHide(S) { S.qs = null; const b = $('#dz-qs', S.el); if (b) b.hidden = true; }
function dzQsBar(S) {
  const st = $('#dz-stage', S.el); if (!st || !S.qs) return; let b = $('#dz-qs', st);
  if (!b) { b = document.createElement('div'); b.id = 'dz-qs'; b.className = 'dz-qs';
    b.innerHTML = `<b id="dz-qs-what"></b><span class="dz-qs-l">As drawn</span><input type="range" id="dz-qs-r" min="0" max="100" value="50"><span class="dz-qs-l">Plainer</span>
      <button type="button" class="dz-tb" data-qs="no" data-tip="Back to the shape it snapped to">Reset</button><button type="button" class="dz-tb on" data-qs="ok" data-tip="Keep the shape as it is now">Accept</button>`;
    st.appendChild(b);
    b.addEventListener('input', (e) => { if (e.target.id === 'dz-qs-r' && S.qs) dzQsApply(S, +e.target.value / 100); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { const q = e.target.closest('[data-qs]'); if (q) dzQsDone(S, q.dataset.qs === 'ok'); }); }
  b.hidden = false; const r = $('#dz-qs-r', b); if (document.activeElement !== r) r.value = Math.round(S.qs.t * 100);
  const o = S.doc.objs.find(x => x.id === S.qs.id), n = o?.subs ? o.subs.reduce((k, x) => k + x.p.length, 0) : 0;
  $('#dz-qs-what', b).textContent = (o?.name || '') + (o?.subs ? ' · ' + n + ' node' + (n === 1 ? '' : 's') : ''); dzQsPos(S);
}
/* Under the shape, wherever the view puts it. */
function dzQsPos(S) {
  const b = $('#dz-qs', S.el); if (!b || b.hidden) return; const st = $('#dz-stage', S.el), g = $(`.dz-o[data-id="${S.qs?.id}"]`, S.el);
  if (!S.qs || !g || S.tool !== 'pencil') return dzQsHide(S);
  const r = g.getBoundingClientRect(), sr = st.getBoundingClientRect(), w = b.offsetWidth || 320, h = b.offsetHeight || 34;
  b.style.left = Math.round(Math.max(6, Math.min(sr.width - w - 6, r.left - sr.left + r.width / 2 - w / 2))) + 'px';
  b.style.top = Math.round(Math.max(6, Math.min(sr.height - h - 6, r.bottom - sr.top + 12))) + 'px';
}
