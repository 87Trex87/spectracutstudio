'use strict';
/* Design Studio, Phase 4b part 2: tab, socket or slot at a click (joint tool), kerf test sheet, waffle grid,
   split a part along a line with a key, and merging overlapping straight lines. */
function dzClipOp(subj, clip, op) {
  const C = ClipperLib, c = new C.Clipper(), out = new C.Paths(), F = C.PolyFillType.pftNonZero;
  c.AddPaths(C.Clipper.SimplifyPolygons(subj, C.PolyFillType.pftEvenOdd), C.PolyType.ptSubject, true); c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute({ union: C.ClipType.ctUnion, diff: C.ClipType.ctDifference, int: C.ClipType.ctIntersection }[op], out, F, F); return C.Clipper.CleanPolygons(out, 0.005 * DZ_CS);
}
const dzCP = (pts) => [pts.map(([x, y]) => ({ X: Math.round(x * DZ_CS), Y: Math.round(y * DZ_CS) }))];
const dzRectPts = (c, u, n, w, a, b) => [[c[0] - u[0] * w / 2 + n[0] * a, c[1] - u[1] * w / 2 + n[1] * a], [c[0] + u[0] * w / 2 + n[0] * a, c[1] + u[1] * w / 2 + n[1] * a],
  [c[0] + u[0] * w / 2 + n[0] * b, c[1] + u[1] * w / 2 + n[1] * b], [c[0] - u[0] * w / 2 + n[0] * b, c[1] - u[1] * w / 2 + n[1] * b]];
const dzEvenOdd = (pt, polys) => polys.reduce((k, p) => k ^ dzPip(pt, p.pts), false);
const dzAddPath = (S, subs, c, name) => { const o = { id: dzId(), t: 'path', c, ...(name ? { name } : {}) }; dzSetSubs(o, subs); S.doc.objs.push(o); return o; };

/* ---------- Joint tool (FormaThing's): a row of fingers along a whole straight edge, or one tab, socket or slot ----------
   Row: the edge is divided into an odd number of fingers (so two mating edges, which run opposite ways round
   their parts, always interlock), nudged to divide it exactly. Tab first or Gap first sets what the edge starts
   with. Fit pulls tabs back (and opens sockets and slots) by half the clearance at each face; Flush lets an end
   tab that would stop a sliver short of the corner run right to it, and slivers too small to cut are tidied away.
   With Pair on, the next edge clicked becomes the mate: tabs get tabs the other way round (a corner), sockets and
   slots get tabs the same way round, all with the same number of fingers.
   Single: one tab, socket or slot of exactly Width, centred where you click.
   Joint nodes are marked (n[7] = 1), so a new joint is never laid over one already cut, and every joint is
   checked for room first: the hover preview turns red, and a click says why. */
const dzJoint = (S) => { S.doc.board ||= {}; return S.doc.board.joint = { tool: 'row', mode: 'tabs', w: 10, t: 3, fit: 0.1, inset: 3, phase: 1, flush: true, pair: false, ...(S.doc.board.joint || {}) }; };
const DZ_JT_MIN = 6, DZ_JT_GAP = 1;   /* mm: the shortest edge that takes a joint; the wood kept between two joints */
const dzJtStraight = (a, b) => a[4] === a[0] && a[5] === a[1] && b[2] === b[0] && b[3] === b[1];
/* The straight edge of a closed shape nearest p (within 10 screen px), with which way is out. */
function dzJtEdge(S, p) {
  const k = dzPx(S); let best = null;
  for (const o of S.doc.objs) { if (o.lock || ['text', 'image', 'svg', 'line'].includes(o.t)) continue; const subs = dzToSubs(o); if (!subs) continue;
    subs.forEach((s, si) => { if (!s.z) return; const n = s.p.length;
      for (let i = 0; i < n; i++) { const a = s.p[i], b = s.p[(i + 1) % n]; if (!dzJtStraight(a, b)) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.5) continue;
        const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (L * L))), d = Math.hypot(p.x - a[0] - dx * t, p.y - a[1] - dy * t);
        if (d < 10 * k && (!best || d < best.d)) best = { o, subs, si, i, t: t * L, L, d, A: a, B: b, u: [dx / L, dy / L], used: [!!a[7], !!b[7]] }; } }); }
  if (!best) return null;
  const polys = dzFlatten(best.subs).filter(q => q.z), m = [best.A[0] + best.u[0] * best.L / 2, best.A[1] + best.u[1] * best.L / 2], st = Math.min(0.5, best.L / 4);
  best.n = [-best.u[1], best.u[0]]; if (dzEvenOdd([m[0] + best.n[0] * st, m[1] + best.n[1] * st], polys)) best.n = [-best.n[0], -best.n[1]];
  best.polys = polys; return best;
}
/* What a joint on edge h would be: { mode, segs: [[t0, t1]], pts (tab or socket outline along the edge),
   holes (slots), count, fw, err }. over: { count, mode, phase } for the mate of a pair. */
