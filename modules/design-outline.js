'use strict';
/* Outlines for things that arrive as something else: text, so a file never depends on the laser computer's fonts, and
   the elements of an imported SVG, so kerf and To path see their true curves. Nodes are in the board's format:
   [x, y, inX, inY, outX, outY, smooth] with absolute handle positions. */

/* ---------- Text ---------- */
/* Browsers don't hand over a font's own curves, so the text is drawn large, its edge is followed between pixels
   (marching squares on the soft edge, good to a small part of a pixel) and the result is fitted with curves. Overlapping
   letters of a script font come out as one outline. Local box coordinates in mm. */
const _txC = new Map();
const dzTextFonts = (objs) => Promise.all(objs.filter(o => o.t === 'text').map(o => document.fonts?.load(`40px "${o.font || 'Inter'}"`, o.text).catch(() => {})));
function dzTextSubs(o) {
  const txt = String(o.text || '').replace(/\s+/g, ' ').trim(), size = +o.size || 10, key = [txt, o.font, size, o.sx || 1].join('|'); if (!txt) return [];
  if (_txC.has(key)) return _txC.get(key);
  const cv = document.createElement('canvas'), font = (px) => `${px}px "${o.font || 'Inter'}"`; let x = cv.getContext('2d', { willReadFrequently: true }); x.font = font(200);
  const m = x.measureText(txt), e = size / 200, pad = size * 0.1, L = (m.actualBoundingBoxLeft || 0) * e + pad, R = (m.actualBoundingBoxRight || m.width) * e + pad, A = (m.actualBoundingBoxAscent || 200) * e + pad, D = (m.actualBoundingBoxDescent || 50) * e + pad;
  const w = L + R, h = A + D, s = Math.min(80, 8000 / w, 8000 / h, Math.sqrt(12e6 / (w * h)));   /* pixels per mm */
  cv.width = Math.ceil(w * s) + 2; cv.height = Math.ceil(h * s) + 2; x = cv.getContext('2d', { willReadFrequently: true }); x.font = font(size * s); x.fillStyle = '#000'; x.fillText(txt, L * s + 1, A * s + 1);
  const sx = o.sx || 1, base = size * 0.8, tol = Math.min(DZ_FIT_TOL, Math.max(0.01, size / 800));
  const subs = dzTraceAlpha(x.getImageData(0, 0, cv.width, cv.height)).map(r => ({ z: true, p: dzFitPts(r.map(([px, py]) => [((px - 1) / s - L) * sx, (py - 1) / s - A + base]), true, tol) })).filter(q => q.p.length > 1);
  cv.width = cv.height = 0; if (_txC.size > 200) _txC.clear(); _txC.set(key, subs); return subs;
}
/* Rings round everything more than half covered, in pixel coordinates. */
function dzTraceAlpha(im) {
  const W = im.width, H = im.height, d = im.data, at = (x, y) => d[(y * W + x) * 4 + 3], next = new Map(), T = 127.5;
  const SEG = { 1: ['LB'], 2: ['BR'], 3: ['LR'], 4: ['RT'], 6: ['BT'], 7: ['LT'], 8: ['TL'], 9: ['TB'], 11: ['TR'], 12: ['RL'], 13: ['RB'], 14: ['BL'] };
  for (let y = 0; y < H - 1; y++) { let i = (y * W) * 4 + 3, l = (d[i] > T ? 2 : 0) | (d[i + W * 4] > T ? 1 : 0);
    for (let x = 0; x < W - 1; x++) { i += 4; const r = (d[i] > T ? 2 : 0) | (d[i + W * 4] > T ? 1 : 0), c = (l & 2 ? 8 : 0) | (r & 2 ? 4 : 0) | (r & 1 ? 2 : 0) | (l & 1); l = r; if (!c || c === 15) continue;
      let S = SEG[c]; if (!S) { const mid = (at(x, y) + at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1)) / 4 > T; S = c === 5 ? (mid ? ['LT', 'RB'] : ['LB', 'RT']) : (mid ? ['TR', 'BL'] : ['TL', 'BR']); }
      const k = { T: 2 * (y * W + x), B: 2 * ((y + 1) * W + x), L: 2 * (y * W + x) + 1, R: 2 * (y * W + x + 1) + 1 };
      for (const q of S) next.set(k[q[0]], k[q[1]]); } }
  /* the point where the edge crosses: even keys lie on a row between two columns, odd ones on a column between two rows */
  const pt = (k) => { const c = k >> 1, x = c % W, y = (c - x) / W, a = at(x, y), b = k & 1 ? at(x, y + 1) : at(x + 1, y), t = (T - a) / (b - a || 1); return k & 1 ? [x + 0.5, y + t + 0.5] : [x + t + 0.5, y + 0.5]; };
  const out = [];
  while (next.size) { const k0 = next.keys().next().value, ring = []; let k = k0; while (next.has(k)) { ring.push(pt(k)); const n = next.get(k); next.delete(k); k = n; }
    if (ring.length < 6) continue;
    /* straighten the pixel noise, in two halves as a ring has no ends */
    let far = 0, fd = 0; ring.forEach((p, i) => { const q = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]); if (q > fd) { fd = q; far = i; } }); if (fd < 1.5) continue;
    const P = ring.map(([px, py]) => ({ x: px, y: py })), a = _fRdp(P.slice(0, far + 1), 0.15), b = _fRdp([...P.slice(far), P[0]], 0.15);
    out.push([...a.slice(0, -1), ...b.slice(0, -1)].map(p => [p.x, p.y])); }
  return out;
}

