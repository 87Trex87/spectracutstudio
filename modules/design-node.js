'use strict';
/* Node tool, following InkForge's and FormaThing's (both modelled on Affinity Designer 2).
   Picking:  tap a node; Shift or Ctrl + tap adds or takes it away; drag on empty space to box nodes (Shift or Ctrl adds,
             Alt takes away); double-tap a node to switch it between corner and smooth; Ctrl+A picks every node.
   Dragging: a node moves every picked node, handles and all (Shift: 45° steps; Alt: no snapping).
             A handle: a smooth node's other handle stays in line, an even one mirrors it (Shift: 45° steps;
             Alt: it moves on its own and the node becomes a corner; Ctrl: both handles the same length, mirrored).
             The outline: tap to add a node there; drag to bend it (Ctrl: move the segment, both its nodes, as it is).
   Keys:     arrows nudge the picked nodes (1 mm, Shift 10, Alt 0.1); C corner, S smooth, E even, L straight,
             B break, K close, R reverse, J join, Delete; Esc unpicks, then goes back to Select.
   Picks live in S.nsel, a Set of "sub,node". Nodes are [x, y, inX, inY, outX, outY, type]; type 0 corner, 1 smooth,
   2 even (symmetric). */
const dzNK = (si, ni) => si + ',' + ni;
/* The paths the node tool works on. One picked path is itself; several (Shift + tap to add more) are joined into one
   stand-in whose subs carry _own, the id of the path each came from, so every node action works across them all and
   dzNodeSet hands each path back its own subs. Any sub made without _own belongs with the one before it. */
function dzNodeObj(S) { const L = dzObjs(S); if (L.length < 2) return L[0] || null; if (L.some(o => o.t !== 'path')) return null;
  return { id: L[0].id, ids: L.map(o => o.id), t: 'path', multi: true, subs: L.flatMap(o => (o.subs || []).map(x => ({ ...x, _own: o.id }))) }; }
function dzNodeSet(S, o, subs) { if (!o.multi) return dzSetSubs(o, subs); o.subs = subs; const by = new Map(o.ids.map(id => [id, []])); let own = o.ids[0];
  for (const x of subs) { if (x._own && by.has(x._own)) own = x._own; const c = { ...x }; delete c._own; by.get(own).push(c); }
  for (const [id, list] of by) { const ob = S.doc.objs.find(q => q.id === id); if (!ob) continue; if (list.length) dzSetSubs(ob, list); else { S.doc.objs = S.doc.objs.filter(q => q !== ob); S.sel = S.sel.filter(q => q !== id); } } }
function dzNodeRedraw(S, o) { for (const id of o.ids || [o.id]) { const ob = S.doc.objs.find(q => q.id === id); if (ob) dzRedrawObj(S, ob); } }
const dzNPicks = (S) => [...(S.nsel || [])].map(k => k.split(',').map(Number));
const dzHasH = (n, side) => side === 'i' ? (n[2] !== n[0] || n[3] !== n[1]) : (n[4] !== n[0] || n[5] !== n[1]);
const dzSegs = (s) => { const out = [], n = s.p.length; for (let i = 0; i < n - (s.z ? 0 : 1); i++) out.push([i, (i + 1) % n]); return out; };
const dzBezAt = (a, b, t) => { const u = 1 - t, f = (p0, p1, p2, p3) => u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  return { x: f(a[0], a[4], b[2], b[0]), y: f(a[1], a[5], b[3], b[1]) }; };

