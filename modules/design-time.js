'use strict';
/* How long a design takes on its machine, and what that costs. Ported from FormaThing's estimate. Three things decide
   the time besides the set speed: ACCELERATION (a short stroke never reaches it), CORNERS (a turn sharper than 35 degrees
   is a stop, so an outline is timed run by run) and TRAVEL between strokes, nearest first, at the rapid speed. A fill is
   timed line by line from the area it burns and the width it sweeps. The machine's calibration multiplies the lot, for
   what no estimate can know about a controller. Line counts as cut time; Fill, Score and Offset fill as engrave time. */
const DZ_T_CORNER = Math.cos(35 * Math.PI / 180);
/* one move with the ramp at each end; under the distance it takes to get up to speed it never does */
const dzTrap = (L, v, a) => !(L > 0) ? 0 : L < v * v / a ? 2 * Math.sqrt(L / a) : L / v + v / a;
/* an outline cut into runs wherever it turns too sharply to be taken at speed: the length of each */
function dzRuns(pts, z) {
  const P = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
  if (z && P.length > 1 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < 1e-6) P.pop();
  const n = P.length; if (n < 2) return []; const seg = [], cnt = z ? n : n - 1;
  for (let i = 0; i < cnt; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]); }
  const turn = (i) => { const a = seg[(i - 1 + cnt) % cnt], b = seg[i]; return a[0] * b[0] + a[1] * b[1] < DZ_T_CORNER; };
  const s0 = z ? Math.max(0, seg.findIndex((_, i) => turn(i))) : 0, out = []; let L = 0;
  for (let k = 0; k < cnt; k++) { const i = (s0 + k) % cnt; if (k && turn(i)) { out.push(L); L = 0; } L += seg[i][2]; }
  out.push(L); return out;
}
/* the moves between strokes, nearest first (in drawing order when there are very many) */
function dzHops(L) {
  const hops = [], ends = L.map(p => [p.pts[0], p.z ? p.pts[0] : p.pts.at(-1)]), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); if (ends.length < 2) return hops;
  if (ends.length > 900) { for (let i = 1; i < ends.length; i++) hops.push(D(ends[i - 1][1], ends[i][0])); return hops; }
  let k = 0, best = Infinity; ends.forEach((e, i) => { const d = Math.hypot(...e[0]); if (d < best) { best = d; k = i; } });
  let at = ends[k][1]; ends.splice(k, 1);
  while (ends.length) { let bi = 0, bd = Infinity, flip = false;
    for (let i = 0; i < ends.length; i++) { const a = D(at, ends[i][0]), b = D(at, ends[i][1]); if (a < bd) { bd = a; bi = i; flip = false; } if (b < bd) { bd = b; bi = i; flip = true; } }
    hops.push(bd); at = ends[bi][flip ? 0 : 1]; ends.splice(bi, 1); }
  return hops;
}
/* what a fill sweeps: the area it burns, how high it is, and how far across an average line reaches, measured by filling it
   into a small picture so holes and overlaps count as they engrave */