/* ---------- SVG elements ---------- */
/* A path's d as sub-paths, in its own units. */
function dzReadD(d) {
  const tk = String(d || '').match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [], subs = []; let i = 0, cmd = '', cur = null, x = 0, y = 0, sx = 0, sy = 0, cx = null, cy = null, qx = null, qy = null;
  /* arc flags may run together with the number after them ("0 01.5"): take one digit and put the rest back */
  const num = () => parseFloat(tk[i++]), flag = () => { const t = tk[i]; if (/^[01]./.test(t)) { tk[i] = t.slice(1); return +t[0]; } i++; return +t ? 1 : 0; };
  const open = () => { if (!cur) { cur = { z: false, p: [N(x, y)] }; subs.push(cur); } };
  const line = (X, Y) => { open(); cur.p.push(N(X, Y)); x = X; y = Y; };
  const cubic = (a, b, c, e, X, Y) => { open(); const l = cur.p.at(-1); l[4] = a; l[5] = b; cur.p.push(N(X, Y, c, e)); x = X; y = Y; };
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++]; else if (cmd === 'M') cmd = 'L'; else if (cmd === 'm') cmd = 'l'; else if (!cmd || /z/i.test(cmd)) break;
    const r = cmd === cmd.toLowerCase(), ox = r ? x : 0, oy = r ? y : 0, C = cmd.toUpperCase();
    if (C === 'Z') { if (cur) { cur.z = true; cur = null; } x = sx; y = sy; cx = qx = null; continue; }
    if (i >= tk.length) break;
    if (C === 'M') { x = ox + num(); y = oy + num(); sx = x; sy = y; cur = null; }
    else if (C === 'L') line(ox + num(), oy + num()); else if (C === 'H') line(ox + num(), y); else if (C === 'V') line(x, oy + num());
    else if (C === 'C' || C === 'S') { const a = C === 'C' ? ox + num() : cx == null ? x : 2 * x - cx, b = C === 'C' ? oy + num() : cx == null ? y : 2 * y - cy, c = ox + num(), e = oy + num(), X = ox + num(), Y = oy + num(); cubic(a, b, c, e, X, Y); cx = c; cy = e; qx = null; continue; }
    else if (C === 'Q' || C === 'T') { const a = C === 'Q' ? ox + num() : qx == null ? x : 2 * x - qx, b = C === 'Q' ? oy + num() : qx == null ? y : 2 * y - qy, X = ox + num(), Y = oy + num();
      cubic(x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, X + (a - X) * 2 / 3, Y + (b - Y) * 2 / 3, X, Y); qx = a; qy = b; cx = null; continue; }
    else if (C === 'A') { const rx = Math.abs(num()), ry = Math.abs(num()), ph = num() * Math.PI / 180, la = flag(), sw = flag(), X = ox + num(), Y = oy + num(); if (!rx || !ry) line(X, Y); else dzArc(x, y, rx, ry, ph, la, sw, X, Y).forEach(q => cubic(...q)); }
    else break;
    cx = qx = null;
  }
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
  for (const s of subs) if (s.p.length > 2 && same(s.p[0], s.p.at(-1))) { const l = s.p.at(-1); if (s.z) { s.p.pop(); s.p[0][2] = l[2]; s.p[0][3] = l[3]; } else { s.z = true; s.p.pop(); s.p[0][2] = l[2]; s.p[0][3] = l[3]; } }
  return subs.filter(s => s.p.length > 1);
}
/* An SVG arc as cubics, a quarter turn at most each: [c1x, c1y, c2x, c2y, x, y]. */
function dzArc(x1, y1, rx, ry, ph, la, sw, x2, y2) {
  const c = Math.cos(ph), s = Math.sin(ph), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, u = c * dx + s * dy, v = -s * dx + c * dy; if (!dx && !dy) return [];
  const k = (u * u) / (rx * rx) + (v * v) / (ry * ry); if (k > 1) { rx *= Math.sqrt(k); ry *= Math.sqrt(k); }
  const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * v * v - ry * ry * u * u) / (rx * rx * v * v + ry * ry * u * u))) * (la === sw ? -1 : 1), cu = q * rx * v / ry, cv = -q * ry * u / rx;
  const mx = c * cu - s * cv + (x1 + x2) / 2, my = s * cu + c * cv + (y1 + y2) / 2, a0 = Math.atan2((v - cv) / ry, (u - cu) / rx); let da = Math.atan2((-v - cv) / ry, (-u - cu) / rx) - a0;
  if (sw && da < 0) da += 2 * Math.PI; if (!sw && da > 0) da -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-6)), st = da / n, h = 4 / 3 * Math.tan(st / 4), P = (a, b) => [mx + rx * a * c - ry * b * s, my + rx * a * s + ry * b * c], out = [];
  for (let i = 0; i < n; i++) { const a = a0 + i * st, b = a + st, e = i === n - 1 ? [x2, y2] : P(Math.cos(b), Math.sin(b)); out.push([...P(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)), ...P(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)), ...e]); }
  return out;
}
/* One drawn element's sub-paths, in its own units. */
function dzElSubs(el) {
  const v = (k) => el[k]?.baseVal?.value || 0, t = el.tagName.toLowerCase();
  if (t === 'path') return dzReadD(el.getAttribute('d'));
  if (t === 'line') return [{ z: false, p: [N(v('x1'), v('y1')), N(v('x2'), v('y2'))] }];
  if (t === 'polyline' || t === 'polygon') { const p = [...el.points].map(q => N(q.x, q.y)); return p.length > 1 ? [{ z: t === 'polygon', p }] : []; }
  const oval = (x, y, a, b) => a > 0 && b > 0 ? dzToSubs({ t: 'ellipse', x: x - a, y: y - b, w: 2 * a, h: 2 * b }) : [];
  if (t === 'circle') return oval(v('cx'), v('cy'), v('r'), v('r')); if (t === 'ellipse') return oval(v('cx'), v('cy'), v('rx'), v('ry'));
  if (t !== 'rect') return []; const x = v('x'), y = v('y'), w = v('width'), h = v('height'); if (!(w > 0 && h > 0)) return [];
  const has = (k) => el.hasAttribute(k), rx = Math.min(w / 2, has('rx') ? v('rx') : v('ry')), ry = Math.min(h / 2, has('ry') ? v('ry') : v('rx'));
  return rx > 0 && ry > 0 ? dzReadD(`M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`) : [{ z: true, p: [N(x, y), N(x + w, y), N(x + w, y + h), N(x, y + h)] }];
}
/* Every drawn element of an imported SVG on the board: its place among the elements, colour and sub-paths in sheet mm. */
const DZ_SVG_DRAWN = 'path, rect, circle, ellipse, line, polyline, polygon';
function dzSvgEls(S, o) {
  const root = $(`.dz-o[data-id="${o.id}"] svg`, S.el), svg = $('#dz-svg', S.el); if (!root || !svg) return [];
  const inv = svg.getScreenCTM().inverse(), own = getComputedStyle(root), out = [];
  [...root.querySelectorAll(DZ_SVG_DRAWN)].forEach((el, i) => {
    if (el.closest('defs, clipPath, mask, symbol, marker, pattern')) return; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const m0 = el.getScreenCTM(); if (!m0) return; const m = inv.multiply(m0), F = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
    const subs = dzMapSubs(dzElSubs(el), F); if (!subs.length) return;
    /* the line colour; a shape with only a fill goes by that (black when the file doesn't say). What the board's own page style lends an element isn't the file's */
    const said = (k) => !!el.closest(`[${k}], [style*="${k}"]`) && root.contains(el.closest(`[${k}], [style*="${k}"]`)), real = (k) => cs[k] !== 'none' && (said(k) || cs[k] !== own[k]) ? cs[k] : null;
    const c = real('stroke') || real('fill') || (said('fill') || said('stroke') ? null : '#000000');
    out.push({ i, c: c && /^#|rgb/.test(c) ? dzHex(c) : null, subs });
  });
  return out;
}
/* Kerf on an imported SVG: each closed ring on a cut colour grows, or shrinks when it is a hole, judged against all the
   others in the file, as a hole is often an element of its own. The rest of the file (engraves, text, pictures, open
   lines) stays in the SVG as it came. Gives the objects that take its place, or null when nothing takes kerf. */
const dzSvgCuts = (S, o) => dzSvgEls(S, o).filter(e => e.c && !dzIsFill(S, e.c) && !dzIsScore(S, e.c) && e.subs.some(s => s.z));
function dzKerfSvg(S, o, mm, round = []) {   /* round: the cut rings of everything else on the sheet */
  const E = dzSvgCuts(S, o), C = ClipperLib; if (!E.length) return null;
  const R = E.flatMap((e, k) => e.subs.filter(s => s.z).flatMap(s => { const pts = dzFlatten([s], 0.01)[0]?.pts; return !pts || pts.length < 3 ? [] : [Object.assign(dzRing(o.id, pts), { k, s, score: dzIsScore(S, e.c) })]; })), all0 = [...R.filter(q => !q.score), ...round], got = E.map(() => []);
  for (const r of R) { const hole = dzRingDepth(r, all0) % 2, co = new C.ClipperOffset(2, 0.005 * DZ_CS), sol = new C.Paths();
    co.AddPaths(C.Clipper.SimplifyPolygons(dzToC([r]), C.PolyFillType.pftNonZero), C.JoinType.jtMiter, C.EndType.etClosedPolygon); co.Execute(sol, (hole ? -1 : 1) * mm / 2 * DZ_CS); const f = dzFromC(sol); got[r.k].push(...(f.length ? f : [r.s])); }   /* a slit narrower than the beam stays as drawn */
  const box = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); box.innerHTML = o.markup; const all = [...box.querySelectorAll(DZ_SVG_DRAWN)]; E.forEach(e => all[e.i]?.remove());
  const rest = box.querySelector(DZ_SVG_DRAWN + ', text, image, use') ? [{ ...o, markup: box.innerHTML }] : [];
  return [...rest, ...E.flatMap((e, k) => { const subs = [...got[k], ...e.subs.filter(s => !s.z)]; if (!subs.length) return []; const p = { id: dzId(), t: 'path', c: e.c, ...(o.g ? { g: o.g } : {}) }; dzSetSubs(p, subs); return [p]; })];
}
