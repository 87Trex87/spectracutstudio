'use strict';
/* Fitting curves to dense outlines, ported from InkForge's drawing board (itself modelled on FormaThing's).
   Combining, contouring, kerf and joints come back from Clipper as hundreds of short straight runs; this turns each
   ring into a few cubic curves. Corners and long straight runs are found first, then each span between them gets one
   cubic, handles solved by least squares and timing corrected by Newton steps, split only where it still strays
   further than the tolerance. Everything is in sheet millimetres. Nodes come back in the board's format:
   [x, y, inX, inY, outX, outY, smooth] with absolute handle positions. */
const DZ_FIT_TOL = 0.03, DZ_FIT_CHORD = 0.025, DZ_FIT_CORNER = Math.cos(28 * Math.PI / 180), DZ_FIT_RUN = 1.5;
const _fs = (a, b) => ({ x: a.x - b.x, y: a.y - b.y }), _fa = (a, b) => ({ x: a.x + b.x, y: a.y + b.y }), _fm = (a, k) => ({ x: a.x * k, y: a.y * k }), _fd = (a, b) => a.x * b.x + a.y * b.y;
const _fn = (v) => { const l = Math.hypot(v.x, v.y); return l < 1e-12 ? { x: 0, y: 0 } : { x: v.x / l, y: v.y / l }; };
const _fAt = (bz, t) => { const m = 1 - t; return { x: m * m * m * bz[0].x + 3 * m * m * t * bz[1].x + 3 * m * t * t * bz[2].x + t * t * t * bz[3].x, y: m * m * m * bz[0].y + 3 * m * m * t * bz[1].y + 3 * m * t * t * bz[2].y + t * t * t * bz[3].y }; };
function _fBez(pts, u, t1, t2) {
  const n = pts.length; let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
  for (let i = 0; i < n; i++) { const t = u[i], m = 1 - t, b0 = m * m * m, b1 = 3 * m * m * t, b2 = 3 * m * t * t, b3 = t * t * t, a1 = _fm(t1, b1), a2 = _fm(t2, b2);
    c00 += _fd(a1, a1); c01 += _fd(a1, a2); c11 += _fd(a2, a2);
    const tmp = _fs(pts[i], { x: pts[0].x * (b0 + b1) + pts[n - 1].x * (b2 + b3), y: pts[0].y * (b0 + b1) + pts[n - 1].y * (b2 + b3) }); x0 += _fd(a1, tmp); x1 += _fd(a2, tmp); }
  const det = c00 * c11 - c01 * c01; let a = 0, b = 0;
  if (Math.abs(det) > 1e-12) { a = (x0 * c11 - x1 * c01) / det; b = (c00 * x1 - c01 * x0) / det; }
  const chord = Math.hypot(pts[n - 1].x - pts[0].x, pts[n - 1].y - pts[0].y);
  if (!(a > 1e-9) || !(b > 1e-9)) a = b = chord / 3;
  a = Math.min(a, chord); b = Math.min(b, chord);   /* a handle longer than the chord lets the curve balloon between samples */
  return [pts[0], _fa(pts[0], _fm(t1, a)), _fa(pts[n - 1], _fm(t2, b)), pts[n - 1]];
}
const _fParam = (pts) => { const u = [0]; for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)); const L = u.at(-1) || 1; return u.map(v => v / L); };
function _fGap(pts, bz, n) {   /* walks the curve itself, to catch a bulge between the sample points */
  let worst = 0;
  for (let k = 1; k < n; k++) { const q = _fAt(bz, k / n); let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy; let t = L < 1e-12 ? 0 : ((q.x - a.x) * vx + (q.y - a.y) * vy) / L; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(q.x - (a.x + vx * t), q.y - (a.y + vy * t)); if (d < best) best = d; }
    if (best > worst) worst = best; }
  return worst;
}
function _fErr(pts, u, bz) {
  let worst = 0, at = Math.floor(pts.length / 2);
  for (let i = 1; i < pts.length - 1; i++) { const q = _fAt(bz, u[i]), d = Math.hypot(q.x - pts[i].x, q.y - pts[i].y); if (d > worst) { worst = d; at = i; } }
  const sag = _fGap(pts, bz, Math.max(24, Math.min(96, pts.length * 2))) - DZ_FIT_CHORD; if (sag > worst) worst = sag;
  return { err: worst, at };
}
const _fRe = (pts, u, bz) => u.map((t, i) => { const m = 1 - t;
  const d1 = { x: 3 * ((bz[1].x - bz[0].x) * m * m + 2 * (bz[2].x - bz[1].x) * m * t + (bz[3].x - bz[2].x) * t * t), y: 3 * ((bz[1].y - bz[0].y) * m * m + 2 * (bz[2].y - bz[1].y) * m * t + (bz[3].y - bz[2].y) * t * t) };
  const d2 = { x: 6 * ((bz[2].x - 2 * bz[1].x + bz[0].x) * m + (bz[3].x - 2 * bz[2].x + bz[1].x) * t), y: 6 * ((bz[2].y - 2 * bz[1].y + bz[0].y) * m + (bz[3].y - 2 * bz[2].y + bz[1].y) * t) };
  const q = _fAt(bz, t), df = { x: q.x - pts[i].x, y: q.y - pts[i].y }, den = d1.x * d1.x + d1.y * d1.y + df.x * d2.x + df.y * d2.y;
  return Math.abs(den) < 1e-12 ? t : Math.max(0, Math.min(1, t - (df.x * d1.x + df.y * d1.y) / den)); });
