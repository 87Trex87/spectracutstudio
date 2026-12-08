'use strict';
/* Module: design-asm (build 34). Assemble: a split screen over the design, a mind map of its parts on one side and
   the 3D view on the other. Every closed shape on the board is a card showing its flat outline. Give a card a type
   (Floor, Wall, Lid, Door, Divider, Other), then drag from one of its edges to an edge of another card: the second
   part folds up off the first one's edge in 3D, the way a box goes together. Click an edge to set its joint; click a
   link to set its fold angle and nudge it along, up or in. Clicking a part in 3D picks its card.
   Edges are the sides of a part's convex hull, so a finger-jointed side is one edge, measured over the fingertips.
   A linked part's hull edge sits on the other's hull edge at its outside face, the part standing in from it by the
   sheet thickness: how finger-jointed panels meet. A Slots edge sets the part in to the row of slots beside that
   edge; a Plain edge stands it on top. Saved in the design as doc.asm = { T, cards: { id: { x, y, type, opens,
   j: { edge: joint } } }, links: [{ a: [id, edge], b: [id, edge], ang, ox, oy, oz, flip }] }. */
const DZ_ASM_TYPES = [['floor', 'Floor', 'Lies flat: the walls stand up off its edges'], ['wall', 'Wall', 'Stands up off the edge it is linked to'],
  ['lid', 'Lid', 'Closes the top, and opens in the 3D view'], ['door', 'Door', 'Swings open on the edge it is linked to'],
  ['divider', 'Divider', 'An inside wall, often pushed into slots'], ['other', 'Other', 'Any other part']];
const DZ_ASM_JOINTS = [['fingers', 'Fingers', 'Finger joint: the parts meet at their outside faces'], ['slots', 'Slots', 'The other part goes into the slots beside this edge'],
  ['tabs', 'Tabs', 'Tabs that push into slots in the other part'], ['plain', 'Plain', 'A flat edge: the other part stands on top of it']];
const DZ_ASM_OPENS = [['hinged', 'Hinged', 'Swings up on the edge it is linked to'], ['lift', 'Lift-off', 'Lifts straight off'], ['slide', 'Slide', 'Slides out, away from the edge it is linked to']];
const DZ_ASM_COL = { floor: '#3f7cac', wall: '#e89a45', lid: '#1fb5a8', door: '#b8473a', divider: '#8e6bbf', other: '#8a8f94' };
const DZ_ASM_JCOL = { fingers: '#e89a45', slots: '#3f7cac', tabs: '#8e6bbf', plain: '#c9ccd0' };
const DZ_ASM_CW = 150, DZ_ASM_CH = 124;

/* A part's flat geometry: its closed rings moved to start at 0,0 (y down, as drawn), and its edges. */
function dzAsmGeo(o) { const subs = dzToSubs(o); if (!subs) return null;
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  const rings = dzFlatten(subs, 0.2).filter(r => r.z && r.pts.length > 2).map(r => r.pts).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  if (!rings.length || Math.abs(area(rings[0])) < 1) return null;
  const xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const R = rings.map(r => r.map(([x, y]) => ({ x: x - x0, y: y - y0 })));
  /* the convex hull, then its sides, with near-straight corners merged and the short chamfers left out */
  const P = R[0].slice().sort((a, b) => a.x - b.x || a.y - b.y), cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), lo = [], up = [];
  for (const p of P) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  let H = lo.slice(0, -1).concat(up.slice(0, -1));
  for (let k = 0; k < 3; k++) H = H.filter((p, i) => { const a = H[(i - 1 + H.length) % H.length], b = H[(i + 1) % H.length], u = Math.hypot(p.x - a.x, p.y - a.y), v = Math.hypot(b.x - p.x, b.y - p.y);
    return !(u && v) ? false : Math.abs(cr(a, p, b)) / (u * v) > 0.02; });
  /* a notched corner leaves a short slanted side between two long ones: the corner squared off again, where they meet */
  for (let guard = 0; guard < 64 && H.length > 3; guard++) { const n = H.length, len = (i) => { i = ((i % n) + n) % n; return Math.hypot(H[(i + 1) % n].x - H[i].x, H[(i + 1) % n].y - H[i].y); };
    let best = null;
    for (let i = 0; i < n; i++) for (let k = 1; k <= 3 && k <= n - 3; k++) { let run = 0, ok = true;
      for (let m = 0; m < k; m++) { const L = len(i + m); run += L; if (!(L * 2.5 < len(i - 1) && L * 2.5 < len(i + k))) ok = false; }
      if (ok && (!best || run < best.run)) best = { i, k, run }; }
    if (!best) break;
    const R = H.slice(best.i).concat(H.slice(0, best.i)), p0 = R[n - 1], p1 = R[0], p2 = R[best.k], p3 = R[(best.k + 1) % n];
    const d1 = { x: p1.x - p0.x, y: p1.y - p0.y }, d2 = { x: p3.x - p2.x, y: p3.y - p2.y }, den = d1.x * d2.y - d1.y * d2.x;
    if (Math.abs(den) < 0.5 * Math.hypot(d1.x, d1.y) * Math.hypot(d2.x, d2.y)) break;
    const t = ((p2.x - p0.x) * d2.y - (p2.y - p0.y) * d2.x) / den, X = { x: p0.x + d1.x * t, y: p0.y + d1.y * t };
    if (Math.hypot(X.x - p1.x, X.y - p1.y) > best.run * 3) break;
    H = [X, ...R.slice(best.k + 1)]; }
  let E = H.map((a, i) => { const b = H[(i + 1) % H.length]; return { a, b, L: Math.hypot(b.x - a.x, b.y - a.y) }; });
  const big = Math.max(...E.map(e => e.L)); E = E.filter(e => e.L >= big * 0.12);
  if (E.length > 16) { const cut = E.map(e => e.L).sort((a, b) => b - a)[15]; E = E.filter(e => e.L >= cut).slice(0, 16); }
  const c = H.reduce((s, p) => ({ x: s.x + p.x / H.length, y: s.y + p.y / H.length }), { x: 0, y: 0 });
  return { rings: R, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, edges: E, c }; }