function dzNodeHandles(S, o, k) {
  const hs = 7 * k, corner = S.tool === 'corner', pick = S.nsel || new Set(); let out = `<path class="dz-sel" d="${dzPathD(o.subs)}" fill="none"/>`;
  o.subs.forEach((s, si) => s.p.forEach((n, ni) => { const on = corner ? !!S.cpick?.has(dzNK(si, ni)) : pick.has(dzNK(si, ni));
    if (!corner && on) for (const [hi, hx, hy] of [[1, n[2], n[3]], [2, n[4], n[5]]]) if (hx !== n[0] || hy !== n[1]) out += `<line class="dz-hl" x1="${n[0]}" y1="${n[1]}" x2="${hx}" y2="${hy}"/><circle class="dz-hd hnd" data-n="${si},${ni},${hi}" cx="${hx}" cy="${hy}" r="${hs * 0.55}"/>`;
    out += n[6] ? `<circle class="dz-hd node ${on ? 'on' : ''}" data-n="${si},${ni},0" cx="${n[0]}" cy="${n[1]}" r="${hs * 0.58}"/>` : `<rect class="dz-hd node ${on ? 'on' : ''}" data-n="${si},${ni},0" x="${n[0] - hs / 2}" y="${n[1] - hs / 2}" width="${hs}" height="${hs}"/>`;
    if (!s.z && (ni === 0 || ni === s.p.length - 1)) out += `<circle class="dz-end" cx="${n[0]}" cy="${n[1]}" r="${hs * 1.05}"/>`; }));
  if (S.nbox) { const b = S.nbox; out += `<rect class="dz-marq" x="${Math.min(b.a.x, b.b.x)}" y="${Math.min(b.a.y, b.b.y)}" width="${Math.abs(b.b.x - b.a.x)}" height="${Math.abs(b.b.y - b.a.y)}"/>`; }
  return out;
}
/* What's under the pointer, nearest first: a handle of a picked node, a node (a few pixels' head start), the outline. */
function dzNodeHit(S, o, p) {
  const k = dzPx(S), pick = S.nsel || new Set(); let near = null; const take = (d, hit) => { if (d < 11 * k && (!near || d < near.d)) near = { d, hit }; };
  o.subs.forEach((s, si) => s.p.forEach((n, ni) => { if (pick.has(dzNK(si, ni))) for (const [side, j] of [['i', 2], ['o', 4]]) if (dzHasH(n, side)) take(Math.hypot(n[j] - p.x, n[j + 1] - p.y), { kind: 'h', si, ni, side }); }));
  o.subs.forEach((s, si) => s.p.forEach((n, ni) => take(Math.max(0, Math.hypot(n[0] - p.x, n[1] - p.y) - 4 * k), { kind: 'n', si, ni })));
  if (near) return near.hit;
  let best = null;
  o.subs.forEach((s, si) => { for (const [i, j] of dzSegs(s)) for (let t = 0.02; t < 1; t += 0.02) { const q = dzBezAt(s.p[i], s.p[j], t), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < 9 * k && (!best || d < best.d)) best = { kind: 'seg', si, i, j, t, d }; } });
  return best;
}
/* A handle moved: a smooth node's other handle turns to stay in line (keeping its length); an even node's mirrors it. */
function dzHandleFollow(n, side, even) {
  const [j, q] = side === 'i' ? [2, 4] : [4, 2], hx = n[j] - n[0], hy = n[j + 1] - n[1], L = Math.hypot(hx, hy); if (L < 1e-9) return;
  if (even || n[6] === 2) { n[q] = r2(n[0] - hx); n[q + 1] = r2(n[1] - hy); return; }
  if (n[6] === 1) { const ol = Math.hypot(n[q] - n[0], n[q + 1] - n[1]); n[q] = r2(n[0] - hx / L * ol); n[q + 1] = r2(n[1] - hy / L * ol); }
}
/* Splits a segment at t (de Casteljau), adding a node; returns its index. */
function dzSplitSeg(s, i, j, t) {
  const a = s.p[i], b = s.p[j], L = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const P0 = [a[0], a[1]], P1 = [a[4], a[5]], P2 = [b[2], b[3]], P3 = [b[0], b[1]], A = L(P0, P1), B = L(P1, P2), C = L(P2, P3), D = L(A, B), E = L(B, C), M = L(D, E);
  const curved = dzHasH(a, 'o') || dzHasH(b, 'i'); a[4] = r2(A[0]); a[5] = r2(A[1]); b[2] = r2(C[0]); b[3] = r2(C[1]);
  s.p.splice(i + 1, 0, [r2(M[0]), r2(M[1]), r2(D[0]), r2(D[1]), r2(E[0]), r2(E[1]), curved ? 1 : 0]); return i + 1;
}
const dz45 = (dx, dy) => { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, r = Math.hypot(dx, dy); return [r * Math.cos(a), r * Math.sin(a)]; };

