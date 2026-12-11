'use strict';
/* Bend tool (flex cut, living hinge), following FormaThing's. Drag a box over the board: every shape under it gets
   the picked bend pattern cut into it where the box covers it. Columns of cuts alternate: one kind runs right to the
   ends of the box with bridges left in it, the other is held short of both ends and cut through where the first has
   its bridges, so nothing solid runs across and the part bends. Draw the box past a shape's edges and the long
   columns cut out through them; draw it inside and the shape keeps a frame of its own wood round the flexing panel.

   Every pattern keeps the same layout: columns a pitch apart, each cut a Length long with a Bridge of wood between
   cuts, each column's cuts level with its neighbours' bridges. Only the shape of a cut changes, drawn in its own frame
   (a across the column, 0 on its centre line; t along it, 0 to L).

   A Custom cut is any closed shape from the board, turned so its long side runs along the column and stretched to
   Length by Width. The cuts go into the shapes as holes, so Assemble's Bends window finds them (Take from the cuts). */
const DZ_BD_PATS = [
  { id: 'straight', name: 'Straight', tip: 'Plain slits, the classic lattice hinge' },
  { id: 'bone', name: 'Bone', w: 1.8, curvy: true, tip: 'Slits with a round hole at each end (dog bone). The round ends spread the strain, so the tips do not crack' },
  { id: 'diamond', name: 'Diamond', w: 3, tip: 'Long diamonds that nest beside the next column\'s bridges, leaving thin, even ribs. Very flexible' },
  { id: 'hex', name: 'Hex', w: 2.2, tip: 'Stretched hexagons, a honeycomb that nests the same way. Stiffer than diamonds' },
  { id: 'oval', name: 'Oval', w: 2, curvy: true, tip: 'Long ovals: no corners for a crack to start from' },
  { id: 'wave', name: 'Wave', w: 1.6, curvy: true, tip: 'An S-shaped slit. A longer cut in the same space, so the part bends further' },
  { id: 'custom', name: 'Custom', w: 2, curvy: true, tip: 'Any closed shape from the board, repeated down every column. Select a shape and press Use selected. A skinny shape that mirrors both ways bends best' }];
const dzBdPat = (id) => DZ_BD_PATS.find(p => p.id === id) || DZ_BD_PATS[0];
const dzBdOpt = (S) => { S.doc.board ||= {}; const O = S.doc.board.bend = { dir: 'v', slit: 0.8, pitch: 2.5, len: 12, bridge: 3, pattern: 'straight', pw: {}, custom: null, ...(S.doc.board.bend || {}) };
  if (!O.custom) try { O.custom = JSON.parse(localStorage.getItem('dzBendShape') || 'null'); } catch { } return O; };
const dzBdW = (O, id) => { const v = O.pw && +O.pw[id]; return v > 0 ? v : (dzBdPat(id).w || 1); };
const dzBdShapes = (S) => (S.doc.objs || []).filter(o => !o.lock && !['text', 'image', 'svg'].includes(o.t) && dzToSubs(o)?.some(s => s.z));