function dzSweep(L) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of L) for (const [x, y] of p.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const W = x1 - x0, H = y1 - y0; if (!(W > 0 && H > 0)) return { area: 0, H: 0, span: 0 };
  const k = 420 / Math.max(W, H), cw = Math.max(1, Math.round(W * k)), ch = Math.max(1, Math.round(H * k)), cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d', { willReadFrequently: true }), path = new Path2D();
  for (const p of L) { p.pts.forEach(([x, y], i) => path[i ? 'lineTo' : 'moveTo']((x - x0) * k, (y - y0) * k)); path.closePath(); } g.fill(path, 'evenodd');
  const d = g.getImageData(0, 0, cw, ch).data; let on = 0, span = 0, rows = 0;
  for (let y = 0; y < ch; y++) { let a = -1, b = -1; for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 127) { if (a < 0) a = x; b = x; on++; } if (a >= 0) { span += b - a + 1; rows++; } }
  return { area: on / (k * k), H, span: rows ? span / rows / k : 0 };
}
/* Every colour on the sheet with its strokes: { c, list: [[{ z, pts }] for each object], pics: [{ w, h }] } */
function dzJobColours(S) {
  const M = new Map(), at = (c) => { const k = String(c).toUpperCase(); if (!M.has(k)) M.set(k, { c: k, list: [], pics: [] }); return M.get(k); };
  for (const o of S.doc.objs) {
    if (o.t === 'image') { at(o.c).pics.push({ w: o.w, h: o.h }); continue; }
    if (o.t === 'svg') { const by = new Map(); for (const e of dzSvgEls(S, o)) { const c = e.c || o.c; if (!by.has(c)) by.set(c, []); by.get(c).push(...dzFlatten(e.subs)); } for (const [c, L] of by) at(c).list.push(L); continue; }
    const subs = o.t === 'text' ? dzMapSubs(dzTextSubs(o), dzLocal2World(o)) : dzToSubs(o); if (subs?.length) at(o.c).list.push(dzFlatten(subs)); }
  return [...M.values()];
}
/* The whole job: { rows: [{ c, l, job, sec, len }], cut, engrave, sec (seconds), cost } */
function dzJob(S) {
  const m = S.mach, L = dzLayers(S); if (!m) return null;
  const a = Math.max(1, +m.accel || 3000), rap = Math.max(1, +m.rapid || 200), cal = +m.calibration > 0 ? +m.calibration : 1, k = m.speed_unit === 'mm/min' ? 1 / 60 : 1, rows = [];
  for (const C of dzJobColours(S)) {
    const l = L.get(C.c); if (!l) { rows.push({ c: C.c, none: true }); continue; } if (l.out === 0) { rows.push({ c: C.c, l, off: true }); continue; }
    if (!(+l.speed > 0)) { rows.push({ c: C.c, l, slow: true }); continue; }
    const v = l.speed * k, passes = Math.max(1, Math.round(+l.passes || 1)), fills = mchJob(l) === 'engrave', iv = Math.max(0.005, +l.interval || 0.1), white = m.fast_white === 0 ? v : rap; let t = 0, len = 0;
    const sweep = (g) => { if (!g.area) return; const n = Math.max(1, Math.ceil(g.H / iv)), burn = g.area / iv; t += burn / v + Math.max(0, n * g.span - burn) / white + 2 * n * v / a; };
    if (fills) for (const O of C.list) { const closed = O.filter(p => p.z); if (closed.length) sweep(dzSweep(closed)); }
    for (const p of C.pics) sweep({ area: p.w * p.h, H: p.h, span: p.w });
    /* a fill burns closed shapes only; an offset fill runs their outline as well */
    const lines = C.list.flat().filter(p => p.pts.length > 1 && (l.mode !== 'fill' || !p.z));
    for (const p of lines) for (const r of dzRuns(p.pts, p.z)) { t += dzTrap(r, v, a); len += r; }
    for (const h of dzHops(lines)) t += dzTrap(h, rap, a);
    rows.push({ c: C.c, l, job: mchJob(l), sec: t * passes * cal, len }); }
  const sum = (cut) => rows.reduce((s, r) => s + (r.sec != null && (r.job === 'cut') === cut ? r.sec : 0), 0), cut = sum(true), engrave = sum(false), sec = cut + engrave;
  const rates = +m.cut_rate || +m.engrave_rate || +m.setup_fee;
  return { rows, cut, engrave, sec, cost: !rates ? null : sec ? (+m.setup_fee || 0) + cut / 60 * (+m.cut_rate || 0) + engrave / 60 * (+m.engrave_rate || 0) : 0 };
}
const dzDur = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s} s`; };
/* The Time and cost part of the sheet panel: what it last said at once, and again a moment after the drawing changes. */
function dzTimeHtml(S, J) {
  const m = S.mach;
  if (!m) return '<p class="muted tiny">Add a machine to see how long this takes and what it costs.</p><a class="btn small" href="#machine-edit/new">Add a machine</a>';
  if (!J) return '<p class="muted tiny">Working it out…</p>';
  const link = `<a class="btn small" href="#machine-edit/${m.id}">${esc(m.name)} settings</a>`;
  if (!J.rows.length) return `<p class="muted tiny">Draw something to see how long it takes.</p>${link}`;
  const row = (r) => `<div class="dz-tmr"><span class="dz-sw" style="background:${esc(r.c)}"></span><span><b>${esc(mchName(r.c))}</b><small>${r.none ? 'No settings for this colour on the machine' : r.off ? 'Switched off on the machine' : r.slow ? 'No speed set on the machine' : esc(mchLine(r.l, m.speed_unit))}</small></span><span class="dz-tmt">${r.sec == null ? '–' : dzDur(r.sec)}${r.len ? `<small>${r.len >= 1000 ? r2(r.len / 1000) + ' m' : Math.round(r.len) + ' mm'}</small>` : ''}</span></div>`;
  return `<div class="dz-tmtot"><b>${dzDur(J.sec)}</b>${J.cost == null ? '' : `<b>${esc(money(J.cost))}</b>`}</div>${J.rows.map(row).join('')}
    <p class="muted tiny">${J.cost == null ? 'Set the rates on the machine to see the cost. ' : +m.setup_fee ? `Includes ${esc(money(m.setup_fee))} set-up. ` : ''}An estimate: tune it with the machine's calibration.</p>${link}`;
}
function dzTimeFill(S) {
  const box = $('#dz-time', S.el); clearTimeout(S._jt); if (!box) return; box.innerHTML = dzTimeHtml(S, S._job); if (!S.mach) return;
  S._jt = setTimeout(async () => { try { await dzTextFonts(S.doc.objs); S._job = dzJob(S); } catch (e) { console.warn(e); S._job = null; }
    const b = $('#dz-time', S.el); if (b) b.innerHTML = S._job ? dzTimeHtml(S, S._job) : '<p class="muted tiny">The time could not be worked out for this design.</p>'; }, 250);
}
/* For Export: the colours used here that the machine has switched off, and the design without them. Parts of an imported
   SVG are marked in its markup while the copy is made, as kerf may take the file apart. */
function dzOffCols(S) { const off = new Set([...dzLayers(S)].filter(([, l]) => l.out === 0).map(([c]) => c)); return off.size ? dzJobColours(S).map(x => x.c).filter(c => off.has(c)) : []; }
function dzWithoutOff(S, off, make) {
  if (!off.length) return make();
  const isOff = (c) => off.includes(String(c).toUpperCase()), was = new Map(), box = (mk) => { const b = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); b.innerHTML = mk; return b; };
  for (const o of S.doc.objs) if (o.t === 'svg') { const hit = dzSvgEls(S, o).filter(e => isOff(e.c || o.c)).map(e => e.i); if (!hit.length) continue;
    const b = box(o.markup), all = [...b.querySelectorAll(DZ_SVG_DRAWN)]; hit.forEach(i => all[i]?.setAttribute('data-scs-off', '1')); was.set(o, o.markup); o.markup = b.innerHTML; }
  try { return make().filter(o => o.t === 'svg' || !isOff(o.c)).map(o => { if (o.t !== 'svg' || !o.markup.includes('data-scs-off')) return o; const b = box(o.markup); b.querySelectorAll('[data-scs-off]').forEach(n => n.remove()); return { ...o, markup: b.innerHTML }; }); }
  finally { for (const [o, mk] of was) o.markup = mk; }
}