function _fFit(pts, t1, t2, tol, out, depth) {
  if (pts.length < 2) return;
  if (pts.length === 2) { const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) / 3; out.push([pts[0], _fa(pts[0], _fm(t1, d)), _fa(pts[1], _fm(t2, d)), pts[1]]); return; }
  let u = _fParam(pts), bz = _fBez(pts, u, t1, t2), { err, at } = _fErr(pts, u, bz);
  for (let k = 0; k < 4 && err > tol; k++) { const u2 = _fRe(pts, u, bz), bz2 = _fBez(pts, u2, t1, t2), e2 = _fErr(pts, u2, bz2); if (e2.err >= err) break; u = u2; bz = bz2; err = e2.err; at = e2.at; }
  if (err <= tol || depth > 18) { out.push(bz); return; }
  const tc = _fn(_fs(pts[Math.min(at + 1, pts.length - 1)], pts[Math.max(at - 1, 0)]));
  _fFit(pts.slice(0, at + 1), t1, _fm(tc, -1), tol, out, depth + 1); _fFit(pts.slice(at), tc, t2, tol, out, depth + 1);
}
const _fStraight = (pts, tol) => { const a = pts[0], b = pts.at(-1), vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy;
  return pts.every(q => { let t = L < 1e-12 ? 0 : ((q.x - a.x) * vx + (q.y - a.y) * vy) / L; t = Math.max(0, Math.min(1, t)); return Math.hypot(q.x - (a.x + vx * t), q.y - (a.y + vy * t)) <= tol; }); };
const _fRdp = (pts, eps) => { if (pts.length < 3) return pts.slice(); const a = pts[0], b = pts.at(-1), L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9; let md = 0, mi = 0;
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], d = Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / L; if (d > md) { md = d; mi = i; } }
  return md > eps ? [..._fRdp(pts.slice(0, mi + 1), eps).slice(0, -1), ..._fRdp(pts.slice(mi), eps)] : [a, b]; };