function dzJtPlan(S, h, over) {
  const J = dzJoint(S), mode = over?.mode || J.mode, w = Math.max(0.5, +J.w || 10), dep = Math.max(0.2, +J.t || 3), fit = Math.max(0, +J.fit || 0), L = h.L;
  const P = (t, d) => [h.A[0] + h.u[0] * t + h.n[0] * d, h.A[1] + h.u[1] * t + h.n[1] * d], out = { mode, segs: [], holes: [], L };
  const name = { tabs: 'tab', sockets: 'socket', slots: 'slot' }[mode];
  if (L < DZ_JT_MIN) return { ...out, err: 'That edge is too short for a joint.' };
  const slotRect = (t0, t1) => { const ins = Math.max(0, +J.inset || 0), d0 = ins - fit / 2, d1 = ins + dep + fit / 2;
    const r = [P(t0, -d0), P(t1, -d0), P(t1, -d1), P(t0, -d1)], W = 0.5;
    const probe = [P(t0 - W, -d0 + W), P(t1 + W, -d0 + W), P(t1 + W, -d1 - W), P(t0 - W, -d1 - W), P((t0 + t1) / 2, -d0 + W), P((t0 + t1) / 2, -d1 - W)];
    return { r, ok: d0 > 0 && probe.every(q => dzEvenOdd(q, h.polys)) }; };
  if (J.tool === 'single' && !over) {
    const wide = mode === 'tabs' ? w - fit : w + fit; if (wide <= 0.2) return { ...out, err: `That ${name} is too narrow for that fit.` };
    let t0 = h.t - wide / 2, t1 = h.t + wide / 2;
    if (mode !== 'slots') { const lo = h.used[0] ? DZ_JT_GAP : 0, hi = L - (h.used[1] ? DZ_JT_GAP : 0);
      if (hi - lo < wide) return { ...out, err: h.used[0] || h.used[1] ? `No room for a ${r2(w)} mm ${name} here without running into the joint next to it.` : `That edge is shorter than the ${name}.` };
      if (t0 < lo) { t1 += lo - t0; t0 = lo; } if (t1 > hi) { t0 -= t1 - hi; t1 = hi; } }
    else { const s = slotRect(t0, t1); if (!s.ok) return { ...out, err: 'That slot would break out of the part or into another hole. Move it, or set Inset.' }; out.holes.push(s.r); }
    out.segs.push([t0, t1]); out.count = 1; out.fw = t1 - t0;
  } else {
    if (h.used[0] || h.used[1]) return { ...out, err: 'That edge already has a joint on it.' };
    let count = over?.count || Math.max(1, Math.round(L / w)); if (count % 2 === 0) count = Math.max(1, count - 1);
    const fw = L / count, phase = over ? over.phase : J.phase; if (fw - fit <= 0.2) return { ...out, err: 'Those fingers are too narrow for that fit.' };
    const slack = mode === 'tabs' ? -fit / 2 : fit / 2, SLIV = J.flush !== false ? Math.max(0.2, fit * 1.01) : 0.05; let bad = 0;
    for (let k = 0; k < count; k++) { if (((k % 2) === 0) !== !!phase) continue;
      if (mode === 'slots') { const s = slotRect(k * fw - fit / 2, (k + 1) * fw + fit / 2); if (!s.ok) bad++; out.holes.push(s.r); out.segs.push([k * fw, (k + 1) * fw]); continue; }
      let t0 = Math.max(0, k * fw - slack), t1 = Math.min(L, (k + 1) * fw + slack);
      if (J.flush !== false) { if (t0 > 0 && t0 < SLIV) t0 = 0; if (t1 < L && L - t1 < SLIV) t1 = L; }
      if (t1 - t0 > SLIV) out.segs.push([t0, t1]); }
    if (bad) return { ...out, count, fw, err: `${bad === out.holes.length ? 'The slots' : bad + ' of the ' + out.holes.length + ' slots'} would break out of the part. Set Inset, or try Gap first.` };
    if (!out.segs.length) return { ...out, count, fw, err: count === 1 ? 'That edge only has room for one finger, and Gap first leaves it out. Use Tab first or a narrower finger.' : 'That edge produced no fingers.' };
    out.count = count; out.fw = fw;
  }
  if (mode !== 'slots') { const sg = mode === 'tabs' ? dep : -dep; out.pts = out.segs.flatMap(([t0, t1]) => [P(t0, 0), P(t0, sg), P(t1, sg), P(t1, 0)]); }
  return out;
}
/* Cuts plan into the edge: tab and socket nodes go in after node i (marked as joint nodes); slots are holes. */
function dzJtCut(S, h, plan) {
  let o = h.o; if (o.t !== 'path') o = dzToPath(S, [o])[0]; if (!o) return false;
  const s = o.subs[h.si];
  if (plan.mode === 'slots') { const area = (q) => q.reduce((a, p, j) => { const w = q[(j + 1) % q.length]; return a + p[0] * w[1] - w[0] * p[1]; }, 0), outer = area(s.p.map(n => [n[0], n[1]]));
    for (const r of plan.holes) { const q = Math.sign(area(r)) === Math.sign(outer) ? r.slice().reverse() : r; o.subs.push({ z: true, p: q.map(([x, y]) => { const n = N(r2(x), r2(y)); n[7] = 1; return n; }) }); } }
  else { let body = plan.pts.map(([x, y]) => { const n = N(r2(x), r2(y)); n[7] = 1; return n; }); const A = s.p[h.i], B = s.p[(h.i + 1) % s.p.length], same = (n, q) => Math.hypot(n[0] - q[0], n[1] - q[1]) < 1e-6;
    if (body.length && same(body.at(-1), B)) body = body.slice(0, -1); if (body.length && same(body[0], A)) body = body.slice(1);
    s.p.splice(h.i + 1, 0, ...body); dzJtTidy(s, dzJoint(S).flush !== false ? Math.max(0.2, (+dzJoint(S).fit || 0) * 1.01) : 0.01, false); }
  dzSetSubs(o, o.subs); return o;
}
/* FormaThing's tidy: segments too short to cut fold away, spikes out and straight back go, and (merge) nodes in the
   middle of a straight run go. Returns how many nodes went. */