const dzAsmBlank = () => ({ T: 3, cards: {}, links: [] });
const dzAsmDoc = (S) => S.doc.asm || (S._asmTmp ||= dzAsmBlank());
const dzAsmName = (S, o, i) => o.name || `Part ${i + 1}`;
/* The parts the map shows: every object with a closed outline, in board order. */
function dzAsmParts(S) { const W = S._asmGeo ||= new WeakMap(), out = [];
  S.doc.objs.forEach((o) => { if (o.t === 'text' || o.t === 'image') return; let g = W.get(o); if (g === undefined) { g = dzAsmGeo(o); W.set(o, g); } if (g) out.push({ o, g, id: o.id, i: out.length }); });
  return out; }
function dzAsmCard(A, p) { const c = A.cards[p.id] || {}; return { x: c.x ?? (p.i % 4) * 180 + 10, y: c.y ?? Math.floor(p.i / 4) * 160 + 10, type: c.type || 'other', opens: c.opens || 'hinged', j: c.j || {} }; }
/* Where a card draws its outline: the scale and the corner of the drawing inside the card. */
function dzAsmFit(g) { const k = Math.min((DZ_ASM_CW - 16) / (g.w || 1), (DZ_ASM_CH - 36) / (g.h || 1)); return { k, ox: 8 + (DZ_ASM_CW - 16 - g.w * k) / 2, oy: 28 + (DZ_ASM_CH - 36 - g.h * k) / 2 }; }
function dzAsmEdgePt(A, p, e) { const c = dzAsmCard(A, p), f = dzAsmFit(p.g), E = p.g.edges[e]; if (!E) return null;
  const mx = (E.a.x + E.b.x) / 2, my = (E.a.y + E.b.y) / 2, L = E.L || 1; let nx = (E.b.y - E.a.y) / L, ny = -(E.b.x - E.a.x) / L;
  if ((p.g.c.x - mx) * nx + (p.g.c.y - my) * ny > 0) { nx = -nx; ny = -ny; }
  return { x: c.x + f.ox + mx * f.k, y: c.y + f.oy + my * f.k, nx, ny }; }

/* ---------- 3D: the parts folded together along their links ---------- */
function dzAsmSlotInset(g, ei, T) { const E = g.edges[ei], L = E.L || 1, fx = (E.b.x - E.a.x) / L, fy = (E.b.y - E.a.y) / L; let nx = -fy, ny = fx;
  if ((g.c.x - E.a.x) * nx + (g.c.y - E.a.y) * ny < 0) { nx = -nx; ny = -ny; }
  const ds = [];
  for (const r of g.rings.slice(1)) { const c = r.reduce((s, p) => ({ x: s.x + p.x / r.length, y: s.y + p.y / r.length }), { x: 0, y: 0 }), rx = c.x - E.a.x, ry = c.y - E.a.y, along = rx * fx + ry * fy, d = rx * nx + ry * ny;
    if (along < 0 || along > L || d <= 0 || d > Math.max(6 * T, 0.3 * Math.min(g.w, g.h))) continue;
    const ext = (ux, uy) => { const v = r.map(p => p.x * ux + p.y * uy); return Math.max(...v) - Math.min(...v); };
    if (ext(fx, fy) >= ext(nx, ny)) ds.push(d); }
  if (!ds.length) return T; ds.sort((a, b) => a - b); return Math.max(0, ds[Math.floor(ds.length / 2)] - T / 2); }
