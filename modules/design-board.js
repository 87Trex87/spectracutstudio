'use strict';
/* Design Studio: the drawing board (Phase 4a, FormaThing's Drawing Board tools rebuilt on the mm base).
   Selection is a list of ids (S.sel). Objects sharing o.g are a group and select together.
   Paths (t: 'path') hold sub-paths in sheet mm: subs [{ p: [[x, y, inX, inY, outX, outY, smooth]...], z: closed }];
   a segment runs from one node's out-handle to the next node's in-handle (equal to the anchor = straight).
   A path's x, y, w, h is its bounding box and it never carries a rotation: moving, scaling, turning and flipping a
   path move its points. Other kinds keep their box (x, y, w, h, rot, fx, fy). Booleans and contour use Clipper. */
const DZ_K = 0.5523;   /* Bézier handle length for a quarter circle */
const dzObjs = (S) => S.sel.map(id => S.doc.objs.find(o => o.id === id)).filter(Boolean);
const dzOne = (S) => S.sel.length === 1 ? dzObjs(S)[0] : null;
const dzGroupIds = (S, id) => { const o = S.doc.objs.find(x => x.id === id); return o?.g ? S.doc.objs.filter(x => x.g === o.g).map(x => x.id) : [id]; };

/* ---------- Geometry ---------- */
function dzLocal2World(o) {   /* local box point -> sheet point, with rotation and flips */
  const a = (o.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cx = o.x + o.w / 2, cy = o.y + o.h / 2, fx = o.fx ? -1 : 1, fy = o.fy ? -1 : 1;
  return (x, y) => { const lx = (x - o.w / 2) * fx, ly = (y - o.h / 2) * fy; return [cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]; };
}
function dzBounds(o) {
  if (o.t === 'path') return { x: o.x, y: o.y, w: o.w, h: o.h };
  const f = dzLocal2World(o), P = [[0, 0], [o.w, 0], [0, o.h], [o.w, o.h]].map(([x, y]) => f(x, y)), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
function dzBoxOf(list) { if (!list.length) return null; const B = list.map(dzBounds);
  const x = Math.min(...B.map(b => b.x)), y = Math.min(...B.map(b => b.y)); return { x, y, w: Math.max(...B.map(b => b.x + b.w)) - x, h: Math.max(...B.map(b => b.y + b.h)) - y }; }
const N = (x, y, ix = x, iy = y, ox = x, oy = y, s = 0) => [x, y, ix, iy, ox, oy, s];
function dzSubsBox(subs) { const xs = [], ys = []; for (const s of subs) for (const n of s.p) { xs.push(n[0], n[2], n[4]); ys.push(n[1], n[3], n[5]); }
  if (!xs.length) return { x: 0, y: 0, w: 0, h: 0 }; const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
function dzSetSubs(o, subs) { o.subs = subs; const b = dzSubsBox(subs); o.x = r2(b.x); o.y = r2(b.y); o.w = r2(b.w); o.h = r2(b.h); o.rot = 0; delete o.fx; delete o.fy; }
const dzMapSubs = (subs, f) => subs.map(s => ({ z: s.z, p: s.p.map(n => { const a = f(n[0], n[1]), i = f(n[2], n[3]), b = f(n[4], n[5]); return [a[0], a[1], i[0], i[1], b[0], b[1], n[6] || 0]; }) }));
function dzPathD(subs, dx = 0, dy = 0) {
  const P = (x, y) => `${r2(x - dx)} ${r2(y - dy)}`; let d = '';
  for (const s of subs) { if (!s.p.length) continue; d += `M${P(s.p[0][0], s.p[0][1])}`;
    const seg = (a, b) => { const line = a[4] === a[0] && a[5] === a[1] && b[2] === b[0] && b[3] === b[1]; d += line ? `L${P(b[0], b[1])}` : `C${P(a[4], a[5])} ${P(b[2], b[3])} ${P(b[0], b[1])}`; };
    for (let i = 1; i < s.p.length; i++) seg(s.p[i - 1], s.p[i]);
    if (s.z && s.p.length > 1) { seg(s.p.at(-1), s.p[0]); d += 'Z'; } }
  return d;
}
/* Any object as world-space sub-paths (text has none yet: it needs font outlines). */
function dzToSubs(o) {
  if (o.t === 'path') return JSON.parse(JSON.stringify(o.subs || []));
  const f = dzLocal2World(o), w = o.w, h = o.h; let subs;
  if (o.t === 'rect') { const r = Math.min(o.rx || 0, w / 2, h / 2), k = r * DZ_K;
    subs = [{ z: true, p: r > 0 ? [N(r, 0, r - k, 0, r, 0), N(w - r, 0, w - r, 0, w - r + k, 0), N(w, r, w, r - k, w, r), N(w, h - r, w, h - r, w, h - r + k), N(w - r, h, w - r + k, h, w - r, h), N(r, h, r, h, r - k, h), N(0, h - r, 0, h - r + k, 0, h - r), N(0, r, 0, r, 0, r - k)]
      : [N(0, 0), N(w, 0), N(w, h), N(0, h)] }]; }
  else if (o.t === 'ellipse') { const a = w / 2, b = h / 2, ka = a * DZ_K, kb = b * DZ_K;
    subs = [{ z: true, p: [N(a, 0, a - ka, 0, a + ka, 0, 1), N(w, b, w, b - kb, w, b + kb, 1), N(a, h, a + ka, h, a - ka, h, 1), N(0, b, 0, b + kb, 0, b - kb, 1)] }]; }
  else if (o.t === 'line') subs = [{ z: false, p: o.flip ? [N(0, h), N(w, 0)] : [N(0, 0), N(w, h)] }];
  else if (o.t === 'poly') subs = [{ z: true, p: dzPolyPts(o).split(' ').map(t => { const [x, y] = t.split(',').map(Number); return N(x, y); }) }];
  else return null;
  return dzMapSubs(subs, f);
}
/* Imported SVG markup to paths, one per drawn element, keeping each element's stroke colour. */
function dzSvgToPaths(S, o) {
  const g = $(`.dz-o[data-id="${o.id}"]`, S.el); if (!g) return [];
  const svg = $('#dz-svg', S.el), inv = svg.getScreenCTM().inverse(), out = [];
  for (const el of g.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon')) {
    if (typeof el.getTotalLength !== 'function') continue; let L = 0; try { L = el.getTotalLength(); } catch {} if (!(L > 0)) continue;
    const m = inv.multiply(el.getScreenCTM()), n = Math.min(4000, Math.max(8, Math.ceil(L / 0.15))), pts = [];
    for (let i = 0; i <= n; i++) { const p = el.getPointAtLength(L * i / n), q = new DOMPoint(p.x, p.y).matrixTransform(m); pts.push(N(r2(q.x), r2(q.y))); }
    const closed = /^(rect|circle|ellipse|polygon)$/i.test(el.tagName) || /z\s*$/i.test(el.getAttribute('d') || ''); if (closed) pts.pop();
    const cs = getComputedStyle(el), sc = el.getAttribute('stroke') || cs.stroke, c = /^#|rgb/.test(sc) && sc !== 'none' ? dzHex(sc) : o.c;
    const p = { id: dzId(), t: 'path', c, g: o.g }; dzSetSubs(p, [{ z: closed, p: pts }]); out.push(p);
  }
  return out;
}
function dzHex(c) { const m = String(c).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); return m ? '#' + [1, 2, 3].map(i => (+m[i]).toString(16).padStart(2, '0')).join('').toUpperCase() : String(c).toUpperCase(); }
/* Curves to straight runs, for Clipper. */
function dzFlatten(subs, tol = 0.05) {
  const out = [];
  for (const s of subs) { if (s.p.length < 2) continue; const poly = [[s.p[0][0], s.p[0][1]]], cnt = s.z ? s.p.length : s.p.length - 1;
    for (let i = 0; i < cnt; i++) { const a = s.p[i], b = s.p[(i + 1) % s.p.length];
      if (a[4] === a[0] && a[5] === a[1] && b[2] === b[0] && b[3] === b[1]) { poly.push([b[0], b[1]]); continue; }
      const len = Math.hypot(a[4] - a[0], a[5] - a[1]) + Math.hypot(b[2] - a[4], b[3] - a[5]) + Math.hypot(b[0] - b[2], b[1] - b[3]), n = Math.min(200, Math.max(4, Math.ceil(Math.sqrt(len / tol))));
      for (let j = 1; j <= n; j++) { const t = j / n, u = 1 - t; poly.push([u * u * u * a[0] + 3 * u * u * t * a[4] + 3 * u * t * t * b[2] + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * a[5] + 3 * u * t * t * b[3] + t * t * t * b[1]]); } }
    if (s.z) poly.pop(); out.push({ z: s.z, pts: poly }); }
  return out;
}
const DZ_CS = 1000;
const dzToC = (polys) => polys.map(p => p.pts.map(([x, y]) => ({ X: Math.round(x * DZ_CS), Y: Math.round(y * DZ_CS) })));
/* Clipper's dense rings come back refitted into curves (modules/design-fit.js). */
const dzFromC = (paths) => dzFitC(paths);

/* ---------- Drawing ---------- */
function dzPolyPts(o) { const n = Math.max(3, o.n || (o.star ? 5 : 6)), k = o.star ? 2 : 1, R = 0.5, ri = o.star ? (o.inner || 0.45) * 0.5 : R, out = [];
  for (let i = 0; i < n * k; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / (n * k), r = o.star && i % 2 ? ri : R; out.push([(0.5 + r * Math.cos(a)) * o.w, (0.5 + r * Math.sin(a)) * o.h]); }
  return out.map(p => p.map(r2).join(',')).join(' '); }
function dzShape(S, o, out) {
  const filled = o.t === 'text' || (dzIsFill(S, o.c) && (o.t !== 'path' || (o.subs || []).some(s => s.z)));
  const fill = o.t === 'image' ? '' : filled ? o.c : 'none', fo = out ? '' : filled && o.t !== 'text' ? ' fill-opacity=".35"' : '';
  const a = `stroke="${esc(o.c)}" fill="${fill}"${fo}${out ? ` stroke-width="${DZ_HAIR}"` : ' vector-effect="non-scaling-stroke"'}`;
  switch (o.t) {
    case 'rect': return `<rect width="${o.w}" height="${o.h}" rx="${Math.min(o.rx || 0, o.w / 2, o.h / 2)}" ${a}/>`;
    case 'ellipse': return `<ellipse cx="${o.w / 2}" cy="${o.h / 2}" rx="${o.w / 2}" ry="${o.h / 2}" ${a}/>`;
    case 'line': return `<line x1="0" y1="${o.flip ? o.h : 0}" x2="${o.w}" y2="${o.flip ? 0 : o.h}" ${a}/>`;
    case 'poly': return `<polygon points="${dzPolyPts(o)}" ${a}/>`;
    case 'path': return `<path d="${dzPathD(o.subs || [], o.x, o.y)}" fill-rule="evenodd" ${a}/>`;
    case 'text': return `<text x="0" y="${o.size * 0.8}" font-family="${esc(o.font || 'Inter')}" font-size="${o.size}" fill="${esc(o.c)}"${out ? ' stroke="none"' : ''} transform="scale(${o.sx || 1} 1)">${esc(o.text)}</text>`;
    case 'image': { const u = out ? S._data?.get(o.ref) : S.urls.get(o.ref); return u ? `<image href="${u}" width="${o.w}" height="${o.h}" preserveAspectRatio="none"/>` : `<rect width="${o.w}" height="${o.h}" fill="#888" fill-opacity=".3"/>`; }
    case 'svg': return `<svg viewBox="${esc(o.vb)}" width="${o.w}" height="${o.h}" preserveAspectRatio="none" overflow="visible">${o.markup}</svg>`;
  } return '';
}
const dzTf = (o) => `translate(${r2(o.x + o.w / 2)} ${r2(o.y + o.h / 2)}) rotate(${o.rot || 0}) scale(${o.fx ? -1 : 1} ${o.fy ? -1 : 1}) translate(${r2(-o.w / 2)} ${r2(-o.h / 2)})`;
const dzOG = (S, o) => `<g class="dz-o" data-id="${o.id}" transform="${dzTf(o)}">${dzShape(S, o)}<rect class="dz-hit" width="${Math.max(o.w, 0.01)}" height="${Math.max(o.h, 0.01)}"/></g>`;
function dzDraw(S) {
  const W = S.rec.sheet_w, H = S.rec.sheet_h, svg = $('#dz-svg', S.el);
  svg.innerHTML = `<defs>${dzGridDefs(S)}</defs>
    <rect class="dz-sheet" width="${W}" height="${H}"/><rect width="${W}" height="${H}" fill="url(#dz-grid)"/><g id="dz-sym">${dzSymGuide(S)}</g>
    <g id="dz-objs">${S.doc.objs.map(o => dzOG(S, o)).join('')}</g><g id="dz-pen"></g><g id="dz-h"></g>`;
  dzHandles(S); if (S.meas) dzMeasureDraw(S);
}
function dzRedrawObj(S, o) { const g = $(`.dz-o[data-id="${o.id}"]`, S.el); if (g) g.outerHTML = dzOG(S, o); }
/* Handles: a turned box for one plain shape; a level box round paths and multiple shapes; nodes in the node tool. */
function dzHandles(S) {
  const h = $('#dz-h', S.el); if (!h) return; const L = dzObjs(S); if (!L.length) { h.innerHTML = ''; h.removeAttribute('transform'); return; }
  const k = dzPx(S), hs = 7 * k, one = L.length === 1 && L[0].t !== 'path' ? L[0] : null;
  if ((S.tool === 'node' || S.tool === 'corner') && L.length === 1 && L[0].t === 'path') { h.removeAttribute('transform'); h.innerHTML = dzNodeHandles(S, L[0], k); return; }
  const b = one ? { x: 0, y: 0, w: one.w, h: one.h } : dzBoxOf(L);
  if (one) h.setAttribute('transform', dzTf(one)); else h.removeAttribute('transform');
  const groups = !one ? L.map(dzBounds).map(q => `<rect class="dz-sel thin" x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}"/>`).join('') : '';
  h.innerHTML = `${L.length > 1 ? groups : ''}<rect class="dz-sel" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>
    <line x1="${b.x + b.w / 2}" y1="${b.y}" x2="${b.x + b.w / 2}" y2="${b.y - 22 * k}" class="dz-sel"/>
    <circle class="dz-hd" data-h="rot" cx="${b.x + b.w / 2}" cy="${b.y - 22 * k}" r="${hs * 0.8}"/>
    ${[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => `<circle class="dz-hd" data-h="${x}${y}" cx="${b.x + x * b.w}" cy="${b.y + y * b.h}" r="${hs * 0.62}"/>`).join('')}
    ${[['l', 0, 0.5], ['r', 1, 0.5], ['t', 0.5, 0], ['b', 0.5, 1]].filter(([q]) => (q === 'l' || q === 'r' ? b.w : b.h) * dzPx(S) ** -1 > 3 * hs / k).map(([q, x, y]) => { const v = q === 't' || q === 'b';
      return `<rect class="dz-hd side" data-h="${q}" x="${b.x + x * b.w - (v ? hs * 0.9 : hs * 0.35)}" y="${b.y + y * b.h - (v ? hs * 0.35 : hs * 0.9)}" width="${v ? hs * 1.8 : hs * 0.7}" height="${v ? hs * 0.7 : hs * 1.8}" rx="${hs * 0.3}"/>`; }).join('')}`;
}
/* Handle codes: corners '00'..'11' (x then y, 1 = right or bottom); sides l, r, t, b resize one way only. */
const dzHandleCode = (h) => ({ l: [0, 1, 'x'], r: [1, 1, 'x'], t: [1, 0, 'y'], b: [1, 1, 'y'] })[h] || [+h[0], +h[1], null];
function dzNodeHandles(S, o, k) {
  const hs = 7 * k, sel = S.node || {}; let out = `<path class="dz-sel" d="${dzPathD(o.subs)}" fill="none"/>`;
  o.subs.forEach((s, si) => s.p.forEach((n, ni) => { const on = S.tool === 'corner' ? !!S.cpick?.has(si + ',' + ni) : S.nodeAll || (sel.si === si && sel.ni === ni);
    if (S.tool !== 'corner') for (const [hi, hx, hy] of [[1, n[2], n[3]], [2, n[4], n[5]]]) if (hx !== n[0] || hy !== n[1]) out += `<line class="dz-hl" x1="${n[0]}" y1="${n[1]}" x2="${hx}" y2="${hy}"/><circle class="dz-hd hnd" data-n="${si},${ni},${hi}" cx="${hx}" cy="${hy}" r="${hs * 0.55}"/>`;
    out += `<rect class="dz-hd node ${on ? 'on' : ''} ${n[6] ? 'smooth' : ''}" data-n="${si},${ni},0" x="${n[0] - hs / 2}" y="${n[1] - hs / 2}" width="${hs}" height="${hs}"/>`; }));
  return out;
}
function dzPenDraw(S, cur) {
  const g = $('#dz-pen', S.el); if (!g) return; const P = S.pen; if (!P) { g.innerHTML = ''; return; }
  const s = P.p, k = dzPx(S), last = s.at(-1);
  let d = s.length ? dzPathD([{ z: false, p: s }]) : ''; if (cur && last) d += ` M${last[0]} ${last[1]} C${last[4]} ${last[5]} ${cur.x} ${cur.y} ${cur.x} ${cur.y}`;
  g.innerHTML = `<path d="${d}" fill="none" stroke="${esc(S.colour)}" vector-effect="non-scaling-stroke" stroke-width="1.5"/>` +
    s.map((n, i) => `<rect class="dz-hd node ${i === 0 && s.length > 2 ? 'first' : ''}" x="${n[0] - 3.5 * k}" y="${n[1] - 3.5 * k}" width="${7 * k}" height="${7 * k}"/>`).join('');
}

/* ---------- Changing objects ---------- */
/* Scale about (ax, ay) by (sx, sy), from a saved copy o0 into o. */
function dzScaleObj(o, o0, ax, ay, sx, sy) {
  if (o0.t === 'path') { dzSetSubs(o, dzMapSubs(o0.subs, (x, y) => [ax + (x - ax) * sx, ay + (y - ay) * sy])); return; }
  const cx = o0.x + o0.w / 2, cy = o0.y + o0.h / 2, ncx = ax + (cx - ax) * sx, ncy = ay + (cy - ay) * sy;
  const rr = (((o0.rot || 0) % 180) + 180) % 180, turned = Math.abs(rr % 90) > 0.01, q = Math.abs(rr - 90) < 0.01;
  let kx = Math.abs(q ? sy : sx), ky = Math.abs(q ? sx : sy); if (turned) kx = ky = Math.sqrt(Math.abs(sx * sy));
  o.w = r2(Math.max(0.1, o0.w * kx)); o.h = r2(o0.t === 'line' ? o0.h * ky : Math.max(0.1, o0.h * ky)); o.x = r2(ncx - o.w / 2); o.y = r2(ncy - o.h / 2);
  if (sx < 0 !== sy < 0) { o.rot = -(o0.rot || 0); } if (sx < 0) o.fx = o0.fx ? 0 : 1; if (sy < 0) o.fy = o0.fy ? 0 : 1;
  if (o0.t === 'text') { o.size = r2(o0.size * ky); o.sx = r2((o0.sx || 1) * kx / ky); }
}
function dzTurnObj(o, o0, cx, cy, deg) {
  const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), R = (x, y) => [cx + (x - cx) * ca - (y - cy) * sa, cy + (x - cx) * sa + (y - cy) * ca];
  if (o0.t === 'path') { dzSetSubs(o, dzMapSubs(o0.subs, R)); return; }
  const [nx, ny] = R(o0.x + o0.w / 2, o0.y + o0.h / 2); o.x = r2(nx - o0.w / 2); o.y = r2(ny - o0.h / 2); o.rot = r2((((o0.rot || 0) + deg) % 360 + 360) % 360);
}
function dzMoveObj(o, o0, dx, dy) { if (o0.t === 'path') dzSetSubs(o, dzMapSubs(o0.subs, (x, y) => [x + dx, y + dy])); else { o.x = r2(o0.x + dx); o.y = r2(o0.y + dy); } }

/* ---------- Commands ---------- */
function dzToPath(S, list) {
  const out = []; let skipped = 0;
  for (const o of list) {
    if (o.t === 'path') { out.push(o); continue; }
    if (o.t === 'svg') { const ps = dzSvgToPaths(S, o); if (ps.length) { S.doc.objs.splice(S.doc.objs.indexOf(o), 1, ...ps); out.push(...ps); } else skipped++; continue; }
    const subs = dzToSubs(o); if (!subs) { skipped++; continue; }
    const p = { id: o.id, t: 'path', c: o.c, g: o.g }; dzSetSubs(p, subs); S.doc.objs[S.doc.objs.indexOf(o)] = p; out.push(p);
  }
  if (skipped) toast(`${skipped} couldn't be turned into outlines (text and pictures need tools still to come).`, 3500);
  return out;
}
function dzBool(S, op) {
  if (typeof ClipperLib === 'undefined') return toast('The shape tools didn\'t load. Reload the app.');
  const L = dzObjs(S).sort((a, b) => S.doc.objs.indexOf(a) - S.doc.objs.indexOf(b)); if (L.length < 2) return toast('Select two or more shapes.');
  dzPush(S); const P = dzToPath(S, L).filter(o => (o.subs || []).some(s => s.z)); if (P.length < 2) { S.undo.pop(); return toast('Booleans need closed shapes.'); }
  const C = ClipperLib, c = new C.Clipper(), sol = new C.Paths(), F = C.PolyFillType.pftNonZero;
  const first = dzToC(dzFlatten(P[0].subs).filter(p => p.z)), rest = P.slice(1).flatMap(o => dzToC(dzFlatten(o.subs).filter(p => p.z)));
  const type = { weld: C.ClipType.ctUnion, sub: C.ClipType.ctDifference, int: C.ClipType.ctIntersection, xor: C.ClipType.ctXor }[op];
  if (op === 'int') { let acc = first; for (const o of P.slice(1)) { const cc = new C.Clipper(), r = new C.Paths(); cc.AddPaths(acc, C.PolyType.ptSubject, true); cc.AddPaths(dzToC(dzFlatten(o.subs).filter(p => p.z)), C.PolyType.ptClip, true); cc.Execute(type, r, F, F); acc = r; } sol.push(...acc); }
  else { c.AddPaths(first, C.PolyType.ptSubject, true); c.AddPaths(rest, C.PolyType.ptClip, true); c.Execute(type, sol, op === 'weld' ? F : C.PolyFillType.pftEvenOdd, op === 'weld' ? F : C.PolyFillType.pftEvenOdd); }
  const subs = dzFromC(C.Clipper.CleanPolygons(sol, 0.01 * DZ_CS));
  const at = S.doc.objs.indexOf(P[0]); S.doc.objs = S.doc.objs.filter(o => !P.includes(o));
  if (!subs.length) { S.sel = []; dzChanged(S); return toast('Nothing was left.'); }
  const r = { id: dzId(), t: 'path', c: P[0].c }; dzSetSubs(r, subs); S.doc.objs.splice(Math.min(at, S.doc.objs.length), 0, r); S.sel = [r.id]; dzChanged(S);
}
async function dzContour(S) {
  if (typeof ClipperLib === 'undefined') return; const L = dzObjs(S); if (!L.length) return;
  const v = await askText('Contour distance in mm\n\nA minus number shrinks the outline.', '2'); if (v == null) return; const d = matNum(v); if (!d) return toast('Type a distance, like 2 or -1.5.');
  const C = ClipperLib, made = []; dzPush(S);
  for (const o of L) { const subs = dzToSubs(o); if (!subs) continue; const polys = dzFlatten(subs).filter(p => p.z); if (!polys.length) continue;
    const co = new C.ClipperOffset(2, 0.01 * DZ_CS), sol = new C.Paths(); co.AddPaths(dzToC(polys), C.JoinType.jtRound, C.EndType.etClosedPolygon); co.Execute(sol, d * DZ_CS);
    const out = dzFromC(sol); if (!out.length) continue; const r = { id: dzId(), t: 'path', c: o.c }; dzSetSubs(r, out); S.doc.objs.push(r); made.push(r.id); }
  if (!made.length) { S.undo.pop(); return toast('Contour works on closed shapes.'); }
  S.sel = made; dzChanged(S);
}
function dzAlign(S, how) {
  const L = dzObjs(S); if (!L.length) return; const ref = L.length > 1 ? dzBoxOf(L) : { x: 0, y: 0, w: S.rec.sheet_w, h: S.rec.sheet_h }; dzPush(S);
  const units = new Map(); for (const o of L) { const k = o.g || o.id; if (!units.has(k)) units.set(k, []); units.get(k).push(o); }
  for (const list of units.values()) { const b = dzBoxOf(list); let dx = 0, dy = 0;
    if (how === 'l') dx = ref.x - b.x; if (how === 'r') dx = ref.x + ref.w - b.x - b.w; if (how === 'c') dx = ref.x + ref.w / 2 - b.x - b.w / 2;
    if (how === 't') dy = ref.y - b.y; if (how === 'b') dy = ref.y + ref.h - b.y - b.h; if (how === 'm') dy = ref.y + ref.h / 2 - b.y - b.h / 2;
    for (const o of list) dzMoveObj(o, JSON.parse(JSON.stringify(o)), dx, dy); }
  dzChanged(S);
}
function dzFlip(S, ax) { const L = dzObjs(S); if (!L.length) return; const b = dzBoxOf(L), cx = b.x + b.w / 2, cy = b.y + b.h / 2; dzPush(S);
  for (const o of L) dzScaleObj(o, JSON.parse(JSON.stringify(o)), cx, cy, ax === 'h' ? -1 : 1, ax === 'v' ? -1 : 1); dzChanged(S); }

/* The properties panel, context bar and HUD live in modules/design-ui.js. */

/* ---------- Node editing ---------- */
function dzNodeAct(S, a) {
  const o = dzOne(S); if (!o || o.t !== 'path') return;
  if (a === 'n-all') { S.nodeAll = !S.nodeAll; S.node = null; dzHandles(S); return dzPanel(S); }
  if (a === 'n-simp') { S.simpTol = Math.min(2, (S.simpTol || 0.06) * 1.8); const before = o.subs.reduce((k, x) => k + x.p.length, 0); dzPush(S); dzSetSubs(o, dzSimplifySubs(o.subs, S.simpTol));
    const after = o.subs.reduce((k, x) => k + x.p.length, 0); if (after >= before) { S.undo.pop(); return toast('As simple as it gets at this size.'); } S.node = null; dzChanged(S); return toast(`${before} nodes to ${after}. Tap again for simpler.`); }
  if (a === 'n-rev') { dzPush(S); for (const x of o.subs) x.p = x.p.reverse().map(q => [q[0], q[1], q[4], q[5], q[2], q[3], q[6]]); S.node = null; dzSetSubs(o, o.subs); return dzChanged(S); }
  if (S.nodeAll && ['n-corner', 'n-smooth', 'n-even', 'n-line', 'n-curve'].includes(a)) { dzPush(S);
    for (const x of o.subs) x.p.forEach((n, i) => dzNodeShape(x, i, a)); dzSetSubs(o, o.subs); return dzChanged(S); }
  const sel = S.node; if (!sel && a !== 'n-close') return toast('Tap a node first, or All for every node.');
  if (['n-corner', 'n-even'].includes(a)) { dzPush(S); dzNodeShape(o.subs[sel.si], sel.ni, a); dzSetSubs(o, o.subs); return dzChanged(S); }
  if (a === 'n-join') return dzNodeJoin(S, o, sel);
  const s = o.subs[sel?.si ?? 0], i = sel?.ni ?? 0, n = s.p[i]; dzPush(S);
  const prev = s.p[(i - 1 + s.p.length) % s.p.length], next = s.p[(i + 1) % s.p.length];
  if (a === 'n-del') { if (s.p.length <= 2) { o.subs.splice(sel.si, 1); if (!o.subs.length) { S.doc.objs = S.doc.objs.filter(x => x !== o); S.sel = []; } } else s.p.splice(i, 1); S.node = null; }
  if (a === 'n-line') { n[2] = n[0]; n[3] = n[1]; n[4] = n[0]; n[5] = n[1]; n[6] = 0; }
  if (a === 'n-curve' || a === 'n-smooth') { const dx = (next[0] - prev[0]) / 6, dy = (next[1] - prev[1]) / 6;
    if (a === 'n-curve' && (n[2] !== n[0] || n[4] !== n[0] || n[3] !== n[1] || n[5] !== n[1]) && !n[6]) { /* already curved: make it smooth too */ }
    n[2] = n[0] - dx; n[3] = n[1] - dy; n[4] = n[0] + dx; n[5] = n[1] + dy; n[6] = 1; }
  if (a === 'n-add') { if (!s.z && i === s.p.length - 1) { S.undo.pop(); return toast('That\'s the end node. Pick one before it.'); }
    const b = next, t = 0.5, L = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    const p0 = [n[0], n[1]], p1 = [n[4], n[5]], p2 = [b[2], b[3]], p3 = [b[0], b[1]], a1 = L(p0, p1), a2 = L(p1, p2), a3 = L(p2, p3), b1 = L(a1, a2), b2 = L(a2, a3), m = L(b1, b2);
    n[4] = a1[0]; n[5] = a1[1]; b[2] = a3[0]; b[3] = a3[1]; s.p.splice(i + 1, 0, [m[0], m[1], b1[0], b1[1], b2[0], b2[1], 1]); S.node = { si: sel.si, ni: i + 1 }; }
  if (a === 'n-break') { if (s.z) { s.p = [...s.p.slice(i), ...s.p.slice(0, i), [...n]]; s.z = false; } else if (i > 0 && i < s.p.length - 1) { o.subs.splice(sel.si + 1, 0, { z: false, p: [[...n], ...s.p.slice(i + 1)] }); s.p = s.p.slice(0, i + 1); } S.node = null; }
  if (a === 'n-close') s.z = !s.z;
  if (S.doc.objs.includes(o)) dzSetSubs(o, o.subs); dzChanged(S);
}

/* Corner: handles move on their own. Even: both handles the same length, in line. Line / Curve / Smooth as below. */
function dzNodeShape(s, i, a) {
  const n = s.p[i], cnt = s.p.length, prev = s.p[(i - 1 + cnt) % cnt], next = s.p[(i + 1) % cnt];
  if (a === 'n-corner') { n[6] = 0; return; }
  if (a === 'n-line') { n[2] = n[0]; n[3] = n[1]; n[4] = n[0]; n[5] = n[1]; n[6] = 0; return; }
  const li = Math.hypot(n[2] - n[0], n[3] - n[1]), lo = Math.hypot(n[4] - n[0], n[5] - n[1]);
  let dx = n[4] - n[2], dy = n[5] - n[3]; if (Math.hypot(dx, dy) < 1e-6) { dx = next[0] - prev[0]; dy = next[1] - prev[1]; }
  const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const k1 = a === 'n-even' ? (li + lo) / 2 || Math.hypot(next[0] - prev[0], next[1] - prev[1]) / 6 : li || Math.hypot(n[0] - prev[0], n[1] - prev[1]) / 3;
  const k2 = a === 'n-even' ? k1 : lo || Math.hypot(next[0] - n[0], next[1] - n[1]) / 3;
  n[2] = r2(n[0] - ux * k1); n[3] = r2(n[1] - uy * k1); n[4] = r2(n[0] + ux * k2); n[5] = r2(n[1] + uy * k2); n[6] = 1;
}
/* Join: the picked end node meets the nearest other open end of the same path (its own other end closes it). */
function dzNodeJoin(S, o, sel) {
  const s = o.subs[sel.si]; if (s.z || (sel.ni !== 0 && sel.ni !== s.p.length - 1)) return toast('Pick the end node of an open path.');
  const me = s.p[sel.ni]; let best = null, bd = Infinity;
  o.subs.forEach((x, si) => { if (x.z) return; for (const ni of [0, x.p.length - 1]) { if (si === sel.si && ni === sel.ni) continue; const q = x.p[ni], d = Math.hypot(q[0] - me[0], q[1] - me[1]); if (d < bd) { bd = d; best = { si, ni }; } } });
  if (!best) return toast('Nothing to join to. Combine two paths into one first.');
  dzPush(S); const near = bd < 0.05;
  if (best.si === sel.si) { if (near) { const a = s.p[0], z = s.p.pop(); a[2] = z[2]; a[3] = z[3]; } s.z = true; }
  else { const t = o.subs[best.si], rev = (p) => p.reverse().map(q => [q[0], q[1], q[4], q[5], q[2], q[3], q[6]]);
    const A = sel.ni === 0 ? rev(s.p.slice()) : s.p.slice(), B = best.ni === 0 ? t.p.slice() : rev(t.p.slice());
    if (near) { const e = A.pop(), b0 = B[0]; b0[2] = e[2]; b0[3] = e[3]; }
    s.p = [...A, ...B]; o.subs.splice(best.si, 1); }
  S.node = null; dzSetSubs(o, o.subs); dzChanged(S);
}

/* ---------- Interaction ---------- */
function dzWire(S) {
  const el = S.el, svg = $('#dz-svg', el), st = $('#dz-stage', el), ro = !!S.rec.ghost; let drag = null; const ptrs = new Map();
  const select = (ids, add) => { S.sel = add ? [...new Set([...S.sel, ...ids])] : [...new Set(ids)]; S.node = null; S.nodeAll = false; dzHandles(S); dzPanel(S); };
  const setTool = (t) => { if (S.pen && t !== 'pen') penEnd(); if (S.tool === 'measure' && t !== 'measure') { S.meas = null; dzMeasureDraw(S); }
    S.tool = t; S.node = null; S.cpick = new Set(); $$('.dz-tool', el).forEach(b => b.classList.toggle('on', b.dataset.tool === t)); st.classList.toggle('drawing', !['select', 'node', 'corner'].includes(t)); dzHandles(S); dzPanel(S); };
  const addDrawn = (o) => { dzPush(S); S.doc.objs.push(o); const all = dzSymmetry(S, [o]); S.sel = all.map(x => x.id); dzChanged(S); };
  const penEnd = (close) => { const P = S.pen; S.pen = null; dzPenDraw(S); if (!P || P.p.length < 2) return;
    const o = { id: dzId(), t: 'path', c: S.colour }; dzSetSubs(o, [{ z: !!close, p: P.p }]); addDrawn(o); };
  const pickable = (id) => !S.doc.objs.find(x => x.id === id)?.lock;
  S._penEnd = penEnd;
  const act = async (a, b) => {
    const L = dzObjs(S);
    if (a === 'undo' || a === 'redo') { const from = a === 'undo' ? S.undo : S.redo, to = a === 'undo' ? S.redo : S.undo; if (!from.length) return; to.push(JSON.stringify(S.doc)); S.doc = JSON.parse(from.pop()); S.sel = S.sel.filter(id => S.doc.objs.some(x => x.id === id)); S.node = null; dzChanged(S); }
    if (a === 'fit') { S.moved = false; dzFit(S); }
    if (a === 'export') dzExport(S);
    if (a === 'image') { if (ro) return; dzAddImage(S, await pickFile('image/*')); }
    if (a === 'svg') { if (ro) return; const f = await pickFile('.svg,image/svg+xml'); if (f) dzImportSvg(S, f); }
    if (a === 'morecol') { const d = dialog(`<h2>LightBurn colours</h2><div class="lb-pal">${LB_COLORS.map(([nn, c, nm]) => `<button type="button" data-c="${c}" data-tip="${nn} ${nm}"><span style="background:${c}"></span><small>${nn}</small></button>`).join('')}</div><div class="row end"><button class="btn" data-x>Cancel</button></div>`);
      d.el.addEventListener('click', (e) => { const c = e.target.closest('[data-c]'); if (c) d.close(c.dataset.c); else if (e.target.closest('[data-x]')) d.close(null); }); const c = await d.done; if (c) act('col', { dataset: { c } }); }
    if (a === 'col') { S.colour = b.dataset.c; dzColours(S); if (L.length && !ro) { dzPush(S); for (const o of L) o.c = S.colour; dzChanged(S); } }
    if (a === 'leave') { location.hash = '#design'; return; }
    if (a === 'fold') { S.fold = !S.fold; localStorage.setItem('scs_dz_fold', S.fold ? '1' : '0'); $('#dz-main', el).classList.toggle('folded', S.fold); return; }
    if (a === 'zin' || a === 'zout') { const c = { x: S.view.x + S.view.w / 2, y: S.view.y + S.view.h / 2 }; dzZoom(S, a === 'zin' ? 1 / 1.25 : 1.25, c.x, c.y); return; }
    if (a === 'selall') { select(S.doc.objs.filter(o => !o.lock).map(o => o.id)); return; }
    if (a === 'selnone') { select([]); return; }
    if (a === 'paste' && !ro) { if (!dzClip.length) return toast('Nothing copied yet.'); dzPush(S); const gm = new Map(), ids = [];
      for (const o0 of dzClip) { const c = JSON.parse(JSON.stringify(o0)); c.id = dzId(); if (c.g) { if (!gm.has(c.g)) gm.set(c.g, dzId()); c.g = gm.get(c.g); } dzMoveObj(c, o0, 5 * dzClipN, 5 * dzClipN); S.doc.objs.push(c); ids.push(c.id); }
      dzClipN++; S.sel = ids; dzChanged(S); return; }
    if (a === 'board' && !ro) dzBoardDlg(S);
    if (a === 'kerftest' && !ro) dzKerfTest(S);
    if (a === 'waffle' && !ro) dzWaffle(S);
    if (a === 'unlock' && !ro) { dzPush(S); for (const o of S.doc.objs) delete o.lock; dzChanged(S); }
    if (!L.length || ro) return;
    if (a === 'lock') { dzPush(S); for (const o of L) o.lock = 1; S.sel = []; dzChanged(S); toast('Locked. Unlock from the sheet panel.'); }
    if (a === 'spacex' || a === 'spacey') dzSpace(S, a === 'spacex' ? 'x' : 'y');
    if (a === 'measfit' && S.meas) { const d = Math.hypot(S.meas.b.x - S.meas.a.x, S.meas.b.y - S.meas.a.y); if (!(d > 0)) return;
      const v = matNum(await askText('Make this distance', r2(d) + '')); if (!(v > 0)) return; const k = v / d, B = dzBoxOf(L), byId = new Map(snapL().map(x => [x.id, x]));
      dzPush(S); for (const o of L) dzScaleObj(o, byId.get(o.id), B.x, B.y, k, k); S.meas.b = { x: S.meas.a.x + (S.meas.b.x - S.meas.a.x) * k, y: S.meas.a.y + (S.meas.b.y - S.meas.a.y) * k }; dzChanged(S); }
    if (a === 'cpall') { const o = dzOne(S); if (o?.t !== 'path') return toast('Tap To path first.'); S.cpick = new Set(o.subs.flatMap((s, si) => s.p.map((_, ni) => si + ',' + ni))); dzHandles(S); dzPanel(S); }
    if (a === 'capply') { const o = dzOne(S); if (o?.t !== 'path') return toast('Corners work on paths. Tap To path first.'); if (!S.cpick?.size) return toast('Tap the corners to change first.');
      const r = matNum($('#dz-crad', el)?.value); if (!(r > 0)) return toast('Check the size.'); S.crad = r; S.ctype = $('#dz-ctype', el)?.value || 'round';
      dzPush(S); const n = dzCornerApply(S, o, S.cpick, S.ctype, r); if (!n) { S.undo.pop(); return toast('No sharp corners there.'); } S.cpick = new Set(); dzChanged(S); }
    if (a.startsWith('n-')) return dzNodeAct(S, a);
    if (a.startsWith('p-')) { $$('.dz-menu[open]', el).forEach(m => m.open = false); return dzPartAct(S, a); }
    if (a === 'copy' || a === 'cutclip') { dzClip = JSON.parse(JSON.stringify(L)); dzClipN = 1; if (a === 'copy') return toast(`Copied ${L.length}.`); dzPush(S); S.doc.objs = S.doc.objs.filter(x => !L.includes(x)); S.sel = []; return dzChanged(S); }
    if (a === 'nodeedit') { if (L.some(x => x.t !== 'path' && x.t !== 'text' && x.t !== 'image')) { dzPush(S); const P = dzToPath(S, L); S.sel = P.slice(0, 1).map(x => x.id); dzChanged(S); } else if (L.length > 1) S.sel = [L[0].id]; return setTool('node'); }
    if (a === 'simpobj') { S.tool = 'node'; return dzNodeAct(S, 'n-simp'); }
    if (a === 'combine') { dzPush(S); const P = dzToPath(S, L).filter(x => x.t === 'path'); if (P.length < 2) { S.undo.pop(); return toast('Select two or more shapes.'); }
      const r = { id: dzId(), t: 'path', c: P[0].c }; dzSetSubs(r, P.flatMap(x => JSON.parse(JSON.stringify(x.subs)))); const at = S.doc.objs.indexOf(P[0]);
      S.doc.objs = S.doc.objs.filter(x => !P.includes(x)); S.doc.objs.splice(Math.min(at, S.doc.objs.length), 0, r); S.sel = [r.id]; return dzChanged(S); }
    if (a === 'separate') { dzPush(S); const ids = [];
      for (const o of L) { if (o.t !== 'path' || o.subs.length < 2) { ids.push(o.id); continue; }
        /* holes go with the ring round them; everything else becomes its own path */
        const flat = dzFlatten(o.subs), owner = o.subs.map((s, i) => { if (!s.z) return -1; const pt = flat[i].pts[0]; let best = -1, area = Infinity;
          flat.forEach((f, j) => { if (j === i || !o.subs[j].z || !dzPip(pt, f.pts)) return; const b = dzSubsBox([o.subs[j]]), a2 = b.w * b.h; if (a2 < area) { area = a2; best = j; } }); return best; });
        const depth = (i) => { let d = 0, k = owner[i]; while (k >= 0 && d < 50) { d++; k = owner[k]; } return d; }, groups = new Map();
        o.subs.forEach((s, i) => { const root = depth(i) % 2 === 1 ? owner[i] : i; if (!groups.has(root)) groups.set(root, []); groups.get(root).push(s); });
        const at = S.doc.objs.indexOf(o), made = [...groups.values()].map(subs => { const r = { id: dzId(), t: 'path', c: o.c }; dzSetSubs(r, subs); return r; });
        S.doc.objs.splice(at, 1, ...made); ids.push(...made.map(x => x.id)); }
      S.sel = ids; return dzChanged(S); }
    if (a === 'del') { dzPush(S); S.doc.objs = S.doc.objs.filter(x => !L.includes(x)); S.sel = []; dzChanged(S); }
    if (a === 'dup') { dzPush(S); const gm = new Map(), ids = []; for (const o of L) { const c = JSON.parse(JSON.stringify(o)); c.id = dzId(); if (o.g) { if (!gm.has(o.g)) gm.set(o.g, dzId()); c.g = gm.get(o.g); } dzMoveObj(c, o, 5, 5); S.doc.objs.push(c); ids.push(c.id); } S.sel = ids; dzChanged(S); }
    if (a === 'front' || a === 'back') { dzPush(S); const rest = S.doc.objs.filter(x => !L.includes(x)); S.doc.objs = a === 'front' ? [...rest, ...L] : [...L, ...rest]; dzChanged(S); }
    if (a === 'group' && L.length > 1) { dzPush(S); const g = dzId(); for (const o of L) o.g = g; dzChanged(S); }
    if (a === 'ungroup') { dzPush(S); for (const o of L) delete o.g; dzChanged(S); }
    if (a === 'fliph' || a === 'flipv') dzFlip(S, a === 'fliph' ? 'h' : 'v');
    if (['weld', 'sub', 'int', 'xor'].includes(a)) dzBool(S, a);
    if (a === 'contour') dzContour(S);
    if (a === 'topath') { dzPush(S); const P = dzToPath(S, L); S.sel = P.map(x => x.id); dzChanged(S); }
  };
  el.addEventListener('toggle', (e) => { const d = e.target; if (d.matches?.('.dz-sec')) (S.secs ||= {})[d.dataset.sec] = d.open;
    /* a menu opens under its button but always inside the screen */
    if (d.matches?.('.dz-menu') && d.open) { const r = d.querySelector('summary').getBoundingClientRect(), pop = d.querySelector('.dz-pop');
      pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px'; pop.style.top = Math.min(r.bottom + 4, innerHeight - pop.offsetHeight - 8) + 'px'; } }, true);
  el.addEventListener('click', (e) => { const t = e.target.closest('[data-tool]'); if (t) return setTool(t.dataset.tool);
    const md = e.target.closest('[data-mod]'); if (md) { S.mods[md.dataset.mod] = !S.mods[md.dataset.mod]; md.classList.toggle('on', S.mods[md.dataset.mod]); return; }
    if (!e.target.closest('.dz-menu')) $$('.dz-menu[open]', el).forEach(m => m.open = false);
    const c = e.target.closest('.dz-col[data-c]'); if (c) return act('col', c);
    const al = e.target.closest('[data-al]'); if (al && !ro) return dzAlign(S, al.dataset.al);
    const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a, b); });
  /* Panel edits: sheet settings (data-s) or the one selected object (data-p). */
  const panel = $('#dz-panel', el);
  el.addEventListener('change', async (e) => {
    if (e.target.id === 'dz-lock') { S.lock = e.target.checked; return; }
    if (/^jt-/.test(e.target.id)) { const J = dzJoint(S); if (e.target.id === 'jt-type') J.type = e.target.value; else { const v = matNum(e.target.value); if (v > 0) J[e.target.id === 'jt-w' ? 'w' : 't'] = v; }
      S.doc.board = { ...(S.doc.board || {}), joint: J }; return dzSave(S); }
    const hb = e.target.dataset.hb; if (hb && !ro && S.sel.length > 1) { const v = matNum(e.target.value), L = dzObjs(S), B = dzBoxOf(L); if (v == null) return; dzPush(S);
      const byId = new Map(snapL().map(x => [x.id, x]));
      if (hb === 'x' || hb === 'y') for (const o of L) dzMoveObj(o, byId.get(o.id), hb === 'x' ? v - B.x : 0, hb === 'y' ? v - B.y : 0);
      else { const k = Math.max(0.01, v) / (B[hb] || 1), keep = S.lock !== false; for (const o of L) dzScaleObj(o, byId.get(o.id), B.x, B.y, hb === 'w' || keep ? k : 1, hb === 'h' || keep ? k : 1); }
      return dzChanged(S); }
    const s = e.target.dataset.s, p = e.target.dataset.p || hb, o = dzOne(S); if (ro) return;
    if (s) { if (s === 'name') S.rec.name = e.target.value.trim() || 'Untitled';
      else if (s === 'machine_id') { S.rec.machine_id = +e.target.value || null; S.mach = await dzMachine(S.rec.machine_id); const m = S.mach;
        if (m && +m.bed_w && (m.bed_w !== S.rec.sheet_w || m.bed_h !== S.rec.sheet_h) && await ask(`Use ${m.name}'s bed size, ${r2(m.bed_w)} × ${r2(m.bed_h)} mm, for the sheet?`)) { S.rec.sheet_w = +m.bed_w; S.rec.sheet_h = +m.bed_h; dzFit(S); }
        dzColours(S); }
      else { const v = matNum(e.target.value); if (!(v > 0)) return toast('Check that size.'); S.rec[s] = v; dzFit(S); }
      return dzChanged(S); }
    if (!p || !o) return; dzPush(S);
    if (p === 'text' || p === 'font') { o[p] = e.target.value; if (p === 'text' && !o.text.trim()) o.text = 'Text'; dzTextFit(S, o); return dzChanged(S); }
    const v = matNum(e.target.value); if (v == null) return toast('That isn\'t a number.');
    const o0 = JSON.parse(JSON.stringify(o)), b = dzBounds(o0);
    if (p === 'x' || p === 'y') { if (o.t === 'path') dzMoveObj(o, o0, p === 'x' ? v - o0.x : 0, p === 'y' ? v - o0.y : 0); else o[p] = v; }
    else if (p === 'w' || p === 'h') { const nv = Math.max(0.1, v), cur = o0[p] || 1, k = nv / cur, keep = S.lock !== false && o.t !== 'line';
      if (o.t === 'path') dzScaleObj(o, o0, b.x + b.w / 2, b.y + b.h / 2, p === 'w' || keep ? k : 1, p === 'h' || keep ? k : 1);
      else { const cx = o.x + o.w / 2, cy = o.y + o.h / 2, r = o.h / o.w || 1; if (keep) { if (p === 'w') { o.w = nv; o.h = nv * r; } else { o.h = nv; o.w = nv / r; } } else o[p] = nv;
        if (o.t === 'text') { o.size = r2(o.h / 1.2); o.sx = 1; dzTextFit(S, o); } o.x = r2(cx - o.w / 2); o.y = r2(cy - o.h / 2); } }
    else if (p === 'n') o.n = Math.min(60, Math.max(3, Math.round(v)));
    else if (p === 'inner') o.inner = Math.min(0.95, Math.max(0.05, v / 100));
    else if (p === 'size') { o.size = Math.max(0.5, v); o.sx = 1; dzTextFit(S, o); }
    else o[p] = v;
    if (o.t !== 'path') for (const k of ['x', 'y', 'w', 'h', 'rot']) o[k] = r2(o[k]);
    dzChanged(S);
  });
  /* Pointer: one finger or the mouse uses the tool; two fingers pan and pinch; the wheel zooms.
     In Select, dragging empty space with a mouse draws a selection box; with a finger it pans. */
  st.addEventListener('wheel', (e) => { e.preventDefault(); const p = dzPt(S, e); dzZoom(S, Math.exp(e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
  const snapL = () => JSON.parse(JSON.stringify(dzObjs(S)));
  svg.addEventListener('pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); svg.setPointerCapture(e.pointerId);
    if (ptrs.size === 2) { if (drag?.moved && drag.snap) { S.doc = JSON.parse(drag.snap); dzDraw(S); } drag = { pinch: true }; return; }
    if (ptrs.size > 2) return;
    S._snapPts = null; const raw = dzPt(S, e), h = e.target.closest('[data-h]'), nd = e.target.closest('[data-n]'), g0 = e.target.closest('.dz-o'), g = g0 && pickable(g0.dataset.id) ? g0 : null;
    const p = ['select', 'node', 'corner'].includes(S.tool) ? raw : dzSnapPt(S, raw, null, e);
    if (e.button === 1 || e.button === 2) { drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...S.view } }; return; }
    if (ro) { if (g) select(dzGroupIds(S, g.dataset.id)); drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...S.view } }; return; }
    if (S.tool === 'pen') { const P = S.pen ||= { p: [] }, f = P.p[0];
      if (f && P.p.length > 2 && Math.hypot(p.x - f[0], p.y - f[1]) < 8 * dzPx(S)) { penEnd(true); setTool('select'); return; }
      P.p.push(N(r2(p.x), r2(p.y))); drag = { pen: true, p0: p }; dzPenDraw(S); return; }
    if (S.tool === 'node') {
      if (nd) { const [si, ni, hi] = nd.dataset.n.split(',').map(Number); S.node = { si, ni }; S.nodeAll = false; drag = { node: [si, ni, hi], p0: p, snap: JSON.stringify(S.doc), o0: JSON.parse(JSON.stringify(dzOne(S))) }; dzHandles(S); dzPanel(S); return; }
      if (g) { const o = S.doc.objs.find(x => x.id === g.dataset.id); select([o.id]); if (o.t !== 'path') toast('Tap To path in the panel to edit its nodes.', 2500); return; }
      select([]); drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...S.view } }; return; }
    if (S.tool === 'corner') {
      if (nd) { const [si, ni] = nd.dataset.n.split(',').map(Number), k = si + ',' + ni; S.cpick.has(k) ? S.cpick.delete(k) : S.cpick.add(k); dzHandles(S); dzPanel(S); return; }
      if (g) { const o = S.doc.objs.find(x => x.id === g.dataset.id); S.cpick = new Set(); select([o.id]); if (o.t !== 'path') toast('Tap To path in the panel, then pick its corners.', 2500); return; }
      drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...S.view } }; return; }
    if (S.tool === 'joint') { dzJointAt(S, raw); return; }
    if (S.tool === 'measure') { S.meas = { a: p, b: p }; drag = { meas: true, p0: p }; dzMeasureDraw(S); return; }
    if (S.tool === 'pencil') { drag = { pencil: true, p0: p, pts: [[p.x, p.y]] }; return; }
    if (h && S.sel.length) { const L = snapL(), b = dzOne(S) && dzOne(S).t !== 'path' ? null : dzBoxOf(dzObjs(S)); drag = { h: h.dataset.h, L0: L, box: b, p0: p, snap: JSON.stringify(S.doc) }; return; }
    if (S.tool !== 'select') { drag = { make: S.tool, p0: p }; return; }
    if (g) { const ids = dzGroupIds(S, g.dataset.id);
      if (dzMod(S, e, 'shift')) { const on = ids.every(id => S.sel.includes(id)); select(on ? S.sel.filter(id => !ids.includes(id)) : [...S.sel, ...ids]); }
      else if (!ids.every(id => S.sel.includes(id))) select(ids);
      drag = { move: true, p0: p, L0: snapL(), snap: JSON.stringify(S.doc) }; return; }
    if (e.pointerType === 'mouse') { drag = { box: true, p0: p, add: dzMod(S, e, 'shift') }; if (!dzMod(S, e, 'shift')) select([]); return; }
    if (S.sel.length) select([]);
    drag = { pan: true, sx: e.clientX, sy: e.clientY, v: { ...S.view } };
  });
  svg.addEventListener('pointermove', (e) => {
    const p = dzPt(S, e);
    if (S.tool === 'pen' && S.pen && !drag) return dzPenDraw(S, p);
    if (!ptrs.has(e.pointerId)) return; const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (drag?.pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()], other = [...ptrs.entries()].find(([k]) => k !== e.pointerId)[1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y), d1 = Math.hypot(a.x - b.x, a.y - b.y), k = dzPx(S); S.moved = true;
      S.view.x -= (e.clientX - prev.x) / 2 * k; S.view.y -= (e.clientY - prev.y) / 2 * k;
      const c = dzPt(S, { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }); if (d1 > 0) dzZoom(S, d0 / d1, c.x, c.y); else dzVB(S); return; }
    if (!drag) return;
    if (drag.pan) { S.moved = true; const k = dzPx(S); S.view.x = drag.v.x - (e.clientX - drag.sx) * k; S.view.y = drag.v.y - (e.clientY - drag.sy) * k; dzVB(S); return; }
    drag.moved = drag.moved || Math.hypot(p.x - drag.p0.x, p.y - drag.p0.y) > 2 * dzPx(S); if (!drag.moved) return;
    if (drag.meas) { S.meas.b = dzSnapPt(S, p, null, e); if (dzMod(S, e, 'shift')) { const dx = S.meas.b.x - S.meas.a.x, dy = S.meas.b.y - S.meas.a.y; Math.abs(dx) > Math.abs(dy) ? S.meas.b.y = S.meas.a.y : S.meas.b.x = S.meas.a.x; }
      dzMeasureDraw(S); const t = $('.dz-measbar b', el); if (t) t.textContent = r2(Math.hypot(S.meas.b.x - S.meas.a.x, S.meas.b.y - S.meas.a.y)) + ' mm'; return; }
    if (drag.pencil) { const d = drag; if (d.shape) { if (Math.hypot(p.x - d.pts.at(-1)[0], p.y - d.pts.at(-1)[1]) < 4 * dzPx(S)) return; d.shape = null; }
      d.pts.push([p.x, p.y]); clearTimeout(d.hold); d.hold = setTimeout(() => { if (drag !== d) return; d.shape = dzRecognise(S, d.pts); dzPencilDraw(S, d); }, 550); dzPencilDraw(S, d); return; }
    if (drag.pen) { const n = S.pen.p.at(-1); n[4] = r2(p.x); n[5] = r2(p.y); n[2] = r2(2 * n[0] - p.x); n[3] = r2(2 * n[1] - p.y); n[6] = 1; dzPenDraw(S); return; }
    if (drag.make || drag.box === true) { drag.cur = drag.make ? dzSnapPt(S, p, null, e) : p; dzGhost(S, drag); return; }
    if (drag.node) { const o = dzOne(S), [si, ni, hi] = drag.node, n = o.subs[si].p[ni], n0 = drag.o0.subs[si].p[ni], dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
      if (hi === 0) { for (const j of [0, 2, 4]) { n[j] = r2(n0[j] + dx); n[j + 1] = r2(n0[j + 1] + dy); } }
      else { const j = hi === 1 ? 2 : 4, q = hi === 1 ? 4 : 2; n[j] = r2(n0[j] + dx); n[j + 1] = r2(n0[j + 1] + dy);
        if (n[6] && !dzMod(S, e, 'alt')) { const L = Math.hypot(n0[q] - n0[0], n0[q + 1] - n0[1]), ang = Math.atan2(n[j + 1] - n[1], n[j] - n[0]) + Math.PI; n[q] = r2(n[0] + L * Math.cos(ang)); n[q + 1] = r2(n[1] + L * Math.sin(ang)); } }
      dzSetSubs(o, o.subs); dzRedrawObj(S, o); dzHandles(S); return; }
    const L = dzObjs(S), byId = new Map(drag.L0.map(x => [x.id, x]));
    if (drag.move) { let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (dzMod(S, e, 'shift')) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0; else { S._snapPts = null; [dx, dy] = dzSnapMove(S, drag.L0, dx, dy, e); } for (const o of L) dzMoveObj(o, byId.get(o.id), dx, dy); }
    else if (drag.h === 'rot') { const b = drag.box || dzBounds(drag.L0[0]), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const a0 = Math.atan2(drag.p0.y - cy, drag.p0.x - cx), a1 = Math.atan2(p.y - cy, p.x - cx); let da = (a1 - a0) * 180 / Math.PI;
      const G = dzGrid(S), stp = dzMod(S, e, 'shift') ? 15 : G.snap && !dzMod(S, e, 'alt') ? G.rot : 0;
      if (stp) { const base = drag.box ? 0 : (drag.L0[0].rot || 0); da = Math.round((base + da) / stp) * stp - base; }
      for (const o of L) dzTurnObj(o, byId.get(o.id), cx, cy, da); }
    else if (drag.box) { const B = drag.box, [hx, hy, side] = dzHandleCode(drag.h), ax = hx ? B.x : B.x + B.w, ay = hy ? B.y : B.y + B.h;
      let sx = B.w ? ((p.x - ax) / (hx ? 1 : -1)) / B.w : 1, sy = B.h ? ((p.y - ay) / (hy ? 1 : -1)) / B.h : 1;
      if (side === 'x') sy = 1; else if (side === 'y') sx = 1;
      else if (S.lock !== false && !dzMod(S, e, 'alt')) { const k = Math.max(Math.abs(sx), Math.abs(sy)); sx = sy = Math.max(0.01, k); } sx = Math.max(0.01, sx); sy = Math.max(0.01, sy);
      for (const o of L) dzScaleObj(o, byId.get(o.id), ax, ay, hx ? sx : sx, sy); }
    else { const o = L[0], o0 = drag.L0[0], [hx, hy, side] = dzHandleCode(drag.h), a = (o0.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cx = o0.x + o0.w / 2, cy = o0.y + o0.h / 2;
      const lx = side === 'y' ? 0 : (1 - hx - 0.5) * o0.w, ly = side === 'x' ? 0 : (1 - hy - 0.5) * o0.h, F = { x: cx + lx * ca - ly * sa, y: cy + lx * sa + ly * ca };
      const vx = p.x - F.x, vy = p.y - F.y, dx = vx * ca + vy * sa, dy = -vx * sa + vy * ca, sx = hx ? 1 : -1, sy = hy ? 1 : -1;
      let w = side === 'y' ? o0.w : Math.max(0.5, sx * dx), h = side === 'x' ? o0.h : Math.max(o0.t === 'line' ? 0 : 0.5, sy * dy);
      if (o0.t === 'text' && side) { if (side === 'y') return; const k = w / o0.w; w = o0.w * k; o.sx = r2((o0.sx || 1) * k); }   /* a text side handle stretches it wider or narrower */
      else if (!side && (S.lock !== false && !dzMod(S, e, 'alt') && o0.t !== 'line') || o0.t === 'text') { const r = o0.h / o0.w || 1, k = Math.max(w / o0.w, h / (o0.h || 1)); w = o0.w * k; h = o0.w * k * r; }
      const mx = side === 'y' ? 0 : sx * w / 2, my = side === 'x' ? 0 : sy * h / 2, ncx = F.x + mx * ca - my * sa, ncy = F.y + mx * sa + my * ca;
      o.w = r2(w); o.h = r2(h); o.x = r2(ncx - w / 2); o.y = r2(ncy - h / 2); if (o.t === 'text' && !side) o.size = r2(o0.size * w / o0.w); }
    for (const o of L) dzRedrawObj(S, o); dzHandles(S);
  });
  const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size) return; const d = drag; drag = null; if (!d || d.pinch || d.pan || d.pen) return;
    if (d.meas) { dzPanel(S); return; }
    if (d.pencil) { clearTimeout(d.hold); $('#dz-pen', svg).innerHTML = ''; const o = d.shape || dzPencilFit(S, d.pts); if (o) { addDrawn(o); setTool('pencil'); } return; }
    if (d.make) { $('#dz-ghost', svg)?.remove(); dzMake(S, d.make, d.p0, d.moved ? d.cur : null); setTool('select'); return; }
    if (d.box === true) { $('#dz-ghost', svg)?.remove(); if (!d.moved) return; const x0 = Math.min(d.p0.x, d.cur.x), x1 = Math.max(d.p0.x, d.cur.x), y0 = Math.min(d.p0.y, d.cur.y), y1 = Math.max(d.p0.y, d.cur.y);
      const ids = S.doc.objs.filter(o => !o.lock).filter(o => { const b = dzBounds(o); return b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1; }).flatMap(o => dzGroupIds(S, o.id)); select(ids, d.add); return; }
    if (d.moved && d.snap) { S.undo.push(d.snap); S.redo = []; dzPanel(S); dzSave(S); } };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('dblclick', () => { if (S.tool === 'pen' && S.pen) { S.pen.p.pop(); penEnd(false); setTool('select'); } });
  svg.addEventListener('contextmenu', (e) => e.preventDefault());
  /* Keys (FormaThing's): V select, P pen, A node, O contour, Shift+H / Shift+V flip, Ctrl+G group. */
  const key = (e) => { if (!document.body.contains(svg)) return removeEventListener('keydown', key); if (e.target.matches?.('input, textarea, select') || DlgStack.length) return;
    const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), any = S.sel.length > 0;
    if (S.pen && (k === 'enter' || k === 'escape')) { e.preventDefault(); penEnd(false); setTool('select'); return; }
    if (c && k === 'z') { e.preventDefault(); act(e.shiftKey ? 'redo' : 'undo'); } else if (c && k === 'y') { e.preventDefault(); act('redo'); }
    else if (c && k === 'd') { e.preventDefault(); act('dup'); }
    else if (c && k === 'c' && any) { e.preventDefault(); act('copy'); } else if (c && k === 'x' && any) { e.preventDefault(); act('cutclip'); } else if (c && k === 'v') { e.preventDefault(); act('paste'); }
    else if (c && k === ']') { e.preventDefault(); act('front'); } else if (c && k === '[') { e.preventDefault(); act('back'); }
    else if (!c && (k === '0')) act('fit'); else if (!c && (k === '+' || k === '=')) act('zin'); else if (!c && (k === '-' || k === '_')) act('zout');
    else if (!c && !e.shiftKey && ['t', 'r', 'e', 'l'].includes(k)) setTool({ t: 'text', r: 'rect', e: 'ellipse', l: 'line' }[k]);
    else if (c && k === 'a') { e.preventDefault(); select(S.doc.objs.filter(o => !o.lock).map(o => o.id)); }
    else if (c && k === 'g') { e.preventDefault(); act(e.shiftKey ? 'ungroup' : 'group'); }
    else if (k === 'delete' || k === 'backspace') { if (S.tool === 'node' && S.node) { e.preventDefault(); act('n-del'); } else if (any) { e.preventDefault(); act('del'); } }
    else if (k === 'escape') { setTool('select'); select([]); }
    else if (e.shiftKey && k === 'h') act('fliph'); else if (e.shiftKey && k === 'v') act('flipv');
    else if (!c && !e.shiftKey && k === 'v') setTool('select'); else if (!c && k === 'p') setTool('pen'); else if (!c && k === 'a') setTool('node'); else if (!c && k === 'n') setTool('pencil'); else if (!c && k === 'm') setTool('measure'); else if (!c && k === 'c') setTool('corner'); else if (!c && k === 'j') setTool('joint'); else if (!c && k === 'o' && any) act('contour');
    else if (any && !ro && k.startsWith('arrow')) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; dzPush(S); const dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, dy = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0;
      for (const o of dzObjs(S)) dzMoveObj(o, JSON.parse(JSON.stringify(o)), dx, dy); dzChanged(S); } };
  addEventListener('keydown', key);
  st.addEventListener('dragover', (e) => e.preventDefault());
  st.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); if (!ro) dzAddImage(S, e.dataTransfer.files[0]); });
  st.dataset.drop = '1';
  /* Until you zoom or pan, the sheet stays fitted as the panel and window change size. */
  new ResizeObserver(() => { if (!S.view || !st.clientWidth) return; if (!S.moved) return dzFit(S); S.view.h = S.view.w * st.clientHeight / st.clientWidth; dzVB(S); }).observe(st);
}
function dzGhost(S, d) { const svg = $('#dz-svg', S.el); let g = $('#dz-ghost', svg); if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); g.id = 'dz-ghost'; g.setAttribute('class', 'dz-sel'); svg.appendChild(g); }
  const x = Math.min(d.p0.x, d.cur.x), y = Math.min(d.p0.y, d.cur.y); g.setAttribute('x', x); g.setAttribute('y', y); g.setAttribute('width', Math.abs(d.cur.x - d.p0.x)); g.setAttribute('height', Math.abs(d.cur.y - d.p0.y)); }