function dzJtTidy(s, tol, merge) {
  let removed = 0, changed = true, guard = 0; const plain = (n) => n[2] === n[0] && n[3] === n[1] && n[4] === n[0] && n[5] === n[1];
  while (changed && guard++ < 500) { changed = false; const ns = s.p, n = ns.length; if (n <= 3) break;
    for (let j = 0; j < n; j++) { if (!s.z && (j === 0 || j === n - 1)) continue; const a = ns[(j - 1 + n) % n], b = ns[j], c = ns[(j + 1) % n]; if (!plain(b)) continue;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < tol && plain(a)) { if (b[7]) a[7] = 1; ns.splice(j, 1); removed++; changed = true; break; }
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); if (lu < 1e-9 || lv < 1e-9) continue;
      const cos = (ux * vx + uy * vy) / (lu * lv), cr = Math.abs(ux * vy - uy * vx) / (lu * lv);
      if (cos < -0.999 && cr < 0.02) { ns.splice(j, 1); removed++; changed = true; break; }
      if (merge && cos > 0.9999 && cr < 1e-4 && plain(a) && plain(c) && !b[7]) { ns.splice(j, 1); removed++; changed = true; break; } } }
  return removed;
}
function dzJointAt(S, p) {
  const J = dzJoint(S), h = dzJtEdge(S, p);
  if (!h) { S.jhover = null; dzJtDraw(S); return toast(S.doc.objs.length ? 'Click on a straight edge of a closed shape.' : 'Draw a shape first.', 2200); }
  const pr = S.jpair, mate = pr && J.tool === 'row' ? { count: pr.count, mode: pr.mode === 'tabs' ? 'tabs' : 'tabs', phase: pr.mode === 'tabs' ? !pr.phase : pr.phase } : null;
  if (pr && pr.id === h.o.id && pr.si === h.si && pr.at && Math.hypot(pr.at[0] - h.A[0], pr.at[1] - h.A[1]) < 0.01) return toast('Pick the other edge, the one this joins.', 2000);
  const plan = dzJtPlan(S, h, mate); if (plan.err) return toast(plan.err, 3200);
  dzPush(S); const o = dzJtCut(S, h, plan); if (!o) { S.undo.pop(); return; }
  S.sel = [o.id]; S.jhover = null; const nm = { tabs: 'tab', sockets: 'socket', slots: 'slot' }[plan.mode], n = plan.segs.length;
  let msg = J.tool === 'single' && !mate ? `${nm[0].toUpperCase() + nm.slice(1)} of ${r2(plan.fw)} mm.` : `${n} ${nm}${n === 1 ? '' : 's'}: ${plan.count} fingers of ${r2(plan.fw)} mm.`;
  if (mate) { S.jpair = null; if (Math.abs(pr.L - h.L) > 0.5) msg += ` The edges differ by ${r2(Math.abs(pr.L - h.L))} mm, so the fingers won't line up exactly.`; else msg += ' The pair will fit together.'; }
  else if (J.tool === 'row' && J.pair) { S.jpair = { id: o.id, si: h.si, at: [h.A[0], h.A[1]], count: plan.count, mode: plan.mode, phase: J.phase, L: h.L }; msg += ' Now click the edge it joins.'; }
  dzChanged(S); toast(msg, 3200);
}
function dzJointHover(S, p) { const h = dzJtEdge(S, p), J = dzJoint(S); if (!h) { if (S.jhover) { S.jhover = null; dzJtDraw(S); } return; }
  const pr = S.jpair; S.jhover = { h, plan: dzJtPlan(S, h, pr && J.tool === 'row' ? { count: pr.count, mode: 'tabs', phase: pr.mode === 'tabs' ? !pr.phase : pr.phase } : null) }; dzJtDraw(S); }
