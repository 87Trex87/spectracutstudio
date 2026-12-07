'use strict';
/* Design Studio, Phase 4a part 2: grid and snapping, pencil, corner tool, measure, symmetry, touch keys, lock and
   space out. Board settings live in the drawing itself (doc.board), so each design keeps its own grid. */
const dzMod = (S, e, k) => !!(e?.[k + 'Key'] || S.mods?.[k]);
const dzGrid = (S) => ({ step: 10, iso: 0, snap: 0, objs: 1, rot: 15, sym: 'none', symN: 6, ...(S.doc.board || {}) });

/* ---------- Snapping: other shapes' nodes, corners and centres first (within 8 screen px), then the grid ---------- */
function dzSnapPts(S, skip) {
  const out = [];
  for (const o of S.doc.objs) { if (skip?.has(o.id)) continue; const b = dzBounds(o);
    out.push([b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]);
    if (o.t === 'path' && o.subs) for (const s of o.subs) if (s.p.length <= 400) for (const n of s.p) out.push([n[0], n[1]]); }
  return out;
}
function dzGridPt(G, p) {
  if (G.iso) { const s = G.step, h = s * Math.sqrt(3) / 2, j = Math.round(p.y / h), x0 = (j % 2 ? s / 2 : 0); return { x: r2(Math.round((p.x - x0) / s) * s + x0), y: r2(j * h) }; }
  return { x: r2(Math.round(p.x / G.step) * G.step), y: r2(Math.round(p.y / G.step) * G.step) };
}
function dzSnapPt(S, p, skip, e) {
  if (e && dzMod(S, e, 'alt')) return p;
  const G = dzGrid(S), tol = 8 * dzPx(S); let best = null, bd = tol;
  if (G.objs) for (const [x, y] of (S._snapPts ||= dzSnapPts(S, skip))) { const d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; best = { x, y }; } }
  if (best) return best;
  return G.snap ? dzGridPt(G, p) : p;
}
/* A move snaps the selection's corners or centre to a target; the smallest correction wins. */
function dzSnapMove(S, L0, dx, dy, e) {
  const G = dzGrid(S); if ((!G.snap && !G.objs) || dzMod(S, e, 'alt')) return [dx, dy];
  const b = dzBoxOf(L0), skip = new Set(L0.map(o => o.id)); let best = null, bd = Infinity;
  for (const [x, y] of [[b.x, b.y], [b.x + b.w, b.y + b.h], [b.x + b.w / 2, b.y + b.h / 2]]) {
    const q = { x: x + dx, y: y + dy }, s = dzSnapPt(S, q, skip), d = Math.hypot(s.x - q.x, s.y - q.y); if (d > 0 && d < bd) { bd = d; best = [s.x - q.x, s.y - q.y]; } }
  return best ? [dx + best[0], dy + best[1]] : [dx, dy];
}
function dzGridDefs(S) {
  const G = dzGrid(S), W = S.rec.sheet_w, H = S.rec.sheet_h, s = Math.max(0.5, G.step), st = 'fill="none" stroke="#000" stroke-opacity=".08" vector-effect="non-scaling-stroke"';
  if (G.iso) { const h = s * Math.sqrt(3); return `<pattern id="dz-grid" width="${s}" height="${h}" patternUnits="userSpaceOnUse"><path d="M0 0L${s} ${h}M${s} 0L0 ${h}M0 0H${s}M0 ${h / 2}H${s}" ${st}/></pattern>`; }
  return `<pattern id="dz-grid" width="${s}" height="${s}" patternUnits="userSpaceOnUse"><path d="M${s} 0H0V${s}" ${st}/></pattern>`;
}
function dzSymGuide(S) {
  const G = dzGrid(S); if (G.sym === 'none') return ''; const W = S.rec.sheet_w, H = S.rec.sheet_h, cx = W / 2, cy = H / 2, a = 'class="dz-axis"';
  if (G.sym === 'x') return `<line ${a} x1="${cx}" y1="0" x2="${cx}" y2="${H}"/>`;
  if (G.sym === 'xy') return `<line ${a} x1="${cx}" y1="0" x2="${cx}" y2="${H}"/><line ${a} x1="0" y1="${cy}" x2="${W}" y2="${cy}"/>`;
  const n = Math.max(2, G.symN), R = Math.max(W, H); let out = '';
  for (let i = 0; i < n; i++) { const t = -Math.PI / 2 + i * 2 * Math.PI / n; out += `<line ${a} x1="${cx}" y1="${cy}" x2="${cx + R * Math.cos(t)}" y2="${cy + R * Math.sin(t)}"/>`; }
  return out;
}
/* Copies of what was just drawn, about the sheet's centre, grouped with it. */
function dzSymmetry(S, list) {
  const G = dzGrid(S); if (G.sym === 'none' || !list.length) return list; const cx = S.rec.sheet_w / 2, cy = S.rec.sheet_h / 2, g = dzId(), all = [...list];
  const copy = (o, f) => { const c = JSON.parse(JSON.stringify(o)); c.id = dzId(); f(c, o); c.g = g; S.doc.objs.push(c); all.push(c); };
  for (const o of list) { o.g = g;
    if (G.sym === 'x' || G.sym === 'xy') copy(o, (c, o0) => dzScaleObj(c, o0, cx, cy, -1, 1));
    if (G.sym === 'xy') { copy(o, (c, o0) => dzScaleObj(c, o0, cx, cy, 1, -1)); copy(o, (c, o0) => dzScaleObj(c, o0, cx, cy, -1, -1)); }
    if (G.sym === 'radial') for (let i = 1; i < Math.max(2, G.symN); i++) copy(o, (c, o0) => dzTurnObj(c, o0, cx, cy, i * 360 / Math.max(2, G.symN))); }
  return all;
}
async function dzBoardDlg(S) {
  const G = dzGrid(S);
  const d = dialog(`<h2>Grid, snapping and symmetry</h2>
    ${field('Grid', seg('bg-iso', [['0', 'Square'], ['1', 'Isometric']], String(G.iso)))}
    <div class="two">${field('Grid step', `<div class="unit-in"><input class="in" inputmode="decimal" id="bg-step" value="${G.step}"><span>mm</span></div>`)}${field('Turn step', `<div class="unit-in"><input class="in" inputmode="decimal" id="bg-rot" value="${G.rot}"><span>°</span></div>`, 'With snapping on, turning rounds to this. Shift always uses 15°.')}</div>
    ${toggle('bg-snap', 'Snap to the grid', !!G.snap)}${toggle('bg-objs', 'Snap to other shapes', !!G.objs, 'Nodes, corners and centres, within a finger\'s width. Hold Alt to draw freely.')}
    ${field('Symmetry while drawing', `<select class="in" id="bg-sym">${[['none', 'None'], ['x', 'Mirror left and right'], ['xy', 'Mirror both ways'], ['radial', 'Radial']].map(([k, l]) => `<option value="${k}" ${k === G.sym ? 'selected' : ''}>${l}</option>`).join('')}</select>`, 'Pen and pencil strokes are copied about the middle of the sheet, as one group.')}
    <div id="bg-n" ${G.sym === 'radial' ? '' : 'hidden'}>${field('Radial copies', `<input class="in" inputmode="numeric" id="bg-symn" value="${G.symN}">`)}</div>
    <div class="row end"><button class="btn" data-x="0">Cancel</button><button class="btn primary" data-x="1">Done</button></div>`);
  let iso = String(G.iso); d.el.addEventListener('seg', (e) => { iso = e.detail; });
  d.el.addEventListener('change', (e) => { if (e.target.id === 'bg-sym') $('#bg-n', d.el).hidden = e.target.value !== 'radial'; });
  d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b) d.close(b.dataset.x === '1'); });
  if (!await d.done) return;
  S.doc.board = { step: Math.max(0.5, matNum($('#bg-step', d.el).value) || 10), iso: +iso, snap: $('#bg-snap', d.el).checked ? 1 : 0, objs: $('#bg-objs', d.el).checked ? 1 : 0,
    rot: Math.max(1, matNum($('#bg-rot', d.el).value) || 15), sym: $('#bg-sym', d.el).value, symN: Math.min(36, Math.max(2, Math.round(matNum($('#bg-symn', d.el).value) || 6))) };
  dzChanged(S);
}