function dzAsmModel(S) { const A = dzAsmDoc(S), parts = dzAsmParts(S), T = +A.T || 3, by = new Map(parts.map(p => [p.id, p]));
  if (!parts.length) return { error: 'There are no closed shapes on the board to assemble.' };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), links = (A.links || []).filter(l => by.get(l.a[0])?.g.edges[l.a[1]] && by.get(l.b[0])?.g.edges[l.b[1]] && l.a[0] !== l.b[0]);
  const placed = new Map(), out = [];
  const tf = (m, q) => V3(q.x, q.y, 0).applyMatrix4(m);
  const put = (p, m, n, extra = {}) => { placed.set(p.id, { m, n }); out.push({ id: p.id, name: dzAsmName(S, p.o, p.i), rings: p.g.rings, t: T, m, ...extra }); };
  /* one part folded off another's edge: parent edge pe, child edge ce */
  const fold = (par, pe, ch, ce, l) => { const pp = placed.get(par.id), Ep = par.g.edges[pe], P1 = tf(pp.m, Ep.a), P2 = tf(pp.m, Ep.b), M = P1.clone().add(P2).multiplyScalar(0.5);
    const e = P2.clone().sub(P1).normalize(), n = pp.n.clone(), C = tf(pp.m, par.g.c), w = C.sub(M); w.addScaledVector(e, -w.dot(e)).addScaledVector(n, -w.dot(n)).normalize();
    const th = (l.ang ?? 90) * Math.PI / 180, d = w.clone().multiplyScalar(-Math.cos(th)).addScaledVector(n, Math.sin(th)), nc = w.clone().multiplyScalar(Math.sin(th)).addScaledVector(n, Math.cos(th));
    const pj = dzAsmCard(A, par).j[pe] || 'fingers', E = l.flip ? e.clone() : e.clone().negate();
    const O = M.clone().addScaledVector(w, pj === 'slots' ? dzAsmSlotInset(par.g, pe, T) : 0).addScaledVector(n, pj === 'plain' ? T : 0)
      .addScaledVector(E, +l.ox || 0).addScaledVector(d, +l.oy || 0).addScaledVector(nc, +l.oz || 0);
    const Ec = ch.g.edges[ce], L = Ec.L || 1, f = { x: (Ec.b.x - Ec.a.x) / L, y: (Ec.b.y - Ec.a.y) / L }, Q = { x: (Ec.a.x + Ec.b.x) / 2, y: (Ec.a.y + Ec.b.y) / 2 };
    let g = { x: -f.y, y: f.x }; if ((ch.g.c.x - Q.x) * g.x + (ch.g.c.y - Q.y) * g.y < 0) g = { x: -g.x, y: -g.y };
    const c1 = E.clone().multiplyScalar(f.x).addScaledVector(d, g.x), c2 = E.clone().multiplyScalar(f.y).addScaledVector(d, g.y);
    const c4 = O.clone().addScaledVector(E, -(Q.x * f.x + Q.y * f.y)).addScaledVector(d, -(Q.x * g.x + Q.y * g.y));
    const m = new THREE.Matrix4().set(c1.x, c2.x, nc.x, c4.x, c1.y, c2.y, nc.y, c4.y, c1.z, c2.z, nc.z, c4.z, 0, 0, 0, 1);
    /* how it opens, for a lid or a door: about the edge it hangs on */
    const cd = dzAsmCard(A, ch), ax = w.clone().negate().cross(n).normalize(), span = Math.max(ch.g.w, ch.g.h);
    let mv = {}; if (cd.type === 'lid' || cd.type === 'door') { const op = cd.type === 'door' ? 'hinged' : cd.opens;
      mv = op === 'hinged' ? { role: cd.type, turn: { o: O.clone(), ax, a: cd.type === 'door' ? -100 : -105 } } : op === 'lift' ? { role: 'lid', move: V3(0, Math.max(40, span * 0.5), 0) } : { role: 'lid', move: d.clone().multiplyScalar(span * 0.8) }; }
    put(ch, m, nc.normalize(), mv); return mv; };
  /* roots: floors first, then the parts with the most links; each group of linked parts set beside the last */
  const deg = (id) => links.filter(l => l.a[0] === id || l.b[0] === id).length, rank = (p) => (dzAsmCard(A, p).type === 'floor' ? 1000 : 0) + deg(p.id);
  let x0 = 0;
  /* only the parts that are linked or given a type: loose ones stay on the map */
  const shown = (p) => deg(p.id) > 0 || dzAsmCard(A, p).type !== 'other';
  if (!parts.some(shown)) return { error: 'Click a part on the map and make it the Floor, then drag from its edges to the other parts.' };
  for (const r of parts.filter(shown).sort((a, b) => rank(b) - rank(a))) { if (placed.has(r.id)) continue;
    const ty = dzAsmCard(A, r).type, stand = ty === 'wall' || ty === 'door' || ty === 'divider';
    const m = stand ? new THREE.Matrix4().set(1, 0, 0, x0, 0, -1, 0, r.g.h, 0, 0, 1, 0, 0, 0, 0, 1) : new THREE.Matrix4().set(1, 0, 0, x0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
    const first = out.length; put(r, m, stand ? V3(0, 0, 1) : V3(0, 1, 0));
    const q = [r.id], mv = new Map();
    while (q.length) { const id = q.shift();
      for (const l of links) { const mine = l.a[0] === id ? [l.a, l.b] : l.b[0] === id ? [l.b, l.a] : null; if (!mine || placed.has(mine[1][0])) continue;
        const got = fold(by.get(id), mine[0][1], by.get(mine[1][0]), mine[1][1], l);
        /* a part hung on a lid or door goes with it */
        const inh = got.role ? got : mv.get(id); if (inh) { mv.set(mine[1][0], inh); Object.assign(out[out.length - 1], { role: inh.role, turn: inh.turn, move: inh.move }); }
        q.push(mine[1][0]); } }
    /* the next group starts past this one */
    let mx = -Infinity; for (const pt of out.slice(first)) for (const q2 of pt.rings[0]) mx = Math.max(mx, tf(pt.m, q2).x, tf(pt.m, q2).x + pt.m.elements[8] * T);
    x0 = mx + 40; }
  return { parts: out, pl: { T } }; }