/* The hover preview: the edge, and the joint it would get (red when there's no room). */
function dzJtDraw(S) {
  const g = $('#dz-pen', S.el); if (!g) return; const H = S.jhover; if (!H || S.tool !== 'joint') { g.innerHTML = ''; return; }
  const { h, plan } = H, col = plan.err ? '#e5484d' : 'var(--accent)', k = dzPx(S);
  let out = `<line x1="${h.A[0]}" y1="${h.A[1]}" x2="${h.B[0]}" y2="${h.B[1]}" stroke="${col}" stroke-width="3" vector-effect="non-scaling-stroke" opacity=".55"/>`;
  if (plan.pts) out += `<polyline points="${[h.A, ...plan.pts, h.B].map(q => q[0] + ',' + q[1]).join(' ')}" fill="none" stroke="${col}" stroke-dasharray="3 2" vector-effect="non-scaling-stroke" stroke-width="1.4"/>`;
  for (const r of plan.holes) out += `<polygon points="${r.map(q => q[0] + ',' + q[1]).join(' ')}" fill="none" stroke="${col}" stroke-dasharray="3 2" vector-effect="non-scaling-stroke" stroke-width="1.4"/>`;
  g.innerHTML = out;
}
/* Tidy the selected paths (the button): slivers, spikes and nodes in the middle of straight runs. */
function dzJtTidyAll(S) {
  const L = dzObjs(S).filter(o => o.t === 'path'); if (!L.length) return toast('Select the parts to tidy.');
  dzPush(S); let n = 0; const tol = Math.max(0.2, (+dzJoint(S).fit || 0) * 1.01);
  for (const o of L) { for (const s of o.subs) n += dzJtTidy(s, tol, true); dzSetSubs(o, o.subs); }
  if (!n) { S.undo.pop(); return toast('Nothing to tidy.'); } dzChanged(S); toast(`Tidied: ${n} node${n === 1 ? '' : 's'} gone.`, 1800);
}
/* The context bar. */
function dzJointBar(S) {
  const J = dzJoint(S), b = (a, l, on, tip) => `<button type="button" class="dz-tb ${on ? 'on' : ''}" data-a="${a}" data-tip="${tip}">${l}</button>`, sep = '<span class="dz-div"></span>';
  const num = (id, l, v, tip) => `<label class="dz-num" data-tip="${tip}"><span>${l}</span><input inputmode="decimal" id="${id}" value="${v}"></label>`;
  const H = S.jhover, stat = S.jpair ? `<b class="dz-hint" style="color:var(--accent)">Now click the edge it joins.</b>${b('jt-unpair', 'Cancel pair', false, 'Leave the first edge on its own')}`
    : H?.plan && !H.plan.err && J.tool === 'row' ? `<span class="dz-hint">${r2(H.h.L)} mm edge: ${H.plan.count} fingers of ${r2(H.plan.fw)} mm</span>` : `<span class="dz-hint">${J.tool === 'row' ? 'Click a straight edge for a row of fingers.' : 'Click a straight edge where the ' + { tabs: 'tab', sockets: 'socket', slots: 'slot' }[J.mode] + ' goes.'}</span>`;
  return `<span class="dz-lbl">Joint</span>${b('jt-row', 'Row', J.tool === 'row', 'Fingers along a whole straight edge, evenly spaced to fit it')}${b('jt-single', 'Single', J.tool === 'single', 'One tab, socket or slot wherever you click')}${sep}
    ${b('jt-tabs', 'Tabs', J.mode === 'tabs', 'Fingers standing out: for a corner, or to go into sockets')}${b('jt-sockets', 'Sockets', J.mode === 'sockets', 'Cut in, for the tabs of a part in the same plane')}${b('jt-slots', 'Slots', J.mode === 'slots', 'Holes set in from the edge, for a part standing up through this one')}${sep}
    ${num('jt-t', 'Depth', J.t, 'How far a tab stands out: the thickness of the part it meets, in mm')}${num('jt-w', J.tool === 'row' ? 'Finger' : 'Width', J.w, J.tool === 'row' ? 'Roughly how wide each finger is, in mm; nudged to divide the edge exactly' : 'How wide it is, in mm, exactly')}${num('jt-fit', 'Fit', J.fit, 'Clearance at each face, in mm. 0 is a press fit; 0.1 to 0.2 goes together by hand')}
    ${J.mode === 'slots' ? num('jt-inset', 'Inset', J.inset, 'How far in from the edge the slots start, in mm') : ''}
    ${J.tool === 'row' ? sep + b('jt-phase', J.phase ? 'Tab first' : 'Gap first', false, 'Whether the edge starts with a tab or a gap. A pair flips it for you') + b('jt-flush', 'Flush', J.flush !== false, 'Flush ends: an end tab that would stop a sliver short of the corner runs right to it, and slivers too small to cut go') + b('jt-pair', 'Pair', J.pair, 'Pair: after a row, the next edge you click gets the mating row (on), or do each edge on its own (off)') : ''}
    ${b('jt-tidy', 'Tidy', false, 'Clean up the selected parts: slivers, spikes, and nodes in the middle of straight lines')}${sep}${stat}`;
}