/* One cut as a closed ring of [a,t] points. */
function dzBdTile(id, L, w, sw, custom) { const hs = sw / 2, out = [];
  if (id === 'bone') { let r = Math.max(w / 2, hs + 0.05); r = Math.min(r, L / 4); if (r <= hs + 0.01) return [[-hs, 0], [hs, 0], [hs, L], [-hs, L]];
    const dy = Math.sqrt(r * r - hs * hs), al = Math.atan2(dy, hs), n = 18, arc = (cy, a0, a1) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([r * Math.cos(a), cy + r * Math.sin(a)]); } };
    arc(L - r, -al, Math.PI + al); arc(r, Math.PI - al, 2 * Math.PI + al); return out; }
  if (id === 'diamond') { const h = Math.max(w / 2, hs); return [[-hs, 0], [hs, 0], [h, L / 2], [hs, L], [-hs, L], [-h, L / 2]]; }
  if (id === 'hex') { const h = Math.max(w / 2, hs), k = L * 0.3; return [[-hs, 0], [hs, 0], [h, k], [h, L - k], [hs, L], [-hs, L], [-h, L - k], [-h, k]]; }
  if (id === 'oval') { const h = Math.max(w / 2, hs); for (let i = 0; i < 36; i++) { const a = 2 * Math.PI * i / 36; out.push([h * Math.cos(a), L / 2 + L / 2 * Math.sin(a)]); } return out; }
  if (id === 'wave') { const A = Math.max(0, (w - sw) / 2), n = 40, k = 2 * Math.PI / L, side = [];
    for (let i = 0; i <= n; i++) { const t = L * i / n, c = A * Math.sin(k * t), d = A * k * Math.cos(k * t); side.push([c, t, hs * Math.sqrt(1 + d * d)]); }
    for (const [c, t, e] of side) out.push([c + e, t]); for (let i = side.length - 1; i >= 0; i--) { const [c, t, e] = side[i]; out.push([c - e, t]); } return out; }
  if (id === 'custom' && custom?.pts?.length > 2) return custom.pts.map(([u, v]) => [u * Math.max(w, 0.1), v * L]);
  return [[-hs, 0], [hs, 0], [hs, L], [-hs, L]]; }
/* the part of a ring between two values of t */
function dzBdClipT(ring, t0, t1) { const cut = (pts, keep, at) => { const o = [];
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], ip = keep(p), iq = keep(q); if (ip) o.push(p); if (ip !== iq) { const s = (at - p[1]) / (q[1] - p[1]); o.push([p[0] + (q[0] - p[0]) * s, at]); } } return o; };
  let r = cut(ring, p => p[1] >= t0, t0); if (r.length < 3) return []; r = cut(r, p => p[1] <= t1, t1); return r.length < 3 ? [] : r; }
const dzBdPtSeg = (p, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy; let s = L < 1e-12 ? 0 : ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L; s = Math.max(0, Math.min(1, s)); return Math.hypot(p[0] - a[0] - vx * s, p[1] - a[1] - vy * s); };
/* the least distance between two rings, 0 if they cross or one holds the other */
function dzBdGap(A, B) { const inside = (p, R) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  if (inside(A[0], B) || inside(B[0], A)) return 0;
  const cross = (p, q, r, s) => { const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]); if (Math.abs(d) < 1e-12) return false; const u = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d, v = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d; return u >= 0 && u <= 1 && v >= 0 && v <= 1; };
  let m = Infinity; for (let i = 0; i < A.length; i++) { const a0 = A[i], a1 = A[(i + 1) % A.length]; for (let j = 0; j < B.length; j++) { const b0 = B[j], b1 = B[(j + 1) % B.length]; if (cross(a0, a1, b0, b1)) return 0; m = Math.min(m, dzBdPtSeg(a0, b0, b1), dzBdPtSeg(b0, a0, a1)); } } return m; }

