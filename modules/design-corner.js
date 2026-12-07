'use strict';
/* Corner tool, following FormaThing's (modelled on Affinity Designer 2).
   Pick corners: click one, Shift + click for more, or pick none and every corner of the selected shapes is taken
   (Ctrl+A picks them all, Esc lets go). Choose what they become and the size; a dashed outline shows the result
   until Apply (or Enter) makes it real. Or drag a corner: the size follows the pointer, and letting go applies it.
     Rounded   an arc of that radius, touching both edges
     Concave   an arc cut in, centred on the corner
     Straight  the corner cut off flat (a chamfer)
     Inset     a square-sided notch
   For Rounded the size is the radius; for the rest it is how far along each edge the cut starts. No cut runs past
   half way along either edge, so neighbouring corners never cross: a size too big for its corner is made smaller
   and the bar says so. A corner with a curve beside it is left alone. Rectangles, polygons and stars work too;
   they become paths when the corners are cut. */
const DZ_CN_TYPES = [['round', 'Rounded', 'An arc of this radius, touching both edges'], ['concave', 'Concave', 'An arc cut in, centred on the corner'],
  ['straight', 'Straight', 'The corner cut off flat (a chamfer)'], ['inset', 'Inset', 'A square-sided notch cut into the corner']];
const dzCnOpt = (S) => { S.doc.board ||= {}; return S.doc.board.corner = { type: 'round', r: 3, ...(S.doc.board.corner || {}) }; };
const dzCnObjs = (S) => dzObjs(S).filter(o => !o.lock && !['text', 'image', 'svg', 'line'].includes(o.t) && dzToSubs(o));
const dzCnKey = (id, si, i) => id + '|' + si + ',' + i;
const dzCnUnit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
/* What corner i of sub si becomes: { pts (nodes), clamped, d } or { skip }. */
function dzCnPlan(s, i, type, r) {
  const n = s.p.length; if (n < 3 || (!s.z && (i === 0 || i === n - 1))) return null;
  const A = s.p[(i - 1 + n) % n], B = s.p[i], C = s.p[(i + 1) % n];
  if (B[2] !== B[0] || B[3] !== B[1] || B[4] !== B[0] || B[5] !== B[1] || A[4] !== A[0] || A[5] !== A[1] || C[2] !== C[0] || C[3] !== C[1]) return { skip: 'curve' };
  const l1 = Math.hypot(A[0] - B[0], A[1] - B[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]); if (l1 < 1e-6 || l2 < 1e-6) return { skip: 'short' };
  const u1 = [(A[0] - B[0]) / l1, (A[1] - B[1]) / l1], u2 = [(C[0] - B[0]) / l2, (C[1] - B[1]) / l2], dot = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])), th = Math.acos(dot);
  if (th > Math.PI - 0.01 || th < 0.01) return { skip: 'straight' }; if (!(r > 0)) return { skip: 'zero' };
  let d = type === 'round' ? r / Math.tan(th / 2) : r, clamped = false; const lim = Math.min(l1, l2) / 2; if (d > lim + 1e-9) { d = lim; clamped = true; }
  const P1 = [B[0] + u1[0] * d, B[1] + u1[1] * d], P2 = [B[0] + u2[0] * d, B[1] + u2[1] * d]; let pts;
  if (type === 'round') { const k = 4 / 3 * Math.tan((Math.PI - th) / 4) * d * Math.tan(th / 2);
    pts = [[P1[0], P1[1], P1[0], P1[1], P1[0] - u1[0] * k, P1[1] - u1[1] * k, 0], [P2[0], P2[1], P2[0] - u2[0] * k, P2[1] - u2[1] * k, P2[0], P2[1], 0]]; }
  else if (type === 'concave') { const k = 4 / 3 * Math.tan(th / 4) * d, v1 = dzCnUnit(u2[0] - dot * u1[0], u2[1] - dot * u1[1]), v2 = dzCnUnit(u1[0] - dot * u2[0], u1[1] - dot * u2[1]);
    pts = [[P1[0], P1[1], P1[0], P1[1], P1[0] + v1[0] * k, P1[1] + v1[1] * k, 0], [P2[0], P2[1], P2[0] + v2[0] * k, P2[1] + v2[1] * k, P2[0], P2[1], 0]]; }
  else if (type === 'inset') pts = [N(...P1), N(B[0] + (u1[0] + u2[0]) * d, B[1] + (u1[1] + u2[1]) * d), N(...P2)];
  else pts = [N(...P1), N(...P2)];
  return { pts: pts.map(q => q.map((v, j) => j < 6 ? r2(v) : v)), clamped, d, bis: dzCnUnit(u1[0] + u2[0], u1[1] + u2[1]), th };
}
/* Every corner to cut (the picked ones, or all of them on the selected shapes), planned on copies:
   { count, skipped, clamped, subs: Map(id -> new subs) }. */