/* Kerf test: a comb with slots from the material thickness down by each kerf figure, numbered, and a test tab to try in each. */
async function dzKerfTest(S) {
  const v = await dzForm('Kerf test sheet', [['t', 'Material thickness', 3, 'mm'], ['from', 'Smallest kerf', 0.05, 'mm'], ['step', 'Step', 0.05, 'mm'], ['n', 'How many', 6, '']],
    'Cut it, push the test tab into each slot, and use the kerf printed under the snuggest one.'); if (!v) return;
  const t = Math.max(0.5, v.t || 3), n = Math.max(2, Math.min(12, Math.round(v.n) || 6)), pitch = Math.max(12, t + 8), W = n * pitch + 6, H = 34, x0 = 10, y0 = 10, d = 12;
  let plate = dzCP([[x0, y0], [x0 + W, y0], [x0 + W, y0 + H], [x0, y0 + H]]);
  for (let i = 0; i < n; i++) { const k = (v.from || 0) + i * (v.step || 0.05), sw = Math.max(0.1, t - k), cx = x0 + 3 + pitch * (i + 0.5);
    plate = dzClipOp(plate, dzCP([[cx - sw / 2, y0 - 1], [cx + sw / 2, y0 - 1], [cx + sw / 2, y0 + d], [cx - sw / 2, y0 + d]]), 'diff'); }
  dzPush(S); const ids = [], g = dzId(), P = dzAddPath(S, dzFromC(plate), S.colour, 'Kerf test'); P.g = g; ids.push(P.id);
  for (let i = 0; i < n; i++) { const k = r2((v.from || 0) + i * (v.step || 0.05)), o = { id: dzId(), t: 'text', text: String(k), font: 'Inter', size: 3.5, x: x0 + 3 + pitch * (i + 0.5), y: y0 + 24, w: 0, h: 0, rot: 0, c: '#0000FF', name: 'Label', g };
    dzTextFit(S, o); S.doc.objs.push(o); ids.push(o.id); }
  const tab = dzAddPath(S, [{ z: true, p: [N(x0, y0 + H + 6), N(x0 + 30, y0 + H + 6), N(x0 + 30, y0 + H + 6 + t), N(x0, y0 + H + 6 + t)] }], S.colour, 'Test tab'); ids.push(tab.id);
  S.sel = ids; dzChanged(S); toast('Kerf test made at the top left. The numbers engrave in blue.', 3000);
}