/* Pointer down in the node tool. Returns the drag to keep, or null. */
function dzNodeDown(S, e, p, ctx) {
  const o = dzNodeObj(S), add = dzMod(S, e, 'shift') || dzMod(S, e, 'ctrl');
  if (!o || o.t !== 'path') {
    if (ctx.g) { const t = S.doc.objs.find(x => x.id === ctx.g.dataset.id); ctx.select([t.id]); if (t.t !== 'path') toast('Tap Edit nodes in the bar above to turn it into nodes.', 2500); return null; }
    return { nbox: true, p0: p, add: false, sub: false };
  }
  S.nsel ||= new Set(); const h = dzNodeHit(S, o, p);
  if (!h) { const ids = o.ids || [o.id];
    if (ctx.g && add) { const id = ctx.g.dataset.id, t = S.doc.objs.find(x => x.id === id); if (t?.t !== 'path') { toast('Only paths can join the node edit. Tap Edit nodes on it first.', 2500); return null; }
      ctx.select(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]); return null; }
    if (ctx.g && !ids.includes(ctx.g.dataset.id)) { const t = S.doc.objs.find(x => x.id === ctx.g.dataset.id); ctx.select([t.id]); return null; }
    return { nbox: true, p0: p, add, sub: dzMod(S, e, 'alt'), empty: !ctx.g, select: ctx.select }; }
  const o0 = JSON.parse(JSON.stringify(o)), snap = JSON.stringify(S.doc);
  if (h.kind === 'h') return { nh: h, p0: p, o0, snap };
  if (h.kind === 'n') { const key = dzNK(h.si, h.ni), now = Date.now();
    if (S._ntap && now - S._ntap.t < 320 && S._ntap.k === key) { S._ntap = null; S.nsel = new Set([key]); dzNodeAct(S, o.subs[h.si].p[h.ni][6] ? 'n-corner' : 'n-smooth'); return null; }
    S._ntap = { t: now, k: key };
    if (add) { S.nsel.has(key) ? S.nsel.delete(key) : S.nsel.add(key); }
    else if (!S.nsel.has(key)) S.nsel = new Set([key]);
    dzHandles(S); dzPanel(S);
    return S.nsel.has(key) ? { nn: h, p0: p, o0, snap } : null; }
  return { nseg: h, p0: p, o0, snap, ctrl: dzMod(S, e, 'ctrl') };
}
/* ---------- Node snapping: a dragged node catches on nodes, on any point of a path, and lines up level or plumb
   with other nodes. With Shift it keeps its 45° line and catches where that line crosses a path or passes a node.
   Its settings are the user's own, kept on this device. ---------- */
function dzNSnap() { let v = {}; try { v = JSON.parse(localStorage.getItem('dzNodeSnap') || '{}'); } catch {} return { on: 1, nodes: 1, paths: 1, line: 1, own: 1, ...v }; }
function dzNSnapSet(v) { localStorage.setItem('dzNodeSnap', JSON.stringify({ ...dzNSnap(), ...v })); }
async function dzNSnapDlg(S) { const N = dzNSnap();
  const d = dialog(`<h2>Node snapping</h2>
    ${toggle('ns-on', 'Snap while dragging nodes', !!N.on, 'Hold Alt to drag freely.')}
    ${toggle('ns-nodes', 'To nodes', !!N.nodes, 'Drop exactly on another node.')}
    ${toggle('ns-paths', 'To paths', !!N.paths, 'Drop anywhere along an outline. With Shift, where the 45° line crosses one.')}
    ${toggle('ns-line', 'Line up with nodes', !!N.line, 'Level or plumb with another node, shown by a guide.')}
    ${toggle('ns-own', 'Include this path', !!N.own, 'Its own other nodes and outline count too.')}
    <div class="row end"><button class="btn" data-x="0">Cancel</button><button class="btn primary" data-x="1">Done</button></div>`);
  d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b) d.close(b.dataset.x === '1'); });
  if (!await d.done) return; const c = (id) => $('#' + id, d.el).checked ? 1 : 0;
  dzNSnapSet({ on: c('ns-on'), nodes: c('ns-nodes'), paths: c('ns-paths'), line: c('ns-line'), own: c('ns-own') }); dzPanel(S); }