/* ---------- Pencil: freehand, fitted to an editable outline; hold still to snap to a shape ---------- */
function dzRdp(pts, eps) {
  if (pts.length < 3) return pts.slice(); const [a, b] = [pts[0], pts.at(-1)]; let md = 0, mi = 0;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], d = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L; if (d > md) { md = d; mi = i; } }
  return md > eps ? [...dzRdp(pts.slice(0, mi + 1), eps).slice(0, -1), ...dzRdp(pts.slice(mi), eps)] : [a, b];
}
function dzPencilFit(S, pts) {
  const k = dzPx(S), closed = pts.length > 10 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 12 * k;
  let q = dzRdp(pts, 1.5 * k); if (closed && q.length > 2) q.pop(); if (q.length < 2) return null;
  const n = q.length, nodes = q.map(([x, y]) => N(r2(x), r2(y)));
  for (let i = 0; i < n; i++) { if (!closed && (i === 0 || i === n - 1)) continue;
    const p = q[(i - 1 + n) % n], c = q[i], nx = q[(i + 1) % n], u = [c[0] - p[0], c[1] - p[1]], v = [nx[0] - c[0], nx[1] - c[1]];
    const cos = (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1); if (cos < 0.5) continue;   /* a sharp turn stays a corner */
    const tx = (nx[0] - p[0]) / 6, ty = (nx[1] - p[1]) / 6, l1 = Math.hypot(...u), l2 = Math.hypot(...v), T = Math.hypot(tx, ty) || 1;
    nodes[i] = [r2(c[0]), r2(c[1]), r2(c[0] - tx / T * l1 / 3), r2(c[1] - ty / T * l1 / 3), r2(c[0] + tx / T * l2 / 3), r2(c[1] + ty / T * l2 / 3), 1]; }
  const o = { id: dzId(), t: 'path', c: S.colour }; dzSetSubs(o, [{ z: closed, p: nodes }]); return o;
}
/* What a held stroke looks like: a line, circle, triangle, box or polygon. */
function dzRecognise(S, pts) {
  if (pts.length < 6) return null; const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, diag = Math.hypot(w, h) || 1;
  const closed = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < diag * 0.2, base = { id: dzId(), c: S.colour, rot: 0 };
  if (!closed) { const q = dzRdp(pts, diag * 0.08); if (q.length !== 2) return null; const o = { ...base, t: 'path' }; dzSetSubs(o, [{ z: false, p: [N(r2(q[0][0]), r2(q[0][1])), N(r2(q[1][0]), r2(q[1][1]))] }]); return o; }
  const cx = xs.reduce((a, b) => a + b) / pts.length, cy = ys.reduce((a, b) => a + b) / pts.length, R = pts.map(p => Math.hypot((p[0] - cx) / (w || 1), (p[1] - cy) / (h || 1)));
  const m = R.reduce((a, b) => a + b) / R.length, sd = Math.sqrt(R.reduce((a, b) => a + (b - m) ** 2, 0) / R.length);
  if (sd / m < 0.09) return { ...base, t: 'ellipse', x: r2(x0), y: r2(y0), w: r2(w), h: r2(h) };
  let q = dzRdp(pts, diag * 0.07); if (Math.hypot(q[0][0] - q.at(-1)[0], q[0][1] - q.at(-1)[1]) < diag * 0.2) q = q.slice(0, -1);
  if (q.length < 3 || q.length > 8) return null;
  const axis = q.length === 4 && q.every((p, i) => { const n = q[(i + 1) % 4], a = Math.abs(Math.atan2(n[1] - p[1], n[0] - p[0]) * 180 / Math.PI) % 90; return a < 12 || a > 78; });
  if (axis) return { ...base, t: 'rect', x: r2(x0), y: r2(y0), w: r2(w), h: r2(h) };
  const o = { ...base, t: 'path' }; dzSetSubs(o, [{ z: true, p: q.map(([x, y]) => N(r2(x), r2(y))) }]); return o;
}
function dzPencilDraw(S, d) {
  const g = $('#dz-pen', S.el); if (!g) return;
  if (d.shape) { g.innerHTML = `<g transform="${dzTf(d.shape)}">${dzShape(S, d.shape)}</g>`; return; }
  g.innerHTML = `<polyline points="${d.pts.map(p => p.map(r2).join(',')).join(' ')}" fill="none" stroke="${esc(S.colour)}" vector-effect="non-scaling-stroke" stroke-width="1.5"/>`;
}