/* Waffle grid: strips that slot into each other halfway, for a lattice box insert or a stand. */
async function dzWaffle(S) {
  const v = await dzForm('Waffle grid', [['w', 'Width', 200, 'mm'], ['d', 'Depth', 150, 'mm'], ['h', 'Height', 40, 'mm'], ['t', 'Material thickness', 3, 'mm'], ['cols', 'Cells across', 4, ''], ['rows', 'Cells deep', 3, '']],
    'Makes the strips laid out flat: the across strips have slots from the top, the deep strips from the bottom.'); if (!v) return;
  const t = Math.max(0.5, v.t || 3), H = Math.max(5, v.h || 40), cols = Math.max(1, Math.round(v.cols) || 4), rows = Math.max(1, Math.round(v.rows) || 3), W = Math.max(20, v.w || 200), D = Math.max(20, v.d || 150);
  const strip = (len, n, fromTop, x, y) => { let s = dzCP([[x, y], [x + len, y], [x + len, y + H], [x, y + H]]);
    for (let i = 1; i < n; i++) { const cx = x + len * i / n; s = dzClipOp(s, dzCP(fromTop ? [[cx - t / 2, y - 1], [cx + t / 2, y - 1], [cx + t / 2, y + H / 2], [cx - t / 2, y + H / 2]] : [[cx - t / 2, y + H / 2], [cx + t / 2, y + H / 2], [cx + t / 2, y + H + 1], [cx - t / 2, y + H + 1]]), 'diff'); }
    return dzFromC(s); };
  dzPush(S); const ids = [], gap = 4; let y = 10;
  for (let i = 0; i < rows - 1; i++, y += H + gap) ids.push(dzAddPath(S, strip(W, cols, true, 10, y), S.colour, 'Waffle across').id);
  for (let i = 0; i < cols - 1; i++, y += H + gap) ids.push(dzAddPath(S, strip(D, rows, false, 10, y), S.colour, 'Waffle deep').id);
  if (!ids.length) { S.undo.pop(); return toast('Use two or more cells one way.'); }
  S.sel = ids; dzChanged(S); if (y > S.rec.sheet_h || W + 10 > S.rec.sheet_w) toast('Some strips run off the sheet. Try Pack.', 3000);
}