/* what the drag of path o (as o0 was) can catch: points, and segments of outlines; the picked nodes and the
   segments touching them are left out, as they move */
function dzNSnapTargets(S, o0, picks) { const N = dzNSnap(), pts = [], segs = [], moving = new Set(picks.map(([si, ni]) => dzNK(si, ni)));
  const mine = new Set(o0.ids || [o0.id]); let ownDone = false;
  for (const ob of S.doc.objs) { const own = mine.has(ob.id); if (own && (!N.own || ownDone)) continue; if (own) ownDone = true; let subs; try { subs = own ? o0.subs : dzToSubs(ob); } catch { continue; } if (!subs) continue;
    const xf = own || ob.t === 'path' ? null : ob; /* shapes other than paths: dzToSubs gives sheet points already */
    subs.forEach((s, si) => { if (s.p.length > 600) return;
      s.p.forEach((n, ni) => { if (!(own && moving.has(dzNK(si, ni)))) pts.push([n[0], n[1]]); });
      if (!N.paths) return;
      for (const [i, j] of dzSegs(s)) { if (own && (moving.has(dzNK(si, i)) || moving.has(dzNK(si, j)))) continue; const a = s.p[i], b = s.p[j], k = 12;
        let q0 = { x: a[0], y: a[1] }; for (let t = 1; t <= k; t++) { const q1 = dzBezAt(a, b, t / k); segs.push([q0.x, q0.y, q1.x, q1.y]); q0 = q1; } } }); }
  return { pts, segs }; }
/* the snapped spot for a node dragged to q; ray: {x, y, ux, uy} when Shift holds it on a line. Returns {x, y, g} */
function dzNSnapAt(S, T, q, ray) { const N = dzNSnap(), tol = 9 * dzPx(S); let best = null, bd = tol;
  const take = (x, y, dd, g) => { if (dd < bd) { bd = dd; best = { x, y, g }; } };
  if (ray) { const { ux, uy } = ray, along = (x, y) => (x - ray.x) * ux + (y - ray.y) * uy;
    if (N.nodes) for (const [x, y] of T.pts) { const t = along(x, y); if (t <= 0) continue; const px = ray.x + ux * t, py = ray.y + uy * t; if (Math.hypot(px - x, py - y) < tol) take(px, py, Math.abs(t - along(q.x, q.y)), ['p', x, y]); }
    if (N.paths) for (const [ax, ay, bx, by] of T.segs) { const ex = bx - ax, ey = by - ay, den = ux * ey - uy * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((ax - ray.x) * ey - (ay - ray.y) * ex) / den, s = ((ax - ray.x) * uy - (ay - ray.y) * ux) / den; if (t > 0 && s >= 0 && s <= 1) take(ray.x + ux * t, ray.y + uy * t, Math.abs(t - along(q.x, q.y)), ['x']); }
    return best; }
  if (N.nodes) for (const [x, y] of T.pts) take(x, y, Math.hypot(x - q.x, y - q.y) * 0.7, ['p', x, y]);
  if (best) return best;
  if (N.paths) for (const [ax, ay, bx, by] of T.segs) { const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey || 1, t = Math.max(0, Math.min(1, ((q.x - ax) * ex + (q.y - ay) * ey) / L2)), x = ax + t * ex, y = ay + t * ey; take(x, y, Math.hypot(x - q.x, y - q.y), ['x']); }
  if (best) return best;
  if (N.line) { let lx = null, ly = null, dx = tol, dy = tol; for (const [x, y] of T.pts) { if (Math.abs(x - q.x) < dx) { dx = Math.abs(x - q.x); lx = [x, y]; } if (Math.abs(y - q.y) < dy) { dy = Math.abs(y - q.y); ly = [x, y]; } }
    if (lx || ly) return { x: lx ? lx[0] : q.x, y: ly ? ly[1] : q.y, g: ['l', lx, ly] }; }
  return null; }