/* ---------- The screen ---------- */
function dzAsmOpen(S) { if ($('#dz-asm', S.el)) return;
  S.asmUI = { sel: null, full: localStorage.getItem('scs_asm_full') || 'split', view: null };
  const ov = document.createElement('div'); ov.className = 'dz-asm'; ov.id = 'dz-asm'; ov.dataset.full = S.asmUI.full;
  const vb = (f, tip, ic) => `<button type="button" class="dz-ib" data-asv="${f}" data-tip="${tip}" aria-label="${tip}"><svg viewBox="0 0 24 24">${ic}</svg></button>`;
  ov.innerHTML = `<div class="dz-asmtop"><b>Assemble</b><span class="muted tiny dz-asmtip">Drag from an edge of one part to an edge of another to join them</span><span class="dz-sp"></span>
      ${dzB('asm-undo', 'undo', 'Undo (Ctrl+Z)')}${dzB('asm-redo', 'redo', 'Redo (Ctrl+Y)')}<span class="dz-div"></span>
      ${vb('map', 'The map only', '<rect x="3" y="4" width="18" height="16" rx="1"/><rect x="6" y="8" width="5" height="4"/><rect x="13" y="12" width="5" height="4"/><path d="M11 10h2v4"/>')}
      ${vb('split', 'Map and 3D side by side', '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16"/>')}
      ${vb('3d', 'The 3D view only', '<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>')}<span class="dz-div"></span>
      <button type="button" class="btn small" data-a="asm-close" data-tip="Back to the board (Esc)">Done</button></div>
    <div class="dz-asmbody"><div class="dz-asmleft"><div class="dz-asmmap"><svg id="dz-asmsvg" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="dz-asmzoom"><button type="button" class="dz-ib" data-asz="0.8" data-tip="Zoom in">+</button><button type="button" class="dz-ib" data-asz="1.25" data-tip="Zoom out">−</button><button type="button" class="dz-ib" data-asz="0" data-tip="Fit every card">⤢</button></div></div>
      <div class="dz-apppanel dz-asmprops" id="dz-asmprops"></div></div>
      <div class="dz-asmright"><div class="dz-asm3d" id="dz-appstage"></div></div></div>`;
  $('#dz', S.el).append(ov); S._asmEl = ov;
  dzAsmWire(S, ov); dzAsmFitView(S); dzAsmDraw(S); }