/* ---------- Corner tool: round, chamfer or notch the picked corners of a path ---------- */
function dzCornerApply(S, o, picks, type, r) {
  let done = 0; const bySub = new Map();
  for (const k of picks) { const [si, ni] = k.split(',').map(Number); if (!bySub.has(si)) bySub.set(si, []); bySub.get(si).push(ni); }
  for (const [si, list] of bySub) { const s = o.subs[si]; if (!s) continue;
    for (const i of list.sort((a, b) => b - a)) { const n = s.p[i], cnt = s.p.length; if (!s.z && (i === 0 || i === cnt - 1)) continue;
      const pv = s.p[(i - 1 + cnt) % cnt], nx = s.p[(i + 1) % cnt];
      const d1 = n[2] !== n[0] || n[3] !== n[1] ? [n[2] - n[0], n[3] - n[1]] : [pv[0] - n[0], pv[1] - n[1]], d2 = n[4] !== n[0] || n[5] !== n[1] ? [n[4] - n[0], n[5] - n[1]] : [nx[0] - n[0], nx[1] - n[1]];
      const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (!l1 || !l2) continue; const u1 = [d1[0] / l1, d1[1] / l1], u2 = [d2[0] / l2, d2[1] / l2];
      const th = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]))); if (th < 0.02 || th > Math.PI - 0.02) continue;
      const room = 0.49 * Math.min(Math.hypot(pv[0] - n[0], pv[1] - n[1]), Math.hypot(nx[0] - n[0], nx[1] - n[1]));
      let dd = type === 'round' ? r / Math.tan(th / 2) : r; dd = Math.min(dd, room);
      const A = [n[0] + u1[0] * dd, n[1] + u1[1] * dd], B = [n[0] + u2[0] * dd, n[1] + u2[1] * dd]; let rep;
      if (type === 'round') { const rad = dd * Math.tan(th / 2), hl = 4 / 3 * Math.tan((Math.PI - th) / 4) * rad;
        rep = [[A[0], A[1], A[0], A[1], A[0] - u1[0] * hl, A[1] - u1[1] * hl, 0], [B[0], B[1], B[0] - u2[0] * hl, B[1] - u2[1] * hl, B[0], B[1], 0]]; }
      else if (type === 'chamfer') rep = [N(A[0], A[1]), N(B[0], B[1])];
      else { const C = [A[0] + u2[0] * dd, A[1] + u2[1] * dd]; rep = [N(A[0], A[1]), N(C[0], C[1]), N(B[0], B[1])]; }
      s.p.splice(i, 1, ...rep.map(q => q.map((v, j) => j < 6 ? r2(v) : v))); done++; } }
  dzSetSubs(o, o.subs); return done;
}