function dzNSnapGuide(S, sn, q) { const h = $('#dz-h', S.el); if (!h || !sn) return; const k = dzPx(S); let out = `<circle class="dz-nsg" cx="${sn.x}" cy="${sn.y}" r="${5 * k}"/>`;
  if (sn.g[0] === 'p') out += `<rect class="dz-nsg" x="${sn.g[1] - 4 * k}" y="${sn.g[2] - 4 * k}" width="${8 * k}" height="${8 * k}"/>`;
  if (sn.g[0] === 'l') { if (sn.g[1]) out += `<line class="dz-nsg" x1="${sn.g[1][0]}" y1="${sn.g[1][1]}" x2="${sn.x}" y2="${sn.y}"/>`; if (sn.g[2]) out += `<line class="dz-nsg" x1="${sn.g[2][0]}" y1="${sn.g[2][1]}" x2="${sn.x}" y2="${sn.y}"/>`; }
  h.insertAdjacentHTML('beforeend', out); }
function dzNodeMove(S, e, p, d) {
  if (d.nbox) { S.nbox = { a: d.p0, b: p }; return dzHandles(S); }
  const o = dzNodeObj(S); if (!o) return; o.subs = JSON.parse(JSON.stringify(d.o0.subs));
  let sn = null;
  if (d.nn) { let q = p; const n0 = d.o0.subs[d.nn.si].p[d.nn.ni], alt = dzMod(S, e, 'alt'), sh = dzMod(S, e, 'shift');
    if (!alt && dzNSnap().on) { d.T ||= dzNSnapTargets(S, d.o0, dzNPicks(S)); let w = { x: n0[0] + p.x - d.p0.x, y: n0[1] + p.y - d.p0.y }, ray = null;
      if (sh) { const [ex, ey] = dz45(w.x - n0[0], w.y - n0[1]), L = Math.hypot(ex, ey); if (L > 1e-6) { ray = { x: n0[0], y: n0[1], ux: ex / L, uy: ey / L }; w = { x: n0[0] + ex, y: n0[1] + ey }; } }
      sn = dzNSnapAt(S, d.T, w, ray); if (sn) q = { x: d.p0.x + sn.x - n0[0], y: d.p0.y + sn.y - n0[1] }; }
    else if (!alt && !sh) { S._snapPts ||= dzSnapPts(S, new Set(o.ids || [o.id])); const s = dzSnapPt(S, { x: n0[0] + p.x - d.p0.x, y: n0[1] + p.y - d.p0.y }, new Set(o.ids || [o.id]), e); q = { x: d.p0.x + s.x - n0[0], y: d.p0.y + s.y - n0[1] }; }
    let dx = q.x - d.p0.x, dy = q.y - d.p0.y; if (sh && !sn) [dx, dy] = dz45(dx, dy);
    for (const [si, ni] of dzNPicks(S)) { const n = o.subs[si]?.p[ni]; if (n) for (const j of [0, 2, 4]) { n[j] = r2(n[j] + dx); n[j + 1] = r2(n[j + 1] + dy); } } }
  else if (d.nh) { const { si, ni, side } = d.nh, n = o.subs[si].p[ni], j = side === 'i' ? 2 : 4, n0 = d.o0.subs[si].p[ni];
    let hx = n0[j] - n0[0] + p.x - d.p0.x, hy = n0[j + 1] - n0[1] + p.y - d.p0.y; if (dzMod(S, e, 'shift')) [hx, hy] = dz45(hx, hy);
    n[j] = r2(n[0] + hx); n[j + 1] = r2(n[1] + hy);
    if (dzMod(S, e, 'alt')) n[6] = 0; else dzHandleFollow(n, side, dzMod(S, e, 'ctrl')); }
  else if (d.nseg) { const { si, i, j } = d.nseg, s = o.subs[si], a = s.p[i], b = s.p[j], dx = p.x - d.p0.x, dy = p.y - d.p0.y;
    if (d.ctrl) { for (const n of [a, b]) for (const q of [0, 2, 4]) { n[q] = r2(n[q] + dx); n[q + 1] = r2(n[q + 1] + dy); } }
    else { const t = Math.max(0.08, Math.min(0.92, d.nseg.t)), u = 1 - t, Nn = 3 * u * u * u * t + 3 * u * t * t * t;   /* the point under the pointer follows it */
      a[4] = r2(a[4] + dx * u / Nn); a[5] = r2(a[5] + dy * u / Nn); b[2] = r2(b[2] + dx * t / Nn); b[3] = r2(b[3] + dy * t / Nn); dzHandleFollow(a, 'o'); dzHandleFollow(b, 'i'); } }
  dzNodeSet(S, o, o.subs); dzNodeRedraw(S, o); dzHandles(S); dzHud(S); dzNSnapGuide(S, sn);
}
function dzNodeUp(S, d) {
  const o = dzNodeObj(S);
  if (d.nbox) { const b = S.nbox; S.nbox = null; if (!o || o.t !== 'path') { dzHandles(S); return; }
    /* a plain tap on empty space lets go of the path */
    if (d.empty && !d.moved && !d.add && !d.sub) { S.nsel = new Set(); return d.select([]); }
    if (!d.add && !d.sub) S.nsel = new Set();
    if (b && d.moved) { const x0 = Math.min(b.a.x, b.b.x), x1 = Math.max(b.a.x, b.b.x), y0 = Math.min(b.a.y, b.b.y), y1 = Math.max(b.a.y, b.b.y);
      o.subs.forEach((s, si) => s.p.forEach((n, ni) => { if (n[0] >= x0 && n[0] <= x1 && n[1] >= y0 && n[1] <= y1) d.sub ? S.nsel.delete(dzNK(si, ni)) : S.nsel.add(dzNK(si, ni)); })); }
    dzHandles(S); return dzPanel(S); }
  if (d.nseg && !d.moved) { dzPush(S); const s = o.subs[d.nseg.si], at = dzSplitSeg(s, d.nseg.i, d.nseg.j, d.nseg.t); S.nsel = new Set([dzNK(d.nseg.si, at)]); dzNodeSet(S, o, o.subs); return dzChanged(S); }
  if (d.moved) { S.undo.push(d.snap); S.redo = []; dzChanged(S); }
}
/* Keys in the node tool; true when handled. */
function dzNodeKey(S, e, k) {
  const o = dzNodeObj(S); if (S.tool !== 'node' || !o || o.t !== 'path') return false; const c = e.ctrlKey || e.metaKey;
  if (c && k === 'a') { dzNodeAct(S, 'n-all'); return true; }
  if (k === 'escape') { if (S.nsel?.size) { S.nsel = new Set(); dzHandles(S); dzPanel(S); return true; } return false; }
  if (k.startsWith('arrow') && S.nsel?.size) { const st = e.shiftKey ? 10 : e.altKey ? 0.1 : 1, dx = k === 'arrowleft' ? -st : k === 'arrowright' ? st : 0, dy = k === 'arrowup' ? -st : k === 'arrowdown' ? st : 0;
    dzPush(S); for (const [si, ni] of dzNPicks(S)) { const n = o.subs[si]?.p[ni]; if (n) for (const j of [0, 2, 4]) { n[j] = r2(n[j] + dx); n[j + 1] = r2(n[j + 1] + dy); } } dzNodeSet(S, o, o.subs); dzChanged(S); return true; }
  if (c || e.altKey) return false;
  const a = { c: 'n-corner', s: 'n-smooth', e: 'n-even', l: 'n-line', b: 'n-break', k: 'n-close', r: 'n-rev', j: 'n-join', delete: 'n-del', backspace: 'n-del' }[k];
  if (!a) return false; dzNodeAct(S, a); return true;
}