function dzAsmClose(S) { S._asmEl?.remove(); S._asmEl = null; S.asmUI = null; }
/* The whole of it again: the map, the panel and the 3D view. */
function dzAsmDraw(S, only) { const ov = S._asmEl; if (!ov) return;
  if (only !== '3d') dzAsmMapDraw(S); if (!only) dzAsmProps(S);
  ov.querySelectorAll('[data-asv]').forEach(b => b.classList.toggle('on', b.dataset.asv === S.asmUI.full));
  $('[data-a="asm-undo"]', ov).disabled = !S.undo.length; $('[data-a="asm-redo"]', ov).disabled = !S.redo.length;
  if (only === 'map') return; if (S.asmUI.full === 'map') return dz3dHide(ov);
  const go = () => { const model = window.THREE ? dzAsmModel(S) : null; if (!model) return dz3dLoad().then(go).catch(() => dz3dShow(ov, { error: 'The 3D view needs the internet the first time, to fetch its drawing library.' }));
    dz3dShow(ov, model); const V = ov._3d; V.onPick = (p) => { S.asmUI.sel = p ? { card: p.id } : null; dzAsmDraw(S, 'map'); dzAsmProps(S); dz3dHi(V, p?.id); }; dz3dHi(V, S.asmUI.sel?.card); };
  go(); }
function dzAsmFitView(S) { const ov = S._asmEl, A = dzAsmDoc(S), P = dzAsmParts(S), svg = $('#dz-asmsvg', ov), r = svg.getBoundingClientRect();
  let x0 = 0, y0 = 0, x1 = 400, y1 = 300; if (P.length) { const C = P.map(p => dzAsmCard(A, p)); x0 = Math.min(...C.map(c => c.x)); y0 = Math.min(...C.map(c => c.y)); x1 = Math.max(...C.map(c => c.x + DZ_ASM_CW)); y1 = Math.max(...C.map(c => c.y + DZ_ASM_CH)); }
  const pad = 30, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2, ar = (r.width || 400) / (r.height || 300);
  S.asmUI.view = ar > w / h ? { x: x0 - pad - (h * ar - w) / 2, y: y0 - pad, w: h * ar, h } : { x: x0 - pad, y: y0 - pad - (w / ar - h) / 2, w, h: w / ar };
  svg.setAttribute('viewBox', `${S.asmUI.view.x} ${S.asmUI.view.y} ${S.asmUI.view.w} ${S.asmUI.view.h}`); }
function dzAsmMapDraw(S) { const ov = S._asmEl, A = dzAsmDoc(S), P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), sel = S.asmUI.sel || {}, svg = $('#dz-asmsvg', ov);
  const linked = new Set(); (A.links || []).forEach(l => { linked.add(l.a.join(':')); linked.add(l.b.join(':')); });
  const links = (A.links || []).map((l, i) => { const pa = by.get(l.a[0]), pb = by.get(l.b[0]); const a = pa && dzAsmEdgePt(A, pa, l.a[1]), b = pb && dzAsmEdgePt(A, pb, l.b[1]); if (!a || !b) return '';
    const k = Math.max(40, Math.hypot(b.x - a.x, b.y - a.y) * 0.35), d = `M${r2(a.x)} ${r2(a.y)}C${r2(a.x + a.nx * k)} ${r2(a.y + a.ny * k)} ${r2(b.x + b.nx * k)} ${r2(b.y + b.ny * k)} ${r2(b.x)} ${r2(b.y)}`;
    return `<g data-link="${i}"><path class="dz-asmlhit" d="${d}"/><path class="dz-asmlink ${sel.link === i ? 'on' : ''}" d="${d}"/><circle class="dz-asmldot" cx="${r2(a.x)}" cy="${r2(a.y)}" r="4"/><circle class="dz-asmldot" cx="${r2(b.x)}" cy="${r2(b.y)}" r="4"/></g>`; }).join('');
  const cards = P.map(p => { const c = dzAsmCard(A, p), f = dzAsmFit(p.g), on = sel.card === p.id, X = (q) => r2(f.ox + q.x * f.k), Y = (q) => r2(f.oy + q.y * f.k);
    const d = p.g.rings.map(r => 'M' + r.map(q => X(q) + ' ' + Y(q)).join('L') + 'Z').join('');
    const edges = p.g.edges.map((E, i) => { const key = p.id + ':' + i, j = c.j[i], isOn = on && sel.edge === i, col = isOn ? 'var(--accent)' : linked.has(key) ? '#1fb5a8' : j ? DZ_ASM_JCOL[j] : 'var(--ink3)';
      const ln = `x1="${X(E.a)}" y1="${Y(E.a)}" x2="${X(E.b)}" y2="${Y(E.b)}"`;
      return `<line class="dz-asmedge" ${ln} stroke="${col}" stroke-width="${isOn || linked.has(key) ? 4 : j ? 3 : 2}"/><line class="dz-asmehit" data-edge="${key}" ${ln}><title>${esc(dzAsmName(S, p.o, p.i))}, edge ${i + 1}${j ? ': ' + DZ_ASM_JOINTS.find(x => x[0] === j)[1] : ''}. Drag to another part's edge to join them, click to set its joint</title></line>`; }).join('');
    const nm = dzAsmName(S, p.o, p.i);
    return `<g class="dz-asmcard ${on ? 'on' : ''}" data-card="${p.id}" transform="translate(${r2(c.x)} ${r2(c.y)})"><rect class="dz-asmbg" width="${DZ_ASM_CW}" height="${DZ_ASM_CH}" rx="8" stroke="${DZ_ASM_COL[c.type]}"/>
      <rect x="1" y="1" width="${DZ_ASM_CW - 2}" height="20" rx="7" fill="${DZ_ASM_COL[c.type]}" opacity=".22"/><text x="8" y="15" class="dz-asmnm">${esc(nm.length > 16 ? nm.slice(0, 15) + '…' : nm)}</text><text x="${DZ_ASM_CW - 8}" y="15" text-anchor="end" class="dz-asmty">${DZ_ASM_TYPES.find(t => t[0] === c.type)[1]}</text>
      <path class="dz-asmshape" d="${d}" fill-rule="evenodd"/>${edges}</g>`; }).join('');
  svg.innerHTML = `<g>${links}</g>${cards}<path id="dz-asmrub" class="dz-asmlink dz-asmrub" d=""/>`; }