/* The cuts for an area: rings of [x,y] in sheet mm, or an error. */
function dzBdPlan(a, O) { const x0 = Math.min(a.x0, a.x1), x1 = Math.max(a.x0, a.x1), y0 = Math.min(a.y0, a.y1), y1 = Math.max(a.y0, a.y1), W = x1 - x0, H = y1 - y0, v = O.dir !== 'h';
  const sw = Math.max(+O.slit || 0.8, 0.15), cs = Math.max(sw + 0.4, +O.pitch || 2.5), gap = Math.max(0.5, +O.bridge || 3), ls = Math.max(1, +O.len || 12), period = ls + gap;
  const lo = v ? y0 : x0, hi = v ? y1 : x1, ac0 = v ? x0 : y0, ac1 = v ? x1 : y1, pat = dzBdPat(O.pattern), base = { W, H, sw, cs, cols: 0, rings: [], pat };
  if (ac1 - ac0 < cs) return { ...base, error: 'The box is narrower than one column at that pitch.' };
  if (hi - lo < 2 * gap + 2) return { ...base, error: 'The box is too short for a cut and its bridges.' };
  const mid = (lo + hi) / 2, put = (r) => r.map(([q, t]) => v ? [u + q, t] : [t, u + q]); let u = 0;
  if (pat.id !== 'straight') {
    if (pat.id === 'custom' && !O.custom?.pts) return { ...base, error: 'Select a closed shape and press Use selected, for the custom cut.' };
    const tile = dzBdTile(pat.id, ls, dzBdW(O, pat.id), sw, O.custom), shift = (r, da, dt) => r.map(([q, t]) => [q + da, t + dt]);
    const rib = Math.min(dzBdGap(tile, shift(tile, cs, period / 2)), dzBdGap(tile, shift(tile, cs, -period / 2)), dzBdGap(tile, shift(tile, 2 * cs, 0)), dzBdGap(tile, shift(tile, 0, period)));
    if (rib <= 0.001) return { ...base, rib: 0, error: 'The cuts run into each other: make them narrower or raise the pitch.' };
    if (rib < 0.3) return { ...base, rib, error: `Only ${r2(rib)} mm of wood between the cuts: make them narrower or raise the pitch.` };
    const rings = []; let cols = 0, pts = 0;
    for (u = ac0 + cs / 2; u <= ac1 - cs / 2 + 1e-9; u += cs) { const through = cols % 2 === 0, t0 = through ? lo : lo + gap, t1 = through ? hi : hi - gap, c0 = mid + (through ? period / 2 : 0);
      for (let k = Math.floor((t0 - c0 - ls) / period); k <= Math.ceil((t1 - c0 + ls) / period); k++) { const st = c0 + k * period - ls / 2; if (st + ls <= t0 + 1e-9 || st >= t1 - 1e-9) continue;
        let r = shift(tile, 0, st);
        if (st < t0 - 1e-9 || st + ls > t1 + 1e-9) { r = dzBdClipT(r, t0, t1); if (r.length < 3) continue; const ts = r.map(q => q[1]); if (Math.max(...ts) - Math.min(...ts) < 0.5) continue; }
        rings.push(put(r)); pts += r.length; }
      cols++; if (rings.length > 8000 || pts > 400000) return { ...base, error: 'That is too many cuts: raise the pitch or make the box smaller.' }; }
    if (!rings.length) return { ...base, error: 'That box makes no cuts.' };
    return { W, H, sw, cs, cols, rings, rib, pat }; }
  const column = (through) => { const br = [], c0 = mid + (through ? 0 : period / 2);
    for (let k = -400; k <= 400; k++) { const c = c0 + k * period; if (c - gap / 2 > lo + gap && c + gap / 2 < hi - gap) br.push(c); }
    if (through && !br.length) br.push(mid); br.sort((p, q) => p - q); const out = []; let s = through ? lo : lo + gap;
    for (const c of br) { if (c - gap / 2 - s >= 1) out.push([s, c - gap / 2]); s = c + gap / 2; } const e = through ? hi : hi - gap; if (e - s >= 1) out.push([s, e]); return out; };
  const A = column(true), B = column(false), rings = []; let cols = 0;
  for (u = ac0 + cs / 2; u <= ac1 - cs / 2 + 1e-9; u += cs) { for (const [h0, h1] of (cols % 2 === 0 ? A : B)) rings.push(put([[-sw / 2, h0], [sw / 2, h0], [sw / 2, h1], [-sw / 2, h1]]));
    cols++; if (rings.length > 8000) return { ...base, error: 'That is too many cuts: raise the pitch or make the box smaller.' }; }
  if (!rings.length) return { ...base, error: 'That box makes no cuts.' };
  return { W, H, sw, cs, cols, rings, rib: cs - sw, pat }; }