/* The node bar's actions, on every picked node (or the whole path where it says so). */
function dzNodeAct(S, a) {
  if (a === 'n-snap') { dzNSnapSet({ on: dzNSnap().on ? 0 : 1 }); return dzPanel(S); }
  if (a === 'n-snapo') return dzNSnapDlg(S);
  const o = dzNodeObj(S); if (!o || o.t !== 'path') return; S.nsel ||= new Set(); const P = dzNPicks(S);
  const done = () => { dzNodeSet(S, o, o.subs); dzChanged(S); };
  if (a === 'n-all') { S.nsel = new Set(o.subs.flatMap((s, si) => s.p.map((_, ni) => dzNK(si, ni)))); dzHandles(S); return dzPanel(S); }
  if (a === 'n-simp') { S.simpTol = Math.min(2, (S.simpTol || 0.06) * 1.8); const before = o.subs.reduce((k, x) => k + x.p.length, 0); dzPush(S); { const own = o.subs.map(x => x._own); dzNodeSet(S, o, dzSimplifySubs(o.subs, S.simpTol).map((x, i) => own[i] ? { ...x, _own: own[i] } : x)); }
    const after = o.subs.reduce((k, x) => k + x.p.length, 0); if (after >= before) { S.undo.pop(); return toast('As simple as it gets at this size.'); } S.nsel = new Set(); dzChanged(S); return toast(`${before} nodes to ${after}. Tap again for simpler.`); }
  if (a === 'n-rev') { const subs = new Set(P.map(q => q[0])); dzPush(S); o.subs.forEach((x, si) => { if (subs.size && !subs.has(si)) return; x.p = x.p.reverse().map(q => { const r = [q[0], q[1], q[4], q[5], q[2], q[3], q[6]]; if (q[7]) r[7] = 1; return r; }); }); S.nsel = new Set(); done(); return toast('Reversed.', 1500); }
  if (a === 'n-close' && !P.length) { const s = o.subs.find(x => !x.z); if (!s) return toast('It is already closed.'); dzPush(S); s.z = true; return done(); }
  if (!P.length) return toast('Pick a node first: tap it, or drag a box round several.');
  if (a === 'n-join') return dzNodeJoin(S, o, P);
  dzPush(S);
  if (['n-corner', 'n-smooth', 'n-even', 'n-line', 'n-curve'].includes(a)) { for (const [si, ni] of P) if (o.subs[si]?.p[ni]) dzNodeShape(o.subs[si], ni, a); return done(); }
  if (a === 'n-del') { const gone = new Set(S.nsel);
    o.subs = o.subs.map((s, si) => ({ z: s.z, p: s.p.filter((_, ni) => !gone.has(dzNK(si, ni))), ...(s._own ? { _own: s._own } : {}) })).filter(s => s.p.length >= (s.z ? 3 : 2));
    S.nsel = new Set(); if (!o.subs.length && !o.multi) { S.doc.objs = S.doc.objs.filter(x => x !== o); S.sel = []; return dzChanged(S); } return done(); }
  if (a === 'n-add') { /* a node halfway along the segment after each picked node */
    const out = new Set(); for (const [si, ni] of P.sort((x, y) => x[0] - y[0] || y[1] - x[1])) { const s = o.subs[si]; if (!s.z && ni >= s.p.length - 1) continue; out.add(dzNK(si, dzSplitSeg(s, ni, (ni + 1) % s.p.length, 0.5))); }
    if (!out.size) { S.undo.pop(); return toast('That is the end node: pick one before it.'); } S.nsel = out; return done(); }
  if (a === 'n-close') { let did = 0; for (const si of new Set(P.map(q => q[0]))) { const s = o.subs[si]; if (s.z || s.p.length < 3) continue; const f = s.p[0], l = s.p.at(-1);
      if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.05) { f[2] = l[2]; f[3] = l[3]; s.p.pop(); } s.z = true; did++; }
    if (!did) { S.undo.pop(); return toast('Pick a node of an open path to close it.'); } S.nsel = new Set(); return done(); }
  if (a === 'n-break') { /* each picked node splits its path there; a closed one opens at the first */
    const out = [];
    o.subs.forEach((s, si) => { let cuts = [...new Set(P.filter(q => q[0] === si).map(q => q[1]))].sort((x, y) => x - y); if (!cuts.length) return out.push(s);
      let p = s.p.map(n => [...n]); const len = p.length;
      if (s.z) { const c = cuts[0]; p = [...p.slice(c), ...p.slice(0, c), [...p[c]]]; const f = p[0], l = p.at(-1); f[2] = f[0]; f[3] = f[1]; l[4] = l[0]; l[5] = l[1]; f[6] = l[6] = 0; cuts = cuts.slice(1).map(i => (i - c + len) % len).sort((x, y) => x - y); }
      let start = 0; for (const i of cuts) { if (i <= start || i >= p.length - 1) continue; const piece = p.slice(start, i + 1).map(n => [...n]), e2 = piece.at(-1); e2[4] = e2[0]; e2[5] = e2[1]; e2[6] = 0;
        out.push({ z: false, p: piece, ...(s._own ? { _own: s._own } : {}) }); p[i] = [...p[i]]; p[i][2] = p[i][0]; p[i][3] = p[i][1]; p[i][6] = 0; start = i; }
      out.push({ z: false, p: p.slice(start), ...(s._own ? { _own: s._own } : {}) }); });
    o.subs = out.filter(s => s.p.length >= 2); S.nsel = new Set(); done(); return toast('Broken apart at the picked nodes.', 1500); }
}
/* Corner: handles move on their own. Smooth: in line. Even: in line and the same length. Straight: no handles. */
function dzNodeShape(s, i, a) {
  const n = s.p[i], cnt = s.p.length, prev = s.p[(i - 1 + cnt) % cnt], next = s.p[(i + 1) % cnt];
  if (a === 'n-corner') { n[6] = 0; return; }
  if (a === 'n-line') { n[2] = n[0]; n[3] = n[1]; n[4] = n[0]; n[5] = n[1]; n[6] = 0; return; }
  const li = Math.hypot(n[2] - n[0], n[3] - n[1]), lo = Math.hypot(n[4] - n[0], n[5] - n[1]);
  let dx = n[4] - n[2], dy = n[5] - n[3]; if (Math.hypot(dx, dy) < 1e-6) { dx = next[0] - prev[0]; dy = next[1] - prev[1]; }
  const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, even = a === 'n-even';
  const k1 = even ? (li + lo) / 2 || Math.hypot(next[0] - prev[0], next[1] - prev[1]) / 6 : li || Math.hypot(n[0] - prev[0], n[1] - prev[1]) / 3;
  const k2 = even ? k1 : lo || Math.hypot(next[0] - n[0], next[1] - n[1]) / 3;
  n[2] = r2(n[0] - ux * k1); n[3] = r2(n[1] - uy * k1); n[4] = r2(n[0] + ux * k2); n[5] = r2(n[1] + uy * k2); n[6] = even ? 2 : 1;
}
/* Join: two picked open ends become one path (ends that touch become one node, otherwise a straight line joins
   them); both ends of one path close it. */
