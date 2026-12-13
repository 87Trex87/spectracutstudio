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
  ['lid', 'Lid', 'Closes the top, and opens in the 3D view'], ['support', 'Top support', 'A fixed top across the walls, under the lid, often with a hole'], ['handle', 'Handle', 'A handle or knob on a lid, door, wall or floor: it can move with a lid or door'], ['lidpart', 'Lid attachment', 'Rides on a lid: it lifts, slides or swings with the lid you choose'], ['door', 'Door', 'Swings open on the edge it is linked to'],
  ['divider', 'Divider', 'An inside wall or a slot-together part: it pushes into slots, or slides halfway into another with notches, like a compartment grid or a 3D puzzle. Its notches and slots are set in its Slots window'], ['flex', 'Flex bend', 'A part that bends round a curve on a flex cut (living hinge)'], ['other', 'Other', 'Any other part']];
const DZ_ASM_JOINTS = [['fingers', 'Fingers', 'Finger joint: the parts meet at their outside faces'], ['slots', 'Slots', 'The other part goes into the slots beside this edge'],
  ['tabs', 'Tabs', 'Tabs that push into slots in the other part'], ['plain', 'Plain', 'A flat edge: the other part stands on top of it']];
const DZ_ASM_OPENS = [['hinged', 'Hinged', 'Swings up on the edge it is linked to'], ['lift', 'Lift-off', 'Lifts straight off'], ['slide', 'Slide', 'Slides out, away from the edge it is linked to']];
const DZ_ASM_COL = { floor: '#3f7cac', wall: '#e89a45', lid: '#1fb5a8', support: '#6f9a3c', lidpart: '#5fc9bf', handle: '#d4b44a', door: '#b8473a', divider: '#8e6bbf', flex: '#c46a9b', slotted: '#9a74d0', other: '#8a8f94' };
const DZ_ASM_JCOL = { fingers: '#e89a45', slots: '#3f7cac', tabs: '#8e6bbf', plain: '#c9ccd0' };
const DZ_ASM_LIDUP = -1;
const DZ_ASM_HON = [['lid', 'Lid', 'On a lid'], ['door', 'Door', 'On a door'], ['wall', 'Wall', 'On a wall'], ['floor', 'Floor', 'On a floor']];
/* A handle's part: the one picked, if it is still of the kind chosen, else the first of that kind */
function dzAsmHost(A, P, c) { const on = c.on || 'lid', ids = P.filter(p => dzAsmCard(A, p).type === on).map(p => p.id); return ids.includes(c.to) ? c.to : ids[0]; }
const DZ_ASM_CW = 150, DZ_ASM_CH = 124;
const DZ_ASM_IC = { steps: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h2M7 13h2M7 17h2M11 9h6M11 13h6M11 17h4"/>', minimap: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M16 9l3 1.7v3.6L16 16l-3-1.7v-3.6z"/><path d="M6 9h4M6 12h3M6 15h4"/>',
  mounts: '<rect x="3" y="4" width="18" height="16"/><path d="M3 12h18"/><circle cx="8" cy="12" r="1.8"/><circle cx="16" cy="12" r="1.8"/>',
  eraser: '<path d="M4 15l8-8 6 6-5 5H7z"/><path d="M9 10l6 6M13 18h8"/>', fwd: '<path d="M18 6L6 18M6 18h7M6 18v-7"/>', bwd: '<path d="M6 18L18 6M18 6h-7M18 6v7"/>',
  auto: '<path d="M3 12h18M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/><path d="M12 6v12" stroke-dasharray="2 2"/>', slotadd: '<rect x="2" y="10" width="12" height="4"/><path d="M19 8v8M15 12h8"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M2 12s3.5-7 10-7c2 0 3.7.6 5.1 1.5M22 12s-3.5 7-10 7c-2 0-3.7-.6-5.1-1.5"/><path d="M4 4l16 16"/>',
  wipe: '<path d="M9 8H7a4 4 0 0 0 0 8h2M15 8h2a4 4 0 0 1 0 8h-2"/><path d="M3 3l18 18M21 3L3 21"/>', detach: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8.2 8.4L20 16.5M8.2 15.6L20 7.5"/>', fingers: '<path d="M3 16h3v-5h4v5h4v-5h4v5h3"/>',
  slots: '<rect x="3" y="5" width="18" height="14" rx="1"/><rect x="6" y="9" width="4" height="2.5"/><rect x="14" y="9" width="4" height="2.5"/>', tabs: '<path d="M3 16h5v-6h8v6h5"/>', plain: '<path d="M3 13h18"/><path d="M3 17h18" opacity=".45"/>',
  sort: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>' };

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
  return { rings: R, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, edges: E, c, ox: x0, oy: y0 }; }
/* A shape split in two on the board (the Split tool): its halves joined by a split belt, which holds the second flat
   beside the first as they lay on the board (d: how far its corner is from the first's). The belt runs between the
   edges along the cut, so it shows on the map; deleting it separates them. Belts the shape had move to whichever half
   now holds that edge, and the second half gets a copy of its card. Done now if Assemble is set up, or the first time
   it opens. */
function dzAsmSplitFix(S, old, a, b, plan, pre) { const ga = dzAsmGeo(a), gb = dzAsmGeo(b), go = dzAsmGeo(old); if (!ga || !gb) return;
  const mid = (g, E) => ({ x: g.ox + (E.a.x + E.b.x) / 2, y: g.oy + (E.a.y + E.b.y) / 2 }), dir = (E) => { const L = Math.hypot(E.b.x - E.a.x, E.b.y - E.a.y) || 1; return { x: (E.b.x - E.a.x) / L, y: (E.b.y - E.a.y) / L }; };
  const P0 = plan.line[0], cutE = (g) => { let best = 0, bd = Infinity; g.edges.forEach((E, i) => { const u = dir(E); if (Math.abs(u.x * plan.d.x + u.y * plan.d.y) < 0.9) return; const M = mid(g, E), k = Math.abs((M.x - P0.x) * plan.n.x + (M.y - P0.y) * plan.n.y); if (k < bd) { bd = k; best = i; } }); return best; };
  const link = { a: [a.id, cutE(ga)], b: [b.id, cutE(gb)], ang: 180, split: 1, d: [r2(gb.ox - ga.ox), r2(gb.oy - ga.oy)] };
  /* one part in Assemble from now on: both pieces marked, the first keeping the shape's id, card and belts */
  a.sp = b.sp = old.sp || old.id; return;
  const A = S.doc.asm; if (!A) { b.splitOf = { link }; return; }
  /* old belts onto the half that holds the edge now */
  const moved = []; if (go) for (const l of A.links || []) for (const end of [l.a, l.b]) { if (end[0] !== old.id || end[1] >= go.edges.length) continue; const E = go.edges[end[1]], M = mid(go, E), u = dir(E); let best = null;
    for (const [g, id] of [[ga, a.id], [gb, b.id]]) g.edges.forEach((F, i) => { const v = dir(F); if (Math.abs(u.x * v.x + u.y * v.y) < 0.95) return; const N = mid(g, F), k = Math.abs((N.x - M.x) * -u.y + (N.y - M.y) * u.x) + 0.05 * Math.hypot(N.x - M.x, N.y - M.y); if (!best || k < best.k) best = { k, id, i }; });
    if (best) { end[0] = best.id; end[1] = best.i; moved.push({ l, h: best.id, g: best.id === a.id ? ga : gb }); } }
  const c = A.cards?.[old.id]; if (c) { const nb = JSON.parse(JSON.stringify(c)); for (const k of ['m', 'slots', 'bends', 'ecut', 'hide']) delete nb[k]; nb.x = (+c.x || 0) + 200; A.cards[b.id] = nb;
    if (go && (Math.abs(ga.ox - go.ox) > 0.01 || Math.abs(ga.oy - go.oy) > 0.01)) { delete c.m; delete c.slots; } }
  (A.links ||= []).push(link);
  /* each half where that stretch of the whole part stood: its moved belt slid along its edge until it lands there */
  const Mo = pre?.placed?.get(old.id)?.m; if (!Mo || !window.THREE) return;
  for (const { l, h, g } of moved) { const at = (ox) => { l.ox = ox; try { const pl = dzAsmModel(S).placed?.get(h); return pl ? new THREE.Vector3().applyMatrix4(pl.m) : null; } catch { return null; } };
    const want = new THREE.Vector3().applyMatrix4(Mo.clone().multiply(new THREE.Matrix4().makeTranslation(g.ox - go.ox, g.oy - go.oy, 0))), o0 = +l.ox || 0, p1 = at(o0), p2 = at(o0 + 1);
    if (!p1 || !p2) { l.ox = o0; continue; } const v = p2.clone().sub(p1), k = v.lengthSq(); if (k < 1e-6) { l.ox = o0; continue; }
    l.ox = r2(o0 + want.clone().sub(p1).dot(v) / k); if (!l.ox) delete l.ox; } }
/* Parts split before build 141 were two cards joined by a split belt: made one part, as now. Their belts move onto
   the whole part's matching edge; a belt's slide set for the second piece is dropped, as it was measured from it. */
function dzAsmSplitMerge(S) { const A = S.doc.asm, by = (id) => S.doc.objs.find(o => o.id === id);
  for (const o of S.doc.objs) if (o.splitOf?.link) { const a = by(o.splitOf.link.a[0]); if (a) a.sp = o.sp = a.sp || a.id; delete o.splitOf; }
  const sl = (A.links || []).filter(l => l.split); if (!sl.length) return;
  /* each part's edges (bend stretches and all, as belts number them) back on the board, its card's turn undone */
  const onBoard = (p) => { const raw = dzAsmGeo(p.o); if (!raw) return null; const X = p.g.X, c = A.cards?.[p.id] || {};
    const back = (q) => { let x = q.x, y = q.y; if (X) { x += X.x0; y += X.y0; const dx = x - X.cx, dy = y - X.cy; x = X.cx + dx * X.cs + dy * X.sn; y = X.cy - dx * X.sn + dy * X.cs; } if (c.flip) x = raw.w - x; return { x: x + raw.ox, y: y + raw.oy }; };
    return p.g.edges.map(E => ({ a: back(E.a), b: back(E.b) })); };
  const before = new Map(dzAsmParts(S).map(p => [p.id, p])), old = new Map(); for (const l of sl) for (const id of [l.a[0], l.b[0]]) { const p = before.get(id); if (p && !old.has(id)) old.set(id, onBoard(p)); }
  for (const l of sl) { const a = by(l.a[0]), b = by(l.b[0]); if (!a || !b) continue; const k = a.sp || b.sp || a.id, oa = a.sp, ob = b.sp; for (const o of S.doc.objs) if (o.sp && (o.sp === oa || o.sp === ob)) o.sp = k; a.sp = b.sp = k; }
  A.links = A.links.filter(l => !l.split); S._asmGeo = new WeakMap(); const parts = dzAsmParts(S), own = (id) => parts.find(p => p.pieces && p.o._pieces.some(q => q.id === id));
  const nowE = new Map(); for (const l of A.links) for (const end of [l.a, l.b]) { const go = old.get(end[0]), P = own(end[0]); if (!go || !P) continue; const E = go[end[1]]; if (!E) continue;
    if (!nowE.has(P.id)) nowE.set(P.id, onBoard(P)); const gm = nowE.get(P.id); if (!gm) continue;
    const M = { x: (E.a.x + E.b.x) / 2, y: (E.a.y + E.b.y) / 2 }, L = Math.hypot(E.b.x - E.a.x, E.b.y - E.a.y) || 1, u = { x: (E.b.x - E.a.x) / L, y: (E.b.y - E.a.y) / L }; let best = null;
    /* the stretch of the whole that runs the same way, on the same line, and holds this one's middle */
    gm.forEach((F, i) => { const Lf = Math.hypot(F.b.x - F.a.x, F.b.y - F.a.y) || 1, v = { x: (F.b.x - F.a.x) / Lf, y: (F.b.y - F.a.y) / Lf }; if (Math.abs(u.x * v.x + u.y * v.y) < 0.95) return;
      const perp = Math.abs((F.a.x - M.x) * -v.y + (F.a.y - M.y) * v.x), t = (M.x - F.a.x) * v.x + (M.y - F.a.y) * v.y, gap = t < 0 ? -t : t > Lf ? t - Lf : 0, k = perp + gap; if (!best || k < best.k) best = { k, i }; });
    if (best) { if (end[0] !== P.id) delete l.ox; end[0] = P.id; end[1] = best.i; } }
  for (const id of old.keys()) { const P = own(id); if (P && P.id !== id) delete A.cards[id]; else if (P) delete A.cards[id]?.esig; } }
/* the first time Assemble opens after a split made before it was set up */
function dzAsmSplitPending(S) { const A = S.doc.asm; if (!A) return; dzAsmSplitMerge(S); for (const o of S.doc.objs) { if (!o.splitOf?.link) continue; const l = o.splitOf.link; delete o.splitOf;
  if (S.doc.objs.some(q => q.id === l.a[0]) && !(A.links ||= []).some(x => x.split && x.b[0] === o.id)) A.links.push(l); } }
const dzAsmBlank = () => ({ T: 3, cards: {}, links: [], v: 2 });
const dzAsmDoc = (S) => S.doc.asm || (S._asmTmp ||= dzAsmBlank());
const dzAsmName = (S, o, i) => o.name || `Part ${i + 1}`;
/* A card turned (degrees, about its middle) or turned over: the same edges, in the same order, moved with it. */
function dzAsmXf(g, rot, flip) { if (!rot && !flip) return g; const k = (rot || 0) * Math.PI / 180, cs = Math.cos(k), sn = Math.sin(k), cx = g.w / 2, cy = g.h / 2;
  const f = (p) => { const x = flip ? g.w - p.x : p.x, dx = x - cx, dy = p.y - cy; return { x: cx + dx * cs - dy * sn, y: cy + dx * sn + dy * cs }; };
  const rings = g.rings.map(r => r.map(f)), xs = rings[0].map(p => p.x), ys = rings[0].map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), sh = (p) => ({ x: p.x - x0, y: p.y - y0 });
  return { rings: rings.map(r => r.map(sh)), w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, edges: g.edges.map(E => ({ ...E, a: sh(f(E.a)), b: sh(f(E.b)), L: E.L })), c: sh(f(g.c)), X: { cs, sn, cx, cy, x0, y0 } }; }
/* A Flex bend part's bends are kept as drawn on the board, so they go with the shape when its card is turned or
   turned over. This gives them on the card as shown: each bend line taken through the same turn, and a card turned
   over bends the other way. Only quarter turns move a bend line onto a line across or down. */
function dzAsmBendsXf(bends, w, h, rot, flip) { if (!bends?.length || (!rot && !flip)) return bends; const k = (rot || 0) * Math.PI / 180, cs = Math.cos(k), sn = Math.sin(k), cx = w / 2, cy = h / 2;
  const f = (x, y) => { const X = flip ? w - x : x, dx = X - cx, dy = y - cy; return { x: cx + dx * cs - dy * sn, y: cy + dx * sn + dy * cs }; };
  const C = [f(0, 0), f(w, 0), f(0, h), f(w, h)], x0 = Math.min(...C.map(q => q.x)), y0 = Math.min(...C.map(q => q.y));
  return bends.map(z => { const a = +z.at || 0, b = a + (+z.len || 0), P = (v) => z.axis === 'h' ? [f(0, v), f(w, v)] : [f(v, 0), f(v, h)], [p0, p1] = P(a), [q0] = P(b);
    const ax = Math.abs(p0.x - p1.x) < 1e-6 ? 'w' : Math.abs(p0.y - p1.y) < 1e-6 ? 'h' : null; if (!ax) return z;
    const u = ax === 'w' ? [p0.x - x0, q0.x - x0] : [p0.y - y0, q0.y - y0]; return { ...z, axis: ax, at: r2(Math.min(...u)), len: r2(Math.abs(u[1] - u[0])), dir: flip ? -(z.dir === -1 ? -1 : 1) : z.dir }; }); }
/* A bent part's place as an app gave it holds the board's first end still, but a card turned over has its other end
   first, and Assemble bends from the card's first end. This puts that right: the board's first stretch (flat where the
   app put it) goes back there. g is the card's shape (with its turn in X), raw the board's. */
function dzAsmBentFix(g, raw, bends, c, T) { if (!bends?.length || !g.X || (!c.rot && !c.flip)) return new THREE.Matrix4();
  const { cs, sn, cx, cy, x0, y0 } = g.X, z0 = Math.min(...(c.bends || []).filter(z => z.axis !== 'h').map(z => +z.at || 0), raw.w), u = Math.min(0.5, z0 / 2), X = c.flip ? raw.w - u : u, dx = X - cx, dy = raw.h / 2 - cy;
  return dz3dBendFrame(bends, T, 0, cx + dx * cs - dy * sn - x0, cy + dx * sn + dy * cs - y0).invert(); }
/* the way back, from the card as shown to the board: a turn over (with or without a turn) undoes itself */
const dzAsmBendsUnXf = (bends, w, h, rot, flip) => flip ? dzAsmBendsXf(bends, w, h, rot, flip) : dzAsmBendsXf(bends, w, h, -(rot || 0), false);
/* Slots cut in a part's face: each an extra edge after the outline's, a line the length of the slot through its
   middle, at its angle. Stored flat, as drawn on the board, so they turn with the card. */
/* A notch's line runs from its mouth (the end at the outline) to its bottom, so a notch joined to a notch can go in
   mouth first, the way the parts slide together. */
function dzAsmSlotted(g, sl) { if (!sl?.length) return g;
  /* the mouth is the end that, carried on a little past itself, is off the board */
  const solid = (q) => { let c = false; for (const r of g.rings || []) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  return { ...g, edges: [...g.edges, ...sl.map((s, k) => { const a = (+s.a || 0) * Math.PI / 180, L = Math.max(2, +s.L || 20), dx = Math.cos(a) * L / 2, dy = Math.sin(a) * L / 2;
    let A = { x: s.x - dx, y: s.y - dy }, B = { x: s.x + dx, y: s.y + dy }; if (s.kind === 'notch') { const k = Math.min(2, L / 4) / L, pa = { x: A.x + (A.x - B.x) * k, y: A.y + (A.y - B.y) * k }, pb = { x: B.x + (B.x - A.x) * k, y: B.y + (B.y - A.y) * k }; if (!solid(pb) && solid(pa)) [A, B] = [B, A]; }
    return { a: A, b: B, L, slot: k, side: s.side === 'in' ? 'in' : 'out', ...(s.kind === 'notch' ? { notch: 1 } : {}) }; })] }; }
/* An outline edge used only in part (a and b: mm left off its start and end) or split in two or more (split: mm from
   its start). The first piece keeps the edge's number; the others come after every other edge, slots included. */
function dzAsmEdgeCut(g, ec) { if (!ec || !Object.keys(ec).length) return g; const edges = g.edges.slice(), more = [];
  for (const [k, c] of Object.entries(ec)) { const i = +k, E = edges[i]; if (!E || E.slot != null || !c) continue; const L = E.L || 1, ux = (E.b.x - E.a.x) / L, uy = (E.b.y - E.a.y) / L, at = (t) => ({ x: E.a.x + ux * t, y: E.a.y + uy * t });
    const t0 = Math.max(0, Math.min(L - 1, +c.a || 0)), t1 = Math.max(t0 + 1, L - Math.max(0, +c.b || 0)), cuts = (c.split || []).map(Number).filter(t => t > t0 + 0.5 && t < t1 - 0.5).sort((u, v) => u - v), ts = [t0, ...cuts, t1];
    ts.slice(0, -1).forEach((u, n) => { const v = ts[n + 1], piece = { ...E, a: at(u), b: at(v), L: v - u, cut: i }; if (n) more.push({ ...piece, part: n }); else edges[i] = piece; }); }
  return { ...g, edges: [...edges, ...more] }; }
const dzAsmNewSlot = (g) => ({ x: r2(g.w / 2), y: r2(g.h / 2), a: 0, L: r2(Math.max(5, Math.min(g.w, g.h) * 0.3)), side: 'out' });
/* The parts the map shows: every object with a closed outline, in board order, turned the way its card is. */
/* Edges as they were. Each card keeps its part's edge list (middle as a fraction of the size, the angle and length),
   so when the part's shape changes, or another part takes its card, a join moves to the edge most like its old one. */
const dzAsmSig = (g) => g.edges.map(E => ({ x: Math.round((E.a.x + E.b.x) / 2 / (g.w || 1) * 1000) / 1000, y: Math.round((E.a.y + E.b.y) / 2 / (g.h || 1) * 1000) / 1000,
  a: Math.round(((Math.atan2(E.b.y - E.a.y, E.b.x - E.a.x) + 2 * Math.PI) % Math.PI) * 1000) / 1000, l: Math.round(E.L / (Math.max(g.w, g.h) || 1) * 1000) / 1000 }));
function dzAsmEdgeMap(was, now) { const out = was.map(() => -1), pr = [];
  was.forEach((o, i) => now.forEach((n, j) => { let da = Math.abs(o.a - n.a); da = Math.min(da, Math.PI - da); pr.push({ i, j, c: Math.hypot(o.x - n.x, o.y - n.y) + da * 0.6 + Math.abs(o.l - n.l) * 0.5 }); }));
  pr.sort((a, b) => a.c - b.c); const di = new Set(), dj = new Set();
  for (const q of pr) { if (di.has(q.i) || dj.has(q.j) || q.c > 0.6) continue; out[q.i] = q.j; di.add(q.i); dj.add(q.j); } return out; }
/* Brings the assembly up to date with the board: a part whose shape changed keeps its card and joins (on the edge
   most like the old one); a part that is gone loses its card, and the edge it was joined to on the other part is
   marked as left loose. Changes nothing on the board. True if it changed the assembly. */
function dzAsmSync(S) { const A = S.doc.asm; if (!A) return false; const W = S._asmGeo ||= new WeakMap(); let ch = false;
  A.cards ||= {}; A.links ||= []; const live = new Map();
  /* a shape edited in place (its nodes moved) is read again */
  const K = S._asmKey ||= new WeakMap();
  for (const o of S.doc.objs) { if (o.t === 'text' || o.t === 'image') continue; const key = JSON.stringify([o.t, o.subs, o.w, o.h, o.rx, o.n, o.inner, o.star, o.rot]); if (K.get(o) !== key) { K.set(o, key); W.delete(o); } let g = W.get(o); if (g === undefined) { g = dzAsmGeo(o); W.set(o, g); } if (g) live.set(o.id, g); }
  const ids = new Set([...Object.keys(A.cards), ...A.links.flatMap(l => [l.a[0], l.b[0]])]), remap = new Map();
  for (const id of ids) { const g = live.get(id); if (!g) continue; const c = A.cards[id] ||= {}, now = dzAsmSig(g);
    if (!c.esig) { c.esig = now; ch = true; continue; } if (JSON.stringify(c.esig) === JSON.stringify(now)) continue;
    const mp = dzAsmEdgeMap(c.esig, now), n0 = c.esig.length, n1 = now.length; remap.set(id, (e) => e >= n0 ? n1 + (e - n0) : mp[e]); c.esig = now; ch = true; }
  const lose = (id, e) => { const c = A.cards[id]; if (!c || !(e >= 0)) return; c.lost ||= []; if (!c.lost.includes(e)) c.lost.push(e); }, keep = [];
  for (const l of A.links) { for (const end of [l.a, l.b]) { const f = remap.get(end[0]); if (f) end[1] = f(end[1]) ?? -1; }
    const ga = live.get(l.a[0]), gb = live.get(l.b[0]); if (ga && gb && l.a[1] >= 0 && l.b[1] >= 0) { keep.push(l); continue; }
    ch = true; if (ga && l.a[1] >= 0) lose(l.a[0], l.a[1]); if (gb && l.b[1] >= 0) lose(l.b[0], l.b[1]); }
  A.links = keep;
  for (const [id, f] of remap) { const c = A.cards[id]; if (c.j) { const j = {}; for (const [k, v] of Object.entries(c.j)) { const n = f(+k); if (n >= 0) j[n] = v; } c.j = j; }
    if (c.lost) c.lost = c.lost.map(f).filter(n => n >= 0); }
  /* a loose mark goes once something is joined there again */
  for (const l of A.links) for (const [id, e] of [l.a, l.b]) { const c = A.cards[id]; if (c?.lost?.includes(e)) { c.lost = c.lost.filter(x => x !== e); ch = true; } }
  for (const c of Object.values(A.cards)) if (c.lost && !c.lost.length) delete c.lost;
  for (const id of Object.keys(A.cards)) if (!S.doc.objs.some(o => o.id === id)) { delete A.cards[id]; ch = true; }
  return ch; }
/* Swap two parts' places: each takes the other's card (place, type and the rest) and joins, on its most alike edges. */
function dzAsmSwap(S, A, id1, id2) { const P = dzAsmParts(S), g1 = S._asmGeo.get(P.find(p => p.id === id1)?.o), g2 = S._asmGeo.get(P.find(p => p.id === id2)?.o); if (!g1 || !g2) return;
  const s1 = dzAsmSig(g1), s2 = dzAsmSig(g2), c1 = A.cards[id1] || {}, c2 = A.cards[id2] || {}, m12 = dzAsmEdgeMap(c1.esig || s1, s2), m21 = dzAsmEdgeMap(c2.esig || s2, s1);
  const f12 = (e) => e >= s1.length ? s2.length + (e - s1.length) : m12[e], f21 = (e) => e >= s2.length ? s1.length + (e - s2.length) : m21[e];
  const xy = (c) => ({ x: c.x, y: c.y });
  const n1 = { ...c2, ...xy(c1), esig: s1 }, n2 = { ...c1, ...xy(c2), esig: s2 };
  for (const [n, f] of [[n1, f21], [n2, f12]]) { delete n.m; delete n.slots; delete n.lost; if (n.j) { const j = {}; for (const [k, v] of Object.entries(n.j)) { const e = f(+k); if (e >= 0) j[e] = v; } n.j = j; } }
  A.cards[id1] = n1; A.cards[id2] = n2;
  for (const l of A.links) for (const end of [l.a, l.b]) { if (end[0] === id1) { end[0] = id2; end[1] = f12(end[1]) ?? -1; } else if (end[0] === id2) { end[0] = id1; end[1] = f21(end[1]) ?? -1; } }
  A.links = A.links.filter(l => l.a[1] >= 0 && l.b[1] >= 0 && l.a[0] !== l.b[0]);
  for (const c of Object.values(A.cards)) { if (c.to === id1) c.to = id2; else if (c.to === id2) c.to = id1; if (c.sit === id1) c.sit = id2; else if (c.sit === id2) c.sit = id1; } }
/* A shape split on the board (o.sp, the same on every piece) is one part in Assemble: its pieces' outlines joined
   back into the whole (the fit gap closed), so it keeps the card, edges and belts it had. The pieces are kept, set in
   the whole's frame, so 3D draws each with the seam between, and the card shows them. Cached on the first piece. */
const DZ_ASM_SPG = new WeakMap();
function dzAsmSplitObj(S, list) { const f = list[0], hit = DZ_ASM_SPG.get(f); if (hit && hit.list.length === list.length && hit.list.every((q, i) => q === list[i])) return hit.vo;
  const C = ClipperLib, g0 = 0.3;
  /* each piece's largest ring is its outline; the rest are its holes */
  const outl = [], hl = []; for (const o of list) { const rs = dzToSubs(o).filter(s => s.z).map(s => ({ s, pts: dzFlatten([s], 0.05)[0]?.pts || [] })).filter(r => r.pts.length > 2);
    const ar = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a); }; rs.sort((a, b) => ar(b.pts) - ar(a.pts)); if (!rs.length) continue; outl.push(rs[0].pts); for (const r of rs.slice(1)) hl.push(r.s); }
  const grow = (paths, d) => { const co = new C.ClipperOffset(2, 0.01 * DZ_CS), o = new C.Paths(); co.AddPaths(paths, C.JoinType.jtMiter, C.EndType.etClosedPolygon); co.Execute(o, d * DZ_CS); return o; };
  const c = new C.Clipper(), u = new C.Paths(); c.AddPaths(grow(dzToC(outl.map(pts => ({ pts }))), g0), C.PolyType.ptSubject, true); c.Execute(C.ClipType.ctUnion, u, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const whole = C.Clipper.CleanPolygons(grow(u, -g0), 0.02 * DZ_CS).map(r => ({ z: true, p: r.map(q => N(q.X / DZ_CS, q.Y / DZ_CS)) }));
  const nm = (f.name || 'Part').replace(/ 1$/, ''), vo = { id: f.id, t: 'path', c: f.c, name: nm, subs: whole.concat(hl), _pieces: list }; DZ_ASM_SPG.set(f, { list, vo }); return vo; }
function dzAsmParts(S) { const W = S._asmGeo ||= new WeakMap(), A = dzAsmDoc(S), out = [], grp = new Map();
  for (const o of S.doc.objs) if (o.sp && o.t === 'path') { if (!grp.has(o.sp)) grp.set(o.sp, []); grp.get(o.sp).push(o); }
  S.doc.objs.forEach((o0) => { if (o0.t === 'text' || o0.t === 'image') return; let o = o0, pcs = null;
    if (o0.sp && grp.get(o0.sp)?.length > 1) { const L = grp.get(o0.sp); if (L[0] !== o0 || typeof ClipperLib === 'undefined') return; o = dzAsmSplitObj(S, L); pcs = L; }
    let g = W.get(o); if (g === undefined) { g = dzAsmGeo(o); W.set(o, g); } if (!g) return;
    const c = A.cards?.[o.id]; let gx = dzAsmXf(dzAsmEdgeCut(dzAsmSlotted(g, c?.slots), c?.type === 'flex' || c?.bends?.length ? null : c?.ecut), c?.rot, c?.flip), bends = null;
    /* bends work on any part that has them set, not only a Flex bend */
    if (c?.bends?.length) { bends = dzAsmBendsXf(c.bends, g.w, g.h, c.rot, c.flip); gx = dzAsmBendSplit(gx, bends); }
    /* the pieces in the part's frame, turned with it */
    let pieces = null; if (pcs) { const gq = (q) => { let v = W.get(q); if (v === undefined) { v = dzAsmGeo(q); W.set(q, v); } return v; };
      const pr = pcs.map(q => { const G = gq(q); if (!G) return []; const dx = G.ox - g.ox, dy = G.oy - g.oy; return G.rings.map(r => r.map(({ x, y }) => ({ x: x + dx, y: y + dy }))); }), n = pr.map(r => r.length);
      const t = (c?.rot || c?.flip) ? dzAsmXf({ ...g, rings: [g.rings[0], ...pr.flat()] }, c?.rot, c?.flip).rings.slice(1) : pr.flat(); pieces = []; let k = 0; for (const m of n) { pieces.push(t.slice(k, k + m)); k += m; } }
    out.push({ o, g: gx, id: o.id, i: out.length, bends, ...(pieces ? { pieces } : {}) }); });
  return out; }
/* A bend splits every outline edge it crosses: the flat stretches either side of it become edges of their own, so each
   can be belted to another part. The first stretch keeps the edge's number; the rest are added after the others. Each
   stretch keeps its middle (bm), which says which flat part of the bent piece it belongs to. */
function dzAsmBendSplit(g, bends) { const E = g.edges.slice(), more = [], inZ = (q) => bends.some(z => { const v = z.axis === 'h' ? q.y : q.x, a = +z.at || 0; return v > a + 1e-6 && v < a + Math.max(0.1, +z.len || 0) - 1e-6; });
  /* a slot line is not split: it is read on the stretch under its middle */
  E.forEach((e, i) => { if (e.slot != null) { E[i] = { ...e, bm: { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 } }; return; } const ts = [0, 1], P = (t) => ({ x: e.a.x + (e.b.x - e.a.x) * t, y: e.a.y + (e.b.y - e.a.y) * t });
    for (const z of bends) { const ax = z.axis === 'h' ? 'y' : 'x', av = e.a[ax], bv = e.b[ax]; if (Math.abs(bv - av) < 1e-9) continue;
      for (const v of [+z.at || 0, (+z.at || 0) + Math.max(0.1, +z.len || 0)]) { const t = (v - av) / (bv - av); if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); } }
    ts.sort((p, q) => p - q); const pcs = [];
    for (let k = 0; k + 1 < ts.length; k++) { const a = P(ts[k]), b = P(ts[k + 1]), L = Math.hypot(b.x - a.x, b.y - a.y), m = P((ts[k] + ts[k + 1]) / 2); if (L >= 1 && !inZ(m)) pcs.push({ ...e, a, b, L, bm: m }); }
    if (!pcs.length) { E[i] = { ...e, bm: P(0.5), bent: true }; return; } E[i] = pcs[0]; more.push(...pcs.slice(1)); });
  return { ...g, edges: E.concat(more) }; }
/* the flat stretches of a bent part, left to right then top to bottom: the ground between its bends, each by its middle */
function dzAsmStretches(g, bends) { const run = (ax, span) => { const Z = bends.filter(z => (z.axis === 'h') === (ax === 'h')).map(z => [+z.at || 0, (+z.at || 0) + Math.max(0.1, +z.len || 0)]).sort((a, b) => a[0] - b[0]), out = []; let c = 0;
    for (const [a, b] of Z) { if (a - c > 0.5) out.push([c, a]); c = Math.max(c, b); } if (span - c > 0.5) out.push([c, span]); return out.length ? out : [[0, span]]; };
  const xs = run('w', g.w), ys = run('h', g.h), out = []; for (const y of ys) for (const x of xs) out.push({ x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, w: x[1] - x[0], h: y[1] - y[0] }); return out; }
/* A Flex bend part's bends, set in a window over the shape as its card shows it. See dz3dBendChain for what a bend is. */
function dzAsmFlexBoxes(S, p) { const b = dzBoxOf([p.o]), raw = S._asmGeo?.get(p.o), c = dzAsmDoc(S).cards?.[p.id] || {}; if (!b || !raw) return [];
  const X = p.g.X, f = (q) => { if (!X) return q; const x = c.flip ? raw.w - q.x : q.x, dx = x - X.cx, dy = q.y - X.cy; return { x: X.cx + dx * X.cs - dy * X.sn - X.x0, y: X.cy + dx * X.sn + dy * X.cs - X.y0 }; };
  return (S.doc.objs || []).filter(q => q !== p.o && q.t === 'path' && /^Flex cut/.test(q.name || '')).map(q => { const k = dzBoxOf([q]); if (!k) return null; const cx = k.x + k.w / 2, cy = k.y + k.h / 2;
    if (cx < b.x || cx > b.x + b.w || cy < b.y || cy > b.y + b.h) return null;
    const s0 = dzToSubs(q)[0]?.p, vert = s0 ? Math.abs(s0[1][0] - s0[0][0]) < Math.abs(s0[1][1] - s0[0][1]) : k.h > k.w;
    const P = [[k.x, k.y], [k.x + k.w, k.y], [k.x, k.y + k.h], [k.x + k.w, k.y + k.h]].map(([x, y]) => f({ x: x - b.x, y: y - b.y })), d0 = f({ x: 0, y: 0 }), d1 = f(vert ? { x: 0, y: 1 } : { x: 1, y: 0 });
    const runsDown = Math.abs(d1.y - d0.y) > Math.abs(d1.x - d0.x), xs = P.map(q => q.x), ys = P.map(q => q.y);
    return runsDown ? { axis: 'w', at: Math.min(...xs), len: Math.max(...xs) - Math.min(...xs) } : { axis: 'h', at: Math.min(...ys), len: Math.max(...ys) - Math.min(...ys) }; }).filter(Boolean); }
/* the bends a shape carries in its own outline: its thin slits (living hinge cuts), gathered into runs that lie close
   side by side. A run of slits standing up bends the shape across its width, one lying down bends it down its height. */
function dzAsmSlitBends(g) { const out = [];
  const sl = g.rings.slice(1).map(r => { const xs = r.map(q => q.x), ys = r.map(q => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0 }; })
    .filter(b => Math.min(b.w, b.h) < 4.5 && Math.max(b.w, b.h) > 2.5 * Math.min(b.w, b.h));
  for (const axis of ['w', 'h']) { const S = sl.filter(b => axis === 'w' ? b.h > b.w : b.w > b.h).map(b => axis === 'w' ? [b.x0, b.x1] : [b.y0, b.y1]).sort((a, b) => a[0] - b[0]); if (S.length < 2) continue;
    const gaps = S.slice(1).map((s, i) => s[0] - S[i][1]).filter(d => d > 0).sort((a, b) => a - b), pitch = gaps[Math.floor(gaps.length / 2)] || 1, far = Math.max(4, pitch * 3);
    let run = [S[0]]; const end = () => { if (run.length >= 2) { const a = Math.min(...run.map(s => s[0])), b = Math.max(...run.map(s => s[1])); out.push({ axis, at: r2(a), len: r2(b - a) }); } };
    for (const s of S.slice(1)) { if (s[0] - Math.max(...run.map(q => q[1])) > far) { end(); run = []; } run.push(s); } end(); }
  return out; }
function dzAsmBendWin(S, id) { const p = dzAsmParts(S).find(x => x.id === id); if (!p) return; const g = p.g, pad = Math.max(g.w, g.h) * 0.06;
  /* shown, and edited, as on the card: kept as drawn on the board, so they go with the shape when the card turns */
  const raw = S._asmGeo?.get(p.o) || g, cd0 = () => dzAsmDoc(S).cards?.[id] || {};
  const get = () => JSON.parse(JSON.stringify(dzAsmBendsXf(cd0().bends || [], raw.w, raw.h, cd0().rot, cd0().flip) || []));
  const put = (list) => { const c = cd0(); dzAsmMut(S, (A) => { dzAsmCardSet(S, A, id, 'bends', dzAsmBendsUnXf(list, g.w, g.h, c.rot, c.flip)); }); draw(); };
  /* a new bend goes in the middle of the widest stretch the others leave free, so it never lands on one */
  const mk = (kind, axis = 'w', L = []) => { const span = axis === 'w' ? g.w : g.h, iv = L.filter(z => (z.axis === 'h') === (axis === 'h')).map(z => [+z.at || 0, (+z.at || 0) + (+z.len || 0)]).sort((a, b) => a[0] - b[0]);
    let best = [0, span], c = 0; if (iv.length) { best = [0, 0]; c = 0; for (const [a, b] of iv.concat([[span, span]])) { if (a - c > best[1] - best[0]) best = [c, a]; c = Math.max(c, b); } }
    const room = best[1] - best[0], len = Math.max(1, Math.min(span * 0.2, room * 0.5));
    return { kind, axis, at: r2(best[0] + (room - len) / 2), len: r2(len), ang: kind === 'hinge' ? 180 : 90, open: 0, dir: 1 }; };
  const d = dialog(`<div class="dz-bzwin"><div class="dz-wzhd"><b>Bends: ${esc(dzAsmName(S, p.o, p.i))}</b><span class="muted tiny">${r2(g.w)} × ${r2(g.h)} mm · drag a band to move it, or its ends to change it. It snaps to the flex cuts, other bends and the middle; Alt drags free, Shift in 5 mm steps</span></div>
    <svg class="dz-bzsvg" id="dz-bzsvg" viewBox="${-pad} ${-pad} ${g.w + 2 * pad} ${g.h + 2 * pad}" preserveAspectRatio="xMidYMid meet"></svg>
    <div class="row dz-bzadd"><button type="button" class="btn small" data-bz="add-hinge" data-tip="A bend that opens and closes, like a book's spine or a lid. Open in the 3D view moves it">+ Hinge bend</button><button type="button" class="btn small" data-bz="add-corner" data-tip="A bend that stays put, like the corner of the rounded box">+ Corner bend</button><button type="button" class="btn small" data-bz="cuts" data-tip="Finds the bends for you: each run of living hinge slits cut in this shape, and each Flex cut drawn over it, becomes a bend that covers it exactly. Bends already there that it lands on are replaced">Find the bends</button></div>
    <div id="dz-bzlist" class="dz-bzlist"></div><div class="row" style="justify-content:flex-end"><button type="button" class="btn primary" data-bz="done">Done</button></div></div>`, { wide: true });
  const w = d.el;
  const draw = (Lw) => { const L = Lw || get(), ring = (r) => 'M' + r.map(q => r2(q.x) + ' ' + r2(q.y)).join('L') + 'Z';
    $('#dz-bzsvg', w).innerHTML = `<path d="${g.rings.map(ring).join('')}" fill="#d9b98c" stroke="#5c4128" stroke-width="${r2(pad * 0.06)}" fill-rule="evenodd"/>`
      + L.map((z, i) => { const c = z.kind === 'hinge' ? '#1fb5a8' : '#c46a9b', a = +z.at || 0, l = Math.max(0.5, +z.len || 0), R = z.axis === 'h' ? [0, a, g.w, l] : [a, 0, l, g.h], fs = Math.max(g.w, g.h) / 18;
        /* each end a thin line exactly where the bend meets the flat, inside a wider strip that is easy to catch */
        const hw = Math.max(g.w, g.h) / 40, E = (e, v) => z.axis === 'h' ? `<line x1="${-pad / 2}" y1="${r2(v)}" x2="${r2(g.w + pad / 2)}" y2="${r2(v)}" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/><rect x="${-pad / 2}" y="${r2(v - hw)}" width="${r2(g.w + pad)}" height="${r2(2 * hw)}" fill="#000" fill-opacity="0" stroke="none" data-bzd="${i}:${e}" style="cursor:row-resize;outline:none"/>`
          : `<line x1="${r2(v)}" y1="${-pad / 2}" x2="${r2(v)}" y2="${r2(g.h + pad / 2)}" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/><rect x="${r2(v - hw)}" y="${-pad / 2}" width="${r2(2 * hw)}" height="${r2(g.h + pad)}" fill="#000" fill-opacity="0" stroke="none" data-bzd="${i}:${e}" style="cursor:col-resize;outline:none"/>`;
        return `<rect x="${r2(R[0])}" y="${r2(R[1])}" width="${r2(R[2])}" height="${r2(R[3])}" fill="${c}" opacity=".2" data-bzd="${i}:m" style="cursor:move"/>${E('a', a)}${E('b', a + l)}<text pointer-events="none" x="${r2(R[0] + R[2] / 2)}" y="${r2(R[1] + R[3] / 2 + fs / 3)}" font-size="${r2(fs)}" text-anchor="middle" fill="#111">${i + 1}</text>`; }).join('');
    if (Lw) return;
    const seg = (i, k, v, opts) => `<span class="dz-seg">${opts.map(([id, l, t]) => `<button type="button" class="dz-tb ${String(v) === String(id) ? 'on' : ''}" data-bzi="${i}" data-bzk="${k}" data-v="${id}" data-tip="${esc(t)}">${l}</button>`).join('')}</span>`;
    const num = (i, k, l, v, tip, u = 'mm') => `<label class="dz-bznum" data-tip="${esc(tip)}"><span>${l}</span><input class="in" inputmode="decimal" data-bzi="${i}" data-bzn="${k}" value="${r2(+v || 0)}"><em>${u}</em></label>`;
    $('#dz-bzlist', w).innerHTML = L.length ? L.map((z, i) => `<div class="dz-bzrow"><b class="dz-bzno" style="background:${z.kind === 'hinge' ? '#1fb5a8' : '#c46a9b'}">${i + 1}</b>`
      + seg(i, 'kind', z.kind, [['hinge', 'Hinge', 'Opens and closes with Open in the 3D view'], ['corner', 'Corner', 'Stays bent, like the corner of a rounded box']])
      + seg(i, 'axis', z.axis, [['w', 'Across', 'The fold line runs top to bottom, so the shape bends across its width'], ['h', 'Down', 'The fold line runs side to side, so the shape bends down its height']])
      + num(i, 'at', 'Start', z.at, 'Where the bend starts, from the ' + (z.axis === 'h' ? 'top' : 'left') + ' edge') + num(i, 'len', 'Length', z.len, 'How long the bending stretch is: the flex cut')
      + num(i, 'ang', z.kind === 'hinge' ? 'Shut' : 'Angle', z.ang, z.kind === 'hinge' ? 'How far it bends when shut' : 'How far it bends', '°') + (z.kind === 'hinge' ? num(i, 'open', 'Open', z.open, 'How far it bends when open: 0 lies flat', '°') : '')
      + `<button type="button" class="dz-tb ${z.dir === -1 ? 'on' : ''}" data-bzi="${i}" data-bz="flip" data-tip="Bend the other way, toward the other face">Flip</button><button type="button" class="dz-tb" data-bzi="${i}" data-bz="del" data-tip="Remove this bend">Remove</button></div>`).join('')
      : '<p class="muted tiny">No bends yet. Add a hinge bend for one that opens, or a corner bend for one that stays put, or take them from the flex cuts on this shape.</p>'; };
  w.addEventListener('click', (e) => { const b = e.target.closest('[data-bz],[data-bzk]'); if (!b) return; const L = get(), i = +b.dataset.bzi, a = b.dataset.bz;
    if (a === 'done') return d.close(true);
    if (a === 'add-hinge' || a === 'add-corner') { L.push(mk(a.slice(4), 'w', L)); return put(L); }
    if (a === 'cuts') { const F = dzAsmSlitBends(g).concat(dzAsmFlexBoxes(S, p)); if (!F.length) return toast('No bend cuts found: this shape has no runs of thin slits, and no Flex cut lies over it.', 3500);
      const hit = (z, q) => (z.axis === 'h') === (q.axis === 'h') && +z.at < q.at + q.len && q.at < +z.at + (+z.len || 0), N = [];
      for (const q of F) { if (N.some(z => hit(z, q))) continue; const old = L.find(z => hit(z, q)); N.push({ ...(old || mk(L.some(z => z.kind === 'corner') ? 'corner' : 'hinge', q.axis)), axis: q.axis, at: r2(q.at), len: r2(q.len) }); }
      const keep = L.filter(z => !N.some(q => hit(z, q))), all = keep.concat(N).sort((x, y) => (x.axis === 'h') - (y.axis === 'h') || x.at - y.at);
      toast(N.length === 1 ? 'Found 1 bend' : 'Found ' + N.length + ' bends', 2500); return put(all); }
    if (!L[i]) return;
    if (a === 'flip') L[i].dir = L[i].dir === -1 ? 1 : -1; else if (a === 'del') L.splice(i, 1);
    else if (b.dataset.bzk) { const k = b.dataset.bzk; L[i][k] = b.dataset.v; if (k === 'kind') L[i].ang = b.dataset.v === 'hinge' ? 180 : 90; }
    put(L); });
  /* drag a band to move its bend, or an end of it to change where it starts or how long it is */
  const svg = $('#dz-bzsvg', w);
  svg.addEventListener('pointerdown', (e) => { const h = e.target.closest('[data-bzd]'); if (!h) return; e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch {}
    const [i, part] = h.dataset.bzd.split(':'), L = get(), z = L[+i], ax = z.axis !== 'h', span = ax ? g.w : g.h, M = svg.getScreenCTM().inverse();
    const at = (ev) => { const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(M); return ax ? q.x : q.y; }, u0 = at(e), a0 = +z.at || 0, l0 = +z.len || 0;
    /* what an end snaps to: the shape's sides and middle, the flex cuts and slit runs on it, and the other bends' ends */
    const tg = [0, span, span / 2]; try { for (const q of dzAsmSlitBends(g).concat(dzAsmFlexBoxes(S, p))) if ((q.axis === 'h') === !ax) tg.push(q.at, q.at + q.len); } catch {}
    L.forEach((o, k) => { if (k !== +i && (o.axis === 'h') === !ax) tg.push(+o.at || 0, (+o.at || 0) + (+o.len || 0)); });
    const thr = 9 * (svg.viewBox.baseVal.width / (svg.clientWidth || 1)), snap = (v) => { let b = null, bd = thr; for (const t of tg) { const dd = Math.abs(t - v); if (dd < bd) { bd = dd; b = t; } } return b; };
    const guide = (v) => { if (v == null) return; svg.insertAdjacentHTML('beforeend', ax ? `<line x1="${r2(v)}" y1="${r2(-pad)}" x2="${r2(v)}" y2="${r2(g.h + pad)}" class="dz-snapg"/>` : `<line x1="${r2(-pad)}" y1="${r2(v)}" x2="${r2(g.w + pad)}" y2="${r2(v)}" class="dz-snapg"/>`); };
    const mv = (ev) => { let d = at(ev) - u0, gv = null; const free = ev.altKey || ev.shiftKey; if (ev.shiftKey) d = Math.round(d / 5) * 5;
      if (part === 'm') { let na = a0 + d; if (!free) { const s1 = snap(na), s2 = snap(na + l0); if (s1 != null && (s2 == null || Math.abs(s1 - na) <= Math.abs(s2 - na - l0))) { na = s1; gv = s1; } else if (s2 != null) { na = s2 - l0; gv = s2; } }
        z.at = r2(Math.max(0, Math.min(span - l0, na))); }
      else if (part === 'a') { let na = a0 + d; if (!free) { const sv = snap(na); if (sv != null) { na = sv; gv = sv; } } na = Math.max(0, Math.min(a0 + l0 - 1, na)); z.at = r2(na); z.len = r2(a0 + l0 - na); }
      else { let ne = a0 + l0 + d; if (!free) { const sv = snap(ne); if (sv != null) { ne = sv; gv = sv; } } z.len = r2(Math.max(1, Math.min(span - a0, ne - a0))); }
      draw(L); guide(gv); };
    const up = () => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up); if (z.at !== a0 || z.len !== l0) put(L); else draw(); };
    svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up); });
  w.addEventListener('change', (e) => { const t = e.target, k = t.dataset.bzn; if (!k) return; const v = matNum(t.value); if (v == null) return; const L = get(), z = L[+t.dataset.bzi]; if (!z) return;
    z[k] = k === 'ang' || k === 'open' ? Math.max(-360, Math.min(360, v)) : Math.max(k === 'len' ? 0.5 : 0, v); put(L); });
  draw(); }
/* Slots and notches found in a shape as drawn. A notch is a cut in from the outline, two sides facing each other a
   board's thickness or so apart with a short bottom between them, the way parts slot halfway into each other (a
   cross-halving, like a 3D puzzle animal). A slot is a long thin hole right through. Each comes back as a slot line:
   its middle, angle and length (a notch's runs from its mouth to its bottom). */
function dzAsmFindSlots(g, T) { const out = [], lo = 0.4 * T, hi = Math.max(2.5 * T, T + 3);
  const clean = (r) => { const q = r.filter((a, i) => { const b = r[(i + 1) % r.length]; return Math.hypot(b.x - a.x, b.y - a.y) > 0.05; });
    return q.filter((b, i) => { const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length]; return Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 1e-3 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y); }); };
  const inside = (pt) => { let c = false; for (const r of g.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  const line = (A, B, kind) => { const x = (A.x + B.x) / 2, y = (A.y + B.y) / 2; let a = Math.atan2(B.y - A.y, B.x - A.x) * 180 / Math.PI; a = ((a % 180) + 180) % 180;
    out.push({ x: r2(x), y: r2(y), a: r2(a), L: r2(Math.hypot(B.x - A.x, B.y - A.y)), side: 'out', kind }); };
  g.rings.forEach((r0, ri) => { const r = clean(r0), n = r.length; if (n < 4) return;
    if (ri > 0 && n === 4) { const s1 = Math.hypot(r[1].x - r[0].x, r[1].y - r[0].y), s2 = Math.hypot(r[2].x - r[1].x, r[2].y - r[1].y), w = Math.min(s1, s2), L = Math.max(s1, s2);
      if (w >= lo && w <= hi && L >= 1.5 * w) { const k = s1 >= s2 ? 0 : 1, A = { x: (r[k].x + r[(k + 3) % 4].x) / 2, y: (r[k].y + r[(k + 3) % 4].y) / 2 }, B = { x: (r[k + 1].x + r[k + 2].x) / 2, y: (r[k + 1].y + r[k + 2].y) / 2 }; line(A, B, 'slot'); } return; }
    for (let i = 0; i < n; i++) { const p0 = r[i], p1 = r[(i + 1) % n], p2 = r[(i + 2) % n], p3 = r[(i + 3) % n];
      const u = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / L, y: (b.y - a.y) / L, L }; }, e1 = u(p0, p1), e2 = u(p1, p2), e3 = u(p2, p3);
      if (e2.L < lo || e2.L > hi || e1.L < Math.max(2, 0.8 * e2.L) || e3.L < Math.max(2, 0.8 * e2.L)) continue;
      if (e1.x * e3.x + e1.y * e3.y > -0.98 || Math.abs(e1.x * e2.x + e1.y * e2.y) > 0.2) continue;
      const d = Math.min(e1.L, e3.L), B = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, A = { x: B.x - e1.x * d, y: B.y - e1.y * d };
      /* the gap between the two sides is outside the shape for a notch (inside, it is a tab) */
      if (inside({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 })) continue; line(A, B, 'notch'); } });
  return out; }
/* The Slots window: the part as drawn on the board, its notches and slots on it. Drag a slot's middle to move it, an
   end to change its length and angle (the other end stays put). Find the slots takes them from the shape. */
function dzAsmSlotWin(S, id) { const p = dzAsmParts(S).find(x => x.id === id); if (!p) return; const g = S._asmGeo?.get(p.o) || p.g, n0 = g.edges.length, pad = Math.max(g.w, g.h) * 0.08;
  const T = +dzAsmDoc(S).T || 3, get = () => JSON.parse(JSON.stringify(dzAsmDoc(S).cards?.[id]?.slots || []));
  const put = (list, gone = []) => { dzAsmMut(S, (A) => { const c = A.cards[id] || (dzAsmCardSet(S, A, id, 'x', dzAsmCard(A, p).x), A.cards[id]);
    /* links on a slot that goes are taken away, and those on later slots move down */
    for (const i of gone.slice().sort((a, b) => b - a)) { A.links = A.links.filter(l => !(l.a[0] === id && l.a[1] === n0 + i) && !(l.b[0] === id && l.b[1] === n0 + i));
      for (const l of A.links) for (const e of [l.a, l.b]) if (e[0] === id && e[1] > n0 + i) e[1]--; }
    if (list.length) c.slots = list; else delete c.slots; if (S.asmUI.sel?.edge >= n0) S.asmUI.sel = { card: id }; }); draw(); };
  const d = dialog(`<div class="dz-bzwin"><div class="dz-wzhd"><b>Slots: ${esc(dzAsmName(S, p.o, p.i))}</b><span class="muted tiny">${r2(g.w)} × ${r2(g.h)} mm · drag a slot to move it, or an end to change its length and angle. It snaps onto notches and slots cut in the shape, the middle and the edge; Alt drags free, Shift in 5 mm and 15° steps</span></div>
    <svg class="dz-bzsvg" id="dz-slsvg" viewBox="${r2(-pad)} ${r2(-pad)} ${r2(g.w + 2 * pad)} ${r2(g.h + 2 * pad)}" preserveAspectRatio="xMidYMid meet"></svg>
    <div class="row dz-bzadd"><button type="button" class="btn small" data-sw="find" data-tip="Finds the notches cut in from the edge, where another part slots halfway in, and the long thin slots cut right through. Ones already set stay, moved onto what was found">Find the slots</button><button type="button" class="btn small" data-sw="add-notch" data-tip="A notch cut in from the edge: another part with its own notch slides into it, halfway each">+ Notch</button><button type="button" class="btn small" data-sw="add-slot" data-tip="A slot through the middle of the face: a tab or the edge of another part pushes into it">+ Slot</button></div>
    <div id="dz-sllist" class="dz-bzlist"></div><div class="row" style="justify-content:flex-end"><button type="button" class="btn primary" data-sw="done">Done</button></div></div>`, { wide: true });
  const w = d.el, svg = $('#dz-slsvg', w), ends = (z) => { const a = (+z.a || 0) * Math.PI / 180, h = (+z.L || 0) / 2; return [{ x: z.x - Math.cos(a) * h, y: z.y - Math.sin(a) * h }, { x: z.x + Math.cos(a) * h, y: z.y + Math.sin(a) * h }]; };
  const draw = (Lw) => { const L = Lw || get(), ring = (r) => 'M' + r.map(q => r2(q.x) + ' ' + r2(q.y)).join('L') + 'Z', fs = Math.max(g.w, g.h) / 20, hr = Math.max(g.w, g.h) / 45;
    svg.innerHTML = `<path d="${g.rings.map(ring).join('')}" fill="#d9b98c" stroke="#5c4128" stroke-width="${r2(pad * 0.04)}" fill-rule="evenodd"/>`
      + L.map((z, i) => { const [A, B] = ends(z), c = z.kind === 'notch' ? '#9a74d0' : '#c77dff', a = +z.a || 0;
        return `<g transform="translate(${r2(z.x)} ${r2(z.y)}) rotate(${r2(a)})"><rect x="${r2(-(+z.L || 0) / 2)}" y="${r2(-T / 2)}" width="${r2(+z.L || 0)}" height="${r2(T)}" fill="${c}" fill-opacity=".45" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke" data-swd="${i}:m" style="cursor:move"/></g>`
          + [A, B].map((q, k) => `<circle cx="${r2(q.x)}" cy="${r2(q.y)}" r="${r2(hr)}" fill="#fff" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke" data-swd="${i}:${k ? 'b' : 'a'}" style="cursor:crosshair"/>`).join('')
          + `<text pointer-events="none" x="${r2(z.x)}" y="${r2(z.y - T - fs * 0.3)}" font-size="${r2(fs)}" text-anchor="middle" fill="#111">${i + 1}</text>`; }).join('');
    if (Lw) return;
    const seg = (i, k, v, opts) => `<span class="dz-seg">${opts.map(([id, l, t]) => `<button type="button" class="dz-tb ${String(v) === String(id) ? 'on' : ''}" data-swi="${i}" data-swk="${k}" data-v="${id}" data-tip="${esc(t)}">${l}</button>`).join('')}</span>`;
    const num = (i, k, l, v, tip, u = 'mm') => `<label class="dz-bznum" data-tip="${esc(tip)}"><span>${l}</span><input class="in" inputmode="decimal" data-swi="${i}" data-swn="${k}" value="${r2(+v || 0)}"><em>${u}</em></label>`;
    $('#dz-sllist', w).innerHTML = L.length ? L.map((z, i) => `<div class="dz-bzrow"><b class="dz-bzno" style="background:${z.kind === 'notch' ? '#9a74d0' : '#c77dff'}">${i + 1}</b>`
      + seg(i, 'kind', z.kind === 'notch' ? 'notch' : 'slot', [['notch', 'Notch', 'Cut in from the edge: parts slot halfway into each other'], ['slot', 'Slot', 'Cut through the middle of the face']])
      + num(i, 'x', 'Across', z.x, 'Where its middle is, from the left of the part as drawn') + num(i, 'y', 'Down', z.y, 'Where its middle is, from the top of the part as drawn')
      + num(i, 'a', 'Angle', z.a, 'Which way it lies: 0 runs left to right, 90 top to bottom', '°') + num(i, 'L', 'Length', z.L, z.kind === 'notch' ? 'How deep the notch is, from its mouth to its bottom' : 'How long the slot is')
      + seg(i, 'side', z.side === 'in' ? 'in' : 'out', [['out', 'Outside', 'What goes in it stands out of the outside face'], ['in', 'Inside', 'What goes in it stands into the inside']])
      + `<button type="button" class="dz-tb" data-swi="${i}" data-sw="del" data-tip="Remove this slot, and any belt on it">Remove</button></div>`).join('')
      : '<p class="muted tiny">No slots yet. Find the slots takes them from the shape, or add a notch or a slot and drag it into place.</p>'; };
  w.addEventListener('click', (e) => { const b = e.target.closest('[data-sw],[data-swk]'); if (!b) return; const L = get(), i = +b.dataset.swi, a = b.dataset.sw;
    if (a === 'done') return d.close(true);
    if (a === 'add-notch' || a === 'add-slot') { L.push({ ...dzAsmNewSlot(g), kind: a.slice(4) }); return put(L); }
    if (a === 'find') { const F = dzAsmFindSlots(g, T); if (!F.length) return toast('No notches or slots found: none of this shape\'s cuts is about a board thick.', 3500);
      let add = 0; for (const q of F) { const old = L.find(z => Math.hypot(z.x - q.x, z.y - q.y) < Math.max(2, T)); if (old) Object.assign(old, { x: q.x, y: q.y, a: q.a, L: q.L, kind: q.kind }); else { L.push(q); add++; } }
      toast(`Found ${F.length} (${F.filter(q => q.kind === 'notch').length} notch${F.filter(q => q.kind === 'notch').length === 1 ? '' : 'es'}, ${F.filter(q => q.kind === 'slot').length} slot${F.filter(q => q.kind === 'slot').length === 1 ? '' : 's'}): ${add} new`, 3000); return put(L); }
    if (!L[i]) return;
    if (a === 'del') { L.splice(i, 1); return put(L, [i]); }
    if (b.dataset.swk) L[i][b.dataset.swk] = b.dataset.v; put(L); });
  w.addEventListener('change', (e) => { const t = e.target, k = t.dataset.swn; if (!k) return; const v = matNum(t.value); if (v == null) return; const L = get(), z = L[+t.dataset.swi]; if (!z) return;
    z[k] = k === 'L' ? Math.max(2, v) : k === 'a' ? ((v % 180) + 180) % 180 : v; put(L); });
  svg.addEventListener('pointerdown', (e) => { const h = e.target.closest('[data-swd]'); if (!h) return; e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch {}
    const [i, part] = h.dataset.swd.split(':'), L = get(), z = L[+i], M = svg.getScreenCTM().inverse(), at = (ev) => new DOMPoint(ev.clientX, ev.clientY).matrixTransform(M), q0 = at(e), z0 = { ...z }, [A0, B0] = ends(z0);
    /* what it snaps to: a notch or slot cut in the shape (the whole slot goes onto it), the part's middle and the
       other slots' middles (each way on its own), and for an end, the outline and 15° steps */
    const thr = 9 * (svg.viewBox.baseVal.width / (svg.clientWidth || 1)), F = dzAsmFindSlots(g, T), others = L.filter((o, k) => k !== +i);
    const xs = [g.w / 2, ...others.map(o => o.x)], ys = [g.h / 2, ...others.map(o => o.y)], near = (v, list) => { let b = null, bd = thr; for (const t of list) { const dd = Math.abs(t - v); if (dd < bd) { bd = dd; b = t; } } return b; };
    const onOutline = (q) => { let b = null, bd = thr; for (const r of g.rings) for (let k = 0; k < r.length; k++) { const a = r[k], c = r[(k + 1) % r.length], dx = c.x - a.x, dy = c.y - a.y, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2)), px = a.x + t * dx, py = a.y + t * dy, dd = Math.hypot(q.x - px, q.y - py); if (dd < bd) { bd = dd; b = { x: px, y: py }; } } return b; };
    const guides = (G) => { for (const [k, v] of G) svg.insertAdjacentHTML('beforeend', k === 'x' ? `<line x1="${r2(v)}" y1="${r2(-pad)}" x2="${r2(v)}" y2="${r2(g.h + pad)}" class="dz-snapg"/>` : k === 'y' ? `<line x1="${r2(-pad)}" y1="${r2(v)}" x2="${r2(g.w + pad)}" y2="${r2(v)}" class="dz-snapg"/>` : `<circle cx="${r2(v.x)}" cy="${r2(v.y)}" r="${r2(thr * 0.6)}" class="dz-snapg"/>`); };
    const mv = (ev) => { const q = at(ev), free = ev.altKey || ev.shiftKey, G = [];
      if (part === 'm') { let dx = q.x - q0.x, dy = q.y - q0.y; if (ev.shiftKey) { dx = Math.round(dx / 5) * 5; dy = Math.round(dy / 5) * 5; } z.x = r2(z0.x + dx); z.y = r2(z0.y + dy);
        if (!free) { const f = F.find(c => Math.hypot(c.x - z.x, c.y - z.y) < thr * 1.5);
          if (f) { Object.assign(z, { x: f.x, y: f.y, a: f.a, L: f.L }); G.push(['p', f]); }
          else { const sx = near(z.x, xs), sy = near(z.y, ys); if (sx != null) { z.x = r2(sx); G.push(['x', sx]); } if (sy != null) { z.y = r2(sy); G.push(['y', sy]); } } } }
      else { const P = part === 'a' ? B0 : A0; let a = Math.atan2(q.y - P.y, q.x - P.x), L2 = Math.max(2, Math.hypot(q.x - P.x, q.y - P.y)); if (part === 'a') a += Math.PI;
        if (!free) { const o = onOutline(q); if (o) { const a2 = Math.atan2(o.y - P.y, o.x - P.x) + (part === 'a' ? Math.PI : 0), d15 = Math.round(a2 / (Math.PI / 12)) * (Math.PI / 12);
            /* on the outline: square to 15° if that stays on it, else just onto it */
            if (Math.abs(d15 - a2) < 0.06) { a = d15; L2 = Math.hypot(o.x - P.x, o.y - P.y); } else { a = a2; L2 = Math.hypot(o.x - P.x, o.y - P.y); } G.push(['p', o]); }
          else { const d15 = Math.round(a / (Math.PI / 12)) * (Math.PI / 12); if (Math.abs(d15 - a) < 0.07) a = d15; } }
        if (ev.shiftKey) { a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12); L2 = Math.max(5, Math.round(L2 / 5) * 5); }
        const s = part === 'a' ? -1 : 1; z.L = r2(L2); z.a = r2(((a * 180 / Math.PI % 180) + 180) % 180); const ua = (+z.a) * Math.PI / 180, dir = Math.cos(ua) * Math.cos(a) + Math.sin(ua) * Math.sin(a) >= 0 ? 1 : -1;
        z.x = r2(P.x + s * dir * Math.cos(ua) * L2 / 2); z.y = r2(P.y + s * dir * Math.sin(ua) * L2 / 2); }
      draw(L); guides(G); };
    const up = () => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up); if (JSON.stringify(z) !== JSON.stringify(z0)) put(L); else draw(); };
    svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up); });
  draw(); }
/* ---------- Edges window: one part's outline edges, each its own colour, to set how each is used ----------
   Which stretch of an edge counts (drag its ends in) and where it splits in two, the joint it gets (with fingers cut
   into it and the edge it is belted to, from the joint tool), and for each belt on it the fold angle and the nudges. */
function dzAsmEdgeWin(S, id, pick) { const p0 = dzAsmParts(S).find(x => x.id === id); if (!p0) return; const g = S._asmGeo?.get(p0.o) || p0.g, n0 = g.edges.length, pad = Math.max(g.w, g.h) * 0.1;
  const flex = dzAsmCard(dzAsmDoc(S), p0).type === 'flex' || !!dzAsmDoc(S).cards?.[p0.id]?.bends?.length; let sel = pick != null && pick < n0 ? pick : 0;
  const card = () => dzAsmDoc(S).cards?.[id] || {}, cut = (i) => ({ a: 0, b: 0, split: [], ...(card().ecut?.[i] || {}) });
  const putCut = (i, c, drop) => { dzAsmMut(S, (A) => { const cd = A.cards[id] || (dzAsmCardSet(S, A, id, 'x', dzAsmCard(A, p0).x), A.cards[id]);
    /* splits change the extra edges after the slots: belts on them come off, as their edges are no longer the same */
    if (drop) { const base = n0 + (cd.slots?.length || 0); A.links = A.links.filter(l => !(l.a[0] === id && l.a[1] >= base) && !(l.b[0] === id && l.b[1] >= base)); }
    const e = cd.ecut ||= {}, clean = { ...(c.a > 0 ? { a: r2(c.a) } : {}), ...(c.b > 0 ? { b: r2(c.b) } : {}), ...(c.split?.length ? { split: c.split.map(r2).sort((u, v) => u - v) } : {}) };
    if (Object.keys(clean).length) e[i] = clean; else delete e[i]; if (!Object.keys(e).length) delete cd.ecut; }); draw(); };
  const d = dialog(`<div class="dz-bzwin"><div class="dz-wzhd"><b>Edges: ${esc(dzAsmName(S, p0.o, p0.i))}</b><span class="muted tiny">${r2(g.w)} × ${r2(g.h)} mm · tap an edge to set it. Drag its round ends in to use only part of it; drag a square split mark along it. Shift: 5 mm steps</span></div>
    <svg class="dz-bzsvg" id="dz-edsvg" viewBox="${r2(-pad)} ${r2(-pad)} ${r2(g.w + 2 * pad)} ${r2(g.h + 2 * pad)}" preserveAspectRatio="xMidYMid meet"></svg>
    <div id="dz-edset" class="dz-bzlist"></div><div class="row" style="justify-content:flex-end"><button type="button" class="btn primary" data-ed="done">Done</button></div></div>`, { wide: true });
  const w = d.el, svg = $('#dz-edsvg', w), A0 = () => dzAsmDoc(S), part = () => dzAsmParts(S).find(x => x.id === id);
  const lab = (i) => { const q = dzAsmPlugs(A0(), part())[i]; return q ? q : { lab: 'E' + (i + 1), col: '#888', cn: '' }; };
  const draw = (live) => { const ring = (r) => 'M' + r.map(q => r2(q.x) + ' ' + r2(q.y)).join('L') + 'Z', fs = Math.max(g.w, g.h) / 18, hr = Math.max(g.w, g.h) / 45, sw = Math.max(g.w, g.h) / 90;
    let out = `<path d="${g.rings.map(ring).join('')}" fill="#d9b98c" stroke="#5c4128" stroke-width="${r2(sw * 0.4)}" fill-rule="evenodd"/>`;
    g.edges.forEach((E, i) => { const q = lab(i), c = i === sel && live ? live : cut(i), L = E.L || 1, ux = (E.b.x - E.a.x) / L, uy = (E.b.y - E.a.y) / L, at = (t) => ({ x: E.a.x + ux * t, y: E.a.y + uy * t }), on = i === sel;
      const t0 = Math.max(0, +c.a || 0), t1 = L - Math.max(0, +c.b || 0), A = at(t0), B = at(t1), mx = (E.a.x + E.b.x) / 2, my = (E.a.y + E.b.y) / 2, nx = uy, ny = -ux, cx = g.c.x - mx, cy = g.c.y - my, sg = nx * cx + ny * cy > 0 ? -1 : 1;
      out += `<line x1="${r2(E.a.x)}" y1="${r2(E.a.y)}" x2="${r2(E.b.x)}" y2="${r2(E.b.y)}" stroke="${q.col}" stroke-opacity=".3" stroke-width="${r2(sw * (on ? 2.2 : 1.6))}" data-edi="${i}" style="cursor:pointer"/>`
        + `<line x1="${r2(A.x)}" y1="${r2(A.y)}" x2="${r2(B.x)}" y2="${r2(B.y)}" stroke="${q.col}" stroke-width="${r2(sw * (on ? 2.2 : 1.6))}" data-edi="${i}" style="cursor:pointer"/>`
        + `<text pointer-events="none" x="${r2(mx + nx * sg * fs * 0.9)}" y="${r2(my + ny * sg * fs * 0.9 + fs * 0.35)}" font-size="${r2(fs)}" font-weight="700" text-anchor="middle" style="fill:${q.col};stroke:#fff;stroke-width:${r2(sw * 0.35)};paint-order:stroke">${esc(q.lab)}</text>`;
      if (!on || flex) return;
      out += [[A, 'a'], [B, 'b']].map(([P, k]) => `<circle cx="${r2(P.x)}" cy="${r2(P.y)}" r="${r2(hr)}" fill="#fff" stroke="${q.col}" stroke-width="2" vector-effect="non-scaling-stroke" data-edd="${k}" style="cursor:ew-resize"/>`).join('')
        + (c.split || []).map((t, k) => { const P = at(+t); return `<rect x="${r2(P.x - hr)}" y="${r2(P.y - hr)}" width="${r2(hr * 2)}" height="${r2(hr * 2)}" fill="#111" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke" data-edd="s${k}" style="cursor:ew-resize"/>`; }).join(''); });
    svg.innerHTML = out; if (live) return; panel(); };
  const num = (k, l, v, tip, u = 'mm', attr = 'data-edn') => `<label class="dz-bznum" data-tip="${esc(tip)}"><span>${l}</span><input class="in" inputmode="decimal" ${attr}="${k}" value="${r2(+v || 0)}"><em>${u}</em></label>`;
  const panel = () => { const A = A0(), E = g.edges[sel], q = lab(sel), c = cut(sel), cd = card(), j = cd.j?.[sel] || 'fingers', J = S.doc.board?.joint || {};
    const belts = A.links.map((l, k) => [l, k]).filter(([l]) => (l.a[0] === id && l.a[1] === sel) || (l.b[0] === id && l.b[1] === sel)), P = dzAsmParts(S), nm = (e) => { const o = P.find(x => x.id === e[0]); return o ? dzAsmName(S, o.o, o.i) + ' ' + (dzAsmPlugs(A, o)[e[1]]?.lab || 'E' + (e[1] + 1)) : '?'; };
    let h = `<div class="dz-bzrow"><b class="dz-bzno" style="background:${q.col}">${esc(q.lab)}</b><span>${r2(E.L)} mm${q.cn ? ' · ' + esc(q.cn) : ''}</span>`
      + `<span class="dz-seg">${g.edges.map((_, i) => `<button type="button" class="dz-tb ${i === sel ? 'on' : ''}" data-edsel="${i}" style="border-color:${lab(i).col}">${esc(lab(i).lab)}</button>`).join('')}</span></div>`;
    h += `<div class="dz-bzrow"><b>Use</b>` + (flex ? '<span class="muted tiny">A flex part splits its edges at its bends: set them in Set bends.</span>'
      : num('a', 'From start', c.a, 'Leave this much off the start of the edge: belts join only the rest') + num('b', 'From end', c.b, 'Leave this much off the end of the edge')
        + (c.split || []).map((t, k) => num('s' + k, 'Split ' + (k + 1), t, 'Where the edge splits, from its start: each piece gets its own plug and belt'))
        + `<button type="button" class="dz-tb" data-ed="split" data-tip="Split this edge where it is longest, into two pieces each with its own plug">+ Split</button>`
        + ((c.split || []).length ? `<button type="button" class="dz-tb" data-ed="unsplit" data-tip="Join the pieces back into one edge. Belts on the extra pieces come off">No splits</button>` : '')
        + ((c.a || c.b) ? `<button type="button" class="dz-tb" data-ed="whole" data-tip="Use the whole edge again">Whole edge</button>` : '')) + `</div>`;
    h += `<div class="dz-bzrow"><b>Joint</b><span class="dz-seg">${DZ_ASM_JOINTS.map(([k, l, t]) => `<button type="button" class="dz-tb ${j === k ? 'on' : ''}" data-edj="${k}" data-tip="${esc(t)}">${l}</button>`).join('')}</span></div>`
      + `<div class="dz-bzrow"><b>Fingers</b>${num('fw', 'Width', J.w ?? 6, 'How wide each finger is, near enough: the edge is shared out evenly', 'mm', 'data-edf')}${num('ft', 'Depth', J.t ?? (+A.T || 3), 'How deep the fingers go: the sheet thickness', 'mm', 'data-edf')}${num('ff', 'Fit', J.fit ?? 0.1, 'Extra room so they push together: kerf and play', 'mm', 'data-edf')}`
      + `<button type="button" class="dz-tb" data-ed="fingers" data-tip="Cut fingers into this edge of the shape and, if it is belted, the matching gaps into the edge it is belted to. Undo takes them out">Cut fingers</button></div>`;
    h += belts.length ? belts.map(([l, k]) => `<div class="dz-bzrow"><b>Belt</b><span>${esc(nm(l.a))} → ${esc(nm(l.b))}${l.auto ? ' (joined by itself)' : ''}</span>`
        + num('ang', 'Fold', l.ang ?? 90, 'How far the second part folds up off the first: 90 stands it square, 0 lays it flat', '°', 'data-edl="' + k + '" data-edk')
        + num('ox', 'Along', l.ox, 'Slide it along the edge', 'mm', 'data-edl="' + k + '" data-edk') + num('oy', 'Out', l.oy, 'Move it out from the edge (+) or in (-)', 'mm', 'data-edl="' + k + '" data-edk') + num('oz', 'Up', l.oz, 'Lift it off the face (+) or sink it (-)', 'mm', 'data-edl="' + k + '" data-edk')
        + `<button type="button" class="dz-tb" data-ed="unlink" data-k="${k}" data-tip="Take this belt off">Remove</button></div>`).join('')
      : `<div class="dz-bzrow"><span class="muted tiny">No belt on this edge yet: drag from its plug on the card to another part's.</span></div>`;
    $('#dz-edset', w).innerHTML = h; };
  /* the design shape's own straight segment under an assemble edge (in board coordinates), for the joint tool */
  const segOf = (o, E, x0, y0) => { const subs = dzToSubs(o); if (!subs) return null; const ax = E.a.x + x0, ay = E.a.y + y0, bx = E.b.x + x0, by = E.b.y + y0, L = E.L || 1, ux = (bx - ax) / L, uy = (by - ay) / L; let best = null;
    subs.forEach((sb, si) => { if (!sb.z) return; const n = sb.p.length; for (let i = 0; i < n; i++) { const a = sb.p[i], b = sb.p[(i + 1) % n]; if (!dzJtStraight(a, b)) continue; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < L * 0.85) continue;
      if (Math.abs((dx * ux + dy * uy) / l) < 0.999) continue; const off = Math.abs((a[0] - ax) * uy - (a[1] - ay) * ux); if (off > 0.5) continue; if (!best || off < best.off) best = { si, i, off, a, b, l }; } });
    if (!best) return null; const h = { o, subs, si: best.si, i: best.i, t: best.l / 2, L: best.l, A: best.a, B: best.b, u: [(best.b[0] - best.a[0]) / best.l, (best.b[1] - best.a[1]) / best.l], used: [!!best.a[7], !!best.b[7]] };
    const polys = dzFlatten(subs).filter(r => r.z), m = [h.A[0] + h.u[0] * h.L / 2, h.A[1] + h.u[1] * h.L / 2], st = Math.min(0.5, h.L / 4); h.n = [-h.u[1], h.u[0]]; if (dzEvenOdd([m[0] + h.n[0] * st, m[1] + h.n[1] * st], polys)) h.n = [-h.n[0], -h.n[1]]; h.polys = polys; return h; };
  const origin = (o) => { const r = dzFlatten(dzToSubs(o) || [], 0.2).filter(q => q.z && q.pts.length > 2).sort((u, v) => v.pts.length - u.pts.length), xs = [], ys = []; let big = null, ba = 0;
    for (const q of r) { const a = Math.abs(q.pts.reduce((s2, p, k) => { const n = q.pts[(k + 1) % q.pts.length]; return s2 + p[0] * n[1] - n[0] * p[1]; }, 0)); if (a > ba) { ba = a; big = q; } }
    for (const p of big?.pts || []) { xs.push(p[0]); ys.push(p[1]); } return [Math.min(...xs), Math.min(...ys)]; };
  const cutFingers = () => { const A = A0(), mine = p0.o, E = g.edges[sel], [x0, y0] = origin(mine), h = segOf(mine, E, x0, y0);
    if (!h) return toast('That edge is not one straight line in the drawing, or it already has a joint cut in it.', 3500);
    const l = A.links.find(l => (l.a[0] === id && l.a[1] === sel) || (l.b[0] === id && l.b[1] === sel)), oe = l && (l.a[0] === id ? l.b : l.a), op = oe && dzAsmParts(S).find(x => x.id === oe[0]);
    let h2 = null; if (op) { const g2 = S._asmGeo?.get(op.o); const E2 = g2?.edges[oe[1]]; if (E2) { const [a2, b2] = origin(op.o); h2 = segOf(op.o, E2, a2, b2); } }
    const J = dzJoint(S), keep = { ...J }; Object.assign(J, { tool: 'row', mode: 'tabs', pair: false });
    const plan = dzJtPlan(S, h); if (plan.err) { Object.assign(J, keep); return toast(plan.err, 3200); }
    const plan2 = h2 ? dzJtPlan(S, h2, { count: plan.count, mode: 'tabs', phase: !J.phase }) : null; if (plan2?.err) { Object.assign(J, keep); return toast('Its partner: ' + plan2.err, 3200); }
    dzPush(S); dzJtCut(S, h, plan); if (plan2) dzJtCut(S, h2, plan2); Object.assign(J, keep); dzChanged(S); if (S._asmEl) dzAsmDraw(S);
    toast(`${plan.count} fingers of ${r2(plan.fw)} mm cut${h2 ? ', with the matching ones on ' + dzAsmName(S, op.o, op.i) : '. Belt this edge to its partner first to cut both together'}.`, 3500); draw(); };
  w.addEventListener('click', (e) => { const b = e.target.closest('[data-ed],[data-edsel],[data-edj],[data-edi]'); if (!b) return; const c = cut(sel), E = g.edges[sel];
    if (b.dataset.edi != null && b.tagName !== 'BUTTON') { sel = +b.dataset.edi; return draw(); }
    if (b.dataset.edsel != null) { sel = +b.dataset.edsel; return draw(); }
    if (b.dataset.edj) { return dzAsmMut(S, (A) => { const cd = A.cards[id] || (dzAsmCardSet(S, A, id, 'x', dzAsmCard(A, p0).x), A.cards[id]), m = cd.j ||= {}; if (b.dataset.edj === 'fingers') delete m[sel]; else m[sel] = b.dataset.edj; if (!Object.keys(m).length) delete cd.j; }), draw(); }
    const a = b.dataset.ed; if (a === 'done') return d.close(true);
    if (a === 'whole') return putCut(sel, { ...c, a: 0, b: 0 });
    if (a === 'unsplit') return putCut(sel, { ...c, split: [] }, true);
    if (a === 'split') { const ts = [+c.a || 0, ...(c.split || []), E.L - (+c.b || 0)].sort((u, v) => u - v); let k = 0; for (let i = 1; i < ts.length - 1; i++) if (ts[i + 1] - ts[i] > ts[k + 1] - ts[k]) k = i; return putCut(sel, { ...c, split: [...(c.split || []), r2((ts[k] + ts[k + 1]) / 2)] }, true); }
    if (a === 'fingers') return cutFingers();
    if (a === 'unlink') { const k = +b.dataset.k; dzAsmMut(S, (A) => { A.links.splice(k, 1); }); return draw(); } });
  w.addEventListener('change', (e) => { const t = e.target, v = matNum(t.value); if (v == null) return; const E = g.edges[sel];
    if (t.dataset.edn) { const c = cut(sel), k = t.dataset.edn; if (k === 'a' || k === 'b') c[k] = Math.max(0, Math.min(E.L - 2, v)); else { const i = +k.slice(1); c.split[i] = Math.max(0.5, Math.min(E.L - 0.5, v)); } return putCut(sel, c, k[0] === 's'); }
    if (t.dataset.edf) { const J = dzJoint(S), k = { fw: 'w', ft: 't', ff: 'fit' }[t.dataset.edf]; J[k] = Math.max(k === 'fit' ? 0 : 0.2, v); dzSave(S); return; }
    if (t.dataset.edk) { const k = +t.dataset.edl, f = t.dataset.edk; dzAsmMut(S, (A) => { const l = A.links[k]; if (!l) return; if (f === 'ang') l.ang = Math.max(-180, Math.min(180, v)); else if (v) l[f] = v; else delete l[f]; }); return draw(); } });
  svg.addEventListener('pointerdown', (e) => { const h = e.target.closest('[data-edd]'); if (!h) return; e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch {}
    const k = h.dataset.edd, E = g.edges[sel], L = E.L || 1, ux = (E.b.x - E.a.x) / L, uy = (E.b.y - E.a.y) / L, M = svg.getScreenCTM().inverse(), tAt = (ev) => { const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(M); return (q.x - E.a.x) * ux + (q.y - E.a.y) * uy; };
    const c = cut(sel); c.split = [...(c.split || [])]; const c0 = JSON.stringify(c);
    const mv = (ev) => { let t = tAt(ev); if (ev.shiftKey) t = Math.round(t / 5) * 5; else t = Math.round(t * 2) / 2;
      if (k === 'a') c.a = Math.max(0, Math.min(L - (+c.b || 0) - 2, t)); else if (k === 'b') c.b = Math.max(0, Math.min(L - (+c.a || 0) - 2, L - t)); else c.split[+k.slice(1)] = Math.max((+c.a || 0) + 0.5, Math.min(L - (+c.b || 0) - 0.5, t));
      draw(c); };
    const up = () => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up); if (JSON.stringify(c) !== c0) putCut(sel, c, k[0] === 's'); else draw(); };
    svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up); });
  draw(); }
/* the Flex cut paths lying over a shape on the board: each one is a bend */
function dzAsmFlexCuts(S, o) { const b = dzBoxOf([o]); if (!b) return 0;
  return (S.doc.objs || []).filter(q => q !== o && q.t === 'path' && /^Flex cut/.test(q.name || '')).filter(q => { const c = dzBoxOf([q]); if (!c) return false; const x = c.x + c.w / 2, y = c.y + c.h / 2; return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }).length; }
function dzAsmCard(A, p) { const c = A.cards?.[p.id] || {}; return { x: c.x ?? (p.i % 4) * 180 + 10, y: c.y ?? Math.floor(p.i / 4) * 160 + 10, type: c.type === 'slotted' ? 'divider' : c.type || 'other', opens: c.opens || 'hinged', j: c.j || {}, rot: c.rot || 0, flip: !!c.flip, m: c.m, anim: c.anim, to: c.to, on: c.on, ride: c.ride, sit: c.sit, sitAuto: c.sitAuto !== false, sx: +c.sx || 0, sz: +c.sz || 0, nx: +c.nx || 0, nz: +c.nz || 0, lift: +c.lift || 0, over: !!c.over, h: dzAsmCH(p) }; }
/* A card's height: taller when its notches and slots need more room for their plugs down the sides, 15 px each */
function dzAsmCH(p) { const m = (p.g?.edges || []).filter(E => E.slot != null).length, nr = m > 5 ? Math.ceil(m / 2) : m; return Math.max(DZ_ASM_CH, Math.ceil(48 + nr * 15)); }

/* ---------- The card as a plugboard ----------
   Every edge of the outline has a plug along the bottom of its card, every notch and slot a plug down its sides, and
   belts run plug to plug. Each plug has its own colour, drawn on its edge or slot on the shape too. A four-sided part
   always has the same four: Top blue, Right red, Bottom green, Left yellow. Other shapes take the resistor colour
   code in order; notches and slots their own run of colours, so even twenty on one part are told apart. */
const DZ_PLUG_SIDE = { t: ['#2f6fd6', 'blue', 'Top'], r: ['#d63a2f', 'red', 'Right'], b: ['#2f9e4f', 'green', 'Bottom'], l: ['#e3c21c', 'yellow', 'Left'] };
const DZ_PLUG_RES = [['#8b5a2b', 'brown'], ['#d63a2f', 'red'], ['#f08c1a', 'orange'], ['#e3c21c', 'yellow'], ['#2f9e4f', 'green'], ['#2f6fd6', 'blue'], ['#8e44ad', 'violet'], ['#8a8f94', 'grey'], ['#f2f2f2', 'white'], ['#1b1b1b', 'black']];
const DZ_PLUG_SLOT = [['#f08c1a', 'orange'], ['#8e44ad', 'violet'], ['#8b5a2b', 'brown'], ['#e86aa6', 'pink'], ['#29c4d6', 'cyan'], ['#f2f2f2', 'white'], ['#8a8f94', 'grey'], ['#9bd42a', 'lime'], ['#3949ab', 'navy'], ['#a0304e', 'maroon'],
  ['#9a9a2a', 'olive'], ['#1fb5a8', 'teal'], ['#d4af37', 'gold'], ['#fa8072', 'salmon'], ['#b39ddb', 'lavender'], ['#7fe0b0', 'mint'], ['#ff7f50', 'coral'], ['#87ceeb', 'sky'], ['#d2b48c', 'tan'], ['#1b1b1b', 'black']];
const dzPlugInk = (hex) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55 ? '#111' : '#fff'; };
/* the shape as the card shows it: turned over if the card is, never turned round (the map no longer turns cards) */
function dzAsmCardG(A, p) { const rot = +A.cards?.[p.id]?.rot || 0, g = p.g; if (!rot) return g;
  const a = -rot * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), cx = g.w / 2, cy = g.h / 2, f = (q) => ({ x: cx + (q.x - cx) * cs - (q.y - cy) * sn, y: cy + (q.x - cx) * sn + (q.y - cy) * cs });
  const rings = g.rings.map(r => r.map(f)); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of rings[0] || []) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  const t = (q) => { const v = f(q); return { x: v.x - x0, y: v.y - y0 }; };
  return { ...g, w: x1 - x0, h: y1 - y0, c: t(g.c), rings: g.rings.map(r => r.map(t)), edges: g.edges.map(E => ({ ...E, a: t(E.a), b: t(E.b) })) }; }
/* Where a card draws its outline: the scale and the corner of the drawing, inside the plugs. */
function dzAsmFit(g, H = DZ_ASM_CH) { const k = Math.min((DZ_ASM_CW - 44) / (g.w || 1), (H - 52) / (g.h || 1)); return { k, ox: 22 + (DZ_ASM_CW - 44 - g.w * k) / 2, oy: 26 + (H - 52 - g.h * k) / 2 }; }
/* every plug of a card: where it sits on the card, where a belt meets it and which way the belt leaves, its colour and label */
function dzAsmPlugs(A, p) { const g = dzAsmCardG(A, p), W = DZ_ASM_CW, H = dzAsmCH(p), out = [], sl = A.cards?.[p.id]?.slots || [];
  const ol = g.edges.map((E, i) => i).filter(i => g.edges[i].slot == null), sx = g.edges.map((E, i) => i).filter(i => g.edges[i].slot != null);
  /* a four-sided part: each edge named by the side it faces */
  let side = null; if (ol.length === 4) { const sd = ol.map(i => { const E = g.edges[i], mx = (E.a.x + E.b.x) / 2, my = (E.a.y + E.b.y) / 2, L = E.L || 1; let nx = (E.b.y - E.a.y) / L, ny = -(E.b.x - E.a.x) / L;
      if ((g.c.x - mx) * nx + (g.c.y - my) * ny > 0) { nx = -nx; ny = -ny; } return ny < -0.7 ? 't' : ny > 0.7 ? 'b' : nx > 0.7 ? 'r' : nx < -0.7 ? 'l' : ''; });
    if (new Set(sd).size === 4 && !sd.includes('')) side = sd; }
  const n = ol.length, pitch = (W - 16) / Math.max(1, n), pw = Math.max(6, Math.min(24, pitch - 3)), at = side ? (k) => 'trbl'.indexOf(side[k]) : (k) => k;
  ol.forEach((i, k) => { const cx = 8 + pitch * (at(k) + 0.5), [col, cn, sn] = side ? DZ_PLUG_SIDE[side[k]] : DZ_PLUG_RES[k % DZ_PLUG_RES.length];
    out[i] = { i, x: cx - pw / 2, y: H - 18, w: pw, h: 13, ax: cx, ay: H, nx: 0, ny: 1, col, cn, lab: side ? side[k].toUpperCase() : 'E' + (k + 1), what: (sn ? sn + ' edge' : 'Edge ' + (k + 1)) }; });
  const m = sx.length, nr = m > 5 ? Math.ceil(m / 2) : m, top = 26, room = H - 22 - top;
  sx.forEach((i, k) => { const right = k < nr, kk = right ? k : k - nr, cnt = right ? nr : m - nr, step = Math.min(15, room / Math.max(1, cnt)), ph = Math.max(5, Math.min(11, step - 2)), cy = top + step * (kk + 0.5);
    const s0 = sl[g.edges[i].slot] || {}, notch = s0.kind === 'notch', [col, cn] = DZ_PLUG_SLOT[k % DZ_PLUG_SLOT.length], no = g.edges[i].slot + 1;
    out[i] = { i, x: right ? W - 19 : 3, y: cy - ph / 2, w: 16, h: ph, ax: right ? W : 0, ay: cy, nx: right ? 1 : -1, ny: 0, col, cn, lab: (notch ? 'N' : 'S') + no, what: (notch ? 'Notch ' : 'Slot ') + no, slot: 1 }; });
  return out; }
function dzAsmEdgePt(A, p, e) { const c = dzAsmCard(A, p), q = dzAsmPlugs(A, p)[e]; if (!q) return null; return { x: c.x + q.ax, y: c.y + q.ay, nx: q.nx, ny: q.ny }; }

/* ---------- Belts: a grid round the cards, and paths along it ---------- */
const DZ_BELT_G = 12;
function dzAsmRouter(rects) { const G = DZ_BELT_G, M = 120, DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  let x0 = 0, y0 = 0, x1 = 100, y1 = 100; if (rects.length) { x0 = Math.min(...rects.map(r => r.x)); y0 = Math.min(...rects.map(r => r.y)); x1 = Math.max(...rects.map(r => r.x + r.w)); y1 = Math.max(...rects.map(r => r.y + r.h)); }
  const ox = Math.floor(x0 / G) * G - M, oy = Math.floor(y0 / G) * G - M, W = Math.ceil((x1 - ox + M) / G) + 1, H = Math.ceil((y1 - oy + M) / G) + 1, N = W * H;
  const block = new Uint8Array(N), used = new Uint8Array(N); /* used: 1 a run across, 2 a run down */
  for (const r of rects) { const i0 = Math.max(0, Math.floor((r.x - 5 - ox) / G)), i1 = Math.min(W - 1, Math.ceil((r.x + r.w + 5 - ox) / G)), j0 = Math.max(0, Math.floor((r.y - 5 - oy) / G)), j1 = Math.min(H - 1, Math.ceil((r.y + r.h + 5 - oy) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) block[j * W + i] = 1; }
  /* lanes right beside a card cost a little more, so belts keep a lane off the cards where there is room */
  const near = new Uint8Array(N); for (let c = 0; c < N; c++) if (!block[c]) { const i = c % W, j = (c / W) | 0; for (let d = 0; d < 4; d++) { const ni = i + DX[d], nj = j + DY[d]; if (ni >= 0 && nj >= 0 && ni < W && nj < H && block[nj * W + ni]) { near[c] = 1; break; } } }
  const clamp = (v, n) => Math.max(0, Math.min(n - 1, v)), pt = (c) => ({ x: ox + (c % W) * G, y: oy + ((c / W) | 0) * G });
  /* out from a point on a card's side, along d, to the first free cell past the card */
  const port = (x, y, d) => { let i = clamp(Math.round((x - ox) / G), W), j = clamp(Math.round((y - oy) / G), H), n = 0;
    while (n++ < 80 && block[j * W + i]) { const ni = i + DX[d], nj = j + DY[d]; if (ni < 0 || nj < 0 || ni >= W || nj >= H) break; i = ni; j = nj; }
    return { c: j * W + i, d }; };
  const g = new Float32Array(N * 4), from = new Int32Array(N * 4);
  function route(a, b) { g.fill(Infinity); from.fill(-1); const heap = [], bi = b.c % W, bj = (b.c / W) | 0, h = (c) => Math.abs(c % W - bi) + Math.abs(((c / W) | 0) - bj);
    const push = (f, k) => { heap.push([f, k]); let n = heap.length - 1; while (n) { const q = (n - 1) >> 1; if (heap[q][0] <= heap[n][0]) break; [heap[q], heap[n]] = [heap[n], heap[q]]; n = q; } };
    const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let n = 0; for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } } return t; };
    const k0 = a.c * 4 + a.d; g[k0] = 0; push(h(a.c), k0); let end = -1, it = 0;
    while (heap.length && it++ < 150000) { const [f, k] = pop(), c = k >> 2, d = k & 3, g0 = g[k]; if (f - h(c) > g0 + 1e-3) continue;
      if (c === b.c) { end = k; break; }
      const ci = c % W, cj = (c / W) | 0;
      for (let nd = 0; nd < 4; nd++) { if (nd === (d + 2) % 4) continue; const ni = ci + DX[nd], nj = cj + DY[nd]; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const nc = nj * W + ni;
        if (block[nc] && nc !== b.c) continue; const u = used[nc], hz = nd % 2 === 0;
        /* beside a belt running the same way: dearer too, so they spread out */
        const s1 = hz ? (nj > 0 ? used[nc - W] : 0) | (nj < H - 1 ? used[nc + W] : 0) : (ni > 0 ? used[nc - 1] : 0) | (ni < W - 1 ? used[nc + 1] : 0), side = s1 & (hz ? 1 : 2);
        const ng = g0 + 1 + (nd !== d ? 3 : 0) + ((u & (hz ? 1 : 2)) ? 9 : 0) + ((u & (hz ? 2 : 1)) ? 4 : 0) + (near[nc] ? 1.5 : 0) + (side ? 1.5 : 0), nk = nc * 4 + nd;
        if (ng < g[nk]) { g[nk] = ng; from[nk] = k; push(ng + h(nc), nk); } } }
    if (end < 0) return null; const cells = []; for (let k = end; k >= 0; k = from[k]) cells.push(k >> 2); return cells.reverse(); }
  /* a belt from (ax, ay) leaving along ad to (bx, by) arriving from bd: its corner points, and a bridge wherever it
     runs straight across a belt laid before it. mark: whether later belts should keep off it */
  function lay(ax, ay, ad, bx, by, bd, mark) { const a = port(ax, ay, ad), b = port(bx, by, bd), cells = route(a, b);
    if (!cells) return { pts: [{ x: ax, y: ay }, { x: bx, y: by }], br: [] };
    const br = [], dirs = cells.map((c, n) => n ? (Math.abs(c - cells[n - 1]) === 1 ? 1 : 2) : 0);
    for (let n = 0; n < cells.length; n++) { const c = cells[n], o = dirs[n] || dirs[n + 1] || 1, st = !dirs[n + 1] || dirs[n + 1] === o;
      if (st && n > 0 && n < cells.length - 1 && (used[c] & (o === 1 ? 2 : 1)) && !(used[c] & o)) br.push({ ...pt(c), hz: o === 1 });
      if (mark) used[c] |= st ? o : 3; }
    /* the ends leave the card square to its side and step onto the grid, then only the corners are kept */
    const c0 = pt(cells[0]), c1 = pt(cells[cells.length - 1]);
    /* leave and arrive on the grid line itself, so the run off the card is straight with no small jog */
    const sa = ad % 2 ? { x: c0.x, y: ay } : { x: ax, y: c0.y }, sb = bd % 2 ? { x: c1.x, y: by } : { x: bx, y: c1.y };
    const raw = [sa, ad % 2 ? { x: sa.x, y: c0.y } : { x: c0.x, y: sa.y }, ...cells.map(pt), bd % 2 ? { x: sb.x, y: c1.y } : { x: c1.x, y: sb.y }, sb], pts = [raw[0]];
    for (let n = 1; n < raw.length - 1; n++) { const p = pts[pts.length - 1], q = raw[n], r = raw[n + 1]; if (Math.abs((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x)) > 0.01) pts.push(q); }
    pts.push(raw[raw.length - 1]); return { pts, br }; }
  return { lay }; }
/* ---------- 3D: the parts folded together along their links ---------- */
function dzAsmSlotInset(g, ei, T) { const E = g.edges[ei], L = E.L || 1, fx = (E.b.x - E.a.x) / L, fy = (E.b.y - E.a.y) / L; let nx = -fy, ny = fx;
  if ((g.c.x - E.a.x) * nx + (g.c.y - E.a.y) * ny < 0) { nx = -nx; ny = -ny; }
  const ds = [];
  for (const r of g.rings.slice(1)) { const c = r.reduce((s, p) => ({ x: s.x + p.x / r.length, y: s.y + p.y / r.length }), { x: 0, y: 0 }), rx = c.x - E.a.x, ry = c.y - E.a.y, along = rx * fx + ry * fy, d = rx * nx + ry * ny;
    if (along < 0 || along > L || d <= 0 || d > Math.max(6 * T, 0.3 * Math.min(g.w, g.h))) continue;
    const ext = (ux, uy) => { const v = r.map(p => p.x * ux + p.y * uy); return Math.max(...v) - Math.min(...v); };
    if (ext(fx, fy) >= ext(nx, ny)) ds.push(d); }
  if (!ds.length) return T; ds.sort((a, b) => a - b); return Math.max(0, ds[Math.floor(ds.length / 2)] - T / 2); }
/* which part a group is built out from: a Floor that does not move (not a drawer's or a lid's), then any Floor, then
   the part with the most belts. v2 only; older assemblies keep their own order until they are changed over */
const dzAsmRank = (A, c, deg) => (c?.type === 'floor' ? (A.v >= 2 && !c.anim ? 3000 : 1000) : 0) + deg;
const dzV3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
/* Which way each link folds, walked as dzAsmModel walks it: roots are floors first, then the parts with the most
   links, and each part folds off the one it is reached from. A link that only closes a loop points from the part
   placed first. Per link index: true when its b end stays put. */
function dzAsmFoldFrom(A, parts) { const ids = new Set(parts.map(p => p.id)), L = (A.links || []).map((l, i) => ({ l, i })).filter(({ l }) => ids.has(l.a[0]) && ids.has(l.b[0]) && l.a[1] >= 0 && l.b[1] >= 0 && l.a[0] !== l.b[0]);
  const deg = (id) => L.filter(({ l }) => l.a[0] === id || l.b[0] === id).length, rank = (p) => dzAsmRank(A, A.cards?.[p.id] || dzAsmCard(A, p), deg(p.id));
  const out = [], placed = new Map(), add = (id) => placed.set(id, placed.size);
  for (const r of parts.slice().sort((a, b) => rank(b) - rank(a))) { if (placed.has(r.id)) continue; add(r.id); const q = [r.id];
    while (q.length) { const id = q.shift(); for (const { l, i } of L) { const o = l.a[0] === id ? l.b[0] : l.b[0] === id ? l.a[0] : null; if (o == null || placed.has(o)) continue; out[i] = l.b[0] === id; add(o); q.push(o); } } }
  for (const { l, i } of L) if (out[i] == null) out[i] = placed.get(l.b[0]) < placed.get(l.a[0]);
  return out; }
/* The line a part folds on: the parent's edge e, its middle M, the parent's inside normal n, the way w into the
   parent, and O0, where the child's edge goes before any nudge (set in to the slots, or up onto a Plain edge). */
function dzAsmHinge(pp, pg, pe, pj, T) { const tf = (q) => new THREE.Vector3(q.x, q.y, 0).applyMatrix4(pp.m), Ep = pg.edges[pe], P1 = tf(Ep.a), P2 = tf(Ep.b), M = P1.clone().add(P2).multiplyScalar(0.5);
  const e = P2.clone().sub(P1).normalize();
  /* a part in a slot stands out of one face; parts notched into each other cross at the middle of the board */
  if (Ep.slot != null) { const n0 = pp.n.clone(), out = Ep.side !== 'in', w = n0.clone().cross(e).normalize();
    return { M, e, n: out ? n0.clone().negate() : n0, w, O0: M.clone().addScaledVector(n0, Ep.notch ? T / 2 : out ? T : 0).addScaledVector(w, -T / 2), slot: T, notch: !!Ep.notch, L: P1.distanceTo(P2) }; }
  const n = pp.n.clone(), w = tf(pg.c).sub(M); w.addScaledVector(e, -w.dot(e)).addScaledVector(n, -w.dot(n)).normalize();
  const O0 = M.clone().addScaledVector(w, pj === 'slots' ? dzAsmSlotInset(pg, pe, T) : 0).addScaledVector(n, pj === 'plain' ? T : 0);
  return { M, e, n, w, O0, L: P1.distanceTo(P2) }; }
/* The child's own edge, flat: its direction f, middle Q and the way g into the part. */
function dzAsmChildEdge(cg, ce) { const Ec = cg.edges[ce], L = Ec.L || 1, f = { x: (Ec.b.x - Ec.a.x) / L, y: (Ec.b.y - Ec.a.y) / L }, Q = { x: (Ec.a.x + Ec.b.x) / 2, y: (Ec.a.y + Ec.b.y) / 2 };
  let g = { x: -f.y, y: f.x }; if ((cg.c.x - Q.x) * g.x + (cg.c.y - Q.y) * g.y < 0) g = { x: -g.x, y: -g.y }; return { f, Q, g }; }
/* Folded by the link's angle: d runs up the child from the edge, nc is its inside normal, E its edge direction. */
function dzAsmFoldDirs(H, l) { const th = (l.ang ?? 90) * Math.PI / 180;
  return { d: H.w.clone().multiplyScalar(-Math.cos(th)).addScaledVector(H.n, Math.sin(th)), nc: H.w.clone().multiplyScalar(Math.sin(th)).addScaledVector(H.n, Math.cos(th)).normalize(), E: l.flip ? H.e.clone() : H.e.clone().negate() }; }
function dzAsmChildM(H, l, cg, ce) { const { d, nc, E } = dzAsmFoldDirs(H, l), { f, Q, g } = dzAsmChildEdge(cg, ce);
  const O = H.O0.clone().addScaledVector(E, +l.ox || 0).addScaledVector(d, +l.oy || 0).addScaledVector(nc, +l.oz || 0);
  const c1 = E.clone().multiplyScalar(f.x).addScaledVector(d, g.x), c2 = E.clone().multiplyScalar(f.y).addScaledVector(d, g.y);
  const c4 = O.clone().addScaledVector(E, -(Q.x * f.x + Q.y * f.y)).addScaledVector(d, -(Q.x * g.x + Q.y * g.y));
  return { m: new THREE.Matrix4().set(c1.x, c2.x, nc.x, c4.x, c1.y, c2.y, nc.y, c4.y, c1.z, c2.z, nc.z, c4.z, 0, 0, 0, 1), O, d, nc, E }; }
/* ---------- The fold, as built by hand (assembly v2) ----------
   A part is never mirrored: its edge runs along the parent's edge whichever way keeps it a real, unmirrored part,
   with its board side (the face up on the board) toward the inside of the box. Turning the card over is how the
   other side is put inside. Every part stands where its belts fold it from the Floor; a belt's angle and nudges
   say where its b part stands from its a part, and it reads the same from either end. */
function dzAsmChildM2(H, l, cg, ce) { const { d, nc } = dzAsmFoldDirs(H, l), { f, Q, g } = dzAsmChildEdge(cg, ce);
  /* notch into notch: the two notches' bottoms together, their lines running opposite ways, both boards
     crossing at their middles. Nudges still apply; Line up does not, the notches set where it goes. */
  if (H.notch && cg.edges[ce]?.notch) { const Ec = cg.edges[ce], T = H.slot, E = H.e.clone().negate(), c1 = E.clone().multiplyScalar(f.x).addScaledVector(d, g.x), c2 = E.clone().multiplyScalar(f.y).addScaledVector(d, g.y);
    let n = nc.clone(); if (c1.clone().cross(c2).dot(n) < 0) n.negate();
    const O = H.O0.clone().addScaledVector(H.w, T / 2).addScaledVector(H.e, H.L / 2).addScaledVector(E, +l.ox || 0).addScaledVector(d, +l.oy || 0).addScaledVector(n, +l.oz || 0);
    const c4 = O.clone().addScaledVector(n, -T / 2).addScaledVector(c1, -Ec.b.x).addScaledVector(c2, -Ec.b.y);
    return { m: new THREE.Matrix4().set(c1.x, c2.x, n.x, c4.x, c1.y, c2.y, n.y, c4.y, c1.z, c2.z, n.z, c4.z, 0, 0, 0, 1), O, d, nc: n, E }; }
  /* a part in a slot is centred on the slot's line, whichever way it faces */
  if (H.slot) H = { ...H, O0: H.O0.clone().addScaledVector(H.w, H.slot / 2).addScaledVector(nc, -H.slot / 2) };
  const cols = (E) => [E.clone().multiplyScalar(f.x).addScaledVector(d, g.x), E.clone().multiplyScalar(f.y).addScaledVector(d, g.y)];
  let E = H.e.clone().negate(), [c1, c2] = cols(E); if (c1.clone().cross(c2).dot(nc) < 0) { E = H.e.clone(); [c1, c2] = cols(E); }
  /* Line up: the middles together (as drawn by hand), or the edges flush at the start or the end of the first part's edge */
  const lu = l.al && H.L ? (l.al === 'a' ? 1 : -1) * ((cg.edges[ce].L || 0) - H.L) / 2 : 0;
  const O = H.O0.clone().addScaledVector(H.e, lu).addScaledVector(E, +l.ox || 0).addScaledVector(d, +l.oy || 0).addScaledVector(nc, +l.oz || 0);
  const c4 = O.clone().addScaledVector(E, -(Q.x * f.x + Q.y * f.y)).addScaledVector(d, -(Q.x * g.x + Q.y * g.y));
  return { m: new THREE.Matrix4().set(c1.x, c2.x, nc.x, c4.x, c1.y, c2.y, nc.y, c4.y, c1.z, c2.z, nc.z, c4.z, 0, 0, 0, 1), O, d, nc, E }; }
/* where the first part goes: flat with its board side up, or standing with its board side to the back */
const dzAsmRootM = (stand, g, x0 = 0) => stand ? new THREE.Matrix4().set(1, 0, 0, x0, 0, -1, 0, g.h, 0, 0, -1, 0, 0, 0, 0, 1) : new THREE.Matrix4().set(1, 0, 0, x0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
/* the board shape to the card's shape (turned, turned over), as a matrix */
function dzAsmXfM(g0, rot, flip) { const M = new THREE.Matrix4(); if (!rot && !flip) return M; const { cs, sn, cx, cy, x0, y0 } = dzAsmXf(g0, rot, flip).X;
  M.set(cs, -sn, 0, cx - cx * cs + cy * sn - x0, sn, cs, 0, cy - cx * sn - cy * cs - y0, 0, 0, 1, 0, 0, 0, 0, 1);
  return flip ? M.multiply(new THREE.Matrix4().set(-1, 0, 0, g0.w, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)) : M; }
/* a place given as a mirrored frame is the same solid with its thickness counted from the other face */
const dzAsmProper = (M, T) => M.determinant() < 0 ? M.clone().multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, T, 0, 0, 0, 1)) : M;
/* Joins a set of parts up the hand-built way so they land where they stand now (app: each part's place, for its board
   shape g0): each card turned over or not so its inside faces in, each belt given the angle and nudges that put it
   there, read from the Floor out. Returns the walk (order, depth, group) for laying out the map. */
function dzAsmFitV2(A, geo, app) { const T = +A.T || 3, V3 = (x, y, z) => new THREE.Vector3(x, y, z), C = (id) => A.cards[id] ||= {};
  const ids = [...geo.keys()], links = (A.links || []).filter(l => geo.get(l.a[0])?.edges[l.a[1]] && geo.get(l.b[0])?.edges[l.b[1]] && l.a[0] !== l.b[0]);
  const deg = (id) => links.filter(l => l.a[0] === id || l.b[0] === id).length, rank = (id) => dzAsmRank({ v: 2 }, C(id), deg(id));
  const stand = (id) => /^(wall|door|divider)$/.test(C(id).type || ''), jOf = (id, e) => C(id).j?.[e] || 'fingers';
  const zOf = (M) => V3(0, 0, 0).setFromMatrixColumn(M, 2).normalize();
  /* 1: which way each part's inside faces, from where it stands: so which cards are turned over */
  const nIn = new Map(), order = [], depth = new Map(), grpOf = new Map(), tree = new Set(); let grp = -1;
  const setFlip = (id, n) => { const M = app.get(id); if (!M) return; const f = (zOf(M).dot(n) < 0) !== (M.determinant() < 0); if (f) C(id).flip = true; else delete C(id).flip; };
  for (const r of ids.slice().sort((a, b) => rank(b) - rank(a))) { if (nIn.has(r)) continue;
    const n0 = stand(r) ? V3(0, 0, -1) : V3(0, 1, 0), M = app.get(r); nIn.set(r, M && !stand(r) && C(r).type === 'floor' ? n0 : M ? zOf(dzAsmProper(M, T)) : n0);
    if (M && C(r).type === 'floor') setFlip(r, nIn.get(r));
    order.push(r); depth.set(r, 0); grpOf.set(r, ++grp); const q = [r];
    while (q.length) { const id = q.shift();
      for (const l of links) { if (l.a[0] !== id && l.b[0] !== id) continue; const ch = l.a[0] === id ? l.b[0] : l.a[0]; if (nIn.has(ch)) continue;
        if (l.a[0] !== id && geo.get(l.b[0]).edges[l.b[1]].slot == null) [l.a, l.b] = [l.b, l.a]; tree.add(l);
        const Mp = app.get(id), Mc = app.get(ch); let n = null;
        /* the parent as Assemble will hold it (its card turned over or not), so a slot's sides read the same both passes */
        if (Mp && Mc && l.a[0] === id) { const gp = dzAsmXf(geo.get(id), C(id).rot, C(id).flip), Fp = dzAsmProper(Mp.clone().multiply(dzAsmXfM(geo.get(id), C(id).rot, C(id).flip).invert()), T);
          const H = dzAsmHinge({ m: Fp, n: nIn.get(id) }, gp, l.a[1], jOf(id, l.a[1]), T), { g } = dzAsmChildEdge(geo.get(ch), l.b[1]);
          const dt = V3(g.x, g.y, 0).transformDirection(Mc), ang = Math.atan2(dt.dot(H.n), -dt.dot(H.w)) * 180 / Math.PI; n = dzAsmFoldDirs(H, { ang }).nc; setFlip(ch, n); }
        nIn.set(ch, n || nIn.get(id)); order.push(ch); depth.set(ch, depth.get(id) + 1); grpOf.set(ch, grpOf.get(id)); q.push(ch); } } }
  /* 2: placed as Assemble will place them, each belt fitted to where its b part stands */
  const gX = new Map(ids.map(id => [id, dzAsmXf(geo.get(id), C(id).rot, C(id).flip)])), xf = new Map(ids.map(id => [id, dzAsmXfM(geo.get(id), C(id).rot, C(id).flip)]));
  const tgt = (id, G) => app.get(id) && G.clone().multiply(dzAsmProper(app.get(id).clone().multiply(xf.get(id).clone().invert()), T));
  const root = order[0], placed = new Map(); let G0 = null;
  if (root && app.get(root)) { G0 = dzAsmRootM(stand(root), gX.get(root)).multiply(dzAsmProper(app.get(root).clone().multiply(xf.get(root).clone().invert()), T).invert()); A.g0 = G0.toArray().map(x => Math.round(x * 1e5) / 1e5); A.g0id = root; } else { delete A.g0; delete A.g0id; }
  const G = G0 || new THREE.Matrix4(), mid = (M, g2) => V3(g2.c.x, g2.c.y, T / 2).applyMatrix4(M);
  for (const id of order) { if (depth.get(id)) continue; const t = tgt(id, G); placed.set(id, t || dzAsmRootM(stand(id), gX.get(id))); }
  const fit = (l) => { const pa = l.a[0], ch = l.b[0], pp = placed.get(pa), t = placed.get(ch) && !tree.has(l) ? placed.get(ch) : tgt(ch, G); if (!pp) return;
    let H = dzAsmHinge({ m: pp, n: zOf(pp) }, gX.get(pa), l.a[1], jOf(pa, l.a[1]), T); delete l.flip; delete l.ox; delete l.oy; delete l.oz; delete l.fit; delete l.al;
    if (t) { const { g } = dzAsmChildEdge(gX.get(ch), l.b[1]), dt = V3(g.x, g.y, 0).transformDirection(t); l.ang = r2(Math.atan2(dt.dot(H.n), -dt.dot(H.w)) * 180 / Math.PI);
      /* set by what can be seen and set by hand, not hidden nudges: the joint on the first part's edge (or which side
         of its slot line the part stands), and how the two edges line up. A nudge is kept only for what is left. */
      const gp = gX.get(pa), Ep = gp.edges[l.a[1]], cur = Ep.slot != null ? Ep.side : jOf(pa, l.a[1]), opts = Ep.slot != null ? ['out', 'in'] : ['fingers', 'plain', 'slots'];
      let best = null;
      for (const j of opts) { const g2 = Ep.slot != null ? { ...gp, edges: gp.edges.map((E, i) => i === l.a[1] ? { ...E, side: j } : E) } : gp, Hj = dzAsmHinge({ m: pp, n: zOf(pp) }, g2, l.a[1], Ep.slot != null ? 'fingers' : j, T);
        for (const al of ['', 'a', 'b']) { const lt = { ...l, al }, F = dzAsmChildM2(Hj, lt, gX.get(ch), l.b[1]), r = mid(t, gX.get(ch)).sub(mid(F.m, gX.get(ch))), s = r.length() + (j !== cur ? 0.002 : 0) + (al ? 0.001 : 0);
          if (!best || s < best.s - 1e-6) best = { s, j, al, H: Hj, F, r }; } }
      if (Ep.slot != null) { const sl = C(pa).slots?.[Ep.slot]; if (sl && best.j !== (sl.side === 'in' ? 'in' : 'out')) { sl.side = best.j; gp.edges[l.a[1]] = { ...Ep, side: best.j }; } }
      else { const cj = C(pa).j ||= {}; if (best.j === 'fingers') delete cj[l.a[1]]; else cj[l.a[1]] = best.j; if (!Object.keys(cj).length) delete C(pa).j; }
      if (best.al) l.al = best.al; H = best.H; const F = best.F, r = best.r;
      for (const [k, v] of [['ox', r.dot(F.E)], ['oy', r.dot(F.d)], ['oz', r.dot(F.nc)]]) if (Math.abs(v) > 0.01) l[k] = r2(v); }
    if (tree.has(l)) placed.set(ch, dzAsmChildM2(H, l, gX.get(ch), l.b[1]).m); };
  for (const id of order) for (const l of links) if (tree.has(l) && l.a[0] === id) fit(l);
  for (const l of links) if (!tree.has(l)) { if (order.indexOf(l.b[0]) < order.indexOf(l.a[0])) [l.a, l.b] = [l.b, l.a]; fit(l); }
  A.v = 2; return { order, depth, grpOf, grp, placed: new Set(order) }; }
/* An assembly from before v2, turned into one: fitted to where Assemble shows its parts now, so it looks the same. */
function dzAsmMigrate(S) { const A = S.doc.asm; if (!A || A.v >= 2) return; A.v = 1; let M; try { M = dzAsmModel(S); } catch (err) { console.warn(err); }
  if (!M?.parts) { A.v = 2; return; } const P = dzAsmParts(S), geo = new Map(), app = new Map(), T = +A.T || 3;
  for (const p of P) { const g0 = dzAsmSlotted(S._asmGeo.get(p.o), A.cards[p.id]?.slots); geo.set(p.id, g0); const o = M.placed.get(p.id); if (o) app.set(p.id, o.m.clone().multiply(dzAsmXfM(g0, A.cards[p.id]?.rot, A.cards[p.id]?.flip))); }
  try { dzAsmFitV2(A, geo, app); } catch (err) { console.warn(err); A.v = 2; } dzSave(S); }
/* A new link between two parts that already stand together in 3D: fit its fold (angle, flip, offset) to where the
   part that folds off it stands now, as the Box maker's links are fitted, so joining it again changes nothing. A part
   that stands apart but has the place an app gave it is fitted to that place, beside the part it joins. */
function dzAsmFitLink(S, A, i, M) { if (A.v >= 2) return dzAsmFitLink2(S, A, i, M); const l = A.links[i], P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), T = +A.T || 3, it = (id) => (M.all || M.parts).find(o => o.id === id);
  const [pa, ch] = dzAsmFoldFrom(A, P)[i] ? [l.b, l.a] : [l.a, l.b], pp = M.placed.get(pa[0]), par = by.get(pa[0]), C = by.get(ch[0]);
  if (!pp || !par || !C || !par.g.edges[pa[1]] || !C.g.edges[ch[1]]) return;
  let cp = it(pa[0])?.root === it(ch[0])?.root ? M.placed.get(ch[0]) : null;
  if (!cp) { const fa = dzAsmFixedM(dzAsmCard(A, par), par.g), fc = dzAsmFixedM(dzAsmCard(A, C), C.g); if (!fa || !fc) return;
    cp = { m: pp.m.clone().multiply(fa.invert()).multiply(fc) }; }
  if (pa === l.b) { l.a = pa; l.b = ch; }
  const H = dzAsmHinge(pp, par.g, pa[1], dzAsmCard(A, par).j[pa[1]] || 'fingers', T), { f, Q, g } = dzAsmChildEdge(C.g, ch[1]);
  const lin = (u) => new THREE.Vector3(u.x, u.y, 0).transformDirection(cp.m), dt = lin(g), Et = lin(f), ec = new THREE.Vector3().setFromMatrixColumn(cp.m, 2).normalize();
  const k = { ang: r2(Math.atan2(dt.dot(H.n), -dt.dot(H.w)) * 180 / Math.PI), flip: Et.dot(H.e) > 0 }, { d, nc, E } = dzAsmFoldDirs(H, k);
  const c4 = new THREE.Vector3().setFromMatrixPosition(cp.m); if (nc.dot(ec) < 0) c4.addScaledVector(ec, T);
  const off = c4.addScaledVector(E, Q.x * f.x + Q.y * f.y).addScaledVector(d, Q.x * g.x + Q.y * g.y).sub(H.O0);
  Object.assign(l, k, { ox: r2(off.dot(E)), oy: r2(off.dot(d)), oz: r2(off.dot(nc)) }); if (!l.flip) delete l.flip; }
/* v2: a new belt between two parts that stand together now (or a part the app placed) is fitted to where they stand:
   only its angle and nudges, never a mirror. Anything else folds plain, square on the edge. */
function dzAsmFitLink2(S, A, i, M) { const l = A.links[i], P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), T = +A.T || 3, it = (id) => (M.all || M.parts).find(o => o.id === id);
  const [pa, ch] = dzAsmFoldFrom(A, P)[i] ? [l.b, l.a] : [l.a, l.b], par = by.get(pa[0]), C = by.get(ch[0]);
  /* a part an app placed, set aside when its belts were taken off: fitted to that place again, so joining it the
     same way puts it back where it was */
  const appM = (id) => { const c = A.cards[id], p = by.get(id); if (!c?.m || !A.g0 || !p) return null; const g0 = dzAsmSlotted(S._asmGeo.get(p.o), c.slots);
    const m = new THREE.Matrix4().fromArray(A.g0).multiply(dzAsmProper(new THREE.Matrix4().fromArray(c.m).multiply(dzAsmXfM(g0, c.rot, c.flip).invert()), T)).multiply(dzAsmBentFix(p.g, g0, p.bends, c, T)); return { m, n: new THREE.Vector3().setFromMatrixColumn(m, 2).normalize() }; };
  let pp = M.placed.get(pa[0]) || appM(pa[0]), cp = M.placed.get(ch[0]) || appM(ch[0]);
  if (!pp || !cp || !par || !C || !par.g.edges[pa[1]] || !C.g.edges[ch[1]]) return; if (it(pa[0])?.root !== it(ch[0])?.root && !A.cards[ch[0]]?.m) return;
  if (pa === l.b) { l.a = pa; l.b = ch; } delete l.flip; delete l.ox; delete l.oy; delete l.oz; delete l.al;
  /* a bent part is fitted by the flat stretch its edge is on, as Assemble places it */
  const vt = (o, p, e) => { const E = p.g.edges[e]; if (!o || !p.bends || !E?.bm) return o; const m = o.m.clone().multiply(dz3dBendFrame(p.bends, T, 0, E.bm.x, E.bm.y)); return { ...o, m, n: o.n ? o.n.clone().transformDirection(m.clone().multiply(o.m.clone().invert())) : o.n }; };
  pp = vt(pp, par, pa[1]); cp = vt(cp, C, ch[1]);
  /* a slot line is always the belt's first end: the part in it is fitted from the slot */
  if (C.g.edges[ch[1]].slot != null && par.g.edges[pa[1]].slot == null) return dzAsmFitLink2b(A, l, ch, pa, cp, pp, C, par, T);
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), H = dzAsmHinge(pp, par.g, pa[1], dzAsmCard(A, par).j[pa[1]] || 'fingers', T), { g } = dzAsmChildEdge(C.g, ch[1]);
  const dt = V3(g.x, g.y, 0).transformDirection(cp.m); l.ang = r2(Math.atan2(dt.dot(H.n), -dt.dot(H.w)) * 180 / Math.PI);
  const F = dzAsmChildM2(H, l, C.g, ch[1]), mid = (m) => V3(C.g.c.x, C.g.c.y, T / 2).applyMatrix4(m), r = mid(cp.m).sub(mid(F.m));
  for (const [k, v] of [['ox', r.dot(F.E)], ['oy', r.dot(F.d)], ['oz', r.dot(F.nc)]]) if (Math.abs(v) > 0.01) l[k] = r2(v); }
function dzAsmFitLink2b(A, l, sa, pb, sp, bp, SP, BP, T) { l.a = sa; l.b = pb; const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const H = dzAsmHinge(sp, SP.g, sa[1], dzAsmCard(A, SP).j[sa[1]] || 'fingers', T), { g } = dzAsmChildEdge(BP.g, pb[1]), dt = V3(g.x, g.y, 0).transformDirection(bp.m);
  l.ang = r2(Math.atan2(dt.dot(H.n), -dt.dot(H.w)) * 180 / Math.PI); const F = dzAsmChildM2(H, l, BP.g, pb[1]), mid = (m) => V3(BP.g.c.x, BP.g.c.y, T / 2).applyMatrix4(m), r = mid(bp.m).sub(mid(F.m));
  for (const [k, v] of [['ox', r.dot(F.E)], ['oy', r.dot(F.d)], ['oz', r.dot(F.nc)]]) if (Math.abs(v) > 0.01) l[k] = r2(v); }
/* the belt a door hangs on: the one from its edge to a part that is not a door */
/* Closing up: once a belt has put a part in place, any of its other edges that now lie along an edge of another
   placed part (parallel, within a sheet's thickness of it, overlapping by half the shorter one, the two parts at an
   angle to each other) get a belt too, so a Top belted to one wall is joined to the other three. Only free edges,
   only the parts of the new belt, and never a lid or door that opens, nor a bent part. Returns how many it added. */
function dzAsmAutoClose(S, A, ids) { if (!window.THREE) return 0; let M; try { M = dzAsmModel(S); } catch { return 0; } if (!M?.placed) return 0;
  const T = +A.T || 3, P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const busy = new Set((A.links || []).flatMap(l => [l.a.join(':'), l.b.join(':')])), moving = (id) => ['lid', 'door', 'lidpart'].includes(dzAsmCard(A, by.get(id)).type);
  const info = (id) => { const p = by.get(id), pl = M.placed.get(id); if (!p || !pl || p.bends?.length || moving(id)) return null; const m = pl.m;
    return { id, ec: V3(0, 0, 0).setFromMatrixColumn(m, 2).normalize(), E3: p.g.edges.map((E, i) => { if (E.slot != null || busy.has(id + ':' + i)) return null; const a = V3(E.a.x, E.a.y, 0).applyMatrix4(m), b = V3(E.b.x, E.b.y, 0).applyMatrix4(m), L = a.distanceTo(b); return L < 1 ? null : { a, b, dir: b.clone().sub(a).normalize(), L }; }) }; };
  const cand = [];
  for (const id of new Set(ids)) { const Pn = info(id); if (!Pn) continue;
    for (const q of P) { if (q.id === id) continue; const Q = info(q.id); if (!Q || Math.abs(Pn.ec.dot(Q.ec)) > 0.9) continue;
      Pn.E3.forEach((a, x) => { if (a) Q.E3.forEach((b, y) => { if (!b || Math.abs(a.dir.dot(b.dir)) < 0.999) return;
        const mid = b.a.clone().add(b.b).multiplyScalar(0.5).sub(a.a), dist = mid.clone().addScaledVector(a.dir, -mid.dot(a.dir)).length(); if (dist > T * 1.6) return;
        const t1 = b.a.clone().sub(a.a).dot(a.dir), t2 = b.b.clone().sub(a.a).dot(a.dir), ov = Math.min(Math.max(t1, t2), a.L) - Math.max(Math.min(t1, t2), 0);
        if (ov >= 0.5 * Math.min(a.L, b.L)) cand.push({ a: [id, x], b: [q.id, y], dist }); }); }); } }
  /* notches too: a notch of a part on the new belt that now lies on the same line as a free notch of a crossing part
     (the two halves of one cross-halving joint, end to end or overlapping) is belted to it, so belting one divider
     into a grid joins its other crossings */
  const nl = (id) => { const p = by.get(id), pl = M.placed.get(id); if (!p || !pl || p.bends?.length || moving(id)) return []; const m = pl.m;
    return p.g.edges.map((E, i) => { if (E.slot == null || busy.has(id + ':' + i)) return null; const a = V3(E.a.x, E.a.y, 0).applyMatrix4(m), b = V3(E.b.x, E.b.y, 0).applyMatrix4(m), L = a.distanceTo(b); return L < 1 ? null : { i, a, b, c: a.clone().add(b).multiplyScalar(0.5), dir: b.clone().sub(a).normalize(), L }; }).filter(Boolean); };
  const ecOf = (id) => V3(0, 0, 0).setFromMatrixColumn(M.placed.get(id).m, 2).normalize();
  for (const id of new Set(ids)) { const Na = nl(id); if (!Na.length) continue;
    for (const q of P) { if (q.id === id) continue; const Nb = nl(q.id); if (!Nb.length || Math.abs(ecOf(id).dot(ecOf(q.id))) > 0.3) continue;
      for (const a of Na) for (const b of Nb) { if (Math.abs(a.dir.dot(b.dir)) < 0.98) continue; const v = b.c.clone().sub(a.c), off = v.clone().addScaledVector(a.dir, -v.dot(a.dir)).length(), al = Math.abs(v.dot(a.dir));
        if (off <= T * 1.6 && al <= (a.L + b.L) / 2 + T) cand.push({ a: [id, a.i], b: [q.id, b.i], dist: off + al * 0.01 }); } } }
  cand.sort((u, v) => u.dist - v.dist); const used = new Set(); let n = 0;
  for (const c of cand) { const ka = c.a.join(':'), kb = c.b.join(':'); if (used.has(ka) || used.has(kb)) continue; used.add(ka); used.add(kb); A.links.push({ a: c.a, b: c.b, ang: 90, auto: 1 }); n++; }
  return n; }
function dzAsmHingeLink(S, A, id) { return (A.links || []).find(l => (l.b[0] === id && A.cards[l.a[0]]?.type !== 'door') || (l.a[0] === id && A.cards[l.b[0]]?.type !== 'door')); }
function dzAsmFixedM(cd, g) { if (!cd.m || cd.flip) return null; const m = new THREE.Matrix4().fromArray(cd.m); if (!cd.rot || !g.X) return m; const { cs, sn, cx, cy, x0, y0 } = g.X;
  return m.multiply(new THREE.Matrix4().set(cs, -sn, 0, cx - (cs * cx - sn * cy) - x0, sn, cs, 0, cy - (sn * cx + cs * cy) - y0, 0, 0, 1, 0, 0, 0, 0, 1).invert()); }
const dzAsmAnim = (a) => !a ? null : a.turn ? { role: a.role, turn: { o: dzV3(a.turn.o), ax: dzV3(a.turn.ax), a: a.turn.a } } : a.move ? { role: a.role, move: dzV3(a.move) } : null;
function dzAsmModel(S) { if (S.doc.asm && !S.doc.asm.v) dzAsmMigrate(S); const A = dzAsmDoc(S), parts = dzAsmParts(S), T = +A.T || 3, by = new Map(parts.map(p => [p.id, p])), v2 = A.v >= 2;
  if (!parts.length) return { error: 'There are no closed shapes on the board to assemble.' };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), slotEnd = (e) => by.get(e[0]).g.edges[e[1]].slot != null;
  /* v2: a belt on a slot line is read from the slot, whichever end it was dragged from */
  const links = (A.links || []).filter(l => by.get(l.a[0])?.g.edges[l.a[1]] && by.get(l.b[0])?.g.edges[l.b[1]] && l.a[0] !== l.b[0]).map(l => v2 && slotEnd(l.b) && !slotEnd(l.a) ? { ...l, a: l.b, b: l.a } : l);
  const placed = new Map(), out = []; let speed = 0;
  const tf = (m, q) => V3(q.x, q.y, 0).applyMatrix4(m);
  /* a bent part: where one of its flat stretches went, so a belt on that stretch's edge reads it there (virt), and a part
     placed by one of its stretches is moved back so that stretch lands on the belt (real) */
  const bentOf = (p) => by.get(p.id)?.bends || null;
  const EF = (p, e) => { const b = bentOf(p), E = p.g.edges[e]; return b && E?.bm ? dz3dBendFrame(b, T, 0, E.bm.x, E.bm.y) : null; };
  const virt = (pl, p, e) => { const F = EF(p, e); if (!F || !pl) return pl; const m = pl.m.clone().multiply(F); return { ...pl, m, n: pl.n.clone().transformDirection(m.clone().multiply(pl.m.clone().invert())) }; };
  const real = (m, n, p, e) => { const F = EF(p, e); if (!F) return [m, n, null]; const M = m.clone().multiply(F.invert()); return [M, n.clone().transformDirection(M.clone().multiply(m.clone().invert())), p.g.edges[e].bm]; };
  const put = (p, m, n, extra = {}) => { placed.set(p.id, { m, n }); if (p.pieces) for (const rings of p.pieces) out.push({ id: p.id, name: dzAsmName(S, p.o, p.i), rings, t: T, m, ...extra });
    else out.push({ id: p.id, name: dzAsmName(S, p.o, p.i), rings: p.g.rings, t: T, m, ...extra }); };
  /* a part made by an app keeps the place the app gave it, until its card is turned or turned over */
  /* turning a card only turns it on the map: the app's place is turned back to match. Turning it over does move it. */
  /* v2: a part made by an app that no belt reaches (a door, a shelf, until they have belts) keeps the app's place,
     carried with the Floor */
  const G0 = v2 && A.g0 ? new THREE.Matrix4().fromArray(A.g0) : null;
  const fixed = v2 ? (cd, g, p) => { if (!G0 || !cd.m || !p) return null; const g0 = dzAsmSlotted(S._asmGeo.get(p.o), A.cards[p.id]?.slots);
    return G0.clone().multiply(dzAsmProper(new THREE.Matrix4().fromArray(cd.m).multiply(dzAsmXfM(g0, cd.rot, cd.flip).invert()), T)).multiply(dzAsmBentFix(p.g, g0, p.bends, A.cards[p.id] || {}, T)); } : dzAsmFixedM;
  const anim = (cd) => { const a = dzAsmAnim(cd.anim); if (!a || !G0) return a; return { role: a.role, ...(a.turn ? { turn: { o: a.turn.o.applyMatrix4(G0), ax: a.turn.ax.transformDirection(G0), a: a.turn.a } } : {}), ...(a.move ? { move: a.move.clone().transformDirection(G0).multiplyScalar(a.move.length()) } : {}) }; };
  /* one part folded off another's edge: parent edge pe, child edge ce */
  /* a fitted link (the Box maker's, or one fitted when it was joined) says where its b part stands from its a part.
     Walked the other way, that is undone: the a part goes where the b part says, so either way round it lands the same */
  const back = (par, ch, l) => { const Ha = dzAsmHinge({ m: new THREE.Matrix4(), n: V3(0, 0, 1) }, ch.g, l.a[1], dzAsmCard(A, ch).j[l.a[1]] || 'fingers', T);
    const m = placed.get(par.id).m.clone().multiply(dzAsmChildM(Ha, l, par.g, l.b[1]).m.invert()), mv = dzAsmAnim(dzAsmCard(A, ch).anim);
    put(ch, m, V3(0, 0, 0).setFromMatrixColumn(m, 2).normalize(), mv || {}); return mv || {}; };
  const back2 = (par, ch, l) => { const Ha = dzAsmHinge({ m: new THREE.Matrix4(), n: V3(0, 0, 1) }, ch.g, l.a[1], dzAsmCard(A, ch).j[l.a[1]] || 'fingers', T);
    const m0 = virt(placed.get(par.id), par, l.b[1]).m.clone().multiply(dzAsmChildM2(Ha, l, par.g, l.b[1]).m.invert()), mv = anim(dzAsmCard(A, ch));
    const [m, n, bm] = real(m0, V3(0, 0, 0).setFromMatrixColumn(m0, 2).normalize(), ch, l.a[1]);
    put(ch, m, n, { ...(mv || {}), ...(bm ? { bendAt: bm } : {}) }); return mv || {}; };
  const fold = (par, pe, ch, ce, l) => {
    /* a split belt: the other half flat beside it, as they lay on the board */
    if (l.split && Array.isArray(l.d)) { const s = l.a[0] === par.id ? 1 : -1, m = placed.get(par.id).m.clone().multiply(new THREE.Matrix4().makeTranslation(s * l.d[0], s * l.d[1], 0)); put(ch, m, V3(0, 0, 0).setFromMatrixColumn(m, 2).normalize(), {}); return {}; }
    if (v2 && l.b[0] === par.id) return back2(par, ch, l);
    if (!v2 && l.b[0] === par.id && ('ox' in l || l.fit) && ch.g.edges[l.a[1]]?.slot == null) return back(par, ch, l); const H = dzAsmHinge(virt(placed.get(par.id), par, pe), par.g, pe, dzAsmCard(A, par).j[pe] || 'fingers', T), F = (v2 ? dzAsmChildM2 : dzAsmChildM)(H, l, ch.g, ce);
    /* how it opens, for a lid or a door: about the edge it hangs on */
    const cd = dzAsmCard(A, ch), ax = H.w.clone().negate().cross(H.n).normalize(), span = Math.max(ch.g.w, ch.g.h);
    let mv = null; if (cd.type === 'lid' || cd.type === 'door') { const op = cd.opens || 'hinged';
      const dc = A.cards[ch.id] || {}, sw = (+dc.swing || 100) * (dc.sdir === -1 ? -1 : 1);
      /* a door turns about a line half a sheet in from its hinge edge, in the middle of its thickness */
      /* a lid's own settings: how far it swings and which way, how high it lifts, how far and which way it slides */
      const la = (+dc.lswing || 105) * (dc.lsdir === -1 ? -1 : 1), up = +dc.lup > 0 ? +dc.lup : Math.max(40, span * 0.5), sl = +dc.lslide > 0 ? +dc.lslide : span * 0.8;
      const way = { out: F.d.clone(), in: F.d.clone().negate(), left: (F.E || ax).clone().negate(), right: (F.E || ax).clone() }[dc.lsway || 'out'] || F.d.clone();
      /* the lid's hinge line: on its edge, or set back behind it (+) and up (+) */
      const un = F.nc.clone(); if (un.y < 0) un.negate(); const lo = F.O.clone().addScaledVector(F.d, -(+dc.lhb || 0)).addScaledVector(un, +dc.lhu || 0), tilt = +dc.ltilt || 0;
      /* a door turns about a line half a sheet in from its hinge edge, in the middle of its thickness, moved by its own hinge line too */
      const dp = cd.type === 'door' ? (Array.isArray(dc.piv) ? V3(...dc.piv).applyMatrix4(F.m) : F.O.clone().addScaledVector(F.d, T / 2).addScaledVector(F.nc, T / 2)).addScaledVector(F.d, -(+dc.lhb || 0)).addScaledVector(un, +dc.lhu || 0) : null;
      const role = cd.type === 'door' ? 'door' : 'lid';
      mv = op === 'hinged' ? { role, turn: { o: dp || lo, ax, a: cd.type === 'door' ? -sw : -la } }
        : op === 'lift' ? { role, move: V3(0, up, 0), ...(tilt ? { turn: { o: dp || lo, ax, a: -tilt } } : {}) } : { role, move: way.normalize().multiplyScalar(sl) };
      if (+dc.lspeed > 0) speed = Math.max(speed || 0, +dc.lspeed); }
    mv ||= anim(cd); const [Mr, Nr, bm] = real(F.m, F.nc, ch, ce); put(ch, Mr, Nr, { ...(mv || {}), ...(bm ? { bendAt: bm } : {}) }); return mv || {}; };
  /* roots: floors first, then the parts with the most links; each group of linked parts set beside the last */
  /* the part an app's places were taken from stays the one the build starts from, so taking a belt off moves nothing else */
  const deg = (id) => links.filter(l => l.a[0] === id || l.b[0] === id).length, rank = (p) => dzAsmRank(A, A.cards?.[p.id] || dzAsmCard(A, p), deg(p.id)) + (v2 && A.g0 && A.g0id === p.id ? 1e5 : 0);
  /* only the parts that are linked or given a type: loose ones stay on the map */
  /* v2: a part is in the build once a belt joins it. The anchor always is, and so is a part an app placed (a knob)
     until its belts are taken off; a knob goes with the part it is on */
  const anc = v2 ? parts.slice().sort((a, b) => rank(b) - rank(a))[0]?.id : null;
  /* a part set to sit on a part in the build is in it too */
  const in2 = (p, k = 0) => { const c = A.cards[p.id] || {}; if (deg(p.id) > 0 || p.id === anc || (!!c.m && !c.off)) return true;
    const on = c.sit && c.sit !== p.id && by.get(c.sit); return !!on && k < 8 && in2(on, k + 1); };
  const shown = v2 ? (p) => { if (!in2(p)) return false; const c = dzAsmCard(A, p); if (deg(p.id) > 0 || (c.type !== 'handle' && c.type !== 'lidpart')) return true;
      const lids = parts.filter(q => dzAsmCard(A, q).type === 'lid'), h = c.type === 'handle' ? parts.find(q => q.id === dzAsmHost(A, parts, c)) : lids.find(q => q.id === c.to) || lids[0]; return !h || in2(h); }
    : (p) => deg(p.id) > 0 || dzAsmCard(A, p).type !== 'other';
  if (!parts.some(shown)) return { error: 'Click a part on the map and make it the Floor, then drag from its edges to the other parts.' };
  let x0 = 0; for (const p of parts.filter(shown)) { const m = fixed(dzAsmCard(A, p), p.g, p); if (m) for (const q of p.g.rings[0]) x0 = Math.max(x0, tf(m, q).x + 40); }
  for (const r of parts.filter(shown).sort((a, b) => rank(b) - rank(a))) { if (placed.has(r.id)) continue;
    const cd = dzAsmCard(A, r), ty = cd.type, stand = ty === 'wall' || ty === 'door' || ty === 'divider', fm = fixed(cd, r.g, r);
    const m = fm || (v2 ? dzAsmRootM(stand, r.g, x0) : stand ? new THREE.Matrix4().set(1, 0, 0, x0, 0, -1, 0, r.g.h, 0, 0, 1, 0, 0, 0, 0, 1) : new THREE.Matrix4().set(1, 0, 0, x0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1));
    const own = anim(cd) || (ty === 'lid' ? { role: 'lid', move: V3(0, Math.max(40, Math.max(r.g.w, r.g.h) * 0.5), 0) } : null);
    const first = out.length; put(r, m, v2 || fm ? V3(0, 0, 0).setFromMatrixColumn(m, 2).normalize() : stand ? V3(0, 0, 1) : V3(0, 1, 0), own || {});
    const q = [r.id], mv = new Map(); if (own && ty === 'lid') mv.set(r.id, own);
    /* a split part's other half goes with it at once, before any other belt can reach it, so the halves stay as one */
    const twin = (id) => { for (const l of links) { if (!l.split) continue; const o = l.a[0] === id ? l.b[0] : l.b[0] === id ? l.a[0] : null; if (!o || placed.has(o) || !by.get(o)) continue;
      fold(by.get(id), (l.a[0] === id ? l.a : l.b)[1], by.get(o), (l.a[0] === id ? l.b : l.a)[1], l); const inh = mv.get(id); if (inh) { mv.set(o, inh); Object.assign(out[out.length - 1], { role: inh.role, turn: inh.turn, move: inh.move }); } q.push(o); twin(o); } };
    twin(r.id);
    while (q.length) { const id = q.shift();
      for (const l of links) { const mine = l.a[0] === id ? [l.a, l.b] : l.b[0] === id ? [l.b, l.a] : null; if (!mine || placed.has(mine[1][0])) continue;
        const got = fold(by.get(id), mine[0][1], by.get(mine[1][0]), mine[1][1], l);
        /* a part hung on a lid or door goes with it */
        const inh = got.role ? got : mv.get(id); if (inh) { mv.set(mine[1][0], inh); Object.assign(out[out.length - 1], { role: inh.role, turn: inh.turn, move: inh.move }); }
        q.push(mine[1][0]); twin(mine[1][0]); } }
    for (const it of out.slice(first)) it.root = r.id;
    /* the next group starts past this one */
    if (!fm) { let mx = -Infinity; for (const pt of out.slice(first)) for (const q2 of pt.rings[0]) mx = Math.max(mx, tf(pt.m, q2).x, tf(pt.m, q2).x + pt.m.elements[8] * T); x0 = mx + 40; } }
  /* a part the app placed and carried with another (a rounded box's wall, with its Bottom) counts as in that part's
     group, so a lid sitting On the walls rests on it */
  for (const it of out) { const w = A.cards[it.id]?.with, B = w && out.find(o => o.id === w); if (B) it.root = B.root; }
  /* Sits on: a part laid over another, centred on it and turned the same way, its underside on the top of everything
     in that part's group (Auto) or on the part itself. Its own group comes with it. */
  /* a part sitting on a part that itself sits goes after it */
  const sitDeep = (id, k = 0) => { const s = A.cards[id]?.sit; return s && s !== id && k < 8 ? 1 + sitDeep(s, k + 1) : 0; };
  for (const it of out.slice().sort((a, b) => sitDeep(a.id) - sitDeep(b.id))) { const cd = dzAsmCard(A, parts.find(p => p.id === it.id)); if (!cd.sit || cd.sit === it.id) continue; const B = out.find(o => o.id === cd.sit); if (!B || B.root === it.root) continue;
    const under = !!A.cards[it.id]?.sitUnder;
    const corners = (o) => { const pts = []; for (const q of o.rings[0]) for (const z of [0, o.t]) pts.push(V3(q.x, q.y, z).applyMatrix4(o.m)); return pts; };
    const top = under ? Math.min(...corners(B).map(v => v.y)) : Math.max(...(cd.sitAuto ? out.filter(o => o.root === B.root && o.root !== it.root) : [B]).flatMap(corners).map(v => v.y));
    const bc = B.rings[0].reduce((s, q) => s.add(V3(q.x, q.y, B.t / 2).applyMatrix4(B.m)), V3(0, 0, 0)).multiplyScalar(1 / B.rings[0].length);
    /* it keeps the way it faces: a lid's inside down, a tray floor's inside up */
    /* a part held by nothing but Sits on lies inside down, or inside up when its card is turned over, as by hand */
    const up = deg(it.id) ? V3(0, 0, 0).setFromMatrixColumn(it.m, 2).y > 0 : !!A.cards[it.id]?.flip, c1 = V3(0, 0, 0).setFromMatrixColumn(B.m, 0).setY(0).normalize(), c3 = V3(0, up ? 1 : -1, 0), c2 = c3.clone().cross(c1).normalize();
    const g = parts.find(p => p.id === it.id).g; let lc = it.rings[0].reduce((s, q) => ({ x: s.x + q.x / it.rings[0].length, y: s.y + q.y / it.rings[0].length }), { x: 0, y: 0 });
    /* a bent part lies face to face by one of its flat stretches: that stretch goes flat on the face, the bends carry the rest */
    const bz = bentOf({ id: it.id }), st = bz ? dzAsmStretches(g, bz) : null, sg = st ? st[Math.min(st.length - 1, Math.max(0, +A.cards[it.id]?.sitSeg || 0))] : null; if (sg) lc = { x: sg.x, y: sg.y };
    const o = V3(bc.x + cd.sx, top + (+A.cards[it.id]?.sy || 0) + (under ? (up ? -it.t : 0) : (up ? 0 : it.t)), bc.z + cd.sz).addScaledVector(c1, -lc.x).addScaledVector(c2, -lc.y);
    let nm = new THREE.Matrix4().set(c1.x, c2.x, c3.x, o.x, c1.y, c2.y, c3.y, o.y, c1.z, c2.z, c3.z, o.z, 0, 0, 0, 1);
    if (sg) { nm.multiply(dz3dBendFrame(bz, T, 0, sg.x, sg.y).invert()); it.bendAt = { x: sg.x, y: sg.y }; }
    const D = nm.clone().multiply(it.m.clone().invert());
    /* with it go its own group and the groups of anything riding on it (Lid attachments, handles) */
    const riders = new Set(parts.filter(p => { const k = dzAsmCard(A, p); return (k.type === 'lidpart' && (k.to === it.id || (!k.to && cd.type === 'lid'))) || (k.type === 'handle' && dzAsmHost(A, parts, k) === it.id); }).map(p => out.find(o => o.id === p.id)?.root).filter(Boolean));
    if (it.root === it.id) riders.add(it.id);
    for (const q of (riders.size ? out.filter(x => riders.has(x.root) && (x.root !== B.root)) : [it]).concat(it.root === it.id ? [] : [it])) { q.m = D.clone().multiply(q.m); if (q.turn) q.turn = { ...q.turn, o: q.turn.o.clone().applyMatrix4(D), ax: q.turn.ax.clone().transformDirection(D) }; if (q.move) q.move = q.move.clone().transformDirection(D).multiplyScalar(q.move.length()); } }
  /* Y lift: moves the part alone, after everything joined to it has been placed */
  for (const it of out) { const y = +A.cards[it.id]?.lift || 0; if (!y) continue; it.m = it.m.clone().premultiply(new THREE.Matrix4().makeTranslation(0, y, 0)); if (it.turn) it.turn = { ...it.turn, o: it.turn.o.clone().add(V3(0, y, 0)) }; }
  /* Position, from a card: turned over end for end about its own middle, then slid across (x) and back (z), the part
     alone, after everything joined to it has been placed from where it was */
  for (const it of out) { const c = A.cards[it.id]; if (!c || !(c.over || +c.nx || +c.nz || +c.tnx || +c.tny || +c.tnz)) continue; const g = by.get(it.id).g;
    if (c.over) it.m = it.m.clone().multiply(new THREE.Matrix4().makeTranslation(g.w / 2, 0, T / 2)).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-g.w / 2, 0, -T / 2));
    /* Turn: about the part's own middle, on the view's axes (tip about x, spin about y, roll about z), in that order */
    if (+c.tnx || +c.tny || +c.tnz) { const k = Math.PI / 180, o = V3(g.w / 2, g.h / 2, T / 2).applyMatrix4(it.m), R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((+c.tnx || 0) * k, (+c.tny || 0) * k, (+c.tnz || 0) * k, 'XYZ'));
      const D = new THREE.Matrix4().makeTranslation(o.x, o.y, o.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z)); it.m = D.clone().multiply(it.m);
      if (it.turn) it.turn = { ...it.turn, o: it.turn.o.clone().applyMatrix4(D), ax: it.turn.ax.clone().transformDirection(D) }; if (it.move) it.move = it.move.clone().transformDirection(D).multiplyScalar(it.move.length()); }
    const d = V3(+c.nx || 0, 0, -(+c.nz || 0)); if (d.lengthSq()) { it.m = it.m.clone().premultiply(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z)); if (it.turn) it.turn = { ...it.turn, o: it.turn.o.clone().add(d) }; } }
  /* Lid attachments move with their lid: the one picked, or the first lid */
  const lidOf = (cd) => { const ids = parts.filter(p => dzAsmCard(A, p).type === 'lid').map(p => p.id); return ids.includes(cd.to) ? cd.to : ids[0]; };
  for (const it of out) { const cd = A.cards[it.id]; if (cd?.type !== 'lidpart') continue; const L = out.find(o => o.id === lidOf(cd)); if (!L || !(L.turn || L.move)) continue;
    it.role = L.role || 'lid'; it.turn = L.turn; it.move = L.move; }
  for (const it of out) { const cd = A.cards[it.id]; if (cd?.type !== 'handle' || cd.ride === false || !/^(lid|door)$/.test(cd.on || 'lid')) continue; const H = out.find(o => o.id === dzAsmHost(A, parts, cd)); if (!H || !(H.turn || H.move)) continue;
    it.role = H.role || cd.on || 'lid'; it.turn = H.turn; it.move = H.move; }
  /* a Flex bend part's bends: a corner stays bent; a hinge moves with Open, so it takes a role of its own */
  for (const it of out) { const cd = A.cards[it.id]; if (!cd?.bends?.length) continue; it.bends = by.get(it.id)?.bends || cd.bends; if (!it.role && cd.bends.some(z => z.kind === 'hinge')) it.role = 'bend'; }
  /* a card's eye hides its part from the 3D view only: everything joined to it stays where it is */
  const hid = (id) => !!A.cards[id]?.hide, knobOf = (id) => { const c = dzAsmCard(A, by.get(id)); return c.type === 'handle' ? dzAsmHost(A, parts, c) : null; };
  return { parts: out.filter(o => !hid(o.id) && !hid(knobOf(o.id))), all: out, pl: { T }, placed, speed: speed || 1 }; }

/* ---------- Box maker and cabinet maker: sent already joined up ----------
   The app's own 3D model says where every part goes. Two parts' edges that lie along each other (parallel, within
   a sheet's thickness, overlapping) are linked, and each link gets the angle, turn-over and nudges that make the
   fold land the part exactly where the app put it. Every card also keeps the app's place (m) and how it opens. */
async function dzAsmFromModel(objs, model, opts = {}) { if (!model || model.error) return null; try { await dz3dLoad(); } catch { return null; }
  let parts; try { parts = dz3dParts(model); } catch (err) { console.warn(err); return null; } if (!parts || parts.error) return null;
  const T = parts.pl?.T || 3, V = { parts: [] }, bb = new THREE.Box3(), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const p of parts) { const sh = dz3dShapes(p.rings); if (!sh.length) continue; const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: p.t, bevelEnabled: false, curveSegments: 4 }));
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(p.m); mesh.updateMatrixWorld(true); V.parts.push({ ...p, mesh, base: p.m.clone() }); bb.union(new THREE.Box3().setFromObject(mesh)); }
  /* the key handle, set on the lid the way the 3D view sets it */
  if (model.key) { V.group = new THREE.Group(); try { dz3dKey(V, model.key, null, null); } catch (err) { console.warn(err); } }
  V.size = bb.getSize(V3(0, 0, 0)); try { dz3dRoles(V, parts.pl, model); } catch (err) { console.warn(err); }
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p.x * q.y - q.x * p.y; } return Math.abs(a / 2); };
  const byName = new Map(); for (const p of V.parts) if (!byName.has(p.name)) byName.set(p.name, p);
  const L = [];
  /* the Box maker names its support plate Top support; the engine it is drawn from calls it Top */
  for (const o of objs) { const p = byName.get(o.name) || (o.name === 'Top support' ? byName.get('Top') : null), g = p && dzAsmGeo(o); if (!g) continue;
    const R = p.rings.slice().sort((a, b) => area(b) - area(a))[0], x0 = Math.min(...R.map(q => q.x)), y0 = Math.min(...R.map(q => q.y));
    if (Math.abs(Math.max(...R.map(q => q.x)) - x0 - g.w) > 0.5 || Math.abs(Math.max(...R.map(q => q.y)) - y0 - g.h) > 0.5) continue;
    const m = p.m.clone().multiply(new THREE.Matrix4().makeTranslation(x0, y0, 0)), ec = V3(0, 0, 0).setFromMatrixColumn(p.m, 2).normalize();
    const type = p.door ? 'door' : /^(Lid|Top)$/.test(p.name) && p.role === 'lid' ? 'lid' : /(^| )(Bottom|Base|Floor)$/.test(p.name) ? 'floor' : /Shelf|Divider|Partition/.test(p.name) ? 'divider' : 'wall';
    const v = (x) => [r2(x.x), r2(x.y), r2(x.z)], anim = p.role ? (p.turn ? { role: p.role, turn: { o: v(p.turn.o), ax: v(p.turn.ax), a: p.turn.a } } : p.move ? { role: p.role, move: v(p.move) } : null) : null;
    const E3 = g.edges.map(E => { const a = V3(E.a.x, E.a.y, 0).applyMatrix4(m), b = V3(E.b.x, E.b.y, 0).applyMatrix4(m); return { a, b, dir: b.clone().sub(a).normalize(), L: a.distanceTo(b) }; });
    /* parts that move together: each drawer or door with its own pieces (named after it), or the still ones */
    const mg = p.role ? (o.name.match(/^(Drawer|Door) [\d.]+/)?.[0] || p.role) : '';
    L.push({ id: o.id, name: o.name, g, m, ec, type, anim, E3, lidg: p.role === 'lid', mg }); }
  /* A part the box maker bends (a rounded box's wall, a book box's cover): one strip, which the 3D view only draws in
     flat pieces. It comes as a Flex bend part with a bend wherever the box maker bends it, a corner on a rounded box
     and a hinge on a book, each turned the way that carries the strip round toward the other parts. */
  for (const src of model.src || []) { const e = src.e; let pans = []; try { pans = DZ_BOX.panels(DZ_BOX.plan(e), Math.max(0, +e.fit || 0)).filter(q => q.asm?.kind === 'bend'); } catch {}
    for (const pn of pans) { const o = objs.find(q => q.name === pn.name), g = o && dzAsmGeo(o); if (!g || L.some(Q => Q.id === o.id)) continue; try {
      { const R = DZ_BOX.rings(pn, 0, 0, false), xs = R.flatMap(r => r.map(q => q.x)), ys = R.flatMap(r => r.map(q => q.y)), x0 = Math.min(...xs), y0 = Math.min(...ys), { A: a, ea, eh, ec } = pn.asm;
        const m = new THREE.Matrix4().set(ea.x, -eh.x, ec.x, a.x, ea.y, -eh.y, ec.y, a.y, ea.z, -eh.z, ec.z, a.z, 0, 0, 0, 1).multiply(new THREE.Matrix4().makeTranslation(x0, y0, 0));
        const hinge = e.shape !== 'round';
        /* a bend across the strip's height (a living hinge lid) runs along y, and the card's y runs down from the top */
        const y1 = Math.max(...ys);
        let bends = (pn.bend || []).map(z => ({ kind: hinge ? 'hinge' : 'corner', ...(hinge ? { open: 0 } : {}), axis: z.axis === 'height' ? 'h' : 'w', at: r2(z.axis === 'height' ? y1 - z.start - z.length : z.start - x0), len: r2(z.length), ang: r2(z.length / Math.max(0.5, z.open_radius) * 180 / Math.PI), dir: z.dir === -1 ? -1 : 1 }));
        const cen = L.length ? L.reduce((s, Q) => s.add(V3(Q.g.w / 2, Q.g.h / 2, 0).applyMatrix4(Q.m)), V3(0, 0, 0)).multiplyScalar(1 / L.length) : null;
        /* of the two ways, the one that keeps the strip nearest the rest: its middle and its far end (a rounded wall's
           middle comes round past the base, a book's front cover comes back over its walls) */
        /* sampled along the way it bends: across the width, or up the height for a living hinge strip */
        const byH = bends.some(z => z.axis === 'h'), pt = (f, u) => byH ? f(g.w / 2, u * g.h, 0) : f(u * g.w, g.h / 2, 0);
        const gap = (B) => { const f = dz3dBendXf(B, T, 0), s = pt(f, 0), t = pt(f, 1); if (!cen) return Math.hypot(s[0] - t[0], s[2] - t[2]);
          return [0.5, 1].reduce((d, u) => d + V3(...pt(f, u)).applyMatrix4(m).distanceTo(cen), 0); }, flip = bends.map(z => ({ ...z, dir: -z.dir }));
        if (gap(flip) < gap(bends)) bends = flip;
        /* picked in the box maker's frame; where that frame is a mirror image the card comes turned over, and a card
           turned over bends the other way, so it is kept the other way round as drawn */
        const kept = m.determinant() < 0 ? bends.map(z => ({ ...z, dir: -z.dir })) : bends;
        /* belted as by hand: the bottom edge of its first straight stretch to the Bottom edge it stands on. Assemble
           places a bent part by the flat stretch of the belted edge, so the fit is made on that stretch's own frame */
        const gs = dzAsmBendSplit(g, bends), bot = L.find(Q => Q.type === 'floor' && !Q.mg); let best = null;
        if (bot) gs.edges.forEach((E, i) => { if (E.bent || !E.bm || E.slot != null || E.L < 5) return; const F = m.clone().multiply(dz3dBendFrame(bends, T, 0, E.bm.x, E.bm.y)), a = V3(E.a.x, E.a.y, 0).applyMatrix4(F), b = V3(E.b.x, E.b.y, 0).applyMatrix4(F), dir = b.clone().sub(a).normalize(), mid = a.clone().add(b).multiplyScalar(0.5);
          /* a stretch the same length as the Bottom edge it stands on lines up with no shift, as a belt drawn by hand would */
          bot.E3.forEach((Q, j) => { if (Math.abs(Q.dir.dot(dir)) < 0.999) return; const v = mid.clone().sub(Q.a), d = v.addScaledVector(Q.dir, -v.dot(Q.dir)).length(), k = d + (Math.abs(Q.L - E.L) > 1 ? 1000 : 0); if (d < T * 2.5 && (!best || k < best.k)) best = { d, k, i, j, F }; }); });
        /* a closed Top: belted the same way to the top edge of that same stretch */
        const more = []; if (best) for (const Q of L) { if (Q === bot || Q.mg || Q.lidg || Math.abs(Q.ec.dot(bot.ec)) < 0.9) continue; let bq = null;
          gs.edges.forEach((E, i) => { if (E.bent || !E.bm || E.slot != null || E.L < 5) return; const F = m.clone().multiply(dz3dBendFrame(bends, T, 0, E.bm.x, E.bm.y)); if (F.elements.some((v, k) => Math.abs(v - best.F.elements[k]) > 1e-4)) return;
            const a = V3(E.a.x, E.a.y, 0).applyMatrix4(F), b = V3(E.b.x, E.b.y, 0).applyMatrix4(F), dir = b.clone().sub(a).normalize(), mid = a.clone().add(b).multiplyScalar(0.5);
            Q.E3.forEach((R, j) => { if (Math.abs(R.dir.dot(dir)) < 0.999) return; const v = mid.clone().sub(R.a), d = v.addScaledVector(R.dir, -v.dot(R.dir)).length(); if (d < T * 2.5 && (!bq || d < bq.d)) bq = { d, i, j }; }); });
          if (bq) more.push({ a: [o.id, bq.i], b: [Q.id, bq.j], ang: 90 }); }
        (L.extraLinks ||= []).push(...more);
        L.push({ id: o.id, name: o.name, g: best ? gs : g, m: best ? best.F : m, realM: m, ec: V3(0, 0, 0).setFromMatrixColumn(m, 2).normalize(), type: 'flex', bends: kept, anim: null, E3: [], lidg: false, mg: '', belt: best && bot ? { a: [bot.id, best.j], b: [o.id, best.i], ang: 90 } : null }); } } catch (err) { console.warn(err); } } }
  for (const P of L) if (P.belt) { (L.extraLinks ||= []).push(P.belt); }
  /* the other pieces that come off with a lift-off or sliding lid ride on it as Lid attachments */
  const mainLid = L.find(P => P.type === 'lid'); if (mainLid) for (const P of L) if (P.lidg && P !== mainLid && P.type !== 'door') { P.type = 'lidpart'; P.to = mainLid.id; }
  /* edges that lie along each other, nearest first; an edge joins one other */
  const cand = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const P = L[i], Q = L[j];
    if (Math.abs(P.ec.dot(Q.ec)) > 0.9 || P.type === 'door' || Q.type === 'door' || (mainLid && P.lidg !== Q.lidg) || P.mg !== Q.mg) continue;
    P.E3.forEach((a, x) => Q.E3.forEach((b, y) => { if (Math.abs(a.dir.dot(b.dir)) < 0.9995) return;
      const mid = b.a.clone().add(b.b).multiplyScalar(0.5).sub(a.a), dist = mid.clone().addScaledVector(a.dir, -mid.dot(a.dir)).length(); if (dist > T * 1.6) return;
      const t1 = b.a.clone().sub(a.a).dot(a.dir), t2 = b.b.clone().sub(a.a).dot(a.dir), ov = Math.min(Math.max(t1, t2), a.L) - Math.max(Math.min(t1, t2), 0);
      if (ov < 0.5 * Math.min(a.L, b.L)) return; cand.push({ i, x, j, y, dist }); })); }
  cand.sort((a, b) => a.dist - b.dist); const used = new Set(), links = [...(L.extraLinks || [])];
  for (const c of cand) { const ka = c.i + ':' + c.x, kb = c.j + ':' + c.y; if (used.has(ka) || used.has(kb)) continue; used.add(ka); used.add(kb); links.push({ a: [L[c.i].id, c.x], b: [L[c.j].id, c.y], ang: 90 }); }
  /* the cabinet maker's knobs and bars (each piece named after its door or drawer): Handles on that door, or on the
     drawer's Front */
  for (const P of L) { const h = P.name.match(/^((?:Drawer|Door) [\d.]+) (?:knob|bar|handle)\b/); if (!h) continue;
    const host = L.find(Q => Q.name === h[1] && Q.type === 'door') || L.find(Q => Q.name === h[1] + ' Front'); if (!host) continue;
    P.type = 'handle'; P.on = host.type === 'door' ? 'door' : host.type; P.to = host.id; }
  /* the Box maker's key handle: a Handle on the Lid, standing in the Lid's key slots. The slots are read off the
     lid's small holes; the key's prong ends go in the first, and the fit below lands it where the app puts it */
  { const key = L.find(P => P.name === 'Key handle'), lidP = L.find(P => P.type === 'lid');
    if (key && lidP) { key.type = 'handle'; key.on = 'lid'; key.to = lidP.id;
      const bb = (r) => { const xs = r.map(q => q.x), ys = r.map(q => q.y); return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };
      const sl = lidP.g.rings.slice(1).map(bb).filter(b => Math.min(b.w, b.h) < 2 * T + 1.5 && Math.max(b.w, b.h) < 30).sort((a, b) => a.x - b.x || a.y - b.y)
        .map(b => ({ x: r2(b.x), y: r2(b.y), a: b.w >= b.h ? 0 : 90, L: r2(Math.max(b.w, b.h)), side: 'out' }));
      if (sl.length) { const n0 = lidP.g.edges.length; lidP.slots = sl; lidP.g = dzAsmSlotted(lidP.g, sl);
        const ke = key.g.edges.map((E, i) => ({ i, y: (E.a.y + E.b.y) / 2 })).sort((a, b) => b.y - a.y)[0].i;
        links.push({ a: [lidP.id, n0], b: [key.id, ke], ang: 90 }); } } }
  /* Doors: each hung by a belt from its hinge edge (the edge on the line it swings about) to the edge of the still
     part beside that line, a side or a partition. How far it swings, and which way, go on its card. */
  for (const D of L.filter(P => (P.type === 'door' || P.type === 'lid') && P.anim?.turn)) { const o = V3(...D.anim.turn.o), ax = V3(...D.anim.turn.ax).normalize();
    const off = (p) => { const v = p.clone().sub(o); return v.addScaledVector(ax, -v.dot(ax)).length(); };
    let de = -1, dd = Infinity; D.E3.forEach((E, i) => { if (Math.abs(E.dir.dot(ax)) < 0.99) return; const k = off(E.a.clone().add(E.b).multiplyScalar(0.5)); if (k < dd) { dd = k; de = i; } }); if (de < 0) continue;
    const Ed = D.E3[de], md = Ed.a.clone().add(Ed.b).multiplyScalar(0.5); let best = null;
    for (const H of L) { if (H.mg || H.type === 'door' || H.type === 'handle' || H === D) continue;
      H.E3.forEach((E, i) => { if (Math.abs(E.dir.dot(ax)) < 0.99 || E.L < Ed.L * 0.3) return; const t = Math.max(0, Math.min(E.L, md.clone().sub(E.a).dot(E.dir))), k = E.a.clone().addScaledVector(E.dir, t).distanceTo(md); if (!best || k < best.k) best = { k, H, i }; }); }
    if (best && best.k < Math.max(40, T * 8)) links.push({ a: [best.H.id, best.i], b: [D.id, de], ang: 90 }); }
  /* A sliding lid: belted, as by hand, by its back edge (the one it slides away from) to the still part's edge beside it */
  for (const D of L.filter(P => P.type === 'lid' && P.anim?.move && !links.some(l => l.a[0] === P.id || l.b[0] === P.id))) { const mv = V3(...D.anim.move).normalize(), c = D.E3.reduce((s, E) => s.add(E.a), V3(0, 0, 0)).multiplyScalar(1 / Math.max(1, D.E3.length));
    let de = -1, dv = 0.3; D.E3.forEach((E, i) => { const md = E.a.clone().add(E.b).multiplyScalar(0.5).sub(c).normalize(), k = -md.dot(mv); if (Math.abs(E.dir.dot(mv)) < 0.2 && k > dv && E.L > 10) { dv = k; de = i; } }); if (de < 0) continue;
    const Ed = D.E3[de], md = Ed.a.clone().add(Ed.b).multiplyScalar(0.5); let best = null;
    for (const H of L) { if (H.mg || H.lidg || H.type === 'door' || H.type === 'handle' || H === D || Math.abs(H.ec.dot(D.ec)) > 0.9) continue;
      H.E3.forEach((E, i) => { if (Math.abs(E.dir.dot(Ed.dir)) < 0.99 || E.L < Ed.L * 0.3) return; const t = Math.max(0, Math.min(E.L, md.clone().sub(E.a).dot(E.dir))), k = E.a.clone().addScaledVector(E.dir, t).distanceTo(md); if (!best || k < best.k) best = { k, H, i }; }); }
    if (best && best.k < Math.max(40, T * 8)) links.push({ a: [best.H.id, best.i], b: [D.id, de], ang: 90 }); }
  /* Dividers that cross: each pair slots together by its notches, as by hand. The notches are found in each shape
     (Find the slots) and the two that lie on the same line where the parts cross are belted notch to notch, so the
     grid holds itself together; only one of them is then stood on the Bottom below. */
  { const D = L.filter(P => P.type === 'divider' && !P.mg), ln = (P, z) => { const a = (+z.a || 0) * Math.PI / 180, h = (+z.L || 0) / 2, c = V3(z.x, z.y, T / 2).applyMatrix4(P.m);
      const A = V3(z.x - Math.cos(a) * h, z.y - Math.sin(a) * h, T / 2).applyMatrix4(P.m), B = V3(z.x + Math.cos(a) * h, z.y + Math.sin(a) * h, T / 2).applyMatrix4(P.m); return { c, dir: B.clone().sub(A).normalize(), L: +z.L || 0 }; };
    const N = new Map(D.map(P => [P.id, dzAsmFindSlots(P.g, T).filter(z => z.kind === 'notch')]));
    const add = (P, z) => { P.g0 ||= P.g; const sl = P.slots ||= []; let k = sl.findIndex(q => Math.hypot(q.x - z.x, q.y - z.y) < 0.5); if (k < 0) { sl.push({ ...z, side: 'out' }); k = sl.length - 1; } P.g = dzAsmSlotted(P.g0, sl); return P.g0.edges.length + k; };
    for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) { const I = D[i], J = D[j]; if (Math.abs(I.ec.dot(J.ec)) > 0.3) continue; let best = null;
      for (const zi of N.get(I.id)) { const li = ln(I, zi); for (const zj of N.get(J.id)) { const lj = ln(J, zj); if (Math.abs(li.dir.dot(lj.dir)) < 0.98) continue;
        const v = lj.c.clone().sub(li.c), off = v.clone().addScaledVector(li.dir, -v.dot(li.dir)).length(), al = Math.abs(v.dot(li.dir)); if (off > T || al > (li.L + lj.L) / 2 + T) continue;
        const k = off + al * 0.01; if (!best || k < best.k) best = { k, zi, zj }; } }
      if (best) links.push({ a: [I.id, add(I, best.zi)], b: [J.id, add(J, best.zj)], ang: 90 }); } }
  /* Inside parts (shelves, dividers, a partition): each stood on the face of a part already in the box, by a slot line
     drawn on that face where its edge meets it, and a belt from that line to its edge. The face picked is the one its
     longest flat edge rests on (the Back only if nothing else will do), lowest first, so a partition stands on the
     Bottom and a shelf on a side. A tabbed edge's flat part is its tab tips, which lie in the face they push through. */
  /* With no Bottom (a book box), the bent part is what the rest stands on: the walls, joined to each other, stand on
     its face as one, by a slot line under one of them */
  { const fl = L.find(P => P.type === 'floor' && !P.mg) || L.find(P => P.type === 'flex' && !P.mg && !links.some(l => l.a[0] === P.id || l.b[0] === P.id));
    const comp = (id) => { const s = new Set([id]), q = [id]; while (q.length) { const x = q.shift(); for (const l of links) { const o = l.a[0] === x ? l.b[0] : l.b[0] === x ? l.a[0] : null; if (o && !s.has(o)) { s.add(o); q.push(o); } } } return s; };
    /* any wall or divider not yet joined, through its belts, to the part everything stands on (a partition with only
       its doors hung on it counts) */
    const inner = L.filter(P => !P.mg && (P.type === 'divider' || P.type === 'wall'));
    const shell = new Set(); if (fl) { const q = [fl.id]; shell.add(fl.id); while (q.length) { const id = q.shift(); for (const l of links) { const o = l.a[0] === id ? l.b[0] : l.b[0] === id ? l.a[0] : null; if (o && !shell.has(o)) { shell.add(o); q.push(o); } } } }
    const base = new Map(), pend = inner.filter(P => !shell.has(P.id)); let go = true;
    while (go && pend.length) { go = false;
      for (const I of pend.slice()) { if (shell.has(I.id)) continue; let best = null;
        for (const H of L) { if (H === I || !shell.has(H.id) || H.mg || H.type === 'door' || Math.abs(H.ec.dot(I.ec)) > 0.3) continue; const inv = H.m.clone().invert(), hb = base.get(H.id) || H.g0 || H.g;
          I.E3.forEach((E, e) => { const a = E.a.clone().addScaledVector(I.ec, T / 2).applyMatrix4(inv), b = E.b.clone().addScaledVector(I.ec, T / 2).applyMatrix4(inv), on = (z) => Math.abs(z) < 0.6 || Math.abs(z - T) < 0.6, inn = (q) => q.x > -1 && q.y > -1 && q.x < hb.w + 1 && q.y < hb.h + 1;
            if (!on(a.z) || Math.abs(a.z - b.z) > 0.3 || !inn(a) || !inn(b) || E.L < 5) return; const k = E.L * (/^Back$/.test(H.name) ? 0.01 : 1) - H.m.elements[13] * 1e-4;
            if (!best || k > best.k) best = { k, H, e, a, b }; }); }
        if (!best) continue; const { H, e, a, b } = best; if (!base.has(H.id)) base.set(H.id, H.g0 || H.g);
        const sl = H.slots ||= [], n0 = base.get(H.id).edges.length;
        sl.push({ x: r2((a.x + b.x) / 2), y: r2((a.y + b.y) / 2), a: r2(((Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI) + 360) % 180), L: r2(Math.hypot(b.x - a.x, b.y - a.y)), side: 'in' });
        H.g = dzAsmSlotted(base.get(H.id), sl); links.push({ a: [H.id, n0 + sl.length - 1], b: [I.id, e], ang: 90 });
        for (const x of comp(I.id)) { shell.add(x); const k = pend.findIndex(Q => Q.id === x); if (k >= 0) pend.splice(k, 1); } go = true; } } }
  /* Anything still loose in a moving group (an overlay drawer's face): belted by its nearest edge to the edge of a part
     of its own group that runs the same way, the fit below setting how far off that edge it stands */
  for (const P of L) { if (!/^Drawer /.test(P.mg || '') || P.type === 'handle' || P.type === 'door' || links.some(l => l.a[0] === P.id || l.b[0] === P.id)) continue; let best = null;
    for (const Q of L) { if (Q === P || Q.mg !== P.mg || Q.type === 'handle') continue;
      P.E3.forEach((E, i) => Q.E3.forEach((F, j) => { if (Math.abs(E.dir.dot(F.dir)) < 0.999 || Math.min(E.L, F.L) < 5) return; const d = E.a.clone().add(E.b).multiplyScalar(0.5).distanceTo(F.a.clone().add(F.b).multiplyScalar(0.5)); if (!best || d < best.d) best = { d, Q, i, j }; })); }
    if (best && best.d < 80) links.push({ a: [best.Q.id, best.j], b: [P.id, best.i], ang: 90 }); }
  /* joined up as if by hand: each card turned over or not, each belt's fold fitted to the app's place */
  const by = new Map(L.map(P => [P.id, P])), cards = {};
  for (const P of L) cards[P.id] = { type: P.type, m: (P.realM || P.m).toArray().map(x => Math.round(x * 1e5) / 1e5), ...(P.anim ? { anim: P.anim } : {}), ...(P.to ? { to: P.to } : {}), ...(P.on ? { on: P.on } : {}), ...(P.slots ? { slots: P.slots } : {}), ...(P.bends ? { bends: P.bends } : {}) };
  const AV = { T, cards, links }; const W = dzAsmFitV2(AV, new Map(L.map(P => [P.id, P.g])), new Map(L.map(P => [P.id, P.m])));
  const { order, depth, grpOf, grp } = W, placed = W.placed;
  /* laid out as a tree: each group in its own band, a part one row below the part it hangs off */
  /* a Box or Poly box from the Box maker: its parts put in their places on the little box, each wall's place read
     from the Bottom edge it stands on, so moving a part later follows the same rules */
  const place = new Map(), fl = opts.kind && L.find(P => P.name === 'Bottom');
  if (fl) { place.set(fl.id, 'bottom');
    for (const l of links) { const fa = l.a[0] === fl.id ? l.a : l.b[0] === fl.id ? l.b : null; if (!fa) continue; const W = by.get((fa === l.a ? l.b : l.a)[0]); if (!/^(Front|Back|Left|Right|Wall \d+)$/.test(W.name)) continue;
      const E = fl.g.edges[fa[1]], dx = (E.a.x + E.b.x) / 2 - fl.g.w / 2, dy = (E.a.y + E.b.y) / 2 - fl.g.h / 2;
      place.set(W.id, opts.kind === 'poly' ? 'wall:' + fa[1] : Math.abs(dy) / (fl.g.h || 1) > Math.abs(dx) / (fl.g.w || 1) ? (dy > 0 ? 'back' : 'front') : (dx > 0 ? 'right' : 'left')); }
    const lidP = L.find(P => P.type === 'lid'), sup = L.find(P => P !== lidP && /^(Top|Support top|Top support)$/.test(P.name) && !P.lidg);
    if (lidP) place.set(lidP.id, 'top'); else { const top = L.find(P => /^(Top|Lid)$/.test(P.name)); if (top) place.set(top.id, 'top'); }
    if (sup) { place.set(sup.id, 'support'); sup.type = 'support'; } }
  const pos = new Map(); let y0 = 10;
  for (let gi = 0; gi <= grp; gi++) { const col = new Map(); for (const id of order) if (grpOf.get(id) === gi) { const d = depth.get(id), k = col.get(d) || 0; col.set(d, k + 1); pos.set(id, { x: k * 230 + 10, y: y0 + d * 210 }); }
    y0 += col.size * 210 + 60; }
  objs.map(o => o.id).filter(id => !placed.has(id)).forEach((id, k) => pos.set(id, { x: (k % 5) * 230 + 10, y: y0 + Math.floor(k / 5) * 210 }));
  objs.forEach(({ id }) => { const P = by.get(id); cards[id] = { ...(cards[id] || {}), ...pos.get(id) };
    if (place.has(id)) cards[id].pos = place.get(id);
    /* the Box maker's lift-off lid sits on the walls and its tray on the Bottom, as in Assemble's Sits on */
    const bot = L.find(Q => Q.name === 'Bottom');
    if (bot && P && P.id !== bot.id) { if (P.type === 'lid' && model.lid === 'lift') cards[id].sit = bot.id; else if (P.name === 'Tray Bottom') { cards[id].sit = bot.id; cards[id].sitAuto = false; } }
    /* a Lid attachment lying flat under its lid with no belt (a lift-off lid's rim): Sits on the lid, under it, as by hand */
    if (P?.type === 'lidpart' && P.to && !links.some(l => l.a[0] === id || l.b[0] === id)) { const Ld = L.find(Q => Q.id === P.to);
      if (Ld && Math.abs(P.ec.dot(Ld.ec)) > 0.9) { cards[id].sit = Ld.id; cards[id].sitAuto = false; cards[id].sitUnder = true;
        const ys = (Q) => { const v = []; for (const q of Q.g.rings[0]) for (const z of [0, T]) v.push(V3(q.x, q.y, z).applyMatrix4(Q.m).y); return v; }, gap = Math.min(...ys(Ld)) - Math.max(...ys(P)); if (Math.abs(gap) > 0.2) cards[id].lift = r2(-gap); } }
    /* a drawer: its Bottom Sits on the part under it in the carcass, slid and lifted into its opening, as by hand */
    if (P && P.mg && P.type === 'floor' && /^Drawer /.test(P.mg) && !cards[id].sit) { const pts = (Q) => { const v = []; for (const q of Q.g.rings[0]) for (const z of [0, T]) v.push(V3(q.x, q.y, z).applyMatrix4(Q.m)); return v; };
      const cen = (Q) => Q.g.rings[0].reduce((s, q) => s.add(V3(q.x, q.y, T / 2).applyMatrix4(Q.m)), V3(0, 0, 0)).multiplyScalar(1 / Q.g.rings[0].length);
      const mine = pts(P), y0 = Math.min(...mine.map(v => v.y)), c = cen(P); let B = null, bt = -Infinity;
      for (const Q of L) { if (Q.mg || Q.lidg || Math.abs(Q.ec.dot(P.ec)) < 0.9) continue; const q = pts(Q), top = Math.max(...q.map(v => v.y));
        if (top > y0 + 0.5 || top <= bt) continue; const x = q.map(v => v.x), z = q.map(v => v.z); if (c.x < Math.min(...x) || c.x > Math.max(...x) || c.z < Math.min(...z) || c.z > Math.max(...z)) continue; B = Q; bt = top; }
      if (B) { const bc = cen(B); Object.assign(cards[id], { sit: B.id, sitAuto: false }); const sx = r2(c.x - bc.x), sz = r2(c.z - bc.z), lf = r2(y0 - bt);
        if (sx) cards[id].sx = sx; if (sz) cards[id].sz = sz; if (lf) cards[id].sy = lf; } }
    /* a part held only by Sits on: its card turned over when the app has its inside face up */
    if (P && cards[id].sit && !links.some(l => l.a[0] === id || l.b[0] === id)) { if (V3(0, 0, 0).setFromMatrixColumn(P.m, 2).y * (P.m.determinant() < 0 ? -1 : 1) > 0) cards[id].flip = true; else delete cards[id].flip; }
    if (P?.type === 'lid' && model.lid) cards[id].opens = model.lid === 'hinged' || model.lid === 'lift' || model.lid === 'slide' ? model.lid : 'lift'; });
  /* each hung door: how far it swings and which way, read off the app's own swing */
  { const doors = L.filter(P => P.type === 'door' && P.anim?.turn && links.some(l => l.b[0] === P.id || l.a[0] === P.id));
    if (doors.length && AV.g0) { const G0 = new THREE.Matrix4().fromArray(AV.g0); for (const D of doors) cards[D.id].swing = r2(Math.abs(D.anim.turn.a) || 100);
      let M = null; try { M = dzAsmModel({ doc: { objs, asm: { T, cards, links, v: 2, g0: AV.g0, g0id: AV.g0id } } }); } catch (err) { console.warn(err); }
      for (const D of doors) { const it = M?.parts?.find(q => q.id === D.id); if (!it?.turn) continue; const axA = V3(...D.anim.turn.ax).transformDirection(G0);
        if (Math.sign(it.turn.ax.dot(axA)) * Math.sign(it.turn.a) !== Math.sign(D.anim.turn.a)) cards[D.id].sdir = -1;
        /* the line it turns on, kept in the door's own frame so it moves with the door */
        const pv = V3(...D.anim.turn.o).applyMatrix4(G0).applyMatrix4(it.m.clone().invert()); cards[D.id].piv = [r2(pv.x), r2(pv.y), r2(pv.z)]; } } }
  return { T, cards, links, v: 2, ...(AV.g0 ? { g0: AV.g0, g0id: AV.g0id } : {}), kind: opts.kind || 'custom', ...(opts.kind === 'poly' ? { sides: opts.sides } : {}) }; }

/* ---------- Project kinds and places ----------
   A Box or Poly project knows its places: a Bottom, the walls round it and a Top. A card put in a place takes that
   place's type and is joined up by itself: a wall's lowest edge (as its card is turned on the map) to the Bottom's
   edge on that side, the Top's back edge to the top edge of the back wall, where it hinges. Custom leaves joining
   to you. Places are kept on the cards (card.pos); the project's kind and sides on the assembly (A.kind, A.sides). */
const DZ_ASM_KINDS = [['cube', 'Box', 'A box: a bottom, four walls and a top'], ['poly', 'Poly', 'A box with 3 to 12 walls round a polygon bottom'], ['custom', 'Custom', 'Any parts, joined edge to edge by hand']];
function dzAsmPlaces(A) { if (A.kind === 'cube') return [['bottom', 'Bottom'], ['front', 'Front'], ['right', 'Right'], ['back', 'Back'], ['left', 'Left'], ['support', 'Top support'], ['top', 'Lid']];
  if (A.kind === 'poly') { const n = Math.max(3, Math.min(12, +A.sides || 6)); return [['bottom', 'Bottom'], ...Array.from({ length: n }, (_, k) => ['wall:' + k, 'Wall ' + (k + 1)]), ['support', 'Top support'], ['top', 'Lid']]; }
  return []; }
const dzAsmPlaceType = (pos) => pos === 'bottom' ? 'floor' : pos === 'top' ? 'lid' : pos === 'support' ? 'support' : 'wall';
/* The joins the places ask for. Links between two placed cards are made again; any others are left alone. */
function dzAsmPlaceLinks(S, A, was = new Set()) { const parts = dzAsmParts(S), at = new Map(), ids = new Set(was);
  for (const p of parts) { const pos = A.cards[p.id]?.pos; if (pos) { at.set(pos, p); ids.add(p.id); } }
  A.links = (A.links || []).filter(l => !(ids.has(l.a[0]) && ids.has(l.b[0])));
  const pick = (g, f) => g.edges.map((E, i) => ({ i, slot: E.slot != null, x: (E.a.x + E.b.x) / 2, y: (E.a.y + E.b.y) / 2 })).filter(m => !m.slot).sort((a, b) => f(a) - f(b))[0]?.i;
  const low = (g) => pick(g, m => -m.y), high = (g) => pick(g, m => m.y), fl = at.get('bottom');
  for (const [pos, w] of at) { if (pos === 'bottom' || pos === 'top' || pos === 'support' || !fl) continue;
    const fe = pos === 'front' ? pick(fl.g, m => m.y) : pos === 'back' ? pick(fl.g, m => -m.y) : pos === 'left' ? pick(fl.g, m => m.x) : pos === 'right' ? pick(fl.g, m => -m.x) : (+pos.split(':')[1]) % fl.g.edges.length;
    A.links.push({ a: [fl.id, fe], b: [w.id, low(w.g)], ang: 90 }); }
  const top = at.get('top'), hw = A.kind === 'cube' ? at.get('back') : at.get('wall:' + Math.floor(Math.max(3, +A.sides || 6) / 2));
  const sp = at.get('support'), sitting = top && A.cards[top.id]?.opens && A.cards[top.id].opens !== 'hinged';
  if (top) { if (sitting && fl) A.cards[top.id].sit = fl.id; else if (A.cards[top.id]?.sit === fl?.id) delete A.cards[top.id].sit; }
  /* with a Top support the lid sits a sheet higher, on it */
  if (top && hw && !sitting) A.links.push({ a: [hw.id, high(hw.g)], b: [top.id, high(top.g)], ang: 90, ...(sp ? { oz: DZ_ASM_LIDUP * (+A.T || 3) } : {}) });
  const sw = A.kind === 'cube' ? at.get('front') : at.get('wall:0');
  if (sp && sw) A.links.push({ a: [sw.id, high(sw.g)], b: [sp.id, low(sp.g)], ang: 90 }); }
function dzAsmPlace(S, A, id, pos) { const was = new Set(Object.keys(A.cards).filter(k => A.cards[k].pos));
  for (const k of Object.keys(A.cards)) if (pos && A.cards[k].pos === pos && k !== id) delete A.cards[k].pos;
  if (pos) { dzAsmCardSet(S, A, id, 'pos', pos); A.cards[id].type = dzAsmPlaceType(pos); } else if (A.cards[id]) delete A.cards[id].pos;
  dzAsmPlaceLinks(S, A, was); }
/* The exploded isometric box: every place a face, pushed out from the middle so all of them show. */
function dzAsmIso(A, S, selId) { const places = dzAsmPlaces(A); if (!places.length) return '';
  const parts = dzAsmParts(S), who = new Map(); for (const p of parts) { const pos = A.cards[p.id]?.pos; if (pos) who.set(pos, p); }
  const n = A.kind === 'cube' ? 4 : Math.max(3, Math.min(12, +A.sides || 6)), R = A.kind === 'cube' ? 0.707 : 0.62, h = 0.7, a0 = Math.PI / 2 - Math.PI / n + (A.kind === 'cube' ? 0 : 0);
  const P = Array.from({ length: n }, (_, k) => [R * Math.cos(a0 + 2 * Math.PI * k / n), R * Math.sin(a0 + 2 * Math.PI * k / n)]);
  const lh = h + 0.45, faces = [{ pos: 'bottom', pts: P.map(([x, z]) => [x, 0, z]), nr: [0, -1, 0] }, { pos: 'support', pts: P.map(([x, z]) => [x, h, z]), nr: [0, 0.35, 0] }, { pos: 'top', pts: P.map(([x, z]) => [x, lh, z]), nr: [0, 1, 0] }];
  /* the lid's attachments: a smaller plate hung just under the lid, one per attachment */
  const lidP = who.get('top'), kids = lidP ? parts.filter(p => A.cards[p.id]?.type === 'lidpart' && (A.cards[p.id].to === lidP.id || !parts.some(x => x.id === A.cards[p.id].to && A.cards[x.id]?.type === 'lid'))) : [];
  kids.forEach((p, k) => faces.push({ pos: 'kid:' + p.id, kid: p, pts: P.map(([x, z]) => [x * 0.55, lh - 0.12 - k * 0.07, z * 0.55]), nr: [0, 0, 0] }));
  const cubeName = (nx, nz) => Math.abs(nz) > Math.abs(nx) ? (nz > 0 ? 'front' : 'back') : (nx > 0 ? 'right' : 'left');
  for (let k = 0; k < n; k++) { const [x1, z1] = P[k], [x2, z2] = P[(k + 1) % n], mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, L = Math.hypot(mx, mz) || 1;
    faces.push({ pos: A.kind === 'cube' ? cubeName(mx, mz) : 'wall:' + k, pts: [[x1, 0, z1], [x2, 0, z2], [x2, h, z2], [x1, h, z1]], nr: [mx / L, 0, mz / L] }); }
  const g = 0.3, pr = ([x, y, z]) => [(x - z) * 0.866, (x + z) * 0.5 - y];
  for (const f of faces) { f.q = f.pts.map(([x, y, z]) => pr([x + f.nr[0] * g, y + f.nr[1] * g * 1.3, z + f.nr[2] * g])); const c = f.pts.reduce((s, p) => s.map((v, i) => v + p[i] / f.pts.length), [0, 0, 0]); f.dep = c[0] + c[2] + c[1] + f.nr[0] + f.nr[2] + f.nr[1]; f.c = pr([c[0] + f.nr[0] * g, c[1] + f.nr[1] * g * 1.3, c[2] + f.nr[2] * g]); }
  faces.sort((a, b) => a.dep - b.dep);
  /* attachment plates go over the support and under the lid */
  { const ks = faces.filter(f => f.kid), rest = faces.filter(f => !f.kid), li = rest.findIndex(f => f.pos === 'top'); faces.splice(0, faces.length, ...rest.slice(0, li), ...ks, ...rest.slice(li)); }
  const xs = faces.flatMap(f => f.q.map(q => q[0])), ys = faces.flatMap(f => f.q.map(q => q[1])), x0 = Math.min(...xs) - 0.08, y0 = Math.min(...ys) - 0.08, w = Math.max(...xs) - x0 + 0.08, hh = Math.max(...ys) - y0 + 0.08;
  const lab = new Map(places), mine = A.cards[selId]?.pos;
  for (const f of faces) if (f.kid) { who.set(f.pos, f.kid); lab.set(f.pos, 'On the lid'); }
  /* a handle symbol (a D-shaped grip) on the face of the part each handle is on; more than one sit side by side */
  const posOf = new Map(); for (const [pos, p] of who) if (!pos.startsWith('kid:')) posOf.set(p.id, pos);
  const onFace = new Map(); for (const p of parts) { const cd = A.cards[p.id]; if (cd?.type !== 'handle') continue; const pos = posOf.get(dzAsmHost(A, parts, cd)); if (pos) onFace.set(pos, [...(onFace.get(pos) || []), p]); }
  const N3 = (v) => r2(v * 1000) / 1000;
  const knobSvg = [...onFace].map(([pos, hs]) => { const f = faces.find(x => x.pos === pos); if (!f) return '';
    return hs.map((p, k) => { const cx = f.c[0] + (k - (hs.length - 1) / 2) * 0.3, cy = f.c[1] - 0.1;
      return `<g class="dz-isoknob ${p.id === selId ? 'on' : ''}" data-askid="${p.id}" transform="translate(${N3(cx)} ${N3(cy)}) scale(2.1)"><title>Handle on the ${esc(new Map(places).get(pos) || pos)}: ${esc(dzAsmName(S, p.o, p.i))}</title><rect x="-.075" y="-.06" width=".15" height=".09" rx=".02" class="hit"/><path class="sh" d="M-.055 .02v-.025a.055 .05 0 0 1 .11 0v.025"/><path d="M-.055 .02v-.025a.055 .05 0 0 1 .11 0v.025"/><circle cx="-.055" cy=".022" r=".014"/><circle cx=".055" cy=".022" r=".014"/></g>`; }).join(''); }).join('');
  return `<svg class="dz-iso" viewBox="${r2(x0)} ${r2(y0)} ${r2(w)} ${r2(hh)}">${faces.map(f => { const p = who.get(f.pos), on = f.pos === mine, col = p ? DZ_ASM_COL[dzAsmPlaceType(f.pos)] : '';
    if (f.kid) { const kon = f.kid.id === selId; return `<g class="dz-isof dz-isokid full ${kon ? 'on' : ''}" data-askid="${f.kid.id}"><title>On the lid: ${esc(dzAsmName(S, f.kid.o, f.kid.i))}. It moves with the lid</title><path d="M${f.q.map(q => r2(q[0] * 1000) / 1000 + ' ' + r2(q[1] * 1000) / 1000).join('L')}Z" ${kon ? '' : `style="fill:${DZ_ASM_COL.lidpart}"`}/></g>`; }
    return `<g class="dz-isof ${on ? 'on' : ''} ${p ? 'full' : ''}" data-aspos="${f.pos}"><title>${esc(lab.get(f.pos))}${p ? ': ' + esc(dzAsmName(S, p.o, p.i)) : ': empty'}</title><path d="M${f.q.map(q => r2(q[0] * 1000) / 1000 + ' ' + r2(q[1] * 1000) / 1000).join('L')}Z" ${col && !on ? `style="fill:${col}"` : ''}/>
      <text x="${r2(f.c[0] * 1000) / 1000}" y="${r2(f.c[1] * 1000) / 1000 + 0.03}" text-anchor="middle">${A.kind === 'cube' ? esc(lab.get(f.pos)) : f.pos.startsWith('wall') ? +f.pos.split(':')[1] + 1 : f.pos === 'support' ? 'S' : f.pos === 'top' ? 'L' : esc(lab.get(f.pos)[0])}</text></g>`; }).join('')}${knobSvg}</svg>`; }
/* What are you assembling: asked the first time Assemble opens on a design with nothing joined yet. */
async function dzAsmKindAsk(S) { const d = dialog(`<h2>What are you assembling?</h2><p class="muted tiny">A Box or Poly box knows where every part goes: pick a part, then click its place on the little box. Custom leaves it all to you. You can change this later, with nothing picked.</p>
    <div class="col"><button class="btn primary" data-k="cube">Box: a bottom, four walls and a top</button><div class="row" style="gap:8px;align-items:center"><button class="btn" data-k="poly" style="flex:1">Poly box, with</button><input class="in" id="asm-sides" inputmode="numeric" value="6" style="width:56px"><span class="muted tiny">walls</span></div>
    <button class="btn" data-k="custom">Custom: I will join the parts myself</button></div>`);
  d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) d.close(b.dataset.k); });
  const sides = $('#asm-sides', d.el), k = await d.done; if (!k || !S._asmEl) return;
  dzAsmMut(S, (A) => { A.kind = k; if (k === 'poly') A.sides = Math.max(3, Math.min(12, Math.round(matNum(sides.value) || 6))); }); }

/* ---------- The screen ---------- */
function dzAsmOpen(S) { if ($('#dz-asm', S.el)) return; try { dzAsmSplitPending(S); } catch (e) { console.warn(e); }
  S.asmUI = { sel: null, full: localStorage.getItem('scs_asm_full') || 'split', view: null };
  const ov = document.createElement('div'); ov.className = 'dz-asm'; ov.id = 'dz-asm'; ov.dataset.full = S.asmUI.full; ov.dataset.insp = localStorage.getItem('scs_asm_insp') || '1'; ov.dataset.iso = localStorage.getItem('scs_asm_iso') || '1'; ov.dataset.mounts = localStorage.getItem('scs_asm_mounts') || '1';
  const vb = (f, tip, ic) => `<button type="button" class="dz-ib" data-asv="${f}" data-tip="${tip}" aria-label="${tip}"><svg viewBox="0 0 24 24">${ic}</svg></button>`;
  ov.innerHTML = `<div class="dz-asmtop"><b>Assemble</b><span class="dz-apinfo" data-tip="Drag from an edge of one part to an edge of another to join them">${dzAsmI('info')}</span><span class="dz-sp"></span>
      ${dzB('asm-undo', 'undo', 'Undo (Ctrl+Z)')}${dzB('asm-redo', 'redo', 'Redo (Ctrl+Y)')}<span class="dz-div"></span>
      ${vb('map', 'The map only', '<rect x="3" y="4" width="18" height="16" rx="1"/><rect x="6" y="8" width="5" height="4"/><rect x="13" y="12" width="5" height="4"/><path d="M11 10h2v4"/>')}
      ${vb('split', 'Map and 3D side by side', '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16"/>')}
      ${vb('3d', 'The 3D view only', '<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>')}<span class="dz-div"></span>
      <button type="button" class="dz-ib" data-fs aria-label="Full screen" data-tip="Full screen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <button type="button" class="btn small" data-a="asm-close" data-tip="Back to the board (Esc)">Done</button></div>
    <div class="dz-asmouter"><aside class="dz-asmside"><div class="dz-asmstrip" id="dz-asmstrip"></div><div class="dz-apppanel dz-asmprops" id="dz-asmprops"></div><div class="dz-asmiso" id="dz-asmiso" hidden></div></aside>
    <div class="dz-asmbody"><div class="dz-asmleft"><div class="dz-asmmap"><svg id="dz-asmsvg" xmlns="http://www.w3.org/2000/svg"></svg><div class="dz-asmpop" id="dz-asmpop" hidden></div><div class="dz-asmstk" id="dz-asmstk"></div>
      <div class="dz-asmsel" id="dz-asmsel"><button type="button" class="dz-ib" data-mt="box" data-tip="Box select: drag a box round cards to pick them. Shift-drag on empty map does the same without this" aria-label="Box select"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="1" stroke-dasharray="3 2.5"/></svg></button><button type="button" class="dz-ib" data-mt="lasso" data-tip="Lasso: draw a loop round cards to pick them" aria-label="Lasso select"><svg viewBox="0 0 24 24"><path d="M12 5c5 0 8 2 8 5s-3 5-8 5-8-2-8-5 3-5 8-5z" stroke-dasharray="3 2.5"/><path d="M7 14c-1 2 0 4 2 4s2 2 1 3"/></svg></button><span id="dz-asmmapb" class="dz-asmmapb"></span></div></div></div>
      <div class="dz-asmsplit" id="dz-asmsplit" data-tip="Drag to share the room between the map and the 3D view. Double-click for half and half"></div>
      <div class="dz-asmright"><div class="dz-asm3d" id="dz-appstage"></div></div></div></div>`;
  dzAsmSplit(ov, +localStorage.getItem('scs_asm_split') || 0.5);
  $('#dz', S.el).append(ov); S._asmEl = ov;
  dzAsmWire(S, ov); dzAsmFitView(S); dzAsmDraw(S);
  if (!S.doc.asm?.kind && !S.doc.asm?.links?.length) dzAsmKindAsk(S); }
/* Sort: every group laid out so its belts run short and straight, plug to plug. Starting from the part with most
   joins (a Floor first), each part joined to what is placed goes to the spot, all round what is placed, where its
   belts would be shortest, and where no belt has to leave its plug backwards to go round a card. Side plugs are
   lined up level where they can be, so a notch to notch belt runs straight across. Groups side by side, loose parts
   below. Nothing moves in 3D. */
function dzAsmSort(S, A) { const parts = dzAsmParts(S), by = new Map(parts.map(p => [p.id, p])), links = (A.links || []).filter(l => by.get(l.a[0])?.g.edges[l.a[1]] && by.get(l.b[0])?.g.edges[l.b[1]] && l.a[0] !== l.b[0]);
  const W = DZ_ASM_CW, gap = 60, Hof = new Map(parts.map(p => [p.id, dzAsmCH(p)])), Hc = Math.max(DZ_ASM_CH, ...Hof.values()), PL = new Map(parts.map(p => [p.id, dzAsmPlugs(A, p)]));
  const deg = (id) => links.filter(l => l.a[0] === id || l.b[0] === id).length, rank = (p) => (dzAsmCard(A, p).type === 'floor' ? 1000 : 0) + deg(p.id);
  const done = new Set(); let gx = 10; const loose = [];
  for (const r of parts.slice().sort((a, b) => rank(b) - rank(a))) { if (done.has(r.id)) continue;
    if (!deg(r.id)) { loose.push(r); done.add(r.id); continue; }
    const pos = new Map([[r.id, { x: 0, y: 0 }]]); done.add(r.id); const q = [r.id];
    const hit = (x, y, h) => [...pos].some(([id, p]) => x < p.x + W + 24 && p.x < x + W + 24 && y < p.y + Hof.get(id) + 24 && p.y < y + h + 24);
    /* a belt's likely length from a plug at P1 leaving along n1 to one at P2 leaving along n2, dear when either has to go backwards */
    const run = (id1, e1, x1, y1, id2, e2, x2, y2) => { const a = PL.get(id1)[e1], b = PL.get(id2)[e2]; if (!a || !b) return 0;
      const ax = x1 + a.ax, ay = y1 + a.ay, bx = x2 + b.ax, by2 = y2 + b.ay, vx = bx - ax, vy = by2 - ay;
      let c = Math.abs(vx) + Math.abs(vy); if (vx * a.nx + vy * a.ny < 0) c += 2 * (W + Hc); if (-vx * b.nx - vy * b.ny < 0) c += 2 * (W + Hc); return c; };
    while (q.length) { const id = q.shift();
      for (const l of links) { const mine = l.a[0] === id ? [l.a, l.b] : l.b[0] === id ? [l.b, l.a] : null; if (!mine || done.has(mine[1][0])) continue;
        const ch = mine[1][0], h = Hof.get(ch), pp = pos.get(id), cands = [];
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i || j) cands.push([pp.x + i * (W + gap), pp.y + j * (Hc + gap) / 2]);
        /* side plugs level with each other, card beside card */
        for (const L of links) { const m2 = L.a[0] === ch ? [L.a, L.b] : L.b[0] === ch ? [L.b, L.a] : null; if (!m2 || !pos.has(m2[1][0])) continue; const o = pos.get(m2[1][0]), qa = PL.get(m2[1][0])[m2[1][1]], qc = PL.get(ch)[m2[0][1]];
          if (qa && qc && qa.nx && qc.nx) for (const k of [-1, 1]) cands.push([o.x + k * (W + gap), o.y + qa.ay - qc.ay]); }
        let best = null, bs = Infinity;
        for (const [x, y] of cands) { if (hit(x, y, h)) continue; let sc = 0.15 * (Math.abs(x - pp.x) + Math.abs(y - pp.y));
          for (const L of links) { const m2 = L.a[0] === ch ? [L.a, L.b] : L.b[0] === ch ? [L.b, L.a] : null; if (!m2 || !pos.has(m2[1][0])) continue; const o = pos.get(m2[1][0]);
            sc += run(ch, m2[0][1], x, y, m2[1][0], m2[1][1], o.x, o.y); }
          if (sc < bs) { bs = sc; best = [x, y]; } }
        if (!best) { let x = pp.x + W + gap; while (hit(x, pp.y, h)) x += W + gap; best = [x, pp.y]; }
        pos.set(ch, { x: best[0], y: best[1] }); done.add(ch); q.push(ch); } }
    const xs = [...pos.values()].map(p => p.x), ys = [...pos.values()].map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
    for (const [id, p] of pos) { const c = A.cards[id] ||= {}; c.x = r2(gx + p.x - x0); c.y = r2(10 + p.y - y0); }
    gx += Math.max(...xs) - x0 + W + 80; }
  const ly = Math.max(10, ...parts.filter(p => !loose.includes(p)).map(p => (A.cards[p.id]?.y ?? 0) + Hof.get(p.id) + 60));
  loose.forEach((p, k) => { const c = A.cards[p.id] ||= {}; c.x = 10 + (k % 6) * (W + 30); c.y = ly + Math.floor(k / 6) * (Hc + 30); }); }
function dzAsmSplit(ov, r) { r = Math.max(0.15, Math.min(0.85, r || 0.5)); ov._split = Math.round(r * 1000) / 1000; ov.style.setProperty('--asm-a', r + 'fr'); ov.style.setProperty('--asm-b', (1 - r) + 'fr'); ov._3d?.draw?.(); }
function dzAsmClose(S) { const ov = S._asmEl; if (ov) { (ov._off || []).forEach(f => { try { f(); } catch {} }); dz3dFree(ov); ov.remove(); } S._asmEl = null; S.asmUI = null; }
/* The whole of it again: the map, the panel and the 3D view. */
function dzAsmDraw(S, only) { const ov = S._asmEl; if (!ov) return; if (!only && dzAsmSync(S)) dzSave(S);
  if (only !== '3d') dzAsmMapDraw(S); if (!only) dzAsmProps(S);
  ov.querySelectorAll('[data-asv]').forEach(b => b.classList.toggle('on', b.dataset.asv === S.asmUI.full));
  $('[data-a="asm-undo"]', ov).disabled = !S.undo.length; $('[data-a="asm-redo"]', ov).disabled = !S.redo.length;
  if (only === 'map') return; if (S.asmUI.full === 'map') return dz3dHide(ov);
  const go = () => { const model = window.THREE ? dzAsmModel(S) : null; if (!model) return dz3dLoad().then(go).catch(() => dz3dShow(ov, { error: 'The 3D view needs the internet the first time, to fetch its drawing library.' }));
    dz3dShow(ov, model); const V = ov._3d; V.speed = model.speed || 1;
    V.hiEdges = (id) => { const A = dzAsmDoc(S), p = dzAsmParts(S).find(x => x.id === id); if (!p) return null; const pl = dzAsmPlugs(A, p); return p.g.edges.map((E, i) => ({ a: E.a, b: E.b, col: pl[i]?.col || '#888' })); }; V.onPick = (p, ev) => { if (p && ev && (ev.shift || ev.held)) return dzAsmMultiToggle(S, p.id); S.asmUI.multi = []; V.multi = []; S.asmUI.sel = p ? { card: p.id } : null; dzAsmDraw(S, 'map'); dzAsmProps(S); dz3dHi(V, p?.id); };
    /* the gimbal: a drag sets this part's Position (Across, Up, Back) or Turn (Tip, Spin, Roll) from where it began,
       one undo step a drag. While it moves only the part is placed again; at the end everything is redrawn */
    V.isLocked = (id) => dzAsmLocked(S, id);
    V.onGizmo = (id, kind, ax, v, phase) => { if (Array.isArray(id)) { if (id.length > 1) return dzAsmGzGroup(S, V, id, kind, ax, v, phase); id = id[0]; } const key = kind === 'move' ? ['nx', 'lift', 'nz'][ax] : ['tnx', 'tny', 'tnz'][ax];
      if (phase === 'start') { dzPush(S); S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); const c = S.doc.asm.cards[id] || {}; V.gz0 = { nx: +c.nx || 0, lift: +c.lift || 0, nz: +c.nz || 0, tnx: +c.tnx || 0, tny: +c.tny || 0, tnz: +c.tnz || 0 }; return; }
      if (phase === 'end') { V.gz0 = null; dzSave(S); dzAsmProps(S); return dzAsmDraw(S, '3d'); }
      const A = S.doc.asm, z = V.gz0; if (!A || !z) return; let val = z[key] + (kind === 'move' && ax === 2 ? -v : v); if (kind === 'turn') val = ((val + 180) % 360 + 360) % 360 - 180;
      val = r2(val); if (val) dzAsmCardSet(S, A, id, key, val); else delete A.cards[id]?.[key];
      const M = dzAsmModel(S), es = M.all.filter(o => o.id === id); V.parts.filter(p => p.id === id).forEach((p, i) => { const q = es[i]; if (!q) return; p.base = q.m.clone(); p.turn = q.turn; p.move = q.move; });
      ov.querySelectorAll(`[data-asn="${key}"]`).forEach(i => { i.value = val; }); V.draw(); };
    V.multi = dzAsmMulti(S); dz3dHi(V, V.multi.length ? null : S.asmUI.sel?.card); };
  go(); }
/* The gimbal on a picked group. A slide moves every part by the same amount; a turn swings each part about the
   group's middle and turns it the same way about its own, so the group turns as one piece. Worked from where the drag
   began, into each part's own Position and Turn values. */
function dzAsmGzGroup(S, V, ids, kind, ax, v, phase) { const ov = S._asmEl;
  if (phase === 'start') { dzPush(S); const A = S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))), M = dzAsmModel(S), P = dzAsmParts(S), T = +A.T || 3;
    const G = ids.map(id => { const c = A.cards[id] || {}, g = P.find(x => x.id === id)?.g, e = M.all.find(o => o.id === id); if (!g || !e) return null;
      return { id, s: { nx: +c.nx || 0, lift: +c.lift || 0, nz: +c.nz || 0, tnx: +c.tnx || 0, tny: +c.tny || 0, tnz: +c.tnz || 0 }, ctr: new THREE.Vector3(g.w / 2, g.h / 2, T / 2).applyMatrix4(e.m) }; }).filter(Boolean);
    const C = G.reduce((a, q) => a.add(q.ctr), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, G.length)); V.gzG = { G, C }; return; }
  if (phase === 'end') { V.gzG = null; dzSave(S); dzAsmProps(S); return dzAsmDraw(S, '3d'); }
  const A = S.doc.asm, Z = V.gzG; if (!A || !Z) return; const axis = new THREE.Vector3(...[[1, 0, 0], [0, 1, 0], [0, 0, 1]][ax]), k = Math.PI / 180;
  const put = (id, key, val) => { val = Math.round(val * 10) / 10; if (Math.abs(val) > 1e-9) dzAsmCardSet(S, A, id, key, val); else delete A.cards[id]?.[key]; };
  for (const q of Z.G) { let d, E = null;
    if (kind === 'move') d = axis.clone().multiplyScalar(v);
    else { const R = new THREE.Matrix4().makeRotationAxis(axis, v * k), R0 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(q.s.tnx * k, q.s.tny * k, q.s.tnz * k, 'XYZ'));
      E = new THREE.Euler().setFromRotationMatrix(R.clone().multiply(R0), 'XYZ'); d = q.ctr.clone().sub(Z.C).applyMatrix4(R).add(Z.C).sub(q.ctr); }
    put(q.id, 'nx', q.s.nx + d.x); put(q.id, 'lift', q.s.lift + d.y); put(q.id, 'nz', q.s.nz - d.z);
    if (E) { put(q.id, 'tnx', E.x / k); put(q.id, 'tny', E.y / k); put(q.id, 'tnz', E.z / k); } }
  const M = dzAsmModel(S); for (const id of ids) { const es = M.all.filter(o => o.id === id); V.parts.filter(p => p.id === id).forEach((p, i) => { const q = es[i]; if (!q) return; p.base = q.m.clone(); p.turn = q.turn; p.move = q.move; }); }
  V.draw(); }
function dzAsmFitView(S) { const ov = S._asmEl, A = dzAsmDoc(S), P = dzAsmParts(S), svg = $('#dz-asmsvg', ov), r = svg.getBoundingClientRect();
  let x0 = 0, y0 = 0, x1 = 400, y1 = 300; if (P.length) { const C = P.map(p => dzAsmCard(A, p)); x0 = Math.min(...C.map(c => c.x)); y0 = Math.min(...C.map(c => c.y)); x1 = Math.max(...C.map(c => c.x + DZ_ASM_CW)); y1 = Math.max(...C.map(c => c.y + c.h)); }
  /* with stack tags down the left, the cards are fitted into the room beside them */
  const tg = (A.stacks || []).length ? $('#dz-asmstk', ov) : null, gut = tg && !tg.hidden ? Math.min((r.width || 400) * 0.4, (tg.offsetWidth || 140) + 16) : 0, rw = (r.width || 400) - gut;
  const pad = 30, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2, ar = rw / (r.height || 300);
  const v = ar > w / h ? { x: x0 - pad - (h * ar - w) / 2, y: y0 - pad, w: h * ar, h } : { x: x0 - pad, y: y0 - pad - (w / ar - h) / 2, w, h: w / ar }, k = v.w / rw;
  S.asmUI.view = { x: v.x - gut * k, y: v.y, w: v.w + gut * k, h: v.h };
  const L = svg._lv ||= {}; dzLiveEnd(svg, L); Object.assign(L, { vx: S.asmUI.view.x, vy: S.asmUI.view.y, vw: S.asmUI.view.w, vh: S.asmUI.view.h });
  svg.setAttribute('viewBox', `${S.asmUI.view.x} ${S.asmUI.view.y} ${S.asmUI.view.w} ${S.asmUI.view.h}`); }
/* STACKS: named groups of parts, kept with the design. Each is a small tag down the left of the map: click it to pick
   the stack's parts again, double-click to rename it, x to take the tag away (the parts stay as they are). */
/* Pile a stack's cards, or spread them out again. Piled like a hand of cards where the top-left one was, each one
   down a title bar so every name shows, in the order the map draws them so each lies over the one before. Where they
   were is kept, so spreading puts each back; a stack piled with nothing kept is laid out in rows instead. */
function dzAsmPile(S, A, t, on, atTop) { const P = dzAsmParts(S), at = (id) => P.findIndex(p => p.id === id), ids = t.ids.filter(id => at(id) >= 0).sort((a, b) => at(a) - at(b)); if (!ids.length) return;
  const cs = ids.map(id => ({ id, c: dzAsmCard(A, P[at(id)]) })), top = cs.slice().sort((a, b) => a.c.y - b.c.y || a.c.x - b.c.x)[0].c;
  /* after Sort the pile goes on the top card's own spot, so it lands in the sorted layout and not over another card */
  const x0 = atTop ? top.x : Math.min(...cs.map(q => q.c.x)), y0 = atTop ? top.y : Math.min(...cs.map(q => q.c.y));
  if (on) { t.was = Object.fromEntries(cs.map(q => [q.id, [q.c.x, q.c.y]])); cs.forEach((q, i) => { const c = A.cards[q.id] ||= {}; c.x = x0 + i * 10; c.y = y0 + i * 30; }); t.piled = 1; return; }
  const per = Math.max(1, Math.ceil(Math.sqrt(cs.length))); let row = 0, y = y0;
  cs.forEach((q, i) => { const c = A.cards[q.id] ||= {}, w = t.was?.[q.id]; if (w) { c.x = w[0]; c.y = w[1]; return; }
    if (i && i % per === 0) { y += Math.max(...cs.slice(i - per, i).map(r => r.c.h)) + 20; row++; } c.x = x0 + (i % per) * (DZ_ASM_CW + 20); c.y = y; });
  delete t.piled; delete t.was; }
/* A template's parts arrive in stacks: each drawer with its own pieces, the tray, the doors, the inside parts
   (shelves, dividers, partitions) and the carcass, each piled. The piles are laid out in rows, so the map opens tidy;
   a stack's pile button spreads it out. Fewer than two parts make no stack. */
function dzAsmAutoStacks(objs, asm) { const S = { doc: { objs, asm } }, P = dzAsmParts(S); if (P.length < 4) return; asm.cards ||= {};
  const key = (n) => { let m = /^(Drawer [\d.]+)/.exec(n); if (m) return m[1]; if (/^Tray /.test(n)) return 'Tray'; if (/^Door /.test(n)) return 'Doors';
    if (/^(Shelf|Divider|Partition)/.test(n)) return 'Inside'; return 'Carcass'; };
  const G = new Map(); for (const p of P) { const k = key(dzAsmName(S, p.o, p.i)); if (!G.has(k)) G.set(k, []); G.get(k).push(p.id); }
  const ord = (k) => k === 'Carcass' ? 0 : k === 'Inside' ? 1 : k === 'Doors' ? 2 : k === 'Tray' ? 3 : 4;
  const keys = [...G.keys()].sort((a, b) => ord(a) - ord(b) || a.localeCompare(b, undefined, { numeric: true }));
  asm.stacks = keys.filter(k => G.get(k).length > 1).map(k => ({ id: dzId(), name: k === 'Carcass' ? 'Carcass' : k, ids: G.get(k) }));
  /* each stack as one pile, singles as they are, laid in rows of four blocks */
  const blocks = keys.flatMap(k => G.get(k).length > 1 ? [asm.stacks.find(t => t.name === k)] : G.get(k).map(id => ({ single: id })));
    const W = DZ_ASM_CW, per = 4, X0 = 10; let x = X0, y = 10, rowH = 0;
  blocks.forEach((b, i) => { if (i && i % per === 0) { x = X0; y += rowH + 40; rowH = 0; }
    const ids = b.single ? [b.single] : b.ids, hs = ids.map(id => dzAsmCard(asm, P.find(p => p.id === id)).h);
    ids.forEach((id, j) => { const c = asm.cards[id] ||= {}; c.x = x + j * 10; c.y = y + j * 30; });
    if (!b.single) { b.piled = 1; b.was = Object.fromEntries(ids.map((id, j) => [id, [x + j * (W + 20), y]])); }
    rowH = Math.max(rowH, (ids.length - 1) * 30 + Math.max(...hs)); x += W + (ids.length - 1) * 10 + 40; }); }
const dzAsmLocked = (S, id) => (dzAsmDoc(S).stacks || []).some(t => t.lock && t.ids.includes(id));
function dzAsmStackDraw(S) { const el = S._asmEl && $('#dz-asmstk', S._asmEl); if (!el) return; const ok = new Set(dzAsmParts(S).map(p => p.id)), cur = [...dzAsmMulti(S)].sort().join();
  const L = (dzAsmDoc(S).stacks || []).map(t => ({ ...t, ids: t.ids.filter(id => ok.has(id)) })).filter(t => t.ids.length);
  el.hidden = !L.length; el.innerHTML = L.map(t => `<div class="dz-asmstki ${[...t.ids].sort().join() === cur ? 'on' : ''}" data-stk="${t.id}" data-tip="${esc(t.name)}: ${t.ids.length} parts. Click to pick them, double-click to rename"><span>${esc(t.name)}</span>${(() => { const P = dzAsmParts(S), A = dzAsmDoc(S), hid = t.ids.every(id => A.cards?.[id]?.hide);
    return `<button type="button" data-stkp="${t.id}" data-tip="${t.piled ? 'Spread the cards out again' : 'Pile the cards on top of each other'}" aria-label="${t.piled ? 'Spread' : 'Pile'}" class="${t.piled ? 'on' : ''}">${dzAsmI('pile')}</button><button type="button" data-stkh="${t.id}" data-tip="${hid ? 'Show' : 'Hide'} this stack" aria-label="${hid ? 'Show' : 'Hide'}" class="${hid ? 'on' : ''}">${dzAsmI(hid ? 'eyeoff' : 'eye')}</button><button type="button" data-stkl="${t.id}" data-tip="${t.lock ? 'Unlock: let the 3D gimbal and Position move it again' : 'Lock: it can not be moved in 3D, only on the map'}" aria-label="${t.lock ? 'Unlock' : 'Lock'}" class="${t.lock ? 'on' : ''}">${dzAsmI(t.lock ? 'lock' : 'unlock')}</button>`; })()}<button type="button" data-stkx="${t.id}" aria-label="Remove the ${esc(t.name)} tag">×</button></div>`).join(''); }
function dzAsmStackWire(S) { const el = S._asmEl && $('#dz-asmstk', S._asmEl); if (!el || el._w) return; el._w = 1; const get = (id) => (dzAsmDoc(S).stacks || []).find(t => t.id === id);
  el.addEventListener('click', async (e) => { const x = e.target.closest('[data-stkx]'), b = e.target.closest('[data-stk]'), hb = e.target.closest('[data-stkh]'), lb = e.target.closest('[data-stkl]'), pb = e.target.closest('[data-stkp]');
    if (pb) { const t = get(pb.dataset.stkp); if (!t) return; return dzAsmMut(S, (A) => { const q = (A.stacks || []).find(q => q.id === t.id); if (q) dzAsmPile(S, A, q, !q.piled); }); }
    if (hb) { const t = get(hb.dataset.stkh); if (!t) return; const A0 = dzAsmDoc(S), hid = t.ids.every(id => A0.cards?.[id]?.hide);
      return dzAsmMut(S, (A) => { for (const id of t.ids) { if (hid) { if (A.cards[id]) delete A.cards[id].hide; } else dzAsmCardSet(S, A, id, 'hide', 1); } }); }
    if (lb) { const t = get(lb.dataset.stkl); if (!t) return; dzAsmMut(S, (A) => { const q = (A.stacks || []).find(q => q.id === t.id); if (q) { if (q.lock) delete q.lock; else q.lock = 1; } });
      const V = S._asmEl?._3d; if (V) dz3dHi(V, V.hiId); return; }
    if (x) { const t = get(x.dataset.stkx); if (!t) return;
      if (!await ask(`Remove the stack ${t.name}?\n\nOnly the tag goes: the parts stay where they are. Undo brings it back.`)) return;
      return dzAsmMut(S, (A) => { A.stacks = (A.stacks || []).filter(q => q.id !== t.id); }); }
    if (b) { const t = get(b.dataset.stk), ok = new Set(dzAsmParts(S).map(p => p.id)); if (t) dzAsmMultiSet(S, t.ids.filter(id => ok.has(id))); } });
  el.addEventListener('dblclick', async (e) => { const b = e.target.closest('[data-stk]'), t = b && get(b.dataset.stk); if (!t) return; const n = await ask('Rename the stack', t.name);
    if (n == null || !String(n).trim()) return; dzAsmMut(S, (A) => { const q = (A.stacks || []).find(q => q.id === t.id); if (q) q.name = String(n).trim().slice(0, 24); }); }); }
function dzAsmMapDraw(S) { dzAsmStackWire(S); dzAsmStackDraw(S); const ov = S._asmEl, A = dzAsmDoc(S), P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), sel = S.asmUI.sel || {}, svg = $('#dz-asmsvg', ov);
  const linked = new Set(); (A.links || []).forEach(l => { linked.add(l.a.join(':')); linked.add(l.b.join(':')); });
  /* The picked link's two ends: their edges light up and get a label, the other links fade. */
  const SL = sel.link != null && A.links?.[sel.link], ends = new Set(SL ? [SL.a.join(':'), SL.b.join(':')] : []);
  /* Belts: every connection runs on a grid round the cards, in straight runs and square turns, and goes over a
     bridge where it has to cross one laid before it. Edge joins are teal belts, handles gold belts; a Lid
     attachment is a dotted string and Sits on a grey double string, routed the same way. While a card is being
     dragged they are drawn straight, and routed again when it is let go. */
  const rects = P.map(p => { const c = dzAsmCard(A, p); return { id: p.id, x: c.x, y: c.y, w: DZ_ASM_CW, h: c.h }; });
  /* routes kept until a card, an edge or a connection changes: picking things only redraws */
  const bkey = JSON.stringify([rects, A.links, P.map(p => { const c = dzAsmCard(A, p); return [c.type, c.to, c.on, c.sit, c.rot, c.flip, (A.cards[p.id]?.slots || []).length]; })]);
  const BC = S.asmUI.belts?.key === bkey ? S.asmUI.belts : S.asmUI.fast ? null : (S.asmUI.belts = { key: bkey, out: [] }); let bi = 0;
  const R0 = BC && !BC.out.length ? dzAsmRouter(rects) : null, R = BC && { lay: (...a) => BC.out.length > bi ? BC.out[bi++] : (bi++, BC.out[BC.out.push(R0.lay(...a)) - 1]) };
  const rc = new Map(rects.map(r => [r.id, r])), dirOf = (nx, ny) => Math.abs(nx) >= Math.abs(ny) ? (nx > 0 ? 0 : 2) : (ny > 0 ? 1 : 3);
  const sides = (ra, rb) => { const dx = rb.x - ra.x, dy = rb.y - ra.y, hz = Math.abs(dx) > Math.abs(dy) * 1.2, s = (r, d) => d === 0 ? [r.x + r.w, r.y + r.h / 2] : d === 2 ? [r.x, r.y + r.h / 2] : d === 1 ? [r.x + r.w / 2, r.y + r.h] : [r.x + r.w / 2, r.y];
    const da = hz ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3), db = (da + 2) % 4; return [...s(ra, da), da, ...s(rb, db), db]; };
  const lay = (ax, ay, ad, bx, by2, bd, mark = true) => R ? R.lay(ax, ay, ad, bx, by2, bd, mark) : { pts: [{ x: ax, y: ay }, { x: bx, y: by2 }], br: [] };
  const dOf = (pts) => 'M' + pts.map(q => r2(q.x) + ' ' + r2(q.y)).join('L');
  const arrows = (pts) => { let o = ''; for (let k = 1; k < pts.length; k++) { const p = pts[k - 1], q = pts[k], dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy); if (L < 30) continue; const n = Math.max(1, Math.floor(L / 56)), ux = dx / L, uy = dy / L;
    for (let j = 0; j < n; j++) { const t = (j + 0.5) * L / n, cx = p.x + ux * t, cy = p.y + uy * t; o += `<path class="dz-belt-arr" d="M${r2(cx - ux * 3 - uy * 3.5)} ${r2(cy - uy * 3 + ux * 3.5)}L${r2(cx + ux * 2)} ${r2(cy + uy * 2)}L${r2(cx - ux * 3 + uy * 3.5)} ${r2(cy - uy * 3 - ux * 3.5)}"/>`; } } return o; };
  const belt = (pts, br, cls, on, rev) => { const d = dOf(pts);
    return `<path class="dz-belt-base" d="${d}"/><path class="dz-belt-top ${on ? 'on' : ''}" d="${d}"/>${arrows(rev ? pts.slice().reverse() : pts)}` + br.map(q => { const L = DZ_BELT_G * 1.3, W = DZ_BELT_G * 1.1, seg = q.hz ? `M${r2(q.x - W)} ${r2(q.y)}L${r2(q.x + W)} ${r2(q.y)}` : `M${r2(q.x)} ${r2(q.y - W)}L${r2(q.x)} ${r2(q.y + W)}`;
      return `<path class="dz-bridge-gap" d="${seg}"/><path class="dz-belt-base" d="${seg}"/><path class="dz-belt-top ${on ? 'on' : ''}" d="${seg}"/>`; }).join(''); };
  const fromB = dzAsmFoldFrom(A, P);
  /* the shortest belts are laid first, so they take the straight lanes and only the long ones go round */
  const BE = (A.links || []).map(l => { const pa = by.get(l.a[0]), pb = by.get(l.b[0]); return [pa && dzAsmEdgePt(A, pa, l.a[1]), pb && dzAsmEdgePt(A, pb, l.b[1])]; }), LR = [];
  BE.map((e, i) => [i, e[0] && e[1] ? Math.abs(e[0].x - e[1].x) + Math.abs(e[0].y - e[1].y) : Infinity]).sort((x, y) => x[1] - y[1] || x[0] - y[0])
    .forEach(([i]) => { const [a, b] = BE[i]; if (a && b) LR[i] = lay(a.x, a.y, dirOf(a.nx, a.ny), b.x, b.y, dirOf(b.nx, b.ny)); });
  const links = (A.links || []).map((l, i) => { const pa = by.get(l.a[0]), pb = by.get(l.b[0]), [a, b] = BE[i]; if (!a || !b || !LR[i]) return '';
    const { pts, br } = LR[i], d = dOf(pts);
    const mt = pa.g.edges[l.a[1]]?.slot != null || pb.g.edges[l.b[1]]?.slot != null, ht = dzAsmCard(A, pa).type === 'door' || dzAsmCard(A, pb).type === 'door';
    const qa = dzAsmPlugs(A, pa)[l.a[1]], qb = dzAsmPlugs(A, pb)[l.b[1]], bead = (q, P) => q ? `<rect class="dz-beltbead" x="${r2(P.x + P.nx * 7 - 4)}" y="${r2(P.y + P.ny * 7 - 4)}" width="8" height="8" rx="2" fill="${q.col}"/>` : '';
    /* sleeves: each end of the belt in its plug's colour, like a wiring loom, so a cable can be followed by colour */
    const run = (P, L) => { const o = [P[0]]; let left = L; for (let k = 1; k < P.length && left > 0; k++) { const s0 = P[k - 1], s1 = P[k], sl = Math.hypot(s1.x - s0.x, s1.y - s0.y); if (sl <= left) { o.push(s1); left -= sl; } else { const t = left / sl; o.push({ x: s0.x + (s1.x - s0.x) * t, y: s0.y + (s1.y - s0.y) * t }); left = 0; } } return o; };
    const tot = pts.reduce((t, q, k) => k ? t + Math.hypot(q.x - pts[k - 1].x, q.y - pts[k - 1].y) : 0, 0), SLV = Math.min(34, tot * 0.3), sleeve = (q, P) => q && SLV > 4 ? `<path class="dz-beltsleeve" d="${dOf(run(P, SLV))}" stroke="${q.col}"/>` : '';
    /* the tag, shown on hover or when picked: which plug to which */
    const mid = run(pts, tot / 2).pop(), ta = qa?.lab || '?', tb = qb?.lab || '?', tw = 34 + (ta.length + tb.length + 3) * 6.2;
    const tag = `<g class="dz-belttag" transform="translate(${r2(mid.x)} ${r2(mid.y)})"><rect x="${r2(-tw / 2)}" y="-9" width="${r2(tw)}" height="18" rx="9"/><circle cx="${r2(-tw / 2 + 9)}" cy="0" r="4" fill="${qa?.col || '#888'}"/><circle cx="${r2(tw / 2 - 9)}" cy="0" r="4" fill="${qb?.col || '#888'}"/><text x="0" y="0" text-anchor="middle">${esc(ta)} → ${esc(tb)}</text><title>${esc(dzAsmName(S, pa.o, pa.i) + ' ' + ta + ' (' + (qa?.cn || '') + ') to ' + dzAsmName(S, pb.o, pb.i) + ' ' + tb + ' (' + (qb?.cn || '') + ')')}</title></g>`;
    return `<g data-link="${i}" class="dz-beltj ${mt ? 'dz-beltm' : ''} ${ht ? 'dz-belth' : ''} ${SL ? sel.link === i ? 'top' : 'dim' : ''}"><path class="dz-asmlhit" d="${d}"/>${belt(pts, br, '', sel.link === i, fromB[i])}${sleeve(qa, pts)}${sleeve(qb, pts.slice().reverse())}${bead(qa, a)}${bead(qb, b)}${tag}</g>`; }).join('');
  /* a handle: a gold belt from the handle's card to the part it is on */
  const grips = P.map(p => { const c = dzAsmCard(A, p); if (c.type !== 'handle') return ''; const hid = dzAsmHost(A, P, c); if (!hid || hid === p.id || !rc.get(hid)) return '';
    const [ax, ay, ad, bx, by2, bd] = sides(rc.get(p.id), rc.get(hid)), { pts, br } = lay(ax, ay, ad, bx, by2, bd);
    return `<g class="dz-beltg ${c.ride === false ? 'still' : ''}">${belt(pts, br, '', false, true)}</g>`; }).join('');
  /* a Lid attachment: a dotted teal string to its lid */
  const lidIds = P.filter(p => dzAsmCard(A, p).type === 'lid').map(p => p.id);
  const rides = P.map(p => { const c = dzAsmCard(A, p); if (c.type !== 'lidpart' || !lidIds.length) return ''; const to = lidIds.includes(c.to) ? c.to : lidIds[0];
    const [ax, ay, ad, bx, by2, bd] = sides(rc.get(p.id), rc.get(to)), { pts } = lay(ax, ay, ad, bx, by2, bd, false);
    return `<path class="dz-asmride" d="${dOf(pts)}"/><circle class="dz-asmridedot" cx="${r2(ax)}" cy="${r2(ay)}" r="3.5"/><circle class="dz-asmridedot" cx="${r2(bx)}" cy="${r2(by2)}" r="3.5"/>`; }).join('');
  /* Sits on: a grey double string, the arrow on the part sat on */
  const sits = P.map(p => { const c = dzAsmCard(A, p); if (!c.sit || !rc.get(c.sit)) return '';
    const [ax, ay, ad, bx, by2, bd] = sides(rc.get(p.id), rc.get(c.sit)), { pts } = lay(ax, ay, ad, bx, by2, bd, false), q = pts[pts.length - 2] || pts[0], L = Math.hypot(bx - q.x, by2 - q.y) || 1, ux = (bx - q.x) / L, uy = (by2 - q.y) / L;
    const tip = `M${r2(bx)} ${r2(by2)}L${r2(bx - ux * 11 - uy * 6)} ${r2(by2 - uy * 11 + ux * 6)}L${r2(bx - ux * 11 + uy * 6)} ${r2(by2 - uy * 11 - ux * 6)}Z`, ln = dOf([...pts.slice(0, -1), { x: bx - ux * 9, y: by2 - uy * 9 }]);
    return `<path class="dz-asmsitA" d="${ln}"/><path class="dz-asmsitB" d="${ln}"/><path class="dz-asmsittip" d="${tip}"/>`; }).join('');
  const cards = P.map(p => { const c = dzAsmCard(A, p), g = dzAsmCardG(A, p), f = dzAsmFit(g, c.h), on = sel.card === p.id, X = (q) => r2(f.ox + q.x * f.k), Y = (q) => r2(f.oy + q.y * f.k), PL = dzAsmPlugs(A, p), pn = dzAsmName(S, p.o, p.i);
    const d = g.rings.map(r => 'M' + r.map(q => X(q) + ' ' + Y(q)).join('L') + 'Z').join('');
    /* on the shape: each edge and slot in its plug's colour */
    const edges = g.edges.map((E, i) => { const key = p.id + ':' + i, j = c.j[i], q = PL[i], isOn = (on && sel.edge === i) || ends.has(key), lk = linked.has(key), ln = `x1="${X(E.a)}" y1="${Y(E.a)}" x2="${X(E.b)}" y2="${Y(E.b)}"`;
      const tip = `${esc(pn)}, ${q ? q.lab + ' · ' + q.what + ' · ' + q.cn : 'edge ' + (i + 1)}${j && E.slot == null ? ': ' + DZ_ASM_JOINTS.find(x => x[0] === j)[1] : ''}. Drag from it, or its plug, to another part's to join them`;
      if (A.cards[p.id]?.lost?.includes(i) && !lk) return `<line class="dz-asmedge dz-asmlost" ${ln}/><line class="dz-asmehit" data-edge="${key}" ${ln}><title>${esc(pn)}, ${q?.lab || 'edge ' + (i + 1)}: the part joined here was deleted. Join something else to it, or clear the mark in its Edge joints</title></line>`;
      return (isOn ? `<line class="dz-asmedge" ${ln} stroke="var(--accent)" stroke-width="7"/>` : '') + `<line class="dz-asmedge ${E.slot != null ? 'dz-asmslot' : ''}" ${ln} stroke="${q?.col || 'var(--ink3)'}" stroke-width="${E.slot != null ? 4 : lk ? 4 : 3}"/><line class="dz-asmehit" data-edge="${key}" ${ln}><title>${tip}</title></line>`; }).join('');
    /* the plugs: filled once something is plugged in, hollow while free, ringed when its belt or edge is picked */
    const plugs = PL.map((q, i) => { if (!q) return ''; const key = p.id + ':' + i, lk = linked.has(key), isOn = (on && sel.edge === i) || ends.has(key), j = c.j[i], fs = Math.min(8.5, q.h - 3);
      const lab = q.w >= 10 && q.h >= 8 ? `<text class="dz-plugt" x="${r2(q.x + q.w / 2)}" y="${r2(q.y + q.h / 2)}" font-size="${r2(fs)}" fill="${lk ? dzPlugInk(q.col) : q.col}">${q.w >= 20 || q.lab.length < 3 ? q.lab : q.lab.slice(1)}</text>` : '';
      return `<g class="dz-plug ${lk ? 'in' : ''} ${isOn ? 'on' : ''}" data-edge="${key}"><title>${esc(q.lab + ' · ' + q.what + ' · ' + q.cn + (j && !q.slot ? ' · ' + DZ_ASM_JOINTS.find(x => x[0] === j)[1] : '') + (lk ? ' · plugged in' : ' · free') + '. Drag it to another part\'s plug to join them')}</title>`
        + `<rect x="${r2(q.x)}" y="${r2(q.y)}" width="${r2(q.w)}" height="${r2(q.h)}" rx="3" fill="${lk ? q.col : '#1a1612'}" stroke="${isOn ? 'var(--accent)' : q.col}" stroke-width="${isOn ? 2.5 : 1.5}"/>${lab}</g>`; }).join('');
    const nm = dzAsmName(S, p.o, p.i);
    return `<g class="dz-asmcard ${on ? 'on' : ''} ${(S.asmUI.multi || []).includes(p.id) ? 'ms' : ''} ${A.cards[p.id]?.hide ? 'hid' : ''} ${A.cards[p.id]?.off ? 'off' : ''}" data-card="${p.id}" transform="translate(${r2(c.x)} ${r2(c.y)})"><rect class="dz-asmbg" width="${DZ_ASM_CW}" height="${c.h}" rx="8" stroke="${DZ_ASM_COL[c.type]}"/>
      <rect x="1" y="1" width="${DZ_ASM_CW - 2}" height="20" rx="7" fill="${DZ_ASM_COL[c.type]}" opacity=".22"/><text x="8" y="15" class="dz-asmnm">${esc(nm.length > 16 ? nm.slice(0, 15) + '…' : nm)}</text><text x="${DZ_ASM_CW - 8}" y="15" text-anchor="end" class="dz-asmty">${p.pieces ? 'Split · ' : ''}${c.flip ? 'Over · ' : ''}${DZ_ASM_TYPES.find(t => t[0] === c.type)[1]}</text>
      <path class="dz-asmshape" d="${d}" fill-rule="evenodd"/>${p.pieces ? `<path d="${p.pieces.map(rs => rs.map(r => 'M' + r.map(q => X(q) + ' ' + Y(q)).join('L') + 'Z').join('')).join('')}" fill="none" stroke="var(--ink)" stroke-width="1" stroke-dasharray="3 2" opacity=".85" pointer-events="none"><title>Split into ${p.pieces.length} pieces on the board, assembled as one</title></path>` : ''}${edges}${plugs}
      ${on ? `<g transform="translate(${DZ_ASM_CW - 58} -30)">
        <g class="dz-asmtool ${c.sit ? 'on' : ''}" data-cardsit="${p.id}" transform="translate(-32 0)"><title>${c.sit ? 'Sits on another part: drag onto a different card to change it, click to stop it sitting' : 'Sit it on another part: drag onto that card, like a lid onto the Bottom'}</title><rect width="26" height="24" rx="5"/><path d="M6 7h14"/><path d="M13 9.5v7"/><path d="M10 13.5l3 3 3-3"/><path d="M6 19h14"/></g>
        <g class="dz-asmtool ${c.flip ? 'on' : ''}" data-cardflip="${p.id}" transform="translate(32 0)"><title>Turn it over, so the other side faces out</title><rect width="26" height="24" rx="5"/><path d="M13 4v16"/><path d="M10 8l-5 4 5 4zM16 8l5 4-5 4z"/></g></g>` : ''}</g>`; }).join('');
  svg.innerHTML = `<g>${links}${grips}${rides}${sits}</g>${cards}${SL ? `<g class="dz-asmtoplink">${links.match(/<g data-link="\d+" class="dz-beltj top">.*?<\/g>/)?.[0] || ''}</g>` : ''}<path id="dz-asmrub" class="dz-asmlink dz-asmrub" d=""/>`; }
/* The panel under the map: what the picked card, edge or link is, and how to change it. */
/* MULTI-SELECT. Shift-click or hold a card (or a part in 3D) to add it to the picked group, or take it out. The group
   moves together on the map, and in 3D the gimbal moves or turns the whole group about its middle. Each part keeps
   its own Position and Turn values, so the group is only a way of setting many at once. */
function dzAsmMulti(S) { const ids = new Set(dzAsmParts(S).map(p => p.id)); return (S.asmUI.multi || []).filter(id => ids.has(id)); }
function dzAsmMultiSet(S, list) { const L = [...new Set(list)]; S.asmUI.multi = L.length > 1 ? L : []; S.asmUI.sel = L.length ? { card: L[L.length - 1] } : null; dzAsmMultiShow(S); }
function dzAsmMultiToggle(S, id) { let L = dzAsmMulti(S); if (!L.length && S.asmUI.sel?.card) L = [S.asmUI.sel.card]; dzAsmMultiSet(S, L.includes(id) ? L.filter(x => x !== id) : [...L, id]); }
function dzAsmMultiShow(S) { dzAsmMapDraw(S); dzAsmProps(S); const V = S._asmEl?._3d; if (V) { V.multi = dzAsmMulti(S); dz3dHi(V, V.multi.length ? null : S.asmUI.sel?.card); } }
/* everything belted to these, or sitting on them, however far along */
function dzAsmJoined(S, ids) { const A = dzAsmDoc(S), seen = new Set(ids), q = [...ids];
  while (q.length) { const id = q.pop(), nb = [];
    for (const l of A.links || []) { if (l.a[0] === id) nb.push(l.b[0]); if (l.b[0] === id) nb.push(l.a[0]); }
    for (const [k, c] of Object.entries(A.cards || {})) { if (c.sit === id) nb.push(k); if (k === id && c.sit) nb.push(c.sit); }
    for (const o of nb) if (!seen.has(o)) { seen.add(o); q.push(o); } }
  const ok = new Set(dzAsmParts(S).map(p => p.id)); return [...seen].filter(id => ok.has(id)); }
function dzAsmProps(S) { const box = S._asmEl && $('#dz-asmprops', S._asmEl), sel = S.asmUI.sel || {}, k = sel.link != null ? 'l' + sel.link : sel.card ? 'c' + sel.card : '', top = box?.scrollTop || 0;
  dzAsmProps0(S);
  if (box && sel.card && sel.link == null && dzAsmMulti(S).length < 2 && dzAsmParts(S).some(p => p.id === sel.card)) { const LY = dzAsmLayers(S, [sel.card], false);
    box.insertAdjacentHTML('afterbegin', dzAp.card('layer', LY.title, 'The picked part. Its hide and take-the-belts-off buttons are on its row', LY.rows)); }
  /* a picked belt lists the two parts it joins: a click on either picks it */
  { const l = box && sel.link != null && dzAsmDoc(S).links?.[sel.link]; if (l) { const LY = dzAsmLayers(S, [...new Set([l.a[0], l.b[0]])], false);
    box.insertAdjacentHTML('afterbegin', dzAp.card('layer', 'Belt joins', 'The two parts this belt joins. Click one to pick it', LY.rows)); } } dzAsmIsoDraw(S); if (box) box.scrollTop = k === S.asmUI.pk ? top : 0; S.asmUI.pk = k; }
/* Top left of the 3D view, for the picked part: the little box to click its place on, and Y to lift it. */
function dzAsmIsoDraw(S) { const ov = S._asmEl, el = ov && $('#dz-asmiso', ov); if (!el) return; const A = dzAsmDoc(S), id = S.asmUI.sel?.card, p = id && dzAsmParts(S).find(x => x.id === id);
  if (!p) { el.hidden = true; el.innerHTML = ''; return; }
  const places = dzAsmPlaces(A), cur = A.cards[id]?.pos, nm = places.find(x => x[0] === cur)?.[1], y = +A.cards[id]?.lift || 0;
  el.hidden = false;
  /* a floating window: its title bar drags it, × hides it (the mini map button in the panel brings it back) */
  el.innerHTML = `<div class="dz-isohd" data-isodrag data-tip="Drag to move the mini map"><span>Mini map</span><button type="button" class="dz-ib" data-a="asm-iso" data-tip="Hide the mini map: the mini map button in the panel shows it again" aria-label="Hide the mini map"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="dz-isobody">` + (places.length ? `<div class="dz-asmisol"><div class="dz-isobox">${dzAsmIso(A, S, id)}</div><div class="dz-isobar"><span class="muted tiny">${nm ? esc(nm) : A.cards[id]?.type === 'lidpart' ? 'Rides on the lid' : 'Click its place'}</span><span class="dz-sp"></span>`
    + `${dzAp.btn('posnext', '1', 'next', 'Put it in the next place round')}${dzAp.btn('poscustom', '1', 'hand', 'Custom: no set place, join it by hand and its joins stay as they are', cur ? '' : 'on')}</div></div>` : '')
    + `<div class="dz-af dz-asmy" data-tip="Y: lift this part up or down in mm, on its own (the parts joined to it stay put). For a top or bottom that has to sit up level with slots"><span>Y</span>`
    + `<input type="range" data-asn="lift" min="-100" max="100" step="0.5" value="${y}" aria-label="Lift"><input class="in" type="number" data-asn="lift" step="0.5" value="${y}" aria-label="Lift in mm"><span class="muted tiny">mm</span><button type="button" class="dz-ib dz-apdef ${y ? '' : 'off'}" data-asmr="lift" data-v="0" data-tip="Back to 0" aria-label="Y back to 0">${dzAsmI('reset')}</button></div></div>`; dzAsmIsoPlace(S); }
/* The mini map window's place over Assemble, kept on this device; pulled back inside when the window gets smaller */
function dzAsmIsoPlace(S, at) { const ov = S._asmEl, el = ov && $('#dz-asmiso', ov); if (!el || el.hidden) return; let p = at; if (!p) try { p = JSON.parse(localStorage.getItem('scs_asm_isopos') || 'null'); } catch {}
  const W = ov.clientWidth, H = ov.clientHeight, w = el.offsetWidth, h = el.offsetHeight; if (!p) p = { x: W - w - 16, y: 64 };
  const x = Math.max(4, Math.min(W - w - 4, p.x)), y = Math.max(4, Math.min(H - h - 4, p.y)); el.style.left = x + 'px'; el.style.top = y + 'px'; return { x, y }; }
/* Panel icons, by setting:value. A button with no icon shows its short label. */
const DZ_ASM_SIC = {
  rename: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  'type:flex': '<path d="M4 18V9a5 5 0 0 1 5-5h11"/><path d="M4 14h3M4 11h3M6.5 7l2 2M9.5 4.5l1 2.5" stroke-width="1.2"/>',
  tslots: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><rect x="7" y="9" width="10" height="2.2" rx=".5"/><path d="M10 19v-4h4v4"/>',
  tedges: '<path d="M4 20V8h3V5h4v3h3V5h4v3h2v12z"/>',
  tbends: '<path d="M3 19h6a6 6 0 0 0 6-6V5h6"/><path d="M11 15.5l1.5 1.5M13.5 12l2 .5" stroke-width="1.2"/>',
  'type:floor': '<path d="M3 15l6-4h12l-6 4z"/>', 'type:wall': '<rect x="8" y="4" width="8" height="16"/>', 'type:lid': '<path d="M4 13h16v7H4z"/><path d="M4 9l15-4" />',
  'type:support': '<path d="M3 8h18M6 8v12M18 8v12"/>', 'type:lidpart': '<path d="M3 11h18v4H3z"/><rect x="8" y="5" width="8" height="5"/>', 'type:handle': '<path d="M5 17V12a7 7 0 0 1 14 0v5"/><path d="M3 17h4M17 17h4"/>',
  'type:slotted': '<rect x="3" y="10" width="18" height="4"/><rect x="10" y="3" width="4" height="18"/>', 'type:door': '<rect x="6" y="3" width="12" height="18"/><circle cx="15" cy="12" r="1"/>', 'type:divider': '<rect x="3" y="5" width="18" height="14"/><path d="M12 5v14"/>', 'type:other': '<path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.5V14M12 17.5v.5"/>',
  'opens:hinged': '<path d="M4 20h16"/><path d="M4 20L16 8"/><path d="M14 17a10 10 0 0 0-3-6"/>', 'opens:lift': '<path d="M4 20h16M6 12h12"/><path d="M12 9V3M9 6l3-3 3 3"/>', 'opens:slide': '<path d="M3 16h18M3 12h10"/><path d="M15 12h6M18 9l3 3-3 3"/>',
  'flip:0': '<path d="M5 18L12 6l7 12z"/>', 'flip:1': '<path d="M5 6l7 12 7-12z"/>',
  'sitauto:1': '<path d="M4 7h16"/><path d="M6 10v10M18 10v10M6 20h12"/>', 'sitauto:0': '<path d="M4 16h16"/><path d="M4 20h16"/>',
  'hride:1': '<path d="M9 8H7a4 4 0 0 0 0 8h2M15 8h2a4 4 0 0 1 0 8h-2M9 12h6"/>', 'hride:0': '<path d="M9 8H7a4 4 0 0 0 0 8h2M15 8h2a4 4 0 0 1 0 8h-2"/><path d="M4 4l16 16"/>',
  'hasslots:0': '<rect x="3" y="5" width="18" height="14"/>', 'hasslots:1': '<rect x="3" y="5" width="18" height="14"/><rect x="7" y="10" width="10" height="3"/>',
  'slside:out': '<path d="M3 16h18"/><path d="M12 15V4M9 7l3-3 3 3"/>', 'slside:in': '<path d="M3 8h18"/><path d="M12 9v11M9 17l3 3 3-3"/>',
  'akind:cube': '<path d="M4 8v12h16V8"/><path d="M4 8h3v2h3V8h4v2h3V8h3"/>', 'akind:poly': '<path d="M12 3l8 6-3 11H7L4 9z"/>', 'akind:custom': '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><path d="M10 7h4v7"/>',
  turnl: '<path d="M4 9a8 8 0 1 1 1 7"/><path d="M4 4v5h5"/>', turnr: '<path d="M20 9a8 8 0 1 0-1 7"/><path d="M20 4v5h-5"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  reset: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v5h5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  next: '<path d="M5 12h12M13 7l5 5-5 5"/>', hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a5 5 0 0 1-4.2-2.3L4 15a1.5 1.5 0 0 1 2.5-1.6L8 15"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M15 4v16"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', unsit: '<path d="M4 9h16M4 13h16"/><path d="M5 4l14 16"/>',
  au: '<path d="M6 15l6-6 6 6"/>', ad: '<path d="M6 9l6 6 6-6"/>', al: '<path d="M15 6l-6 6 6 6"/>', ar: '<path d="M9 6l6 6-6 6"/>' };
Object.assign(DZ_ASM_IC, { stack: '<rect x="4" y="11" width="16" height="9" rx="1.5"/><path d="M6 8h12M8 5h8"/>', joined: '<rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="13" width="7" height="7" rx="1"/><path d="M10 7.5h3.5a1.5 1.5 0 0 1 1.5 1.5v4"/>',
  selall: '<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 2.5"/><path d="M8 12l3 3 5-6"/>', selnone: '<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 2.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
  pile: '<rect x="3" y="9" width="12" height="11" rx="1.5"/><path d="M6 6h11a1.5 1.5 0 0 1 1.5 1.5V17M9 3h10a2 2 0 0 1 2 2v10"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', unlock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>' });
const dzAsmI = (k) => `<svg viewBox="0 0 24 24">${DZ_ASM_SIC[k] || DZ_ASM_IC[k] || ''}</svg>`;
/* the panel's little parts: icon choice rows, a heading with its help behind a tooltip, steppers and move pads */
const dzAp = {
  seg: (k, v, opts, ic = (id) => DZ_ASM_SIC[k + ':' + id] || (k === 'joint' && DZ_ASM_IC[id]) || (k === 'hon' && DZ_ASM_SIC['type:' + id])) => `<div class="dz-seg dz-segic">${opts.map(([id, l, t]) => { const i = ic(id);
    return `<button type="button" class="dz-tb ${String(v) === String(id) ? 'on' : ''}" data-as="${k}" data-v="${id}" data-tip="${esc(l + ': ' + t)}" aria-label="${esc(l)}">${i ? `<svg viewBox="0 0 24 24">${i}</svg>` : esc(l)}</button>`; }).join('')}</div>`,
  hd: (t, tip) => `<div class="dz-shg dz-aphd">${t}${tip ? `<span class="dz-apinfo" data-tip="${esc(tip)}">${dzAsmI('info')}</span>` : ''}</div>`,
  /* a folding card in the side panel; which are open is remembered */
  card: (k, t, tip, body) => { let o = {}; try { o = JSON.parse(localStorage.getItem('scs_asm_secs') || '{}'); } catch {}
    return `<details class="dz-apcard" data-apsec="${k}" ${o[k] === false ? '' : 'open'}><summary><span>${t}</span>${tip ? `<span class="dz-apinfo" data-tip="${esc(tip)}">${dzAsmI('info')}</span>` : ''}</summary><div class="dz-apcb">${body}</div></details>`; },
  btn: (as, v, ic, tip, cls = '') => `<button type="button" class="dz-ib ${cls}" data-as="${as}" data-v="${v}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${dzAsmI(ic)}</button>`,
  /* one value: its name, arrows either side of the box, and back to its default */
  stp: (k, l, v, tip, min, max, st, def, u = 'mm') => `<div class="dz-apstp" data-tip="${esc(tip + '. The arrows step ' + st + (u === '°' ? '°' : ' ' + u) + ', with Shift ten times that')}"><span>${l}</span>`
    + `<button type="button" class="dz-ib" data-asmv="${k}" data-d="${-st}" data-min="${min}" data-max="${max}" aria-label="Less">${dzAsmI('al')}</button><span class="dz-apv"><input class="in" inputmode="decimal" data-asn="${k}" value="${v ?? def}" aria-label="${esc(l)}"><em>${u}</em></span>`
    + `<button type="button" class="dz-ib" data-asmv="${k}" data-d="${st}" data-min="${min}" data-max="${max}" aria-label="More">${dzAsmI('ar')}</button>`
    + `<button type="button" class="dz-ib dz-apdef ${+v === +def ? 'off' : ''}" data-asmr="${k}" data-v="${def}" data-tip="Back to ${def}${u === '°' ? '°' : ' ' + u}" aria-label="Default">${dzAsmI('reset')}</button></div>`,
  /* a move: arrow pad (left/right for kx, up/down for ky, the side pair for kz), the values, and the middle puts all back to 0 */
  /* a move: a cross of arrows (left/right for X, up/down for Y) round a reset; beside it each value, and Z (in/out) as its own
     pair of buttons on its row. Y[5] flips up and down, for values that count downwards */
  pad: (tip, X, Y, Z) => { const ar = (k, d, ic, t) => `<button type="button" class="dz-ib" data-asmv="${k[0]}" data-d="${d}" data-min="${k[3]}" data-max="${k[4]}" data-tip="${esc(t)}" aria-label="${esc(t)}">${dzAsmI(ic)}</button>`, all = [X, Y, Z].filter(Boolean), up = Y && (Y[5] ? -1 : 1);
    const val = (k) => `<input class="in" inputmode="decimal" data-asn="${k[0]}" value="${k[2]}" aria-label="${esc(k[1])}">`;
    return `<div class="dz-appad" data-tip="${esc(tip + '. Each arrow moves 1 mm, with Shift 10 mm. The middle puts it back')}"><div class="dz-appadg">`
      + `<i></i>${Y ? ar(Y, up, 'au', Y[1] + ': up') : '<i></i>'}<i></i>`
      + `${X ? ar(X, -1, 'al', X[1] + ': left') : '<i></i>'}<button type="button" class="dz-ib dz-apdef" data-asmr="${all.map(k => k[0]).join(',')}" data-v="0" data-tip="Back to the middle" aria-label="Reset">${dzAsmI('reset')}</button>${X ? ar(X, 1, 'ar', X[1] + ': right') : '<i></i>'}`
      + `<i></i>${Y ? ar(Y, -up, 'ad', Y[1] + ': down') : '<i></i>'}<i></i></div>`
      + `<div class="dz-appadv">${[X, Y].filter(Boolean).map(k => `<label><span>${k[1]}</span>${val(k)}</label>`).join('')}`
      + (Z ? `<label class="dz-appadz"><span>${Z[1]}</span>${ar(Z, -1, 'minus', Z[1] + ': out')}${val(Z)}${ar(Z, 1, 'plus', Z[1] + ': in')}</label>` : '') + `</div></div>`; } };
/* The tool strip on the map: always the map tools, then the tools for what is picked. */
function dzAsmStrip(S) { const ov = S._asmEl, el = ov && $('#dz-asmstrip', ov); if (!el) return; const A = dzAsmDoc(S), sel = S.asmUI.sel || {}, b = dzAp.btn;
  /* the map's own tools (sort, zoom, fit, inside belts) sit in the strip along the map's bottom, after Box and Lasso */
  const mb = $('#dz-asmmapb', ov); if (mb) mb.innerHTML = '<span class="dz-asmseld"></span>' + `<button type="button" class="dz-ib" data-a="asm-sort" data-tip="Sort: lay the map out like an unfolded box, each part turned to face the part it joins" aria-label="Sort the map">${dzAsmI('sort')}</button>`
    + `<button type="button" class="dz-ib" data-asz="0.8" data-tip="Zoom in" aria-label="Zoom in">${dzAsmI('plus')}</button><button type="button" class="dz-ib" data-asz="1.25" data-tip="Zoom out" aria-label="Zoom out">${dzAsmI('minus')}</button><button type="button" class="dz-ib" data-asz="0" data-tip="Fit every card" aria-label="Fit">${dzAsmI('fit')}</button>`
    + `<button type="button" class="dz-ib ${ov.dataset.mounts !== '0' ? 'on' : ''}" data-a="asm-mounts" data-tip="Show or hide the purple belts of inside parts: shelves, dividers and partitions, each stood on a slot line drawn on the face it rests on" aria-label="Inside belts">${dzAsmI('mounts')}</button>`;
  let h = `<button type="button" class="dz-ib" data-a="asm-insp" data-tip="Show or hide the settings panel" aria-label="Settings panel">${dzAsmI('panel')}</button>`
    + `<button type="button" class="dz-ib ${ov.dataset.iso !== '0' ? 'on' : ''}" data-a="asm-iso" data-tip="Show or hide the mini map" aria-label="Mini map">${dzAsmI('minimap')}</button>`
    + (A.links?.length ? b('clearall', '1', 'wipe', 'Take every belt off every card, to start the build again. Undo brings them back') : '');
  const l = sel.link != null && A.links?.[sel.link], c = sel.card && A.cards?.[sel.card];
  if (l) h += `<span class="dz-asmstripd"></span>` + b('unlink', '1', 'trash', 'Remove the link (Delete). Undo brings it back');
  else if (sel.card) h += `<span class="dz-asmstripd"></span>` + (c?.sit ? b('sit', '', 'unsit', 'Stop it sitting on the other part') : '')
    + b('msjoin', '1', 'fit', 'Pick this part and every part joined to it, to move or turn a whole section at once');
  el.innerHTML = h; }
/* THE LAYER LIST: the picked parts one row each, under the stack's name when they make one. A row picks its card;
   double-click picks that card alone. Each row has the part's hide and take-the-belts-off buttons, and in a group a
   button to take it out of the pick. */
function dzAsmLayers(S, ids, multi) { const A = dzAsmDoc(S), P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), cur = S.asmUI.sel?.card, b = dzAp.btn, key = [...ids].sort().join();
  const st = (A.stacks || []).find(t => multi ? [...t.ids].sort().join() === key : t.ids.includes(ids[0]));
  const rows = ids.map(id => { const p = by.get(id); if (!p) return ''; const c = A.cards?.[id], belts = (A.links || []).some(l => l.a[0] === id || l.b[0] === id);
    const ren = S.asmUI.ren === id, sz = `${r2(p.g.w)} × ${r2(p.g.h)} mm`;
    return `<div class="dz-aplr ${id === cur ? 'on' : ''}" data-asrow="${id}" data-tip="${esc(sz)}${multi ? '. Click to pick this card, again to edit it' : ''}">${ren ? `<input class="in dz-aplrin" data-asren="${id}" value="${esc(p.o.name || '')}" placeholder="${esc(dzAsmName(S, p.o, p.i))}" maxlength="40" aria-label="Name">` : `<span>${esc(dzAsmName(S, p.o, p.i))}</span>`}`
      + `<button type="button" class="dz-ib ${ren ? 'on' : ''}" data-as="rren" data-v="${id}" data-tip="Rename this part" aria-label="Rename"><svg viewBox="0 0 24 24">${DZ_ASM_SIC.rename}</svg></button>`
      + b('rhide', id, c?.hide ? 'eyeoff' : 'eye', c?.hide ? 'Hidden in 3D: show this part again' : 'Hide this part in 3D, to see what is behind it. It stays joined', c?.hide ? 'on' : '')
      + (belts ? b('rdetach', id, 'detach', 'Take every belt off this card. It leaves the 3D view, and its stack, until a belt joins it again') : '<i class="dz-aplrx"></i>')
      + (multi ? b('msdrop', id, 'minus', 'Take it out of the pick') : '') + `</div>` + (id === cur ? dzAsmAttached(S, A, p, by) : ''); }).join('');
  return { title: st ? st.name : multi ? `${ids.length} parts picked` : 'Layer', rows: `<div class="dz-aplrs">${rows}</div>` }; }
/* Under the picked part's row: each of its edges and slots that has a belt, in its plug colour, with the part at
   the other end. A click picks that part. Edges with nothing on them are left out. */
function dzAsmAttached(S, A, p, by) { const pl = dzAsmPlugs(A, p), out = [];
  (A.links || []).forEach((l) => { const [me, ot] = l.a[0] === p.id ? [l.a, l.b] : l.b[0] === p.id ? [l.b, l.a] : []; if (!me) return; const q = by.get(ot[0]), g = pl[me[1]]; if (!q || !g) return;
    out.push({ e: me[1], col: g.col, lab: g.lab, slot: !!g.slot, to: q.id, nm: dzAsmName(S, q.o, q.i), oe: dzAsmPlugs(A, q)[ot[1]]?.lab || '' }); });
  if (!out.length) return ''; out.sort((a, b) => a.e - b.e);
  return `<div class="dz-aplat">${out.map(x => `<button type="button" class="dz-aplati" data-asgo="${x.to}" data-tip="${esc((x.slot ? 'Slot ' : 'Edge ') + x.lab + ' is belted to ' + x.nm + (x.oe ? ' ' + x.oe : '') + '. Click to pick it')}"><i style="background:${esc(x.col)}">${esc(x.lab)}</i><span>${esc(x.nm)}${x.oe ? ` <small>${esc(x.oe)}</small>` : ''}</span></button>`).join('')}</div>`; }
/* take a card out of every stack it is in: out of the pile too, set beside everything else */
function dzAsmUnstack(S, A, id) { const P = dzAsmParts(S); let was = false;
  for (const t of A.stacks || []) if (t.ids.includes(id)) { was ||= !!t.piled; t.ids = t.ids.filter(x => x !== id); if (t.was) delete t.was[id]; }
  A.stacks = (A.stacks || []).filter(t => t.ids.length > 1);
  if (was) { const xs = P.filter(p => p.id !== id).map(p => dzAsmCard(A, p).x); const c = A.cards[id] ||= {}; c.x = Math.max(10, ...xs) + DZ_ASM_CW + 60; c.y = 10; } }
function dzAsmProps0(S) { const ov = S._asmEl, A = dzAsmDoc(S), P = dzAsmParts(S), by = new Map(P.map(p => [p.id, p])), sel = S.asmUI.sel || {}, box = $('#dz-asmprops', ov), { seg, hd, stp, pad, card } = dzAp;
  { const ms = dzAsmMulti(S); if (ms.length > 1 && box) { const tb = (k, ic, tip) => dzAp.btn(k, '1', ic, tip);
    const LY = dzAsmLayers(S, ms, true);
    box.innerHTML = card('msel', LY.title, 'Shift-click or hold a card or a part to add it or take it out. Drag a picked card to move them all on the map; in 3D the gimbal moves or turns them all together. Esc clears', LY.rows
      + `<div class="dz-apmsb">${tb('msstack', 'stack', 'Make stack: save these cards as a named stack, left where they are. A tag on the left of the map picks them all again with one click')}${dzAp.btn('msstack', 'pile', 'pile', 'Make stack and pile: save them as a named stack and pile the cards on top of each other. The tag spreads them out again')}${tb('msjoin', 'joined', 'Add joined: every part belted to these, however far along: a whole section of the build')}${tb('msall', 'selall', 'Select all (Ctrl+A)')}${tb('msclear', 'selnone', 'Clear the pick (Esc, or click empty map)')}</div>`); return; } }
  dzAsmStrip(S);
  const T = stp('T', 'Thick', +A.T || 3, 'The sheet thickness every part is made from', 1, 12, 0.5, 3);
  if (sel.link != null && A.links?.[sel.link]) { const l = A.links[sel.link], pa = by.get(l.a[0]), pb = by.get(l.b[0]);
    const nm = (p, e) => p ? `${esc(dzAsmName(S, p.o, p.i))} ${esc(dzAsmPlugs(A, p)[e]?.lab || 'edge ' + (e + 1))}` : '?';
    box.innerHTML = `<div class="dz-asmhd"><b>Link</b><span class="muted tiny" data-tip="From this part and edge to that one">${nm(pa, l.a[1])} → ${nm(pb, l.b[1])}</span></div>`
      + card('lfold', 'Fold', 'How far the second part folds up off the first: 90 stands it square, 0 lays it flat beside it. Everything joined on past it folds with it', stp('ang', 'Angle', l.ang ?? 90, 'The fold angle', 0, 180, 15, 90, '°')
        + hd('Line up', 'Where along the first edge the second edge sits, when they are not the same length') + seg('lal', l.al || '', [['', 'Middles', 'The middles of the two edges together'], ['a', 'Start', 'Flush at the start of the first edge'], ['b', 'End', 'Flush at the end of the first edge']])
        + pad('Nudge it', ['ox', 'Along', +l.ox || 0, -200, 200], ['oy', 'Out', +l.oy || 0, -200, 200]).replace('data-asmr="ox,oy"', 'data-asmr="ox,oy,oz"')
        + `<div class="dz-apstp dz-apz" data-tip="Move it through the first part (+) or back (-). Shift moves 10 mm"><span>In</span>${dzAp.btn('ozstep', '-1', 'fwd', 'Back')}<span class="dz-apv"><input class="in" inputmode="decimal" data-asn="oz" value="${+l.oz || 0}" aria-label="In"></span>${dzAp.btn('ozstep', '1', 'bwd', 'In')}<i></i></div>`)
      + `<p class="muted tiny dz-aphint">To move or turn over one part on its own, pick its card.</p>`; return; }
  const p = by.get(sel.card);
  if (p) { const c = dzAsmCard(A, p);
    /* the name is set from the layer row's rename button; its size is in the row's tooltip */
    let h = '';
; const ty = seg('type', c.type, DZ_ASM_TYPES);
    let L = '', R = '', Z = '', E = '', et = 'Edge joints', etip = 'Click an edge on the card to set its joint. Drag from it to another part\'s edge to join them';
    if (c.type === 'lid') { const lc = A.cards[p.id] || {}, sp = Math.max(p.g.w, p.g.h);
      L += hd('Opens') + seg('opens', c.opens, DZ_ASM_OPENS);
      if (c.opens === 'hinged') L += stp('lswing', 'Swing', +lc.lswing || 105, 'How far it swings open, in degrees: 90 stands it straight up, 180 lays it flat back', 0, 180, 5, 105, '°')
        + seg('lsdir', lc.lsdir === -1 ? '-1' : '1', [['1', 'Up and over', 'It swings up, away from the box'], ['-1', 'Other way', 'It swings the other way, down into the box']], (id) => DZ_ASM_SIC[id === '1' ? 'turnr' : 'turnl']);
      else if (c.opens === 'lift') L += stp('lup', 'Lift', +lc.lup > 0 ? +lc.lup : r2(Math.max(40, sp * 0.5)), 'How high it lifts off, in mm', 1, 1000, 5, r2(Math.max(40, sp * 0.5)))
        + stp('ltilt', 'Tilt', +lc.ltilt || 0, 'Tip it up about the edge it is belted to as it lifts, in degrees: 0 lifts it flat', -90, 90, 5, 0, '°');
      else L += stp('lslide', 'Slide', +lc.lslide > 0 ? +lc.lslide : r2(sp * 0.8), 'How far it slides out, in mm', 1, 2000, 5, r2(sp * 0.8))
        + seg('lsway', lc.lsway || 'out', [['out', 'Out', 'Away from the edge it is belted to'], ['in', 'In', 'Toward the edge it is belted to'], ['left', 'Left', 'Along that edge one way'], ['right', 'Right', 'Along that edge the other way']]);
      if (c.opens === 'hinged' || (c.opens === 'lift' && +lc.ltilt)) L += hd('Hinge line', 'Where it turns: on the edge it is belted to, or set back behind it and up, like a hinge mounted on the back') + stp('lhb', 'Back', +lc.lhb || 0, 'Move the hinge line back behind the edge (+) or in over the lid (-), in mm', -200, 200, 1, 0) + stp('lhu', 'Up', +lc.lhu || 0, 'Move the hinge line up (+) or down (-), in mm', -200, 200, 1, 0);
      L += stp('lspeed', 'Speed', +lc.lspeed || 1, 'How quickly it opens in the 3D view: 1 is normal, 0.25 slow, 3 quick', 0.1, 5, 0.25, 1, '×');
      L += `<p class="muted tiny dz-aphint">Open in the 3D view shows it.</p>`; }
    /* the bends tooltip: what is set, and the flex cuts on the shape */
    let BT; { const n = dzAsmFlexCuts(S, p.o), bz = A.cards[p.id]?.bends || [], nh = bz.filter(z => z.kind === 'hinge').length;
      BT = 'Set bends: where it bends, which way and how far. ' + (bz.length ? `${bz.length} bend${bz.length === 1 ? '' : 's'} set: ${nh} hinge, ${bz.length - nh} corner.${nh ? ' Open in the 3D view opens and closes the hinges.' : ''}` : 'No bends set yet, so it shows flat.')
        + ' ' + (n ? `There ${n === 1 ? 'is 1 bend cut' : 'are ' + n + ' bend cuts'} on this shape.` : 'No bend cut on this shape yet: draw a rectangle where it bends, select it and use Flex cut.'); }
    const pick = (k, list, cur, tip) => `<select class="in dz-segsel dz-asmlidto" data-segattr="as" data-segk="${k}" data-tip="${esc(tip)}">${list}</select>`;
    if (c.type === 'lidpart') { const lids = P.filter(x => dzAsmCard(A, x).type === 'lid'), to = lids.some(x => x.id === c.to) ? c.to : lids[0]?.id;
      L += hd('Moves with', lids.length ? '' : 'There is no Lid yet: make a part a Lid and this one moves with it') + (lids.length ? pick('lidto', lids.map(x => `<option value="${x.id}" ${x.id === to ? 'selected' : ''}>${esc(dzAsmName(S, x.o, x.i))}</option>`).join(''), to, 'The lid this part rides on: it lifts, slides or swings with it') : `<p class="muted tiny">No lid yet</p>`); }
    if (c.type === 'handle') { const on = c.on || 'lid', hs = P.filter(x => x.id !== p.id && dzAsmCard(A, x).type === on), to = dzAsmHost(A, P, c), nm = DZ_ASM_HON.find(x => x[0] === on)[1];
      L += hd('Goes on') + seg('hon', on, DZ_ASM_HON)
        + (hs.length ? pick('hto', hs.map(x => `<option value="${x.id}" ${x.id === to ? 'selected' : ''}>${esc(dzAsmName(S, x.o, x.i))}</option>`).join(''), to, 'Which ' + nm.toLowerCase() + ' the handle is on') : `<p class="muted tiny" data-tip="Make a part a ${nm} and the handle goes on it">No ${nm.toLowerCase()} yet</p>`)
        + (on === 'lid' || on === 'door' ? seg('hride', c.ride === false ? '0' : '1', [['1', 'Moves with it', 'It opens with the ' + nm.toLowerCase()], ['0', 'Stays put', 'It stays put when the ' + nm.toLowerCase() + ' opens']]) : ''); }
    { const others = P.filter(x => x.id !== p.id);
      Z += pick('sit', `<option value="">Nothing: joined by its edges</option>${others.map(x => `<option value="${x.id}" ${x.id === c.sit ? 'selected' : ''}>${esc(dzAsmName(S, x.o, x.i))}</option>`).join('')}`, c.sit, 'The part it sits on');
      if (c.sit) Z += seg('sitauto', c.sitAuto ? '1' : '0', [['1', 'On the walls', 'Rests on the top of everything joined to that part, so it follows the wall height'], ['0', 'On the part', 'Rests right on that part']])
        + (c.type === 'flex' && A.cards[p.id]?.bends?.length ? hd('Lies on it by', 'Which flat stretch, between the bends, lies face to face on that part. Numbered left to right, then top to bottom') + seg('sitseg', Math.min(+A.cards[p.id]?.sitSeg || 0, dzAsmStretches(p.g, p.bends).length - 1), dzAsmStretches(p.g, p.bends).map((q, i) => [i, 'Stretch ' + (i + 1), r2(q.w) + ' × ' + r2(q.h) + ' mm of flat'])) : '')
        + pad('Slide it from the middle', ['sx', 'Across', c.sx, -200, 200], ['sz', 'Back', c.sz, -200, 200]).replace('data-asmr="sx,sz"', 'data-asmr="sx,sz,sy"')
        + `<div class="dz-apstp dz-apz" data-tip="Raise it above the part it sits on (+), or sink it (-), with everything joined to it. Shift moves 10 mm"><span>Up</span>${dzAp.btn('systep', '-1', 'fwd', 'Down')}<span class="dz-apv"><input class="in" inputmode="decimal" data-asn="sy" value="${+A.cards[p.id]?.sy || 0}" aria-label="Up"></span>${dzAp.btn('systep', '1', 'bwd', 'Up')}<i></i></div>`; }
    let ST; { const sl = A.cards[p.id]?.slots || [], nn = sl.filter(z => z.kind === 'notch').length;
      ST = 'Set slots: find its notches and slots or set them by hand. ' + (sl.length ? `${nn} notch${nn === 1 ? '' : 'es'} and ${sl.length - nn} slot${sl.length - nn === 1 ? '' : 's'} set. Drag from one on the card to the edge or notch of the part that goes in it.` : c.type === 'divider' ? 'No notches or slots set yet: use Find the slots.' : 'No slots cut in this part.'); }
    if (sel.edge != null && p.g.edges[sel.edge]?.slot != null) { et = `Slot ${p.g.edges[sel.edge].slot + 1}`; etip = 'Drag from it to the edge of the part that goes in it'; }
    else if (sel.edge != null && p.g.edges[sel.edge]) { et = `Edge ${sel.edge + 1} · ${r2(p.g.edges[sel.edge].L)} mm`; etip = 'How this edge is cut where it joins'; E = seg('joint', c.j[sel.edge] || 'fingers', DZ_ASM_JOINTS); }
    /* the three shape windows: icon buttons at the top of the Type section, their notes in the tooltips */
    const tool = (k, ic, tip, n) => `<button type="button" class="dz-tb dz-aptool ${n ? 'on' : ''}" data-as="${k}" data-v="1" data-tip="${esc(tip)}" aria-label="${esc(tip.split(':')[0])}"><svg viewBox="0 0 24 24">${DZ_ASM_SIC[ic]}</svg><span>${tip.split(':')[0].replace('Set ', '')}</span></button>`;
    const TOOLS = `<div class="dz-aptools">${tool('slotwin', 'tslots', ST, (A.cards[p.id]?.slots || []).length)}${tool('edgewin', 'tedges', 'Set edges: which part of each edge is used, where it splits, its joint and fingers, and how the parts belted to it fold. Click an edge on the card to set its joint here', 0)}${tool('bendwin', 'tbends', BT, (A.cards[p.id]?.bends || []).length)}</div>`;
    { const lost = A.cards[p.id]?.lost || []; if (lost.length) E += `<div class="dz-aplost" data-tip="What was joined to these edges was deleted, so they are free again"><span>Left loose: ${lost.map(e => 'edge ' + (e + 1)).join(', ')}</span>${dzAp.btn('lostclear', '1', 'eraser', 'Clear the marks')}</div>`; }
    const pos = pad('Move this part on its own', ['nx', 'Across', c.nx, -500, 500], ['lift', 'Up', c.lift, -500, 500]).replace('data-asmr="nx,lift"', 'data-asmr="nx,lift,nz"') + `<div class="dz-apstp dz-apz" data-tip="Move it back (+) or forward (-) on its own. Shift moves 10 mm"><span>Back</span>${dzAp.btn('nzstep', '-1', 'fwd', 'Forward')}<span class="dz-apv"><input class="in" inputmode="decimal" data-asn="nz" value="${c.nz}" aria-label="Back"></span>${dzAp.btn('nzstep', '1', 'bwd', 'Back')}<i></i></div>`
      + seg('over', c.over ? '1' : '0', [['0', 'As placed', 'The part faces the way its joins put it'], ['1', 'Turned over', 'Turned over end for end about its own middle, on its own']])
      /* turned about its own middle, on the view's own axes: the same values the 3D gimbal's rings set */
      + hd('Turn', 'Turn this part about its own middle, on its own. The rings of the gimbal in the 3D view set these too')
      + stp('tnx', 'Tip', +(A.cards[p.id]?.tnx) || 0, 'Tip it forward or back, in degrees (the red ring)', -180, 180, 5, 0, '°')
      + stp('tny', 'Spin', +(A.cards[p.id]?.tny) || 0, 'Spin it round upright, in degrees (the green ring)', -180, 180, 5, 0, '°')
      + stp('tnz', 'Roll', +(A.cards[p.id]?.tnz) || 0, 'Roll it to the side, in degrees (the blue ring)', -180, 180, 5, 0, '°');
    const swap = `<select class="in dz-segsel dz-asmlidto" data-segattr="as" data-segk="swap" data-tip="Put another shape in this part's place: the two swap cards and joins, each join on the most alike edge"><option value="">Swap with another shape…</option>${P.filter(x => x.id !== p.id).map(x => `<option value="${x.id}">${esc(dzAsmName(S, x.o, x.i))}</option>`).join('')}</select>`;
    /* an inside part: the slot line it stands in, on the face of the part it rests on */
    let MT = ''; for (const l of A.links) { const [me, ot] = l.a[0] === p.id ? [l.a, l.b] : l.b[0] === p.id ? [l.b, l.a] : []; const hp = ot && by.get(ot[0]), E = hp?.g.edges[ot[1]]; if (!E || E.slot == null) continue;
      MT += `<div class="dz-apmount"><span>${esc(dzAsmName(S, hp.o, hp.i))}, slot ${E.slot + 1}</span>${dzAp.btn('gomount', hp.id + ':' + E.slot, 'next', 'Open that slot, to move this part along the face or turn it')}</div>`; }
    /* a door: how far and which way it swings, and where it sits on its hinge belt */
    let DR = ''; if (c.type === 'door') { const hl = dzAsmHingeLink(S, A, p.id), cc = A.cards[p.id] || {};
      const op = c.opens || 'hinged', sp = Math.max(p.g.w, p.g.h);
      DR = hd('Opens') + seg('opens', op, DZ_ASM_OPENS.map(([k, l, t]) => [k, l, k === 'hinged' ? 'Swings open on the edge it is belted to' : k === 'lift' ? 'Lifts up off its hinges' : 'Slides along, like a sliding door']));
      if (op === 'hinged') DR += stp('swing', 'Swing', +cc.swing || 100, 'How far it opens, in degrees', 0, 180, 5, 100, '°')
        + seg('sdir', cc.sdir === -1 ? '-1' : '1', [['1', 'This way', 'It swings open this way'], ['-1', 'Other way', 'It swings open the other way, if it opens into the cabinet']], (id) => DZ_ASM_SIC[id === '1' ? 'turnr' : 'turnl']);
      else if (op === 'lift') DR += stp('lup', 'Lift', +cc.lup > 0 ? +cc.lup : r2(Math.max(40, sp * 0.5)), 'How high it lifts, in mm', 1, 1000, 5, r2(Math.max(40, sp * 0.5)))
        + stp('ltilt', 'Tilt', +cc.ltilt || 0, 'Tip it about its hinge edge as it lifts, in degrees: 0 lifts it straight', -90, 90, 5, 0, '°');
      else DR += stp('lslide', 'Slide', +cc.lslide > 0 ? +cc.lslide : r2(sp * 0.8), 'How far it slides, in mm', 1, 2000, 5, r2(sp * 0.8))
        + seg('lsway', cc.lsway || 'out', [['out', 'Across', 'Across the opening, away from the edge it is belted to, like a sliding door'], ['in', 'Back', 'Across, toward and past the edge it is belted to'], ['left', 'Along', 'Along the edge it is belted to, one way (up or down on an upright edge)'], ['right', 'Along back', 'Along that edge the other way']]);
      if (op === 'hinged' || (op === 'lift' && +cc.ltilt)) DR += hd('Hinge line', 'Where it turns: half a sheet in from its hinge edge, or moved back behind it and out') + stp('lhb', 'Back', +cc.lhb || 0, 'Move the hinge line back behind the edge (+) or in over the door (-), in mm', -200, 200, 1, 0) + stp('lhu', 'Out', +cc.lhu || 0, 'Move the hinge line out from the face (+) or in (-), in mm', -200, 200, 1, 0);
      DR += stp('lspeed', 'Speed', +cc.lspeed || 1, 'How quickly it opens in the 3D view: 1 is normal, 0.25 slow, 3 quick', 0.1, 5, 0.25, 1, '×');
      if (hl) { const sgn = hl.a[0] === p.id ? -1 : 1; DR += pad('Where it hangs on its hinge belt: Up slides it along the hinge, Out moves it from the hinge across the front', ['hy', 'Out', +hl.oy || 0, -200, 200], ['hx', 'Up', +hl.ox || 0, -200, 200]).replace('data-asmr="hy,hx"', 'data-asmr="hy,hx,hz"')
        + stp('hz', 'In', +hl.oz || 0, 'Sets it in (+) or out (-) from the front, for an inset or an overlay door', -100, 100, 1, 0); }
      else DR += `<p class="muted tiny">Drag a belt from its hinge edge to the edge of the side it hangs on</p>`; }
    const tyn = DZ_ASM_TYPES.find(x => x[0] === c.type);
    box.innerHTML = h + card('type', 'Type' + (tyn ? ` · <span class="dz-aptyn">${esc(tyn[1])}</span>` : ''), 'What the part is: it sets how it stands when joined. The buttons above it open its slots, edges and bends. Swap puts another shape in its place', TOOLS + ty + L + swap + hd('Sits on', 'Lay this part over another, centred on it and turned the same way, like a lid on the Bottom. Y, beside the little box, lifts it from there') + Z)
      + (DR ? card('door', 'Door', 'How the door swings, and where it hangs on its hinge belt', DR) : '')
      + (MT ? card('mount', 'Stands on', 'This part stands in a slot line drawn on the face of another part. Move or turn that slot to move this part along the face', MT) : '')
      + card('npos', 'Position', 'Nudge this part from the spot its joins and Sits on give it, or turn it over. Only this part moves: what is joined to it stays put. The arrows move 1 mm, Shift 10 mm, and the middle puts it back', pos)
      + (sel.edge != null && E ? card('edge', et, etip, E) : ''); return; }
  const help = A.kind === 'cube' || A.kind === 'poly' ? 'Click a part, then click where it goes on the little box: it joins up by itself. A wall stands on whichever of its edges is lowest on its card, so turn the card if it stands the wrong way' : 'Click a part to set what it is: start with the Floor. Then drag from one of its edges to an edge of another part, and watch it fold up in 3D';
  box.innerHTML = `<div class="dz-asmhd"><b>${P.length} part${P.length === 1 ? '' : 's'}</b><span class="muted tiny">${(A.links || []).length} link${(A.links || []).length === 1 ? '' : 's'}</span></div>`
    + card('proj', 'Project', help, seg('akind', A.kind || 'custom', DZ_ASM_KINDS)) + card('sheet', 'Sheet', 'The stock every part is cut from', T + (A.kind === 'poly' ? stp('sides', 'Walls', +A.sides || 6, 'How many walls round the bottom', 3, 12, 1, 6, '') : '')); }

/* Changes: one undo step each, saved with the design. */
function dzAsmMut(S, f, only) { dzPush(S); const A = S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); A.cards ||= {}; A.links ||= [];
  const ends = () => new Set(A.links.flatMap(l => [l.a[0], l.b[0]])), was = ends(); f(A); const now = ends();
  /* a part whose last belt comes off leaves the 3D view until a belt joins it again */
  for (const id of was) if (!now.has(id)) dzAsmCardSet(S, A, id, 'off', 1);
  for (const id of now) if (A.cards[id]?.off) delete A.cards[id].off;
  dzSave(S); if (only !== 'none') dzAsmDraw(S, only); }
function dzAsmCardSet(S, A, id, k, v) { const P = dzAsmParts(S), p = P.find(x => x.id === id); if (!p) return; const c = A.cards[id] ||= {}; if (c.x == null) { const d = dzAsmCard(A, p); c.x = d.x; c.y = d.y; } c[k] = v;
  if (k === 'type' && v === 'lidpart' && !P.some(x => x.id === c.to && dzAsmCard(A, x).type === 'lid')) { const l = P.find(x => dzAsmCard(A, x).type === 'lid'); if (l) c.to = l.id; }
  if (k === 'type' && v === 'handle' && !c.on) { const rest = P.filter(x => x.id !== id); c.on = ['lid', 'door', 'wall', 'floor'].find(t => rest.some(x => dzAsmCard(A, x).type === t)) || 'lid'; c.to = dzAsmHost(A, rest, c); } }
function dzAsmWire(S, ov) { const svg = $('#dz-asmsvg', ov), U = () => S.asmUI;
  const L = svg._lv ||= {}, real = () => { dzLiveEnd(svg, L); const v = U().view; Object.assign(L, { vx: v.x, vy: v.y, vw: v.w, vh: v.h }); svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); };
  { const v = U().view; if (v) Object.assign(L, { vx: v.x, vy: v.y, vw: v.w, vh: v.h }); }
  const vbSet = () => dzLive(svg, L, U().view, real);
  const pt = (e) => { if (L.vc) return dzLivePt(L, U().view, e); const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  const zoom = (k, cx, cy) => { const v = U().view; if (!k) { dzAsmFitView(S); return; } cx ??= v.x + v.w / 2; cy ??= v.y + v.h / 2; v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.w *= k; v.h *= k; vbSet(); };
  ov.addEventListener('click', (e) => { const kp = e.target.closest('[data-askid]'); if (kp) { S.asmUI.sel = { card: kp.dataset.askid }; dzAsmDraw(S, 'map'); dzAsmProps(S); return dz3dHi(ov._3d, kp.dataset.askid); }
    const fp = e.target.closest('[data-aspos]'); if (fp && U().sel?.card) return dzAsmMut(S, (A) => dzAsmPlace(S, A, U().sel.card, fp.dataset.aspos));
    const sv = e.target.closest('[data-asmv],[data-asmr]');
    if (sv) { const ks = (sv.dataset.asmv || sv.dataset.asmr).split(','), vs = String(sv.dataset.v).split(',');
      ks.forEach((k, i) => { const inp = $(`input.in[data-asn="${k}"]`, ov); if (!inp) return; let v;
        if (sv.dataset.asmv) { const d = +sv.dataset.d * (e.shiftKey ? 10 : 1); v = Math.max(+sv.dataset.min, Math.min(+sv.dataset.max, r2((matNum(inp.value) || 0) + d))); } else v = +(vs[i] ?? vs[0]);
        inp.value = v; $$(`input[data-asn="${k}"]`, ov).forEach(x => { x.value = v; }); inp.dispatchEvent(new Event('input', { bubbles: true })); });
      sv.closest('.dz-apstp')?.querySelector('.dz-apdef')?.classList.toggle('off', String(sv.closest('.dz-apstp').querySelector('input').value) === String(sv.closest('.dz-apstp').querySelector('.dz-apdef').dataset.v)); return; }
    const b = e.target.closest('[data-a],[data-asv],[data-asz],[data-as]'); if (!b) return;
    if (b.dataset.asz != null) return zoom(+b.dataset.asz);
    if (b.dataset.asv) { U().full = ov.dataset.full = b.dataset.asv; localStorage.setItem('scs_asm_full', b.dataset.asv); dzAsmDraw(S); requestAnimationFrame(() => ov._3d?.draw?.()); return; }
    const a = b.dataset.a;
    if (a === 'asm-close') return dzAsmClose(S);
    if (a === 'asm-mounts') { ov.dataset.mounts = ov.dataset.mounts === '0' ? '1' : '0'; localStorage.setItem('scs_asm_mounts', ov.dataset.mounts); return dzAsmStrip(S); }
    if (a === 'asm-iso') { ov.dataset.iso = ov.dataset.iso === '0' ? '1' : '0'; localStorage.setItem('scs_asm_iso', ov.dataset.iso); return dzAsmStrip(S); }
    if (a === 'asm-insp') { ov.dataset.insp = ov.dataset.insp === '0' ? '1' : '0'; localStorage.setItem('scs_asm_insp', ov.dataset.insp); return dzAsmStrip(S); }
    /* piled stacks stay piled: sorted with the rest, then piled again where their top card landed, the sorted spots
       kept as where they spread back to */
    if (a === 'asm-sort') { dzAsmMut(S, (A) => { dzAsmSort(S, A); for (const t of A.stacks || []) if (t.piled) dzAsmPile(S, A, t, true, true); }); return dzAsmFitView(S); }
    if (a === 'asm-undo' || a === 'asm-redo') { const from = a === 'asm-undo' ? S.undo : S.redo, to = a === 'asm-undo' ? S.redo : S.undo; if (!from.length) return;
      to.push(JSON.stringify(S.doc)); S.doc = JSON.parse(from.pop()); S.sel = S.sel.filter(id => S.doc.objs.some(x => x.id === id)); S._asmTmp = null; dzChanged(S); return dzAsmDraw(S); }
    if (b.dataset.as) { const k = b.dataset.as, v = b.dataset.v, sel = U().sel || {};
      if (k === 'msall') return dzAsmMultiSet(S, dzAsmParts(S).map(p => p.id));
      if (k === 'msstack') { const ids = dzAsmMulti(S); if (ids.length < 2) return; return (async () => { const n = await ask('Name this stack', 'Stack ' + ((dzAsmDoc(S).stacks || []).length + 1));
        if (n == null) return; dzAsmMut(S, (A) => { const t = { id: dzId(), name: String(n).trim().slice(0, 24) || 'Stack', ids }; (A.stacks ||= []).push(t); if (v === 'pile') dzAsmPile(S, A, t, true); }); dzAsmMultiSet(S, ids); })(); }
      if (k === 'msjoin') { const L = dzAsmMulti(S); return dzAsmMultiSet(S, dzAsmJoined(S, L.length ? L : sel.card ? [sel.card] : [])); }
      if (k === 'msclear') return dzAsmMultiSet(S, sel.card ? [] : []);
      if (k === 'msdrop') return dzAsmMultiSet(S, dzAsmMulti(S).filter(x => x !== v));
      if (k === 'rren') { S.asmUI.ren = S.asmUI.ren === v ? null : v; dzAsmProps(S); const i = S._asmEl && $(`[data-asren="${v}"]`, S._asmEl); if (i) { i.focus(); i.select(); } return; }
      if (k === 'rhide') return dzAsmMut(S, (A) => { if (A.cards[v]?.hide) delete A.cards[v].hide; else dzAsmCardSet(S, A, v, 'hide', 1); });
      if (k === 'rdetach') { const id = v, n = (dzAsmDoc(S).links || []).filter(l => l.a[0] === id || l.b[0] === id).length;
        return (async () => { if (!await ask(`${n === 1 ? 'Take the belt' : `Take all ${n} belts`} off this card? It leaves the 3D view and its stack until a belt joins it again. Undo brings them back.`)) return;
          dzAsmMut(S, (A) => { A.links = A.links.filter(l => l.a[0] !== id && l.b[0] !== id); dzAsmUnstack(S, A, id); }); if (dzAsmMulti(S).includes(id)) dzAsmMultiSet(S, dzAsmMulti(S).filter(x => x !== id)); })(); }
      if (k === 'unlink') { dzAsmMut(S, (A) => A.links.splice(sel.link, 1)); U().sel = null; return dzAsmDraw(S); }
      if (k === 'hide') return dzAsmMut(S, (A) => { if (v === '1') dzAsmCardSet(S, A, sel.card, 'hide', 1); else if (A.cards[sel.card]) delete A.cards[sel.card].hide; });
      if (k === 'cdetach') { const id = sel.card, n = (dzAsmDoc(S).links || []).filter(l => l.a[0] === id || l.b[0] === id).length;
        return (async () => { if (!await ask(`${n === 1 ? 'Take the belt' : `Take all ${n} belts`} off this card? It leaves the 3D view until a belt joins it again. Undo brings them back.`)) return;
          dzAsmMut(S, (A) => { A.links = A.links.filter(l => l.a[0] !== id && l.b[0] !== id); dzAsmUnstack(S, A, id); }); })(); }
      if (k === 'clearall') { const n = (dzAsmDoc(S).links || []).length;
        return (async () => { if (!await ask(`Take all ${n} belts off every card, to start the build again? Only the Floor stays in the 3D view. Undo brings them back.`)) return;
          /* every part comes off, belted or not, and nothing sits on anything: lid attachments and knobs go with their part */
          dzAsmMut(S, (A) => { A.links = []; const P = dzAsmParts(S), anc = P.slice().sort((a, b) => dzAsmRank(A, dzAsmCard(A, b), 0) - dzAsmRank(A, dzAsmCard(A, a), 0))[0]?.id;
            for (const p of P) { const c = A.cards[p.id]; if (c) { delete c.sit; delete c.sitAuto; } const t = dzAsmCard(A, p).type; if (p.id !== anc && t !== 'handle' && t !== 'lidpart') dzAsmCardSet(S, A, p.id, 'off', 1); }
            /* a fresh start: every stack goes and the cards are laid out in rows, nothing piled */
            delete A.stacks; dzAsmSort(S, A); }); S.asmUI.multi = []; U().sel = null; dzAsmDraw(S); dzAsmFitView(S); })(); }
      if (k === 'flip') return dzAsmMut(S, (A) => { A.links[sel.link].flip = v === '1'; });
      if (k === 'swap') { if (!v) return; return dzAsmMut(S, (A) => dzAsmSwap(S, A, sel.card, v)); }
      if (k === 'lostclear') return dzAsmMut(S, (A) => { delete A.cards[sel.card]?.lost; });
      if (k === 'lsdir') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, 'lsdir', v === '-1' ? -1 : 1); if (v !== '-1') delete A.cards[sel.card].lsdir; });
      if (k === 'lsway') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, 'lsway', v); if (v === 'out') delete A.cards[sel.card].lsway; });
      if (k === 'sdir') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, 'sdir', v === '-1' ? -1 : 1); if (v !== '-1') delete A.cards[sel.card].sdir; });
      if (k === 'over') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, 'over', v === '1'); if (v !== '1') delete A.cards[sel.card].over; });
      if (k === 'ozstep') { const i = $('input[data-asn="oz"]', ov); if (!i) return; i.value = r2((matNum(i.value) || 0) + +v * (e.shiftKey ? 10 : 1)); return i.dispatchEvent(new Event('input', { bubbles: true })); }
      if (k === 'systep') { const i = $('input[data-asn="sy"]', ov); if (!i) return; i.value = r2((matNum(i.value) || 0) + +v * (e.shiftKey ? 10 : 1)); return i.dispatchEvent(new Event('input', { bubbles: true })); }
      if (k === 'nzstep') { const i = $('input[data-asn="nz"]', ov); if (!i) return; i.value = r2((matNum(i.value) || 0) + +v * (e.shiftKey ? 10 : 1)); return i.dispatchEvent(new Event('input', { bubbles: true })); }
      if (k === 'crot') { const p = dzAsmParts(S).find(x => x.id === sel.card); if (!p) return; return dzAsmMut(S, (A) => dzAsmCardSet(S, A, sel.card, 'rot', (((dzAsmCard(A, p).rot || 0) + +v) % 360 + 360) % 360)); }
      if (k === 'lal') return dzAsmMut(S, (A) => { const l = A.links[sel.link]; if (!l) return; if (v) l.al = v; else delete l.al; });
      if (k === 'sitseg') return dzAsmMut(S, (A) => dzAsmCardSet(S, A, sel.card, 'sitSeg', +v));
      if (k === 'sit') return dzAsmMut(S, (A) => { if (v) dzAsmCardSet(S, A, sel.card, 'sit', v); else if (A.cards[sel.card]) delete A.cards[sel.card].sit; });
      if (k === 'sitauto') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, 'sitAuto', v === '1'); if (v === '1') delete A.cards[sel.card].sitAuto; });
      if (k === 'hasslots' || k === 'slotadd' || k === 'slotdel' || k === 'slside') { const p = dzAsmParts(S).find(x => x.id === sel.card); if (!p) return;
        return dzAsmMut(S, (A) => { const c = A.cards[sel.card] || (dzAsmCardSet(S, A, sel.card, 'x', dzAsmCard(A, p).x), A.cards[sel.card]), raw = S._asmGeo.get(p.o), n0 = raw.edges.length, sl = c.slots ||= [];
          /* links on a slot that goes: taken away; on a later slot: moved down one */
          const drop = (i) => { A.links = A.links.filter(l => !(l.a[0] === p.id && l.a[1] === n0 + i) && !(l.b[0] === p.id && l.b[1] === n0 + i));
            for (const l of A.links) for (const e of [l.a, l.b]) if (e[0] === p.id && e[1] > n0 + i) e[1]--; };
          if (k === 'hasslots') { if (v === '1') { if (!sl.length) sl.push(dzAsmNewSlot(raw)); S.asmUI.slot = 0; } else { for (let i = sl.length - 1; i >= 0; i--) drop(i); delete c.slots; } }
          else if (k === 'slotadd') { sl.push(dzAsmNewSlot(raw)); S.asmUI.slot = sl.length - 1; }
          else if (k === 'slotdel') { const i = +v; drop(i); sl.splice(i, 1); if (!sl.length) delete c.slots; S.asmUI.slot = Math.max(0, i - 1); }
          else sl[Math.min(S.asmUI.slot || 0, sl.length - 1)].side = v;
          if (U().sel?.edge >= n0) U().sel = { card: sel.card }; }); }
      if (k === 'gomount') { const [hid, si] = v.split(':'); S.asmUI.slot = +si; const hp = dzAsmParts(S).find(x => x.id === hid); if (!hp) return; U().sel = { card: hid, edge: S._asmGeo.get(hp.o).edges.length + +si }; return dzAsmDraw(S, 'map'), dzAsmProps(S), dz3dHi(S._asmEl._3d, hid); }
      if (k === 'slotpick') { S.asmUI.slot = +v; U().sel = { card: sel.card, edge: (S._asmGeo.get(dzAsmParts(S).find(x => x.id === sel.card).o).edges.length) + +v }; return dzAsmDraw(S, 'map'), dzAsmProps(S); }
      if (k === 'hon') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, 'on', v); const c = A.cards[sel.card]; c.to = dzAsmHost(A, dzAsmParts(S).filter(x => x.id !== sel.card), c); });
      if (k === 'hto') return dzAsmMut(S, (A) => dzAsmCardSet(S, A, sel.card, 'to', v));
      if (k === 'hride') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, 'ride', v === '1'); if (v === '1') delete A.cards[sel.card].ride; });
      if (k === 'lidto') return dzAsmMut(S, (A) => dzAsmCardSet(S, A, sel.card, 'to', v));
      if (k === 'bendwin') return dzAsmBendWin(S, sel.card);
      if (k === 'slotwin') return dzAsmSlotWin(S, sel.card);
      if (k === 'edgewin') { const n0 = S._asmGeo?.get(dzAsmParts(S).find(x => x.id === sel.card)?.o)?.edges.length || 0; return dzAsmEdgeWin(S, sel.card, sel.edge != null && sel.edge < n0 ? sel.edge : null); }
      if (k === 'type' || k === 'opens') return dzAsmMut(S, (A) => { dzAsmCardSet(S, A, sel.card, k, v); if (k === 'opens' && A.cards[sel.card]?.pos === 'top') dzAsmPlaceLinks(S, A); });
      if (k === 'akind') return dzAsmMut(S, (A) => { if (A.kind === v) return; A.kind = v; if (v === 'poly') A.sides ||= 6; for (const c of Object.values(A.cards)) delete c.pos; });
      if (k === 'posnext') return dzAsmMut(S, (A) => { const L = dzAsmPlaces(A), i = L.findIndex(x => x[0] === A.cards[sel.card]?.pos); dzAsmPlace(S, A, sel.card, L[(i + 1) % L.length][0]); });
      if (k === 'poscustom') return dzAsmMut(S, (A) => dzAsmPlace(S, A, sel.card, null));
      if (k === 'joint') return dzAsmMut(S, (A) => dzAsmCardSet(S, A, sel.card, 'j', { ...(A.cards[sel.card]?.j || {}), [sel.edge]: v })); } });
  /* sliders and their boxes: one undo step per slide */
  let held = null;
  ov.addEventListener('input', (e) => { const t = e.target, r = t.closest('.dz-af'); if (r) r.querySelectorAll('input').forEach(i => { if (i !== t && i.type !== 'text') i.value = t.value; });
    const k = t.dataset.asn; if (!k) return; const v = matNum(t.value); if (v == null) return; const sel = U().sel || {};
    if (/^(nx|nz|lift|tn[xyz])$/.test(k) && sel.card && dzAsmLocked(S, sel.card)) { toast('That part is in a locked stack: unlock it to move it in 3D'); return dzAsmProps(S); }
    if (!held) { dzPush(S); S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); } clearTimeout(held); held = setTimeout(() => { held = null; }, 600);
    const A = S.doc.asm; if (k === 'sides') { A.sides = Math.max(3, Math.min(12, Math.round(v))); dzAsmPlaceLinks(S, A); dzSave(S); return dzAsmDraw(S, 'map'), dzAsmDraw(S, '3d'); } if (/^sl[xyal]$/.test(k)) { const s = A.cards[sel.card]?.slots?.[S.asmUI.slot || 0]; if (s) s[{ slx: 'x', sly: 'y', sla: 'a', sll: 'L' }[k]] = v; dzSave(S); return dzAsmDraw(S, 'map'), dzAsmDraw(S, '3d'); }
    if (k === 'swing') { if (sel.card) dzAsmCardSet(S, A, sel.card, 'swing', Math.max(0, Math.min(180, v))); }
    else if (k === 'lswing') { if (sel.card) dzAsmCardSet(S, A, sel.card, 'lswing', Math.max(0, Math.min(180, v))); }
    else if (k === 'lup' || k === 'lslide') { if (sel.card) dzAsmCardSet(S, A, sel.card, k, Math.max(1, v)); }
    else if (k === 'ltilt' || k === 'lhb' || k === 'lhu') { if (sel.card) { if (v) dzAsmCardSet(S, A, sel.card, k, Math.max(-200, Math.min(200, v))); else delete A.cards[sel.card]?.[k]; } }
    else if (k === 'lspeed') { if (sel.card) dzAsmCardSet(S, A, sel.card, k, Math.max(0.1, Math.min(5, v))); }
    else if (/^h[xyz]$/.test(k)) { const l = sel.card && dzAsmHingeLink(S, A, sel.card); if (l) { const f = { hx: 'ox', hy: 'oy', hz: 'oz' }[k]; if (v) l[f] = v; else delete l[f]; } }
    else if (k === 'sx' || k === 'sz' || k === 'sy' || k === 'nx' || k === 'nz' || k === 'tnx' || k === 'tny' || k === 'tnz') { if (sel.card) dzAsmCardSet(S, A, sel.card, k, v); } else if (k === 'T') A.T = v; else if (k === 'lift') { if (sel.card) dzAsmCardSet(S, A, sel.card, 'lift', v); } else if (A.links[sel.link]) A.links[sel.link][k] = v;
    dzSave(S); dzAsmDraw(S, '3d'); });
  ov.addEventListener('change', (e) => { const t = e.target;
    if (t.matches('select.dz-segsel')) { const b = document.createElement('button'); b.hidden = true; b.dataset[t.dataset.segattr] = t.dataset.segk; b.dataset.v = t.value; ov.append(b); b.click(); b.remove(); return; }
    if (t.dataset.astxt === 'name') { const o = S.doc.objs.find(x => x.id === U().sel?.card); if (!o) return; dzPush(S); const v = t.value.trim(); if (v) o.name = v; else delete o.name; dzChanged(S, false); dzAsmDraw(S, 'map'); } });
  ov.addEventListener('toggle', (e) => { const d = e.target; if (!d.matches?.('[data-apsec]')) return; let o = {}; try { o = JSON.parse(localStorage.getItem('scs_asm_secs') || '{}'); } catch {} o[d.dataset.apsec] = d.open; localStorage.setItem('scs_asm_secs', JSON.stringify(o)); }, true);
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const p = pt(e); zoom(e.deltaY < 0 ? 0.88 : 1.14, p.x, p.y); }, { passive: false });
  let d = null;
  /* two fingers pinch to zoom and drag to pan the map; whatever the first finger had started is undone. These run
     before the one-finger handlers below and keep them out while two fingers are down */
  const ptrs = new Map(); let pin = null;
  const two = () => { const [a, b] = [...ptrs.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, dd: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  svg.addEventListener('pointerdown', (e) => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size < 2) return;
    e.stopImmediatePropagation(); try { svg.setPointerCapture(e.pointerId); } catch {}
    if (d && !pin) { if (d.snap && d.moved) { S.doc = JSON.parse(d.snap); U().fast = false; dzAsmMapDraw(S); }
      $('#dz-asmrub', svg)?.setAttribute('d', ''); svg.querySelectorAll('.snap,.snapto').forEach(x => x.classList.remove('snap', 'snapto')); }
    d = null; pin = two(); }, true);
  svg.addEventListener('pointermove', (e) => { if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!pin) return; e.stopImmediatePropagation(); if (ptrs.size < 2) return;
    const n = two(), a = pt({ clientX: pin.cx, clientY: pin.cy }), b = pt({ clientX: n.cx, clientY: n.cy }), v = U().view; v.x -= b.x - a.x; v.y -= b.y - a.y; vbSet();
    const c = pt({ clientX: n.cx, clientY: n.cy }); zoom(pin.dd / n.dd, c.x, c.y); pin = n; }, true);
  const lift = (e) => { ptrs.delete(e.pointerId); if (pin) { e.stopImmediatePropagation(); if (!ptrs.size) pin = null; } };
  svg.addEventListener('pointerup', lift, true); svg.addEventListener('pointercancel', lift, true);
  svg.addEventListener('pointerdown', (e) => { const p = pt(e), ed = e.target.closest('[data-edge]'), cd = e.target.closest('[data-card]'), lk = e.target.closest('[data-link]');
    try { svg.setPointerCapture(e.pointerId); } catch {} $('#dz-asmpop', ov).hidden = true;
    const rt = e.target.closest('[data-cardrot]'), fl = e.target.closest('[data-cardflip]'), si = e.target.closest('[data-cardsit]');
    if (si) { d = { kind: 'sit', id: si.dataset.cardsit, sx: e.clientX, sy: e.clientY }; return; }
    if (fl) { d = { kind: 'flip', id: fl.dataset.cardflip, sx: e.clientX, sy: e.clientY }; return; }
    if (rt) { const A = dzAsmDoc(S), part = dzAsmParts(S).find(x => x.id === rt.dataset.cardrot), c = dzAsmCard(A, part), cx = c.x + DZ_ASM_CW / 2, cy = c.y + c.h / 2;
      d = { kind: 'rot', id: part.id, cx, cy, a0: Math.atan2(p.y - cy, p.x - cx), r0: c.rot, snap: JSON.stringify(S.doc), sx: e.clientX, sy: e.clientY, back: e.shiftKey }; return; }
    if (ed) { const [id, i] = ed.dataset.edge.split(':'); d = { kind: 'edge', id, e: +i, p0: p, sx: e.clientX, sy: e.clientY }; return; }
    if (cd) { const A = dzAsmDoc(S), P = dzAsmParts(S), part = P.find(x => x.id === cd.dataset.card), c = dzAsmCard(A, part), ms = dzAsmMulti(S);
      const dd = d = { kind: 'card', id: part.id, p0: p, c0: { x: c.x, y: c.y }, snap: JSON.stringify(S.doc), sx: e.clientX, sy: e.clientY, shift: e.shiftKey,
        grp: ms.length > 1 && ms.includes(part.id) ? ms.map(id => { const q = dzAsmCard(A, P.find(x => x.id === id)); return { id, x: q.x, y: q.y }; }) : null };
      /* held still for half a second: into or out of the picked group, as Shift-click does */
      dd.hold = setTimeout(() => { if (d !== dd || dd.moved) return; dd.held = true; navigator.vibrate?.(25); dzAsmMultiToggle(S, dd.id); }, 500); return; }
    if (lk) { d = { kind: 'link', i: +lk.dataset.link, sx: e.clientX, sy: e.clientY }; return; }
    /* empty map: a selection box (Shift, or the Box tool) or lasso (the Lasso tool), else pan */
    const mt = S.asmUI.mtool; if (e.shiftKey || mt) { d = { kind: 'mq', lasso: mt === 'lasso', pts: [p], sx: e.clientX, sy: e.clientY, add: e.shiftKey && !mt }; return; }
    d = { kind: 'pan', v0: { ...U().view }, sx: e.clientX, sy: e.clientY }; });
  svg.addEventListener('pointermove', (e) => { if (!d) return; const far = Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4; if (far) d.moved = true; if (!d.moved) return;
    if (d.kind === 'mq') { const p = pt(e); d.lasso ? d.pts.push(p) : (d.pts[1] = p); let m = $('#dz-asmmq', svg);
      if (!m) { m = document.createElementNS('http://www.w3.org/2000/svg', 'path'); m.id = 'dz-asmmq'; m.setAttribute('class', 'dz-asmmq'); svg.appendChild(m); }
      const a = d.pts[0], P = d.lasso ? d.pts : [a, { x: p.x, y: a.y }, p, { x: a.x, y: p.y }];
      m.setAttribute('d', 'M' + P.map(q => `${r2(q.x)} ${r2(q.y)}`).join('L') + 'Z'); return; }
    if (d.kind === 'pan') { const v = U().view, k = v.w / (svg.clientWidth || svg.getBoundingClientRect().width); v.x = d.v0.x - (e.clientX - d.sx) * k; v.y = d.v0.y - (e.clientY - d.sy) * k; vbSet(); return; }
    const p = pt(e);
    if (d.kind === 'card') { const A = S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); A.cards ||= {}; A.links ||= []; const c = A.cards[d.id] ||= {};
      clearTimeout(d.hold); const dx = Math.round((p.x - d.p0.x) / 10) * 10, dy = Math.round((p.y - d.p0.y) / 10) * 10;
      if (d.grp) for (const q of d.grp) { const cq = A.cards[q.id] ||= {}; cq.x = Math.round((q.x + dx) / 10) * 10; cq.y = Math.round((q.y + dy) / 10) * 10; }
      else { c.x = Math.round((d.c0.x + p.x - d.p0.x) / 10) * 10; c.y = Math.round((d.c0.y + p.y - d.p0.y) / 10) * 10; } U().fast = true; dzAsmMapDraw(S); return; }
    if (d.kind === 'rot') { const A = S.doc.asm ||= JSON.parse(JSON.stringify(dzAsmDoc(S))); A.cards ||= {}; A.links ||= [];
      const deg = d.r0 + (Math.atan2(p.y - d.cy, p.x - d.cx) - d.a0) * 180 / Math.PI, v = ((Math.round(deg / 15) * 15) % 360 + 360) % 360;
      if (v !== (A.cards[d.id]?.rot || 0)) { dzAsmCardSet(S, A, d.id, 'rot', v); dzAsmMapDraw(S); } return; }
    if (d.kind === 'sit') { const c = dzAsmCard(dzAsmDoc(S), dzAsmParts(S).find(x => x.id === d.id)), ax = c.x + DZ_ASM_CW / 2, ay = c.y + c.h; $('#dz-asmrub', svg).setAttribute('d', `M${r2(ax)} ${r2(ay)}L${r2(p.x)} ${r2(p.y)}`); return; }
    if (d.kind === 'edge') { const A = dzAsmDoc(S), part = dzAsmParts(S).find(x => x.id === d.id), a = part && dzAsmEdgePt(A, part, d.e); if (!a) return;
      $('#dz-asmrub', svg).setAttribute('d', `M${r2(a.x)} ${r2(a.y)}C${r2(a.x + a.nx * 50)} ${r2(a.y + a.ny * 50)} ${r2(p.x)} ${r2(p.y)} ${r2(p.x)} ${r2(p.y)}`);
      /* the edge it would join if let go here lights up */
      const hit = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('[data-edge]')).find(x => x && !x.dataset.edge.startsWith(d.id + ':')), key = hit?.dataset.edge || null;
      if (key !== d.snapK) { svg.querySelectorAll('.dz-asmedge.snap,.dz-plug.snap').forEach(x => x.classList.remove('snap')); svg.querySelectorAll('.dz-asmcard.snapto').forEach(x => x.classList.remove('snapto'));
        if (hit) { (hit.matches('.dz-plug') ? hit : hit.previousElementSibling)?.classList.add('snap'); hit.closest('[data-card]')?.classList.add('snapto'); } d.snapK = key; } } });
  const up = (e) => { const g = d; d = null; if (!g) return;
    if (g.kind === 'mq') { $('#dz-asmmq', svg)?.remove(); if (!g.moved) { if (!g.add) dzAsmMultiSet(S, []); return; }
      const A = dzAsmDoc(S), P = g.pts, a = P[0], b = P[P.length - 1], x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
      /* a point inside the drawn loop: count crossings of a ray to the right */
      const inLoop = (x, y) => { let n = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const pi = P[i], pj = P[j]; if ((pi.y > y) !== (pj.y > y) && x < (pj.x - pi.x) * (y - pi.y) / (pj.y - pi.y) + pi.x) n = !n; } return n; };
      /* the box takes any card it touches; the lasso takes cards whose middle is inside the loop */
      const got = dzAsmParts(S).filter(p => { const c = dzAsmCard(A, p), cx = c.x + DZ_ASM_CW / 2, cy = c.y + c.h / 2;
        return g.lasso ? inLoop(cx, cy) : c.x < x1 && c.x + DZ_ASM_CW > x0 && c.y < y1 && c.y + c.h > y0; }).map(p => p.id);
      const had = dzAsmMulti(S).length ? dzAsmMulti(S) : S.asmUI.sel?.card ? [S.asmUI.sel.card] : [];
      return dzAsmMultiSet(S, g.add ? [...had, ...got] : got); }
    if (g.kind === 'pan') { if (!g.moved) { U().sel = null; S.asmUI.multi = []; if (ov._3d) ov._3d.multi = []; dzAsmDraw(S); dzAsmProps(S); } return; }
    if (g.kind === 'sit') { $('#dz-asmrub', svg)?.setAttribute('d', '');
      if (!g.moved) return dzAsmCard(dzAsmDoc(S), dzAsmParts(S).find(x => x.id === g.id)).sit ? dzAsmMut(S, (A) => { delete A.cards[g.id].sit; }) : undefined;
      const hit = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('[data-card]')).find(x => x && x.dataset.card !== g.id); if (!hit) return;
      return dzAsmMut(S, (A) => dzAsmCardSet(S, A, g.id, 'sit', hit.dataset.card)); }
    if (g.kind === 'flip') return dzAsmMut(S, (A) => dzAsmCardSet(S, A, g.id, 'flip', !A.cards[g.id]?.flip));
    if (g.kind === 'rot') { if (g.moved) { S.undo.push(g.snap); if (S.undo.length > 100) S.undo.shift(); S.redo = []; dzSave(S); return dzAsmDraw(S); }
      return dzAsmMut(S, (A) => dzAsmCardSet(S, A, g.id, 'rot', ((g.r0 + (g.back ? -15 : 15)) % 360 + 360) % 360)); }
    if (g.kind === 'link') { U().sel = { link: g.i }; return dzAsmDraw(S, 'map'), dzAsmProps(S), dz3dHi(ov._3d, null); }
    if (g.kind === 'card') { clearTimeout(g.hold); if (g.held) return; if (!g.moved && g.shift) return dzAsmMultiToggle(S, g.id); if (!g.moved && dzAsmMulti(S).length) { S.asmUI.multi = []; if (ov._3d) ov._3d.multi = []; }
      if (g.moved) { S.undo.push(g.snap); if (S.undo.length > 100) S.undo.shift(); S.redo = []; dzSave(S); U().fast = false; dzAsmMapDraw(S); }
      else { U().sel = { card: g.id }; dzAsmMapDraw(S); dzAsmProps(S); dz3dHi(ov._3d, g.id); }
      $('[data-a="asm-undo"]', ov).disabled = !S.undo.length; return; }
    if (g.kind === 'edge') { $('#dz-asmrub', svg)?.setAttribute('d', ''); svg.querySelectorAll('.dz-asmedge.snap,.dz-plug.snap').forEach(x => x.classList.remove('snap')); svg.querySelectorAll('.dz-asmcard.snapto').forEach(x => x.classList.remove('snapto'));
      if (!g.moved) { U().sel = { card: g.id, edge: g.e }; dzAsmMapDraw(S); dzAsmProps(S); dz3dHi(ov._3d, g.id); return; }
      const hit = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('[data-edge]')).find(x => x && !x.dataset.edge.startsWith(g.id + ':')); if (!hit) return;
      const [id2, i2] = hit.dataset.edge.split(':'), a = [g.id, g.e], b = [id2, +i2], same = (x, y) => x[0] === y[0] && x[1] === y[1];
      /* an edge joins one other edge: a new link from it takes the place of an old one */
      const M0 = window.THREE ? dzAsmModel(S) : null;
      dzAsmMut(S, (A) => { A.links = A.links.filter(l => !same(l.a, a) && !same(l.b, a) && !same(l.a, b) && !same(l.b, b)); A.links.push({ a, b, ang: 90 }); U().sel = { link: A.links.length - 1 };
        if (M0?.placed) try { dzAsmFitLink(S, A, A.links.length - 1, M0); } catch {}
      });
      /* then any other edges of the two parts that now line up get belts too; no undo step of their own, so one undo
         takes them off with this belt. The 3D library is fetched first if the 3D view has not needed it yet */
      const ids = [a[0], b[0]], close = () => { const A = S.doc.asm; if (!A || !S._asmEl) return; let n = 0; try { n = dzAsmAutoClose(S, A, ids); } catch (err) { console.warn(err); }
        if (n) { dzSave(S); dzAsmDraw(S); toast(n > 1 ? `Also joined ${n} more edges that now line up. Undo takes them off with this belt.` : 'Also joined 1 more edge that now lines up. Undo takes it off with this belt.', 3200); } };
      if (window.THREE) close(); else dz3dLoad().then(close).catch(() => {}); } };
  /* double-click a card's title bar to rename the part; the same name the Design Studio and the panel's name box set */
  svg.addEventListener('dblclick', async (e) => { const cd = e.target.closest('[data-card]'); if (!cd || e.target.closest('[data-edge],[data-cardrot],[data-cardflip],[data-cardsit]')) return;
    const r = cd.querySelector('.dz-asmbg')?.getBoundingClientRect(); if (!r || e.clientY - r.top > r.height * 0.22) return;
    const o = S.doc.objs.find(x => x.id === cd.dataset.card), p = dzAsmParts(S).find(x => x.id === cd.dataset.card); if (!o || !p) return;
    const n = await ask('Name this part', o.name || dzAsmName(S, p.o, p.i)); if (n == null) return; dzPush(S); const v = String(n).trim().slice(0, 40); if (v) o.name = v; else delete o.name;
    dzChanged(S, false); dzAsmDraw(S, 'map'); dzAsmProps(S); });
  ov.addEventListener('click', (e) => { const r = e.target.closest('[data-asrow]'); if (!r || e.target.closest('button,input')) return; const id = r.dataset.asrow;
    /* in a group: the first click marks the card, a second click on it picks it alone for editing (it stays in its
       stack). Anywhere else (a belt's two parts): the click picks it */
    if (dzAsmMulti(S).length > 1 && S.asmUI.sel?.card !== id) { S.asmUI.sel = { card: id }; dzAsmMapDraw(S); dzAsmProps(S); return; }
    dzAsmMultiSet(S, [id]); });
  const renDone = (i, keep) => { const o = S.doc.objs.find(x => x.id === i.dataset.asren); S.asmUI.ren = null; if (o && keep) { const v = i.value.trim().slice(0, 40);
      if (v !== (o.name || '')) { dzPush(S); if (v) o.name = v; else delete o.name; dzChanged(S, false); } } dzAsmMapDraw(S); dzAsmProps(S); };
  ov.addEventListener('keydown', (e) => { const i = e.target.closest?.('[data-asren]'); if (!i) return; if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); renDone(i, true); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); renDone(i, false); } }, true);
  ov.addEventListener('focusout', (e) => { const i = e.target.closest?.('[data-asren]'); if (i && S.asmUI.ren) setTimeout(() => { if (S.asmUI.ren === i.dataset.asren) renDone(i, true); }, 120); });
  ov.addEventListener('click', (e) => { const g = e.target.closest('[data-asgo]'); if (!g) return; e.stopPropagation(); dzAsmMultiSet(S, [g.dataset.asgo]); });
  ov.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-asrow]'); if (!r || e.target.closest('button,input')) return; dzAsmMultiSet(S, [r.dataset.asrow]); });
  const strip = $('#dz-asmsel', ov), stripOn = () => strip.querySelectorAll('[data-mt]').forEach(b => b.classList.toggle('on', b.dataset.mt === S.asmUI.mtool));
  strip.addEventListener('click', (e) => { const b = e.target.closest('[data-mt]'); if (!b) return; S.asmUI.mtool = S.asmUI.mtool === b.dataset.mt ? null : b.dataset.mt; stripOn(); }); stripOn();
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', () => { $('#dz-asmmq', svg)?.remove(); d = null; $('#dz-asmrub', svg)?.setAttribute('d', ''); });
  /* tools that pop up over an edge: take its links away, or set its joint */
  /* tools for an edge of the picked card, always in one place under it: hover an edge (and rest on it a moment, so
     crossing others on the way to the tools does not change it), then take its links away or set its joint */
  const pop = $('#dz-asmpop', ov); let popT = null, popKey = null, swT = null;
  const popHide = () => { clearTimeout(popT); popT = setTimeout(() => { pop.hidden = true; popKey = null; svg.querySelectorAll('.dz-asmedge.hov').forEach(x => x.classList.remove('hov')); }, 600); };
  const popShow = (ed) => { const key = ed.dataset.edge, [id, i] = key.split(':'), A = dzAsmDoc(S), part = dzAsmParts(S).find(x => x.id === id), cardEl = ed.closest('[data-card]'); if (!part || !cardEl) return;
    const j = dzAsmCard(A, part).j[+i] || 'fingers', n = (A.links || []).filter(l => l.a.join(':') === key || l.b.join(':') === key).length;
    const ib = (a, tip, ic, on, off) => `<button type="button" class="dz-ib ${on ? 'on' : ''}" data-asp="${a}" ${off ? 'disabled' : ''} data-tip="${esc(tip)}" aria-label="${esc(tip)}"><svg viewBox="0 0 24 24">${ic}</svg></button>`;
    pop.innerHTML = `<span class="dz-asmpopt">Edge ${+i + 1}</span>` + ib('detach', n ? 'Detach: take away everything joined to this edge' : 'Nothing is joined to this edge', DZ_ASM_IC.detach, false, !n) + '<span class="dz-div"></span>'
      + DZ_ASM_JOINTS.map(([k, l, t]) => ib(k, l + ': ' + t, DZ_ASM_IC[k], k === j)).join('');
    svg.querySelectorAll('.dz-asmedge.hov').forEach(x => x.classList.remove('hov')); ed.previousElementSibling?.classList.add('hov');
    popKey = key; pop.hidden = false;
    const mr = pop.parentElement.getBoundingClientRect(), cr = cardEl.querySelector('.dz-asmbg').getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let top = cr.bottom - mr.top + 6; if (top + ph > mr.height - 4) top = cr.top - mr.top - ph - 34;
    pop.style.left = Math.max(4, Math.min(mr.width - pw - 4, cr.left + cr.width / 2 - mr.left - pw / 2)) + 'px'; pop.style.top = Math.max(4, top) + 'px'; };
  svg.addEventListener('pointerover', (e) => { const ed = e.target.closest?.('[data-edge]'); if (!ed || d) return;
    if (ed.dataset.edge.split(':')[0] !== U().sel?.card) return; clearTimeout(popT); clearTimeout(swT);
    if (ed.dataset.edge === popKey) return; swT = setTimeout(() => popShow(ed), popKey ? 350 : 120); });
  svg.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-edge]')) { clearTimeout(swT); if (popKey) popHide(); } });
  pop.addEventListener('pointerenter', () => clearTimeout(popT)); pop.addEventListener('pointerleave', popHide);
  pop.addEventListener('click', (e) => { const b = e.target.closest('[data-asp]'); if (!b || b.disabled || !popKey) return; const [id, i] = popKey.split(':'), ei = +i, a = b.dataset.asp;
    if (a === 'detach') { dzAsmMut(S, (A) => { A.links = A.links.filter(l => !(l.a[0] === id && l.a[1] === ei) && !(l.b[0] === id && l.b[1] === ei)); }, 'none'); if (U().sel?.link != null) U().sel = null; dzAsmDraw(S); }
    else dzAsmMut(S, (A) => dzAsmCardSet(S, A, id, 'j', { ...(A.cards[id]?.j || {}), [ei]: a }));
    pop.hidden = true; popKey = null; });
  /* the bar between the map and the 3D view */
  const split = $('#dz-asmsplit', ov), body = $('.dz-asmbody', ov); let sd = null;
  split.addEventListener('pointerdown', (e) => { sd = true; split.setPointerCapture?.(e.pointerId); e.preventDefault(); });
  split.addEventListener('pointermove', (e) => { if (!sd) return; const r = body.getBoundingClientRect(), tall = matchMedia('(max-aspect-ratio: 1/1)').matches;
    dzAsmSplit(ov, tall ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width); });
  split.addEventListener('pointerup', () => { if (!sd) return; sd = null; localStorage.setItem('scs_asm_split', ov._split); });
  split.addEventListener('dblclick', () => { dzAsmSplit(ov, 0.5); localStorage.setItem('scs_asm_split', 0.5); });
  /* keys while it is open: the board's own keys wait */
  const key = (e) => { if (!ov.isConnected) return removeEventListener('keydown', key, true); if (e.target.matches?.('input:not([type=range]), textarea, select') || DlgStack.length) return;
    e.stopPropagation(); const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (k === 'escape') { if (S.asmUI.mtool) { S.asmUI.mtool = null; return ov.querySelectorAll('#dz-asmsel [data-mt]').forEach(b => b.classList.remove('on')); } if (dzAsmMulti(S).length) return dzAsmMultiSet(S, []); return dzAsmClose(S); }
    if (c && k === 'a') { e.preventDefault(); return dzAsmMultiSet(S, dzAsmParts(S).map(p => p.id)); }
    if (c && k === 'z' && !e.shiftKey) { e.preventDefault(); $('[data-a="asm-undo"]', ov).click(); }
    else if (c && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); $('[data-a="asm-redo"]', ov).click(); }
    else if ((k === 'delete' || k === 'backspace') && U().sel?.link != null) { e.preventDefault(); $('[data-as="unlink"]', ov)?.click(); } };
  addEventListener('keydown', key, true);
  const ro = new ResizeObserver(() => { if (ov.isConnected && U()?.view) { const v = U().view, r = svg.getBoundingClientRect(); if (r.width && r.height) { v.h = v.w * r.height / r.width; vbSet(); } } }); ro.observe(svg);
  /* on a phone or tablet the screen keyboard covers the bottom: the overlay keeps to the part still showing, and the box
     being typed in is scrolled into it */
  const vv = window.visualViewport, fit = () => { if (!vv) return; const kb = innerHeight - vv.height > 80; ov.style.height = kb ? vv.height + 'px' : ''; ov.style.top = kb ? vv.offsetTop + 'px' : ''; };
  vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
  ov.addEventListener('focusin', (e) => { if (e.target.matches('input:not([type=range]), select, textarea')) setTimeout(() => e.target.isConnected && e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 350); });
  /* the mini map floats over everything as its own window */
  { const iso = $('#dz-asmiso', ov); iso.classList.add('dz-asmfloat'); ov.appendChild(iso);
    iso.addEventListener('pointerdown', (e) => { const h = e.target.closest('[data-isodrag]'); if (!h || e.target.closest('button')) return; e.preventDefault();
      const r0 = { x: iso.offsetLeft, y: iso.offsetTop }, p0 = { x: e.clientX, y: e.clientY }; let last = r0; try { h.setPointerCapture(e.pointerId); } catch {} iso.classList.add('drag');
      const mv = (ev) => { last = dzAsmIsoPlace(S, { x: r0.x + ev.clientX - p0.x, y: r0.y + ev.clientY - p0.y }) || last; };
      const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); iso.classList.remove('drag'); localStorage.setItem('scs_asm_isopos', JSON.stringify(last)); };
      h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); }); }
  const isoFit = () => dzAsmIsoPlace(S); addEventListener('resize', isoFit);
  ov._off = [() => removeEventListener('resize', isoFit), () => removeEventListener('keydown', key, true), () => ro.disconnect(), () => { vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); }]; }