/* Clipper helpers on [x,y] rings */
const dzBdC = (rings) => rings.map(r => r.map(([x, y]) => ({ X: Math.round(x * DZ_CS), Y: Math.round(y * DZ_CS) })));
function dzBdExec(type, subj, clip) { const C = ClipperLib, c = new C.Clipper(), out = new C.Paths(); c.AddPaths(subj, C.PolyType.ptSubject, true); if (clip?.length) c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute(type, out, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftNonZero); return out; }
const dzBdFill = (o) => dzBdC(dzFlatten(dzToSubs(o).filter(s => s.z), 0.02).map(f => f.pts));
/* Which shapes the area touches, and what each gets: cuts wholly inside (holes) and cuts through its edge */
function dzBdSplit(S, plan) { const C = ClipperLib, out = [], a = S.bendArea, bx = { x: Math.min(a.x0, a.x1), y: Math.min(a.y0, a.y1), x1: Math.max(a.x0, a.x1), y1: Math.max(a.y0, a.y1) };
  for (const o of dzBdShapes(S)) { const b = dzBounds(o); if (!b || b.x > bx.x1 || b.y > bx.y1 || b.x + b.w < bx.x || b.y + b.h < bx.y) continue;
    const fill = dzBdFill(o), inside = [], crossing = [];
    for (const r of plan.rings) { const cr = dzBdC([r]); if (!dzBdExec(C.ClipType.ctIntersection, cr, fill).length) continue; (dzBdExec(C.ClipType.ctDifference, cr, fill).length ? crossing : inside).push(r); }
    if (inside.length || crossing.length) out.push({ o, inside, crossing }); }
  return out; }

/* The tool's state shown: the box, and the cuts as they will go in */
let dzBdCache = { key: '', plan: null, hits: null };
function dzBdResults(S) { if (!S.bendArea || typeof ClipperLib === 'undefined') return null; const O = dzBdOpt(S), key = JSON.stringify([S.bendArea, O.dir, O.slit, O.pitch, O.len, O.bridge, O.pattern, O.pw, O.custom, S.doc.objs.length, S.undo.length]);
  if (dzBdCache.key === key) return dzBdCache; const plan = dzBdPlan(S.bendArea, O); dzBdCache = { key, plan, hits: plan.error ? [] : dzBdSplit(S, plan) }; return dzBdCache; }
function dzBdStat(S) { if (!S.bendArea) return 'Drag a box over the shapes where they should bend: past their edges to cut them open, or inside to keep a frame.';
  const R = dzBdResults(S); if (!R) return 'The shape tools didn\'t load. Reload the app.'; const p = R.plan; if (p.error) return p.error;
  const n = R.hits.reduce((s, h) => s + h.inside.length + h.crossing.length, 0);
  if (!R.hits.length) return `${r2(p.W)} × ${r2(p.H)} mm, ${p.cols} columns, but no shape lies under it.`;
  return `${r2(p.W)} × ${r2(p.H)} mm · ${p.pat.name} · ${p.cols} columns · ${n} cuts in ${R.hits.length} shape${R.hits.length === 1 ? '' : 's'}` + (p.pat.id === 'straight' ? ` ${r2(p.sw)} mm wide` : ` · thinnest wood ${r2(p.rib)} mm${p.rib < 0.8 ? ' (fragile)' : ''}`); }
