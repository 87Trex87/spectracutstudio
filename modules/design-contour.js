'use strict';
/* Contour tool, following FormaThing's (modelled on Affinity Designer 2). Moves a whole outline out or in by one
   width: more than 0 grows it, less than 0 shrinks it, and holes go the other way so a ring gets thicker as it grows.
   Drag across the board (right grows, left shrinks; Shift for whole millimetres) or type the width, and a dashed
   outline shows the result until Apply (or Enter) makes it real.
     Round   outside corners come out as arcs of the width
     Miter   outside corners stay sharp, until the miter limit cuts them off
     Bevel   outside corners cut off flat
   An open path (a pencil stroke, a line) is given the width either side and comes back as a closed outline. Shrink
   far enough and a shape vanishes; the bar says so before it happens. Keep original adds the contour as a new shape
   and leaves the one it came from alone. The result is fitted back into curves the node tool can edit. */
const DZ_CT_JOINS = [['round', 'Round', 'Outside corners come out rounded'], ['miter', 'Miter', 'Outside corners stay sharp, up to the miter limit'], ['bevel', 'Bevel', 'Outside corners cut off flat']];
const dzCtOpt = (S) => { S.doc.board ||= {}; return S.doc.board.contour = { d: 2, join: 'round', miter: 4, keep: false, ...(S.doc.board.contour || {}) }; };
const dzCtObjs = (S) => dzObjs(S).filter(o => !o.lock && !['text', 'image', 'svg'].includes(o.t) && dzToSubs(o)?.length);
/* The outline of o moved by the width: sub-paths in sheet mm, or [] when nothing is left. */
function dzCtSubs(o, opt) {
  const C = ClipperLib, d = +opt.d || 0, subs = dzToSubs(o), closed = [], open = [];
  for (const s of subs) { const f = dzFlatten([s], 0.01)[0]; if (f && f.pts.length > 1) (s.z ? closed : open).push(f.pts); }
  const jt = opt.join === 'miter' ? C.JoinType.jtMiter : opt.join === 'bevel' ? C.JoinType.jtSquare : C.JoinType.jtRound, miter = Math.max(2, +opt.miter || 4), arc = 0.005 * DZ_CS, parts = [];
  if (closed.length) { const c = new C.Clipper(), norm = new C.Paths(); c.AddPaths(dzToC(closed.map(pts => ({ pts }))), C.PolyType.ptSubject, true);
    c.Execute(C.ClipType.ctUnion, norm, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftEvenOdd);   /* even-odd, so a hole is known to be a hole */
    if (norm.length) { if (!d) parts.push(norm); else { const co = new C.ClipperOffset(miter, arc), out = new C.Paths(); co.AddPaths(norm, jt, C.EndType.etClosedPolygon); co.Execute(out, d * DZ_CS); if (out.length) parts.push(out); } } }
  if (open.length && Math.abs(d) > 0) { const co = new C.ClipperOffset(miter, arc), out = new C.Paths();
    co.AddPaths(open.map(pts => pts.map(([x, y]) => ({ X: Math.round(x * DZ_CS), Y: Math.round(y * DZ_CS) }))), jt, opt.join === 'round' ? C.EndType.etOpenRound : C.EndType.etOpenButt);
    co.Execute(out, Math.abs(d) * DZ_CS); if (out.length) parts.push(out); }
  if (!parts.length) return [];
  let res = parts[0]; if (parts.length > 1) { const c = new C.Clipper(); res = new C.Paths(); parts.forEach(g => c.AddPaths(g, C.PolyType.ptSubject, true)); c.Execute(C.ClipType.ctUnion, res, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); }
  return dzFromC(C.Clipper.CleanPolygons(res, 0.002 * DZ_CS));
}
/* Worked out once per change, not on every frame of a drag. */
let dzCtCache = { key: '', map: null };
function dzCtResults(S) {
  if (typeof ClipperLib === 'undefined') return null; const L = dzCtObjs(S), O = dzCtOpt(S), key = JSON.stringify([O.d, O.join, O.miter, L]);
  if (dzCtCache.key === key) return dzCtCache.map; const map = new Map(); for (const o of L) map.set(o.id, dzCtSubs(o, O)); dzCtCache = { key, map }; return map;
}
function dzCtStat(S) {
  const L = dzCtObjs(S), O = dzCtOpt(S), d = +O.d || 0; if (!L.length) return 'Select a shape, then drag across the board or type a width.';
  if (!d) return 'Set a width: more than 0 grows, less than 0 shrinks.'; const map = dzCtResults(S); if (!map) return 'The shape tools didn\'t load. Reload the app.';
  const gone = L.filter(o => !map.get(o.id)?.length).length, open = L.filter(o => dzToSubs(o).some(s => !s.z)).length;
  if (gone === L.length) return `Shrunk ${r2(Math.abs(d))} mm there is nothing left. Try a smaller width.`;
  let t; if (L.length === 1 && !gone) { const a = dzBounds(L[0]), b = dzSubsBox(map.get(L[0].id)); t = `${r2(a.w)} × ${r2(a.h)} → ${r2(b.w)} × ${r2(b.h)} mm`; }
  else t = `${L.length - gone} shape${L.length - gone === 1 ? '' : 's'} ${d > 0 ? 'grown' : 'shrunk'} by ${r2(Math.abs(d))} mm`;
  if (gone) t += `, ${gone} would vanish (shrunk past nothing)`; if (open) t += `, ${open === 1 ? 'an open path' : open + ' open paths'} given the width either side`;
  return t;
}
/* The dashed preview, and the readout. */
function dzCtDraw(S) {
  const g = $('#dz-pen', S.el); if (!g || S.tool !== 'contour') return; const map = dzCtResults(S), d = +dzCtOpt(S).d;
  g.innerHTML = !map || !d ? '' : [...map.values()].filter(s => s.length).map(subs => `<path d="${dzPathD(subs)}" fill="rgba(232,154,69,.10)" fill-rule="evenodd" stroke="var(--accent)" stroke-dasharray="5 4" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join('');
  const st = $('#ct-stat', S.el); if (st) st.textContent = dzCtStat(S); const inp = $('#ct-d', S.el); if (inp && document.activeElement !== inp) inp.value = r2(d);
}
function dzCtApply(S) {
  const L = dzCtObjs(S), O = dzCtOpt(S); if (!L.length) return toast('Select a shape to contour first.'); if (!(+O.d)) return toast('Set a width first.');
  if (typeof ClipperLib === 'undefined') return toast('The shape tools didn\'t load. Reload the app.');
  const map = dzCtResults(S), made = []; let gone = 0; dzPush(S);
  for (const o of L) { const subs = map.get(o.id); if (!subs?.length) { gone++; continue; }
    const p = { id: O.keep ? dzId() : o.id, t: 'path', c: o.c, ...(o.g && !O.keep ? { g: o.g } : {}), ...(o.name ? { name: o.name + (O.keep ? ' contour' : '') } : O.keep ? { name: 'Contour' } : {}) }; dzSetSubs(p, subs);
    const i = S.doc.objs.indexOf(o); if (O.keep) S.doc.objs.splice(i + 1, 0, p); else S.doc.objs[i] = p; made.push(p.id); }
  if (!made.length) { S.undo.pop(); return toast('Shrunk that far there is nothing left. Try a smaller width.'); }
  S.sel = made; dzCtCache.key = ''; dzChanged(S);
  toast(`${made.length === 1 ? 'Shape' : made.length + ' shapes'} ${+O.d > 0 ? 'grown' : 'shrunk'} by ${r2(Math.abs(+O.d))} mm${O.keep ? ', original kept' : ''}${gone ? `, ${gone} left alone (shrunk past nothing)` : ''}.`, 2400);
}
/* Pointer: a shape clicked is chosen (Shift adds); the drag that follows sets the width. Nothing clicked lets go. */
function dzCtDown(S, e, p, ctx) {
  if (!ctx.g) { ctx.select([]); return null; }
  const id = ctx.g.dataset.id; if (dzMod(S, e, 'shift')) ctx.select(S.sel.includes(id) ? S.sel : [...S.sel, id]); else if (!S.sel.includes(id)) ctx.select(dzGroupIds(S, id));
  return { contour: true, p0: p, x0: e.clientX, d0: +dzCtOpt(S).d || 0 };
}
function dzCtMove(S, e, p, d) {
  const O = dzCtOpt(S), step = dzMod(S, e, 'shift') ? 1 : 0.1; O.d = Math.round(Math.round((d.d0 + (e.clientX - d.x0) * dzPx(S)) / step) * step * 1e4) / 1e4; dzCtDraw(S);
}
function dzCtUp(S, d) { if (d.moved) dzSave(S); dzCtDraw(S); }
function dzCtKey(S, e, k) { if (S.tool !== 'contour') return false; if (k === 'enter') { dzCtApply(S); return true; } return false; }
function dzCtBar(S) {
  const O = dzCtOpt(S), b = (a, l, on, tip) => `<button type="button" class="dz-tb ${on ? 'on' : ''}" data-a="${a}" data-tip="${tip}">${l}</button>`;
  return `<span class="dz-lbl">Contour</span><label class="dz-num" data-tip="How far the outline moves, in mm. A minus number shrinks it"><span>Width</span><input inputmode="decimal" id="ct-d" value="${r2(+O.d || 0)}"></label>${b('ct-flip', '±', false, 'Swap between growing and shrinking by the same amount')}<span class="dz-div"></span>
    ${DZ_CT_JOINS.map(([k, l, t]) => b('ct-' + k, l, O.join === k, t)).join('')}${O.join === 'miter' ? `<label class="dz-num" data-tip="How far a sharp corner may reach, as a multiple of the width, before it is cut off flat"><span>Limit</span><input inputmode="decimal" id="ct-miter" value="${O.miter}"></label>` : ''}<span class="dz-div"></span>
    <label class="dz-chk" data-tip="Add the contour as a new shape and leave the original as it is"><input type="checkbox" id="ct-keep" ${O.keep ? 'checked' : ''}><span>Keep original</span></label>
    ${b('ct-apply', 'Apply', true, 'Make the dashed outline real (Enter)')}<span class="dz-div"></span><span class="dz-hint" id="ct-stat">${dzCtStat(S)}</span>`;
}