function dzCnRun(S, opt) {
  const O = dzCnOpt(S), type = opt?.type || O.type, r = opt?.r ?? O.r, pick = S.cpick || new Set(), out = new Map(); let count = 0, skipped = 0, clamped = 0;
  for (const o of dzCnObjs(S)) { const subs = dzToSubs(o), mine = [...pick].filter(k => k.startsWith(o.id + '|'));
    if (pick.size && !mine.length) continue;
    const want = mine.length ? mine.map(k => k.split('|')[1].split(',').map(Number)) : subs.flatMap((s, si) => s.p.map((_, i) => [si, i]));
    const plans = []; for (const [si, i] of want) { const s = subs[si]; if (!s?.p[i]) continue; const pl = dzCnPlan(s, i, type, r); if (!pl) continue;
      if (pl.skip) { if (pl.skip === 'curve' || pl.skip === 'short') skipped++; continue; } if (pl.clamped) clamped++; plans.push([si, i, pl]); }
    if (!plans.length) continue; plans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    for (const [si, i, pl] of plans) subs[si].p.splice(i, 1, ...pl.pts); out.set(o.id, subs); count += plans.length; }
  return { count, skipped, clamped, subs: out };
}
function dzCnApply(S, opt) {
  const res = dzCnRun(S, opt), O = dzCnOpt(S);
  if (!res.count) return toast(res.skipped ? 'Those corners sit beside a curve: only corners between straight edges can be cut.' : !(O.r > 0) ? 'Set a size first.' : dzCnObjs(S).length ? 'No corners to cut there.' : 'Select a shape first.', 2600);
  dzPush(S);
  for (const [id, subs] of res.subs) { const i = S.doc.objs.findIndex(x => x.id === id), o = S.doc.objs[i]; if (i < 0) continue;
    const p = { id: o.id, t: 'path', c: o.c, ...(o.g ? { g: o.g } : {}), ...(o.name ? { name: o.name } : {}) }; dzSetSubs(p, subs); S.doc.objs[i] = p; }
  S.cpick = new Set(); dzChanged(S);
  toast(`${res.count} corner${res.count === 1 ? '' : 's'} ${DZ_CN_TYPES.find(t => t[0] === (opt?.type || O.type))[1].toLowerCase()}${res.clamped ? `, ${res.clamped} made smaller to fit` : ''}${res.skipped ? `, ${res.skipped} beside a curve left alone` : ''}.`, 2400);
}
/* The corners of the selected shapes, as handles: squares, filled when picked. */
function dzCnHandles(S, k) {
  const hs = 7 * k, pick = S.cpick || new Set(); let out = '';
  for (const o of dzCnObjs(S)) { const subs = dzToSubs(o); out += `<path class="dz-sel" d="${dzPathD(subs)}" fill="none"/>`;
    subs.forEach((s, si) => s.p.forEach((n, i) => { const pl = dzCnPlan(s, i, 'straight', 1); if (!pl || pl.skip === 'straight' || pl.skip === 'short') return;
      const on = pick.has(dzCnKey(o.id, si, i)), off = pl.skip === 'curve';
      out += `<rect class="dz-hd node ${on ? 'on' : ''} ${off ? 'off' : ''}" data-cn="${dzCnKey(o.id, si, i)}" x="${n[0] - hs / 2}" y="${n[1] - hs / 2}" width="${hs}" height="${hs}"/>`; })); }
  return out;
}
/* The dashed preview of what Apply will make. */
function dzCnDraw(S) {
  const g = $('#dz-pen', S.el); if (!g || S.tool !== 'corner') return; const res = dzCnRun(S, S.cdrag ? { r: S.cdrag.r } : null);
  g.innerHTML = [...res.subs.values()].map(subs => `<path d="${dzPathD(subs)}" fill="rgba(232,154,69,.10)" fill-rule="evenodd" stroke="var(--accent)" stroke-dasharray="5 4" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('');
  const st = $('#cn-stat', S.el); if (st) st.textContent = dzCnStat(S, res);
}
function dzCnStat(S, res = dzCnRun(S)) {
  const picked = S.cpick?.size || 0; if (!dzCnObjs(S).length) return 'Select a shape, then click its corners, or leave them all.';
  if (!res.count) return res.skipped ? 'Those corners sit beside a curve, so they can\'t be cut.' : !(dzCnOpt(S).r > 0) ? 'Set a size.' : 'No corners there.';
  return `${res.count} corner${res.count === 1 ? '' : 's'} ${picked ? 'picked' : 'on the selection'}${res.clamped ? `, ${res.clamped} made smaller to fit` : ''}${res.skipped ? `, ${res.skipped} beside a curve left alone` : ''}`;
}
/* Pointer down in the corner tool; returns a drag or null. */
function dzCnDown(S, e, p, ctx) {
  const c = e.target.closest('[data-cn]');
  if (c) { const key = c.dataset.cn, add = dzMod(S, e, 'shift') || dzMod(S, e, 'ctrl'); S.cpick ||= new Set();
    if (add) S.cpick.has(key) ? S.cpick.delete(key) : S.cpick.add(key); else if (!S.cpick.has(key)) S.cpick = new Set([key]);
    dzHandles(S); dzPanel(S); const [id, rest] = key.split('|'), [si, i] = rest.split(',').map(Number), o = S.doc.objs.find(x => x.id === id), s = dzToSubs(o)[si], n = s.p[i];
    const pl = dzCnPlan(s, i, 'straight', 1); return pl?.bis ? { corner: true, p0: p, n, bis: pl.bis, th: pl.th, wasOnly: !add } : null; }
  if (ctx.g) { const id = ctx.g.dataset.id, add = dzMod(S, e, 'shift'); S.cpick = new Set(); ctx.select(add ? (S.sel.includes(id) ? S.sel.filter(x => x !== id) : [...S.sel, id]) : dzGroupIds(S, id)); return null; }
  if (S.cpick?.size) { S.cpick = new Set(); dzHandles(S); dzPanel(S); return null; }
  ctx.select([]); return null;
}
/* Dragging a corner: how far in along the middle of the corner sets the size, live. */
function dzCnMove(S, e, p, d) {
  const O = dzCnOpt(S), t = Math.max(0, (p.x - d.n[0]) * d.bis[0] + (p.y - d.n[1]) * d.bis[1]), h = Math.sin(d.th / 2);
  /* t is how far in from the corner the pointer is. A rounded corner's arc passes r/sin(th/2) - r in, so r = t*h/(1-h);
     a chamfer's middle is d*cos(th/2) in, so d = t/cos(th/2). Either way the cut passes under the pointer. */
  let r = O.type === 'round' ? t * h / Math.max(0.05, 1 - h) : t / Math.max(0.2, Math.cos(d.th / 2)); r = Math.max(0, Math.round(r * 10) / 10);
  if (!dzMod(S, e, 'alt')) r = Math.round(r * 2) / 2;   /* half-millimetre steps unless Alt */
  S.cdrag = { r }; const inp = $('#cn-r', S.el); if (inp) inp.value = r; dzCnDraw(S);
}
function dzCnUp(S, d) { const r = S.cdrag?.r; S.cdrag = null; if (!d.moved || !(r > 0)) return dzCnDraw(S); dzCnOpt(S).r = r; dzCnApply(S); }
function dzCnKeyDown(S, e, k) {
  if (S.tool !== 'corner') return false; const c = e.ctrlKey || e.metaKey;
  if (k === 'enter') { dzCnApply(S); return true; }
  if (c && k === 'a') { S.cpick = new Set(); for (const o of dzCnObjs(S)) dzToSubs(o).forEach((s, si) => s.p.forEach((_, i) => { const pl = dzCnPlan(s, i, 'straight', 1); if (pl && !pl.skip) S.cpick.add(dzCnKey(o.id, si, i)); })); dzHandles(S); dzPanel(S); return true; }
  if (k === 'escape' && S.cpick?.size) { S.cpick = new Set(); dzHandles(S); dzPanel(S); return true; }
  return false;
}
function dzCnBar(S) {
  const O = dzCnOpt(S), round = O.type === 'round';
  return `<span class="dz-lbl">Corners</span>${DZ_CN_TYPES.map(([k, l, t]) => `<button type="button" class="dz-tb ${O.type === k ? 'on' : ''}" data-a="cn-${k}" data-tip="${t}">${l}</button>`).join('')}<span class="dz-div"></span>
    <label class="dz-num" data-tip="${round ? 'Radius of the rounded corner, in mm' : 'How far along each edge the cut starts, in mm'}"><span>${round ? 'Radius' : 'Size'}</span><input inputmode="decimal" id="cn-r" value="${O.r}"></label>
    <button type="button" class="dz-tb" data-a="cn-all" data-tip="Pick every corner (Ctrl+A)">All</button><button type="button" class="dz-tb" data-a="cn-none" data-tip="Let go of the picked corners: then every corner is cut (Esc)">None</button>
    <button type="button" class="dz-tb on" data-a="cn-apply" data-tip="Cut the corners as the dashed outline shows (Enter)">Apply</button><span class="dz-div"></span><span class="dz-hint" id="cn-stat">${dzCnStat(S)}</span>`;
}