/* The panel under the map: what the picked card, edge or link is, and how to change it. */
function dzAsmProps(S) { const ov = S._asmEl, A = dzAsmDoc(S), P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), sel = S.asmUI.sel || {}, box = $('#dz-asmprops', ov), { sec, seg, num } = dzAf;
  const T = num('asn', 'T', 'Thick', +A.T || 3, 'The sheet thickness every part is made from', 1, 12, 0.5);
  if (sel.link != null && A.links?.[sel.link]) { const l = A.links[sel.link], pa = by.get(l.a[0]), pb = by.get(l.b[0]);
    const nm = (p, e) => p ? `${esc(dzAsmName(S, p.o, p.i))} edge ${e + 1}` : '?';
    box.innerHTML = `<div class="dz-asmhd"><b>Link</b><span class="muted tiny">${nm(pa, l.a[1])} to ${nm(pb, l.b[1])}</span></div>`
      + num('asn', 'ang', 'Angle', l.ang ?? 90, 'How far the second part folds up off the first: 90 stands it square, 0 lays it flat beside it', 0, 180, 1, '°')
      + num('asn', 'ox', 'Along', l.ox || 0, 'Slide it along the edge', -100, 100, 0.5) + num('asn', 'oy', 'Up', l.oy || 0, 'Move it up or down, away from the edge', -100, 100, 0.5)
      + num('asn', 'oz', 'In', l.oz || 0, 'Move it in or out, through its thickness', -50, 50, 0.5)
      + seg('as', 'flip', l.flip ? '1' : '0', [['0', 'As drawn', 'The part faces the way it was drawn'], ['1', 'Flipped', 'Turn the part over, end for end along the edge']])
      + `<div class="dz-asmact"><button type="button" class="btn small" data-as="unlink" data-v="1" data-tip="Take this link away (Undo brings it back)">Remove the link</button></div>`; return; }
  const p = by.get(sel.card);
  if (p) { const c = dzAsmCard(A, p);
    let h = `<div class="dz-asmhd"><b>${esc(dzAsmName(S, p.o, p.i))}</b><span class="muted tiny">${r2(p.g.w)} × ${r2(p.g.h)} mm · ${p.g.edges.length} edges</span></div>`
      + `<label class="dz-af dz-aftxt" data-tip="The part's name, on the board too"><span>Name</span><input class="in" data-astxt="name" value="${esc(p.o.name || '')}" placeholder="${esc(dzAsmName(S, p.o, p.i))}"></label>`
      + seg('as', 'type', c.type, DZ_ASM_TYPES);
    if (c.type === 'lid') h += `<div class="dz-shg">Opens</div>` + seg('as', 'opens', c.opens, DZ_ASM_OPENS);
    h += `<div class="dz-shg">Edge joints</div>`;
    if (sel.edge != null && p.g.edges[sel.edge]) h += `<p class="muted tiny">Edge ${sel.edge + 1}, ${r2(p.g.edges[sel.edge].L)} mm</p>` + seg('as', 'joint', c.j[sel.edge] || 'fingers', DZ_ASM_JOINTS);
    else h += `<p class="muted tiny">Click an edge on the card to set its joint. Drag from it to another part's edge to join them.</p>`;
    box.innerHTML = h; return; }
  box.innerHTML = `<div class="dz-asmhd"><b>${P.length} part${P.length === 1 ? '' : 's'}</b><span class="muted tiny">${(A.links || []).length} link${(A.links || []).length === 1 ? '' : 's'}</span></div>`
    + `<p class="muted tiny">Click a part to set what it is: start with the Floor. Then drag from one of its edges to an edge of another part, and watch it fold up in 3D.</p>` + T; }