/* One ring or run of points ([x, y] pairs) to the board's nodes. */
function dzFitPts(raw, closed, tol = DZ_FIT_TOL) {
  let pts = []; for (const [x, y] of raw) { const l = pts.at(-1); if (!l || Math.hypot(x - l.x, y - l.y) > 1e-6) pts.push({ x, y }); }
  if (closed && pts.length > 2 && Math.hypot(pts[0].x - pts.at(-1).x, pts[0].y - pts.at(-1).y) < 1e-6) pts.pop();
  const plain = () => pts.map(q => N(r2(q.x), r2(q.y)));
  if (pts.length < (closed ? 4 : 3)) return plain();
  const n = pts.length, turn = new Array(n).fill(1);
  for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) { turn[i] = -1; continue; } turn[i] = _fd(_fn(_fs(pts[i], pts[(i - 1 + n) % n])), _fn(_fs(pts[(i + 1) % n], pts[i]))); }
  const cuts = new Set(); for (let i = 0; i < n; i++) if (turn[i] < DZ_FIT_CORNER) cuts.add(i);
  /* straight runs, judged as runs (several segments, the same way, long enough) so jitter can't fake one */
  const segs = closed ? n : n - 1, ang = [], len = [];
  for (let i = 0; i < segs; i++) { const a = pts[i], b = pts[(i + 1) % n]; ang[i] = Math.atan2(b.y - a.y, b.x - a.x); len[i] = Math.hypot(b.x - a.x, b.y - a.y); }
  const dA = (p, q) => { let d = p - q; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
  for (let i = 0; i < segs;) { let j = i, L = 0;
    while (j - i < segs - 1) { const nx = j + 1; if (!closed && nx >= segs) break; if (turn[(nx) % n] < DZ_FIT_CORNER || dA(ang[nx % segs], ang[i]) > 0.5 * Math.PI / 180) break; L += len[j % segs]; j++; }
    L += len[j % segs]; if (j > i && L > DZ_FIT_RUN) { cuts.add(i % n); cuts.add((j + 1) % n); } i = j + 1; }
  let corners = [...cuts].sort((a, b) => a - b);
  if (closed && corners.length < 2) { const base = corners[0] || 0; corners = [0, 1, 2].map(k => (base + Math.round(k * n / 3)) % n).sort((a, b) => a - b); }
  const out = [], spans = closed ? corners.length : corners.length - 1;
  for (let c = 0; c < spans; c++) { const i0 = corners[c], i1 = corners[(c + 1) % corners.length]; let span = [];
    for (let i = i0; ; i = (i + 1) % n) { span.push(pts[i]); if (i === i1) break; }
    if (span.length < 2) continue; const bz = [];
    if (_fStraight(span, tol)) bz.push([span[0], null, null, span.at(-1)]);
    else { if (span.length > 4) span = _fRdp(span, tol * 0.25); _fFit(span, _fn(_fs(span[1], span[0])), _fn(_fs(span.at(-2), span.at(-1))), tol, bz, 0); }
    bz.forEach((b, k) => out.push({ b, corner: k === 0 && turn[i0] < DZ_FIT_CORNER })); }
  if (!out.length) return plain();
  const nodes = out.map(s => { const p = s.b[0]; return [p.x, p.y, p.x, p.y, p.x, p.y, s.corner ? 0 : 1]; });
  if (!closed) { const e = out.at(-1).b[3]; nodes.push([e.x, e.y, e.x, e.y, e.x, e.y, 0]); }
  out.forEach((s, i) => { const a = nodes[i], b = nodes[(i + 1) % nodes.length]; if (s.b[1]) { a[4] = s.b[1].x; a[5] = s.b[1].y; } if (s.b[2]) { b[2] = s.b[2].x; b[3] = s.b[2].y; } });
  return nodes.map(q => q.map((v, j) => j < 6 ? r2(v) : v));
}
/* Clipper output to fitted sub-paths: what dzFromC hands back to the board. */
const dzFitC = (paths, tol) => paths.filter(p => p.length > 2).map(p => ({ z: true, p: dzFitPts(p.map(q => [q.X / DZ_CS, q.Y / DZ_CS]), true, tol) }));
/* Simplify: each sub-path redrawn through fewer nodes at a looser tolerance. */
function dzSimplifySubs(subs, tol) {
  return subs.map(s => { const f = dzFlatten([s], Math.min(0.02, tol / 4))[0]; if (!f || f.pts.length < 3) return s; const p = dzFitPts(f.pts, s.z, tol); return p.length >= 2 && p.length <= s.p.length ? { z: s.z, p } : s; });
}