/* Split: the closed shape at the back is cut in two along the line selected with it, with an optional key so the halves lock. */
async function dzSplit(S, L) {
  const line = L.find(o => o.t === 'line' || (o.t === 'path' && o.subs.length === 1 && o.subs[0].p.length === 2 && !o.subs[0].z)), part = L.find(o => o !== line && dzClosed(o).length);
  if (!line || !part) return toast('Select a closed shape and a straight line across it.', 3000);
  const v = await dzForm('Split', [['key', 'Key', [['none', 'Straight cut'], ['dove', 'Dovetail'], ['jig', 'Jigsaw']], 'select'], ['size', 'Key size', 12, 'mm']], 'The key sits in the middle of the line, so the two halves lock together.'); if (!v) return;
  const s = dzToSubs(line)[0].p, A = s[0], B = s[1], len = Math.hypot(B[0] - A[0], B[1] - A[1]); if (len < 1) return;
  const u = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], n = [-u[1], u[0]], R = 1e4, m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], k = Math.max(2, v.size || 12);
  const at = (a, b) => [m[0] + u[0] * a + n[0] * b, m[1] + u[1] * a + n[1] * b];
  let half = dzCP([at(-R, 0), at(R, 0), at(R, R), at(-R, R)]);
  if (dzForm.last.key === 'dove') half = dzClipOp(half, dzCP([at(-k * 0.35, 0.01), at(k * 0.35, 0.01), at(k * 0.55, -k * 0.6), at(-k * 0.55, -k * 0.6)]), 'union');
  if (dzForm.last.key === 'jig') { const r = k * 0.32, c = at(0, -k * 0.45), circ = []; for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI; circ.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
    half = dzClipOp(dzClipOp(half, dzCP(circ), 'union'), dzCP([at(-r * 0.55, 0.01), at(r * 0.55, 0.01), at(r * 0.55, -k * 0.45), at(-r * 0.55, -k * 0.45)]), 'union'); }
  const base = dzToC(dzClosed(part)), one = dzFromC(dzClipOp(base, half, 'int')), two = dzFromC(dzClipOp(base, half, 'diff'));
  if (!one.length || !two.length) return toast('The line has to cross the shape.');
  dzPush(S); const i = S.doc.objs.indexOf(part); S.doc.objs = S.doc.objs.filter(o => o !== part && o !== line);
  const a = { id: dzId(), t: 'path', c: part.c }, b = { id: dzId(), t: 'path', c: part.c }; dzSetSubs(a, one); dzSetSubs(b, two); S.doc.objs.splice(Math.min(i, S.doc.objs.length), 0, a, b);
  S.sel = [a.id, b.id]; dzChanged(S);
}

/* Overlapping straight lines (one on top of another, partly or fully) become one, so the laser doesn't cut the same place twice. */
function dzMergeLines(S, L) {
  const segs = L.filter(o => o.t === 'line' || (o.t === 'path' && o.subs.length === 1 && o.subs[0].p.length === 2 && !o.subs[0].z && o.subs[0].p.every(n => n[2] === n[0] && n[3] === n[1] && n[4] === n[0] && n[5] === n[1])))
    .map(o => { const p = dzToSubs(o)[0].p; return { o, a: [p[0][0], p[0][1]], b: [p[1][0], p[1][1]] }; });
  const used = new Set(); let merged = 0;
  for (const s of segs) { if (used.has(s)) continue; const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); if (len < 0.01) continue; const u = [(s.b[0] - s.a[0]) / len, (s.b[1] - s.a[1]) / len];
    const off = (q) => (q[0] - s.a[0]) * -u[1] + (q[1] - s.a[1]) * u[0], along = (q) => (q[0] - s.a[0]) * u[0] + (q[1] - s.a[1]) * u[1];
    let lo = 0, hi = len, grew = true; const run = [s];
    while (grew) { grew = false; for (const q of segs) { if (used.has(q) || run.includes(q) || q.o.c !== s.o.c) continue;
      if (Math.abs(off(q.a)) > 0.02 || Math.abs(off(q.b)) > 0.02) continue; const t0 = Math.min(along(q.a), along(q.b)), t1 = Math.max(along(q.a), along(q.b));
      if (t1 < lo - 0.01 || t0 > hi + 0.01) continue; lo = Math.min(lo, t0); hi = Math.max(hi, t1); run.push(q); grew = true; } }
    if (run.length < 2) continue; run.forEach(q => used.add(q)); merged += run.length - 1;
    const r = { id: s.o.id, t: 'path', c: s.o.c, g: s.o.g }; dzSetSubs(r, [{ z: false, p: [N(r2(s.a[0] + u[0] * lo), r2(s.a[1] + u[1] * lo)), N(r2(s.a[0] + u[0] * hi), r2(s.a[1] + u[1] * hi))] }]);
    S.doc.objs[S.doc.objs.indexOf(s.o)] = r; S.doc.objs = S.doc.objs.filter(o => !run.slice(1).some(q => q.o === o)); }
  return merged;
}