/* Changes: one undo step each, saved with the design. */
function dzAsmMut(S, f, only) { dzPush(S); const A = S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); A.cards ||= {}; A.links ||= []; f(A); dzSave(S); dzAsmDraw(S, only); }
function dzAsmCardSet(S, A, id, k, v) { const P = dzAsmParts(S), p = P.find(x => x.id === id); if (!p) return; const c = A.cards[id] ||= {}; if (c.x == null) { const d = dzAsmCard(A, p); c.x = d.x; c.y = d.y; } c[k] = v; }
function dzAsmWire(S, ov) { const svg = $('#dz-asmsvg', ov), U = () => S.asmUI;
  const vbSet = () => { const v = U().view; svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); };
  const pt = (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  const zoom = (k, cx, cy) => { const v = U().view; if (!k) { dzAsmFitView(S); return; } cx ??= v.x + v.w / 2; cy ??= v.y + v.h / 2; v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.w *= k; v.h *= k; vbSet(); };
  ov.addEventListener('click', (e) => { const b = e.target.closest('[data-a],[data-asv],[data-asz],[data-as]'); if (!b) return;
    if (b.dataset.asz != null) return zoom(+b.dataset.asz);
    if (b.dataset.asv) { U().full = ov.dataset.full = b.dataset.asv; localStorage.setItem('scs_asm_full', b.dataset.asv); dzAsmDraw(S); requestAnimationFrame(() => ov._3d?.draw?.()); return; }
    const a = b.dataset.a;
    if (a === 'asm-close') return dzAsmClose(S);
    if (a === 'asm-undo' || a === 'asm-redo') { const from = a === 'asm-undo' ? S.undo : S.redo, to = a === 'asm-undo' ? S.redo : S.undo; if (!from.length) return;
      to.push(JSON.stringify(S.doc)); S.doc = JSON.parse(from.pop()); S.sel = S.sel.filter(id => S.doc.objs.some(x => x.id === id)); S._asmTmp = null; dzChanged(S); return dzAsmDraw(S); }
    if (b.dataset.as) { const k = b.dataset.as, v = b.dataset.v, sel = U().sel || {};
      if (k === 'unlink') { dzAsmMut(S, (A) => A.links.splice(sel.link, 1)); U().sel = null; return dzAsmDraw(S); }
      if (k === 'flip') return dzAsmMut(S, (A) => { A.links[sel.link].flip = v === '1'; });
      if (k === 'type' || k === 'opens') return dzAsmMut(S, (A) => dzAsmCardSet(S, A, sel.card, k, v));
      if (k === 'joint') return dzAsmMut(S, (A) => dzAsmCardSet(S, A, sel.card, 'j', { ...(A.cards[sel.card]?.j || {}), [sel.edge]: v })); } });
  /* sliders and their boxes: one undo step per slide */
  let held = null;
  ov.addEventListener('input', (e) => { const t = e.target, r = t.closest('.dz-af'); if (r) r.querySelectorAll('input').forEach(i => { if (i !== t && i.type !== 'text') i.value = t.value; });
    const k = t.dataset.asn; if (!k) return; const v = matNum(t.value); if (v == null) return; const sel = U().sel || {};
    if (!held) { dzPush(S); S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); } clearTimeout(held); held = setTimeout(() => { held = null; }, 600);
    const A = S.doc.asm; if (k === 'T') A.T = v; else if (A.links[sel.link]) A.links[sel.link][k] = v;
    dzSave(S); dzAsmDraw(S, '3d'); });
  ov.addEventListener('change', (e) => { const t = e.target;
    if (t.matches('select.dz-segsel')) { const b = document.createElement('button'); b.hidden = true; b.dataset[t.dataset.segattr] = t.dataset.segk; b.dataset.v = t.value; ov.append(b); b.click(); b.remove(); return; }
    if (t.dataset.astxt === 'name') { const o = S.doc.objs.find(x => x.id === U().sel?.card); if (!o) return; dzPush(S); const v = t.value.trim(); if (v) o.name = v; else delete o.name; dzChanged(S, false); dzAsmDraw(S, 'map'); } });
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const p = pt(e); zoom(e.deltaY < 0 ? 0.88 : 1.14, p.x, p.y); }, { passive: false });
  let d = null;
  svg.addEventListener('pointerdown', (e) => { const p = pt(e), ed = e.target.closest('[data-edge]'), cd = e.target.closest('[data-card]'), lk = e.target.closest('[data-link]');
    try { svg.setPointerCapture(e.pointerId); } catch {}
    if (ed) { const [id, i] = ed.dataset.edge.split(':'); d = { kind: 'edge', id, e: +i, p0: p, sx: e.clientX, sy: e.clientY }; return; }
    if (cd) { const A = dzAsmDoc(S), part = dzAsmParts(S).find(x => x.id === cd.dataset.card), c = dzAsmCard(A, part); d = { kind: 'card', id: part.id, p0: p, c0: { x: c.x, y: c.y }, snap: JSON.stringify(S.doc), sx: e.clientX, sy: e.clientY }; return; }
    if (lk) { d = { kind: 'link', i: +lk.dataset.link, sx: e.clientX, sy: e.clientY }; return; }
    d = { kind: 'pan', v0: { ...U().view }, sx: e.clientX, sy: e.clientY }; });
  svg.addEventListener('pointermove', (e) => { if (!d) return; const far = Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4; if (far) d.moved = true; if (!d.moved) return;
    if (d.kind === 'pan') { const v = U().view, k = v.w / svg.getBoundingClientRect().width; v.x = d.v0.x - (e.clientX - d.sx) * k; v.y = d.v0.y - (e.clientY - d.sy) * k; vbSet(); return; }
    const p = pt(e);
    if (d.kind === 'card') { const A = S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); A.cards ||= {}; A.links ||= []; const c = A.cards[d.id] ||= {};
      c.x = Math.round((d.c0.x + p.x - d.p0.x) / 10) * 10; c.y = Math.round((d.c0.y + p.y - d.p0.y) / 10) * 10; dzAsmMapDraw(S); return; }
    if (d.kind === 'edge') { const A = dzAsmDoc(S), part = dzAsmParts(S).find(x => x.id === d.id), a = part && dzAsmEdgePt(A, part, d.e); if (!a) return;
      $('#dz-asmrub', svg).setAttribute('d', `M${r2(a.x)} ${r2(a.y)}C${r2(a.x + a.nx * 50)} ${r2(a.y + a.ny * 50)} ${r2(p.x)} ${r2(p.y)} ${r2(p.x)} ${r2(p.y)}`); } });
  const up = (e) => { const g = d; d = null; if (!g) return;
    if (g.kind === 'pan') { if (!g.moved) { U().sel = null; dzAsmDraw(S); } return; }
    if (g.kind === 'link') { U().sel = { link: g.i }; return dzAsmDraw(S, 'map'), dzAsmProps(S), dz3dHi(ov._3d, null); }
    if (g.kind === 'card') { if (g.moved) { S.undo.push(g.snap); if (S.undo.length > 100) S.undo.shift(); S.redo = []; dzSave(S); }
      else { U().sel = { card: g.id }; dzAsmMapDraw(S); dzAsmProps(S); dz3dHi(ov._3d, g.id); }
      $('[data-a="asm-undo"]', ov).disabled = !S.undo.length; return; }
    if (g.kind === 'edge') { $('#dz-asmrub', svg)?.setAttribute('d', '');
      if (!g.moved) { U().sel = { card: g.id, edge: g.e }; dzAsmMapDraw(S); dzAsmProps(S); dz3dHi(ov._3d, g.id); return; }
      const hit = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.dataset?.edge && !x.dataset.edge.startsWith(g.id + ':')); if (!hit) return;
      const [id2, i2] = hit.dataset.edge.split(':'), a = [g.id, g.e], b = [id2, +i2], same = (x, y) => x[0] === y[0] && x[1] === y[1];
      /* an edge joins one other edge: a new link from it takes the place of an old one */
      dzAsmMut(S, (A) => { A.links = A.links.filter(l => !same(l.a, a) && !same(l.b, a) && !same(l.a, b) && !same(l.b, b)); A.links.push({ a, b, ang: 90 }); U().sel = { link: A.links.length - 1 }; }); } };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', () => { d = null; $('#dz-asmrub', svg)?.setAttribute('d', ''); });
  /* keys while it is open: the board's own keys wait */
  const key = (e) => { if (!ov.isConnected) return removeEventListener('keydown', key, true); if (e.target.matches?.('input:not([type=range]), textarea, select') || DlgStack.length) return;
    e.stopPropagation(); const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (k === 'escape') return dzAsmClose(S);
    if (c && k === 'z' && !e.shiftKey) { e.preventDefault(); $('[data-a="asm-undo"]', ov).click(); }
    else if (c && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); $('[data-a="asm-redo"]', ov).click(); }
    else if ((k === 'delete' || k === 'backspace') && U().sel?.link != null) { e.preventDefault(); $('[data-as="unlink"]', ov)?.click(); } };
  addEventListener('keydown', key, true);
  new ResizeObserver(() => { if (ov.isConnected && U()?.view) { const v = U().view, r = svg.getBoundingClientRect(); if (r.width && r.height) { v.h = v.w * r.height / r.width; vbSet(); } } }).observe(svg); }