function dzTextFit(S, o) {
  const svg = $('#dz-svg', S.el), t = document.createElementNS('http://www.w3.org/2000/svg', 'text'); t.setAttribute('font-family', o.font || 'Inter'); t.setAttribute('font-size', o.size); t.textContent = o.text;
  svg.appendChild(t); const b = t.getBBox(); t.remove(); const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  o.w = r2(Math.max(1, b.width * (o.sx || 1))); o.h = r2(o.size * 1.2); o.x = r2(cx - o.w / 2); o.y = r2(cy - o.h / 2);
}
async function dzMake(S, t, p0, p1) {
  let x, y, w, h, flip = false;
  if (p1) { x = Math.min(p0.x, p1.x); y = Math.min(p0.y, p1.y); w = Math.abs(p1.x - p0.x); h = Math.abs(p1.y - p0.y); flip = (p1.x - p0.x) * (p1.y - p0.y) < 0; }
  else { w = 40; h = t === 'line' ? 0 : 40; x = p0.x - w / 2; y = p0.y - h / 2; }
  const o = { id: dzId(), t: t === 'star' ? 'poly' : t, x: r2(x), y: r2(y), w: r2(Math.max(w, t === 'line' ? 0.5 : 1)), h: r2(Math.max(h, t === 'line' ? 0 : 1)), rot: 0, c: S.colour };
  if (t === 'star') { o.star = 1; o.n = 5; o.inner = 0.45; } if (t === 'poly') o.n = 6; if (t === 'line' && flip) o.flip = 1;
  if (t === 'text') { const s = await askText('Text', ''); if (!s?.trim?.()) return; Object.assign(o, { text: s.trim(), font: 'Inter', size: p1 ? Math.max(2, r2(h / 1.2)) : 10 }); o.w = 1; o.h = 1; dzTextFit(S, o); o.x = r2(p0.x); o.y = r2(p0.y); }
  dzPush(S); S.doc.objs.push(o); S.sel = [o.id]; dzChanged(S);
}

/* Clipboard, shared by every design open in this session. */
let dzClip = [], dzClipN = 1;