function dzBdDraw(S) { const g = $('#dz-pen', S.el); if (!g || S.tool !== 'bend') return; const a = S.bendArea; let h = '';
  if (a) { const R = dzBdResults(S), x = Math.min(a.x0, a.x1), y = Math.min(a.y0, a.y1);
    h += `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(Math.abs(a.x1 - a.x0))}" height="${r2(Math.abs(a.y1 - a.y0))}" fill="rgba(31,181,168,.08)" stroke="#1fb5a8" stroke-dasharray="5 4" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    if (R && !R.plan.error) { const rs = R.hits.flatMap(t => t.inside.concat(t.crossing)).slice(0, 4000);
      /* each shape that gets cuts: outlined, with its name and how many it gets */
      const fs = 11 * dzPx(S);
      for (const t of R.hits) { const b = dzBounds(t.o); h += `<path d="${dzPathD(dzToSubs(t.o))}" fill="none" stroke="#1fb5a8" stroke-width="2.5" vector-effect="non-scaling-stroke" fill-rule="evenodd"/>`
        + `<text x="${r2(b.x)}" y="${r2(b.y - fs * 0.5)}" font-size="${r2(fs)}" fill="#1fb5a8" font-weight="700" style="paint-order:stroke" stroke="var(--bg)" stroke-width="${r2(fs * 0.25)}">${esc((t.o.name || 'Shape') + ': ' + (t.inside.length + t.crossing.length) + ' cuts' + (t.crossing.length ? ', ' + t.crossing.length + ' through its edge' : ''))}</text>`; }
      h += `<path d="${rs.map(r => 'M' + r.map(q => r2(q[0]) + ' ' + r2(q[1])).join('L') + 'Z').join('')}" fill="rgba(232,154,69,.55)" stroke="var(--accent)" stroke-width="1" vector-effect="non-scaling-stroke"/>`; }
    /* handles on its corners and edges */
    const b = dzBdNorm(a), k = 4 * dzPx(S); if (b.x1 - b.x0 > 0 || b.y1 - b.y0 > 0) for (const [hx, hy] of [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [(b.x0 + b.x1) / 2, b.y0], [(b.x0 + b.x1) / 2, b.y1], [b.x0, (b.y0 + b.y1) / 2], [b.x1, (b.y0 + b.y1) / 2]])
      h += `<rect x="${r2(hx - k)}" y="${r2(hy - k)}" width="${r2(2 * k)}" height="${r2(2 * k)}" fill="#fff" stroke="#1fb5a8" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`; }
  g.innerHTML = h; const st = $('#bd-stat', S.el); if (st) st.textContent = dzBdStat(S); }
function dzBdApply(S) { if (!S.bendArea) return toast('Drag a box over the shapes first.'); if (typeof ClipperLib === 'undefined') return toast('The shape tools didn\'t load. Reload the app.');
  const R = dzBdResults(S); if (R.plan.error) return toast(R.plan.error); if (!R.hits.length) return toast('No shape lies under that box.');
  const C = ClipperLib; dzPush(S); let n = 0, lost = 0; const made = [];
  for (const { o, inside, crossing } of R.hits) { let subs = dzToSubs(o).map(s => ({ z: s.z, p: s.p.map(q => q.slice()) }));
    if (crossing.length) { const res = dzBdExec(C.ClipType.ctDifference, dzBdFill(o), dzBdC(crossing)); if (!res.length) { lost++; continue; } subs = dzFromC(C.Clipper.CleanPolygons(res, 0.002 * DZ_CS)).concat(subs.filter(s => !s.z)); }
    for (const r of inside) subs.push({ z: true, p: r.map(([x, y]) => N(r2(x * 1000) / 1000, r2(y * 1000) / 1000)) });
    const p = { id: o.id, t: 'path', c: o.c, ...(o.g ? { g: o.g } : {}), ...(o.name ? { name: o.name } : {}) }; dzSetSubs(p, subs); S.doc.objs[S.doc.objs.indexOf(o)] = p; made.push(p.id); n += inside.length + crossing.length; }
  if (!made.length) { S.undo.pop(); return toast('That bend cut would leave nothing of the shape.'); }
  S.bendArea = null; dzBdCache.key = ''; S.sel = []; dzChanged(S); dzBdDraw(S);
  toast(`${n} bend cut${n === 1 ? '' : 's'} in ${made.length} shape${made.length === 1 ? '' : 's'}${lost ? `, ${lost} left alone (nothing would be left)` : ''}. In Assemble, make it a Flex bend and take its bends from the cuts.`, 4000); }
/* A selected closed shape, made into the custom cut */
function dzBdTake(S) { const o = dzObjs(S).find(q => dzToSubs(q)?.some(s => s.z)); if (!o) return toast('Select a closed shape for the custom cut.');
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const q = r[i], w = r[(i + 1) % r.length]; a += q[0] * w[1] - w[0] * q[1]; } return a / 2; };
  const rings = dzFlatten(dzToSubs(o).filter(s => s.z), 0.03).map(f => f.pts).filter(r => r.length > 2); if (!rings.length) return toast('That shape has no outline to use.');
  let ring = rings.reduce((m, r) => Math.abs(area(r)) > Math.abs(area(m)) ? r : m); const box = (P) => { const xs = P.map(q => q[0]), ys = P.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys); return { y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, cx: (x0 + Math.max(...xs)) / 2 }; };
  let b = box(ring); if (!(b.w > 0.01 && b.h > 0.01)) return toast('That shape is too thin to use.'); if (b.w > b.h) { ring = ring.map(q => [q[1], -q[0]]); b = box(ring); }
  let pts = ring.map(q => [(q[0] - b.cx) / b.w, (q[1] - b.y0) / b.h]);
  const rdp = (P, eps) => { if (P.length < 3) return P; let k = 0, dm = 0; const a = P[0], z = P[P.length - 1]; for (let i = 1; i < P.length - 1; i++) { const d = dzBdPtSeg(P[i], a, z); if (d > dm) { dm = d; k = i; } } return dm > eps ? rdp(P.slice(0, k + 1), eps).slice(0, -1).concat(rdp(P.slice(k), eps)) : [a, z]; };
  const s0 = pts.reduce((m, q, i) => q[1] < pts[m][1] ? i : m, 0); pts = pts.slice(s0).concat(pts.slice(0, s0)); pts.push(pts[0]);
  for (let eps = 0.002; ; eps *= 1.6) { const t = rdp(pts, eps); if (t.length <= 97 || eps > 0.05) { pts = t; break; } } pts.pop(); if (pts.length < 3) return toast('That shape is too simple to use.');
  const miss = (f) => { let worst = 0; for (const q of pts.map(f)) { let m = Infinity; for (let i = 0; i < pts.length; i++) m = Math.min(m, dzBdPtSeg(q, pts[i], pts[(i + 1) % pts.length])); worst = Math.max(worst, m); } return worst; };
  const O = dzBdOpt(S); O.custom = { name: o.name || 'Shape', pts: pts.map(q => [Math.round(q[0] * 1e4) / 1e4, Math.round(q[1] * 1e4) / 1e4]), ar: b.w / b.h, side: miss(q => [-q[0], q[1]]) < 0.025, ends: miss(q => [q[0], 1 - q[1]]) < 0.025 };
  O.pw = { ...(O.pw || {}), custom: r2(Math.max(0.2, Math.min((+O.len || 12) * b.w / b.h, (+O.pitch || 2.5) * 0.8))) }; O.pattern = 'custom';
  try { localStorage.setItem('dzBendShape', JSON.stringify(O.custom)); } catch { }
  S.sel = []; dzSave(S); dzPanel(S); dzBdDraw(S); toast('Custom cut taken from ' + O.custom.name + '.' + (O.custom.side && O.custom.ends ? '' : ' It does not mirror both ways, so it may bend more easily one way.'), 3500); }
/* Saved patterns: kept on this device, a name and the settings it was saved with */
const DZ_BD_KEYS = ['dir', 'slit', 'pitch', 'len', 'bridge', 'pattern', 'pw', 'custom'];
const dzBdPresets = () => { try { return JSON.parse(localStorage.getItem('dzBendPresets') || '[]'); } catch { return []; } };
const dzBdPresetsPut = (L) => { try { localStorage.setItem('dzBendPresets', JSON.stringify(L)); } catch { } };
async function dzBdSave(S) { const O = dzBdOpt(S), name = String(await askText('Name this bend pattern', O.preset || dzBdPat(O.pattern).name + ' ' + r2(+O.pitch) + ' mm') || '').trim(); if (!name) return;
  const L = dzBdPresets().filter(q => q.name !== name), v = {}; for (const k of DZ_BD_KEYS) v[k] = JSON.parse(JSON.stringify(O[k] ?? null)); L.push({ name, v }); dzBdPresetsPut(L);
  O.preset = name; dzSave(S); dzPanel(S); toast('Saved as ' + name + '.'); }
function dzBdLoad(S, name) { const q = dzBdPresets().find(x => x.name === name); if (!q) return; const O = dzBdOpt(S); for (const k of DZ_BD_KEYS) if (q.v[k] != null) O[k] = JSON.parse(JSON.stringify(q.v[k])); O.preset = name; dzSave(S); dzPanel(S); dzBdDraw(S); }
async function dzBdDel(S) { const O = dzBdOpt(S); if (!O.preset) return; if (!await ask('Delete the saved pattern ' + O.preset + '?')) return;
  dzBdPresetsPut(dzBdPresets().filter(q => q.name !== O.preset)); delete O.preset; dzSave(S); dzPanel(S); }
/* a small picture of a pattern, a few columns of it */
function dzBdSwatch(id, O) { if (id === 'custom' && !O.custom) return `<svg viewBox="0 0 20 20" width="18" height="18"><rect x="3" y="3" width="14" height="14" rx="2" fill="none" stroke="currentColor" stroke-dasharray="2 1.5"/><path d="M10 6.5v7M6.5 10h7" stroke="currentColor"/></svg>`;
  const pitch = 4.2, L = 6.4, gap = 1.6, P = L + gap, sw = 0.9, w = dzBdPat(id).w ? (id === 'custom' ? Math.min(3.4, L * (O.custom.ar || 0.3)) : dzBdPat(id).w * 1.6) : sw, tile = dzBdTile(id, L, w, sw, O.custom); let d = '';
  for (let c = 0; c < 5; c++) { const u = 10 + (c - 2) * pitch, c0 = 10 + (c % 2 ? 0 : P / 2); for (let k = -2; k <= 2; k++) { const t0 = c0 + k * P - L / 2; d += 'M' + tile.map(([a, t]) => (u + a).toFixed(2) + ' ' + (t0 + t).toFixed(2)).join('L') + 'Z'; } }
  return `<svg viewBox="0 0 20 20" width="18" height="18"><clipPath id="bdc-${id}"><rect x="1" y="1" width="18" height="18" rx="2"/></clipPath><path clip-path="url(#bdc-${id})" d="${d}" fill="currentColor"/></svg>`; }
/* Pointer: drag a box; a click with no drag clears it */
/* Pointer: on the box's edges or corners it resizes, inside it moves; anywhere else a new box is dragged. A click with
   no drag off the box clears it. */
const dzBdNorm = (a) => ({ x0: Math.min(a.x0, a.x1), y0: Math.min(a.y0, a.y1), x1: Math.max(a.x0, a.x1), y1: Math.max(a.y0, a.y1) });
function dzBdHit(S, p) { const a = S.bendArea; if (!a) return null; const b = dzBdNorm(a), t = 9 * dzPx(S);
  if (p.x < b.x0 - t || p.x > b.x1 + t || p.y < b.y0 - t || p.y > b.y1 + t) return null;
  let m = ''; if (Math.abs(p.x - b.x0) <= t) m += 'l'; else if (Math.abs(p.x - b.x1) <= t) m += 'r'; if (Math.abs(p.y - b.y0) <= t) m += 't'; else if (Math.abs(p.y - b.y1) <= t) m += 'b';
  return m || (p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1 ? 'move' : null); }
function dzBdDown(S, e, p) { const m = dzBdHit(S, p); if (m) { S.bendArea = dzBdNorm(S.bendArea); return { bend: true, p0: p, mode: m, a0: { ...S.bendArea } }; }
  S.bendArea = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; dzBdDraw(S); return { bend: true, p0: p, mode: 'new' }; }
function dzBdMove(S, e, p, d) { const a = S.bendArea; if (!a) return; let x = p.x, y = p.y; if (dzMod(S, e, 'shift')) { x = Math.round(x); y = Math.round(y); }
  if (d.mode === 'new') { a.x1 = x; a.y1 = y; }
  else { const A = d.a0; let dx = x - d.p0.x, dy = y - d.p0.y; if (dzMod(S, e, 'shift')) { dx = Math.round(dx); dy = Math.round(dy); }
    if (d.mode === 'move') Object.assign(a, { x0: A.x0 + dx, x1: A.x1 + dx, y0: A.y0 + dy, y1: A.y1 + dy });
    else { if (d.mode.includes('l')) a.x0 = A.x0 + dx; if (d.mode.includes('r')) a.x1 = A.x1 + dx; if (d.mode.includes('t')) a.y0 = A.y0 + dy; if (d.mode.includes('b')) a.y1 = A.y1 + dy; } }
  dzBdDraw(S); }
function dzBdUp(S, d) { if (d.mode === 'new' && !d.moved) S.bendArea = null; else if (S.bendArea) S.bendArea = dzBdNorm(S.bendArea); dzBdDraw(S); dzPanel(S); }
function dzBdKey(S, e, k) { if (S.tool !== 'bend') return false; if (k === 'enter') { dzBdApply(S); return true; } if (k === 'escape' && S.bendArea) { S.bendArea = null; dzBdDraw(S); dzPanel(S); return true; } return false; }
function dzBdBar(S) { const O = dzBdOpt(S), b = (a, l, on, tip) => `<button type="button" class="dz-tb ${on ? 'on' : ''}" data-a="${a}" data-tip="${esc(tip)}">${l}</button>`, pat = dzBdPat(O.pattern);
  const num = (k, l, v, tip) => `<label class="dz-num" data-tip="${esc(tip)}"><span>${l}</span><input inputmode="decimal" id="bd-${k}" value="${r2(+v)}"></label>`;
  const PL = dzBdPresets(), sel = `<select class="dz-sel" id="bd-preset" data-tip="Your saved bend patterns: pick one to use its settings"><option value="">Saved…</option>${PL.map(q => `<option ${q.name === O.preset ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select>`;
  return `<span class="dz-lbl">Bend</span>${sel}${b('bd-save', 'Save', false, 'Save these settings as a pattern of your own')}${O.preset && PL.some(q => q.name === O.preset) ? b('bd-del', 'Delete', false, 'Delete the saved pattern ' + O.preset) : ''}<span class="dz-div"></span>${DZ_BD_PATS.map(p => b('bd-p-' + p.id, dzBdSwatch(p.id, O), O.pattern === p.id, p.name + ': ' + p.tip)).join('')}${pat.id === 'custom' ? b('bd-take', 'Use selected', false, 'Take the custom cut from the selected closed shape') : ''}<span class="dz-div"></span>
    ${b('bd-v', 'Up and down', O.dir !== 'h', 'Cuts run up and down: the shape bends round a vertical line')}${b('bd-h', 'Across', O.dir === 'h', 'Cuts run across: the shape bends round a horizontal line')}<span class="dz-div"></span>
    ${num('slit', 'Slit', O.slit, 'How wide each cut is, in mm, at its narrowest')}${num('pitch', 'Pitch', O.pitch, 'How far apart the columns are, in mm: closer bends more')}${num('len', 'Length', O.len, 'How long each cut is, in mm')}${num('bridge', 'Bridge', O.bridge, 'How much wood is left between cuts down a column, in mm')}
    ${pat.w ? num('w', 'Width', dzBdW(O, pat.id), 'How wide each ' + pat.name.toLowerCase() + ' cut is at its widest, in mm') : ''}<span class="dz-div"></span>
    ${b('bd-apply', 'Apply', true, 'Cut the pattern into the shapes under the box (Enter)')}${S.bendArea ? b('bd-clear', 'Clear', false, 'Take the box away (Esc)') : ''}<span class="dz-div"></span><span class="dz-hint" id="bd-stat">${esc(dzBdStat(S))}</span>`; }
function dzBdClick(S, a) { const O = dzBdOpt(S), k = a.slice(3);
  if (k === 'apply') return dzBdApply(S); if (k === 'take') return dzBdTake(S); if (k === 'save') return dzBdSave(S); if (k === 'del') return dzBdDel(S);
  delete O.preset; if (k === 'clear') S.bendArea = null;
  else if (k === 'v' || k === 'h') O.dir = k; else if (k.startsWith('p-')) O.pattern = k.slice(2);
  dzSave(S); dzPanel(S); dzBdDraw(S); }
function dzBdInput(S, el) { const k = el.id.slice(3), v = matNum(el.value); if (!(v > 0)) return; const O = dzBdOpt(S);
  if (k === 'w') O.pw = { ...(O.pw || {}), [O.pattern]: v }; else O[k] = v; delete O.preset; dzSave(S); dzBdDraw(S); }