function dzNodeJoin(S, o, P) {
  const isEnd = ([si, ni]) => { const s = o.subs[si]; return s && !s.z && (ni === 0 || ni === s.p.length - 1); };
  if (P.length !== 2 || !P.every(isEnd)) return toast('Pick two open ends to join (the nodes with a ring round them).', 2800);
  dzPush(S); const [[sa, na], [sb, nb]] = P, rev = (p) => p.slice().reverse().map(q => [q[0], q[1], q[4], q[5], q[2], q[3], q[6]]);
  if (sa === sb) { const s = o.subs[sa], f = s.p[0], l = s.p.at(-1); if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 0.05) { f[2] = l[2]; f[3] = l[3]; s.p.pop(); } s.z = true; }
  else { const A = na === 0 ? rev(o.subs[sa].p) : o.subs[sa].p.map(q => [...q]), B = nb === 0 ? o.subs[sb].p.map(q => [...q]) : rev(o.subs[sb].p), t = A.at(-1), h = B[0];
    const merged = Math.hypot(t[0] - h[0], t[1] - h[1]) < 0.05 ? (t[4] = h[4], t[5] = h[5], [...A, ...B.slice(1)]) : [...A, ...B];
    o.subs[sa] = { z: false, p: merged, ...(o.subs[sa]._own ? { _own: o.subs[sa]._own } : {}) }; o.subs.splice(sb, 1); }
  S.nsel = new Set(); dzNodeSet(S, o, o.subs); dzChanged(S); toast(sa === sb ? 'Closed.' : 'Joined into one path.', 1500);
}