/* ---------- Measure ---------- */
function dzMeasureDraw(S) {
  const g = $('#dz-pen', S.el), m = S.meas; if (!g) return; if (!m) { g.innerHTML = ''; return; }
  const k = dzPx(S), d = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
  g.innerHTML = `<line class="dz-meas" x1="${m.a.x}" y1="${m.a.y}" x2="${m.b.x}" y2="${m.b.y}"/><circle class="dz-meas-p" cx="${m.a.x}" cy="${m.a.y}" r="${3 * k}"/><circle class="dz-meas-p" cx="${m.b.x}" cy="${m.b.y}" r="${3 * k}"/>
    <text class="dz-meas-t" x="${(m.a.x + m.b.x) / 2}" y="${(m.a.y + m.b.y) / 2 - 6 * k}" font-size="${13 * k}">${r2(d)} mm</text>`;
}

/* ---------- Space out, lock ---------- */
function dzSpace(S, ax) {
  const units = new Map(); for (const o of dzObjs(S)) { const k = o.g || o.id; if (!units.has(k)) units.set(k, []); units.get(k).push(o); }
  const U = [...units.values()].map(list => ({ list, b: dzBoxOf(list) })); if (U.length < 3) return toast('Select three or more to space out.');
  const pos = ax === 'x' ? 'x' : 'y', len = ax === 'x' ? 'w' : 'h'; U.sort((a, b) => a.b[pos] - b.b[pos]);
  const start = U[0].b[pos], end = U.at(-1).b[pos] + U.at(-1).b[len], gap = (end - start - U.reduce((a, u) => a + u.b[len], 0)) / (U.length - 1);
  dzPush(S); let at = start;
  for (const u of U) { const dv = at - u.b[pos]; for (const o of u.list) dzMoveObj(o, JSON.parse(JSON.stringify(o)), ax === 'x' ? dv : 0, ax === 'x' ? 0 : dv); at += u.b[len] + gap; }
  dzChanged(S);
}

/* ---------- Touch keys: sticky Shift, Ctrl and Alt for a pen or a phone ---------- */
function dzKeysBar(S) {
  const st = $('#dz-stage', S.el); let bar = $('.dz-keys', st);
  if (bar) { bar.remove(); S.mods = {}; return; }
  S.mods = {}; bar = document.createElement('div'); bar.className = 'dz-keys';
  bar.innerHTML = [['shift', 'Shift', 'Straight moves, 15° turns, add to the selection'], ['ctrl', 'Ctrl', ''], ['alt', 'Alt', 'Free resize, no snapping, one handle at a time']].map(([k, l, t]) => `<button type="button" data-mod="${k}" ${t ? `data-tip="${t}"` : ''}>${l}</button>`).join('');
  bar.addEventListener('click', (e) => { const b = e.target.closest('[data-mod]'); if (!b) return; S.mods[b.dataset.mod] = !S.mods[b.dataset.mod]; b.classList.toggle('on', S.mods[b.dataset.mod]); });
  st.appendChild(bar);
}
