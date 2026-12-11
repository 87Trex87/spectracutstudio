'use strict';
/* Split tool, following FormaThing's: a shape too big for the machine's bed is cut in two along a line, and the two
   halves are keyed so they lock back together. Drag the line across the board (Shift keeps it to 15 degree steps); it
   cuts every shape it crosses, or only the selected ones when some are selected. Along it, wherever it runs through
   solid material, keys are spaced evenly:
     Dovetail  a flared key, wider at its end than its root
     Jigsaw    a round knob on a narrow neck
     Finger    square fingers, every other one turned the other way, like a finger joint across the cut
     Flat      a straight cut with no keys, to be glued
   A key is only put where it has wood all round it; one that would run into a hole or off an edge is left out, and
   the preview shows it in red. Alternate turns every other key the other way, so the pieces cannot be pulled apart
   either way. The fit is split between the halves, so the two go together with exactly that clearance.

   In Assemble the halves come in joined: a split belt holds the second half flat beside the first, just as they lay
   on the board, so a split part still folds as one. Deleting that belt separates them. Belts the shape had before
   move to whichever half now holds that edge. */
const DZ_SP_STYLES = [['dovetail', 'Dovetail', 'A flared key, wider at its end than its root: locks in the plane of the part'], ['jigsaw', 'Jigsaw', 'A round knob on a narrow neck, like a jigsaw piece'],
  ['finger', 'Finger', 'Square fingers across the cut, every other one the other way, like a finger joint'], ['plain', 'Flat', 'A straight cut with no keys: to be glued or held by something else']];
const dzSpOpt = (S) => { S.doc.board ||= {}; return S.doc.board.split = { style: 'dovetail', size: '', count: '', fit: 0, alt: true, flip: false, ...(S.doc.board.split || {}) }; };
const dzSpT = (S) => +S.doc.asm?.T || 3;
const dzSpDims = (o, T) => { const s = +o.size > 0 ? +o.size : Math.max(8, Math.min(20, 3 * (+T || 3))); return { s, r: s / 2, neck: s * 0.55, depth: s * 1.05, flare: Math.tan(14 * Math.PI / 180) * s * 0.9 }; };
/* one key, as [t along the line, depth into its side], root to root */
function dzSpKey(style, d) {
  if (style === 'dovetail') { const b = d.s * 0.7, h = d.s * 0.9; return [[-b / 2, 0], [-b / 2 - d.flare, h], [b / 2 + d.flare, h], [b / 2, 0]]; }
  if (style === 'finger') { const b = d.s, h = d.s * 0.8; return [[-b / 2, 0], [-b / 2, h], [b / 2, h], [b / 2, 0]]; }
  const a = d.neck / 2, r = d.r, hc = d.depth - r, q = Math.sqrt(Math.max(0, r * r - a * a)), tL = Math.atan2(-q, -a), tR = Math.atan2(-q, a), n = 28, out = [[-a, 0], [-a, hc - q]];
  for (let i = 1; i < n; i++) { const th = tL + ((tR - 2 * Math.PI) - tL) * i / n; out.push([r * Math.cos(th), hc + r * Math.sin(th)]); }
  out.push([a, hc - q], [a, 0]); return out; }
const dzSpKeyW = (style, d) => style === 'dovetail' ? d.s * 0.7 + 2 * d.flare : d.s;
const dzSpC = (rings) => rings.map(r => r.map(q => ({ X: Math.round(q.x * DZ_CS), Y: Math.round(q.y * DZ_CS) })));
function dzSpExec(type, subj, clip) { const C = ClipperLib, c = new C.Clipper(), out = new C.Paths(); c.AddPaths(subj, C.PolyType.ptSubject, true); if (clip?.length) c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute(type, out, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftNonZero); return out; }
function dzSpGrow(paths, d) { if (Math.abs(d) < 1e-9) return paths; const C = ClipperLib, co = new C.ClipperOffset(2, 0.02 * DZ_CS), out = new C.Paths(); co.AddPaths(paths, C.JoinType.jtRound, C.EndType.etClosedPolygon); co.Execute(out, d * DZ_CS); return out; }
/* Split rings ({x,y}, sheet mm) along A-B: the keys, the cut's path, and (unless preview) each side's Clipper paths */
function dzSpRings(rings, A, B, o, T, preview) { const C = ClipperLib, L0 = Math.hypot(B.x - A.x, B.y - A.y); if (L0 < 0.5) return { error: 'Draw the line longer.' };
  const d = { x: (B.x - A.x) / L0, y: (B.y - A.y) / L0 }, n = { x: -d.y, y: d.x }, TS = (p) => ({ t: (p.x - A.x) * d.x + (p.y - A.y) * d.y, s: (p.x - A.x) * n.x + (p.y - A.y) * n.y }), W = (t, s) => ({ x: A.x + d.x * t + n.x * s, y: A.y + d.y * t + n.y * s });
  let tmin = Infinity, tmax = -Infinity, smin = Infinity, smax = -Infinity; const cross = [];
  for (const r of rings) for (let i = 0; i < r.length; i++) { const p = TS(r[i]), q = TS(r[(i + 1) % r.length]); tmin = Math.min(tmin, p.t); tmax = Math.max(tmax, p.t); smin = Math.min(smin, p.s); smax = Math.max(smax, p.s);
    if ((p.s > 0) !== (q.s > 0)) cross.push(p.t + (q.t - p.t) * (0 - p.s) / (q.s - p.s)); }
  if (!(smin < 0 && smax > 0) || cross.length < 2) return { error: 'The line does not cross the shape.' };
  cross.sort((a, b) => a - b); const spans = []; for (let i = 0; i + 1 < cross.length; i += 2) if (cross[i + 1] - cross[i] > 0.2) spans.push([cross[i], cross[i + 1]]);
  /* only a shape the line as drawn reaches is cut: it then goes right through */
  if (!spans.some(([a, b]) => b > 0 && a < L0)) return { error: 'The line does not reach the shape.' };
  const style = DZ_SP_STYLES.some(q => q[0] === o.style) ? o.style : 'dovetail', dm = dzSpDims(o, T), fit = Math.max(0, +o.fit || 0), margin = Math.max(1.2, dm.s * 0.15), foot = dzSpKeyW(style, dm) + 2 * margin, path = dzSpKey(style, dm);
  const want = +o.count > 0 ? Math.round(+o.count) : 0, keys = [];
  if (style !== 'plain') for (const [t0, t1] of spans) { const len = t1 - t0; let k = want || Math.max(1, Math.floor(len / Math.max((style === 'finger' ? 2 : 3) * dm.s, style === 'finger' ? 20 : 40)));
    if (style === 'finger') { k = want || Math.max(1, Math.floor(len / (2 * dm.s))); while (k > 0 && len < k * (dm.s + 2 * margin)) k--; } else while (k > 0 && len < k * foot) k--;
    for (let i = 0; i < k; i++) keys.push({ t: t0 + len * (i + 0.5) / k }); }
  keys.sort((a, b) => a.t - b.t);
  const shape = dzSpExec(C.ClipType.ctUnion, dzSpC(rings), []);
  keys.forEach((k, i) => { k.side = (((o.alt || style === 'finger') && i % 2) ? -1 : 1) * (o.flip ? -1 : 1); k.pts = path.map(([u, v]) => W(k.t + u, k.side * v));
    const out = dzSpExec(C.ClipType.ctDifference, dzSpGrow(dzSpC([k.pts]), margin), shape); let a = 0; for (const q of out) a += Math.abs(C.Clipper.Area(q)); k.ok = a / (DZ_CS * DZ_CS) < 0.01; });
  const used = keys.filter(k => k.ok), prof = [{ t: tmin - 5, s: 0 }]; for (const k of used) for (const [u, v] of path) prof.push({ t: k.t + u, s: k.side * v }); prof.push({ t: tmax + 5, s: 0 });
  const line = prof.map(q => W(q.t, q.s)), res = { keys, used: used.length, line, d, n }; if (preview) return res;
  const side = dzSpC([line.concat([W(tmax + 5, smax + 5), W(tmin - 5, smax + 5)])]);
  res.a = dzSpExec(C.ClipType.ctIntersection, shape, dzSpGrow(side, -fit / 2)); res.b = dzSpExec(C.ClipType.ctDifference, shape, dzSpGrow(side, fit / 2)); return res; }
const dzSpRingsOf = (o) => dzFlatten(dzToSubs(o).filter(s => s.z), 0.02).map(f => f.pts.map(([x, y]) => ({ x, y })));
function dzSpTargets(S) { const L = S.splitLine; if (!L) return []; const pick = S.sel?.length ? new Set(S.sel) : null;
  return (S.doc.objs || []).filter(o => !o.lock && !['text', 'image', 'svg'].includes(o.t) && (!pick || pick.has(o.id)) && dzToSubs(o)?.some(s => s.z)); }
function dzSpPlans(S, preview) { const L = S.splitLine; if (!L || typeof ClipperLib === 'undefined') return []; const A = { x: L.x0, y: L.y0 }, B = { x: L.x1, y: L.y1 };
  return dzSpTargets(S).map(o => ({ o, plan: dzSpRings(dzSpRingsOf(o), A, B, dzSpOpt(S), dzSpT(S), preview) })).filter(q => !q.plan.error); }
function dzSpStat(S) { const L = S.splitLine; if (!L) return 'Drag a line across a shape where it should be cut in two. Split before cutting joints on it.';
  const P = dzSpPlans(S, true), O = dzSpOpt(S); if (!P.length) return 'The line does not cross ' + (S.sel?.length ? 'the selected shapes.' : 'any shape.');
  const keys = P.reduce((a, q) => a + q.plan.used, 0), miss = P.reduce((a, q) => a + q.plan.keys.length - q.plan.used, 0);
  return `Cuts ${P.length} shape${P.length === 1 ? '' : 's'} in two · ${O.style === 'plain' ? 'flat cut' : keys + ' ' + (O.style === 'finger' ? 'finger' : 'key') + (keys === 1 ? '' : 's') + ' of ' + r2(dzSpDims(O, dzSpT(S)).s) + ' mm'} · line ${r2(Math.hypot(L.x1 - L.x0, L.y1 - L.y0))} mm at ${r2((Math.atan2(L.y1 - L.y0, L.x1 - L.x0) * 180 / Math.PI + 360) % 180)}°` + (miss ? ` · ${miss} left out, no room` : ''); }
function dzSpDraw(S) { const g = $('#dz-pen', S.el); if (!g || S.tool !== 'split') return; const L = S.splitLine; let h = '';
  if (L) { h += `<line x1="${r2(L.x0)}" y1="${r2(L.y0)}" x2="${r2(L.x1)}" y2="${r2(L.y1)}" stroke="#1fb5a8" stroke-dasharray="5 4" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    for (const { o, plan } of dzSpPlans(S, true)) { h += `<path d="${dzPathD(dzToSubs(o))}" fill="none" stroke="#1fb5a8" stroke-width="2.5" vector-effect="non-scaling-stroke" fill-rule="evenodd"/>`;
      h += `<path d="M${plan.line.map(q => r2(q.x) + ' ' + r2(q.y)).join('L')}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
      for (const k of plan.keys.filter(k => !k.ok)) h += `<path d="M${k.pts.map(q => r2(q.x) + ' ' + r2(q.y)).join('L')}Z" fill="rgba(220,60,50,.35)" stroke="#dc3c32" stroke-width="1" vector-effect="non-scaling-stroke"/>`; }
    const k = 4 * dzPx(S); for (const [x, y] of [[L.x0, L.y0], [L.x1, L.y1]]) h += `<rect x="${r2(x - k)}" y="${r2(y - k)}" width="${r2(2 * k)}" height="${r2(2 * k)}" fill="#fff" stroke="#1fb5a8" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`; }
  g.innerHTML = h; const st = $('#sp-stat', S.el); if (st) st.textContent = dzSpStat(S); }
async function dzSpApply(S) { if (!S.splitLine) return toast('Drag a line across a shape first.'); if (typeof ClipperLib === 'undefined') return toast('The shape tools didn\'t load. Reload the app.');
  if (S.doc.asm && !window.THREE) try { await dz3dLoad(); } catch { }
  const P = dzSpPlans(S, false); if (!P.length) return toast('The line does not cross any shape.'); dzPush(S); const C = ClipperLib, made = []; let n = 0;
  /* where each part stands in Assemble now, so its halves can be set where it stood */
  let pre = null; try { if (S.doc.asm && window.THREE) pre = dzAsmModel(S); } catch { }
  for (const { o, plan } of P) { if (!plan.a.length || !plan.b.length) continue;
    const base = o.name || 'Part', mk = (paths, id, nm) => { const p = { id, t: 'path', c: o.c, ...(o.g ? { g: o.g } : {}), name: nm }; dzSetSubs(p, dzFromC(C.Clipper.CleanPolygons(paths, 0.002 * DZ_CS)).concat(dzToSubs(o).filter(s => !s.z))); return p; };
    const a = mk(plan.a, o.id, base + ' 1'), b = mk(plan.b, dzId(), base + ' 2'); b.subs = b.subs.filter(s => s.z); dzSetSubs(b, b.subs);
    const i = S.doc.objs.indexOf(o); S.doc.objs.splice(i, 1, a, b); made.push(a.id, b.id); n++;
    try { dzAsmSplitFix(S, o, a, b, plan, pre); } catch (e) { console.warn(e); } }
  if (!n) { S.undo.pop(); return toast('That split would leave nothing on one side.'); }
  S.splitLine = null; S.sel = []; dzChanged(S); dzSpDraw(S);
  toast(`${n} shape${n === 1 ? "" : "s"} split in two. In Assemble each stays one part, shown split on its card.`, 4000); }
/* Re-join: the pieces of each split shape picked (or, with nothing picked, every split shape) joined back into one
   whole, fit gap closed, keeping the first piece's id so its Assemble card and belts stay as they are. */
function dzSpJoin(S) { const sel = new Set(S.sel || []), grp = new Map();
  for (const o of S.doc.objs) if (o.sp && o.t === 'path' && (!sel.size || sel.has(o.id))) grp.set(o.sp, 1);
  const todo = [...grp.keys()].map(k => S.doc.objs.filter(o => o.sp === k)).filter(L => L.length > 1); if (!todo.length) return toast(sel.size ? 'Pick a piece of a split shape to re-join.' : 'There is no split shape to re-join.');
  dzPush(S); for (const L of todo) { const vo = dzAsmSplitObj(S, L), w = { ...L[0], name: vo.name }; delete w.sp; dzSetSubs(w, vo.subs);
    const i = S.doc.objs.indexOf(L[0]); S.doc.objs = S.doc.objs.filter(o => !L.includes(o) || o === L[0]); S.doc.objs[S.doc.objs.indexOf(L[0])] = w;
    if (S.doc.asm?.cards) for (const q of L.slice(1)) delete S.doc.asm.cards[q.id]; }
  S.sel = []; S._asmGeo = new WeakMap(); dzChanged(S); dzSpDraw(S); dzPanel(S); toast(`${todo.length} split shape${todo.length === 1 ? '' : 's'} re-joined.`); }
/* Pointer: drag a line; drag its ends to move them. Shift keeps it to 15 degree steps. */
function dzSpDown(S, e, p) { const L = S.splitLine, t = 9 * dzPx(S);
  if (L) for (const [k, x, y] of [['0', L.x0, L.y0], ['1', L.x1, L.y1]]) if (Math.hypot(p.x - x, p.y - y) <= t) return { split: true, p0: p, end: k };
  S.splitLine = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; dzSpDraw(S); return { split: true, p0: p, end: '1', fresh: true }; }
function dzSpMove(S, e, p, d) { const L = S.splitLine; if (!L) return; const o = d.end === '1' ? [L.x0, L.y0] : [L.x1, L.y1]; let x = p.x, y = p.y;
  if (dzMod(S, e, 'shift')) { const len = Math.hypot(x - o[0], y - o[1]), k = Math.round(Math.atan2(y - o[1], x - o[0]) / (Math.PI / 12)) * Math.PI / 12; x = o[0] + Math.cos(k) * len; y = o[1] + Math.sin(k) * len; }
  if (d.end === '1') { L.x1 = x; L.y1 = y; } else { L.x0 = x; L.y0 = y; } dzSpDraw(S); }
function dzSpUp(S, d) { if (d.fresh && !d.moved) S.splitLine = null; dzSpDraw(S); dzPanel(S); }
function dzSpKeyDown(S, e, k) { if (S.tool !== 'split') return false; if (k === 'enter') { dzSpApply(S); return true; } if (k === 'escape' && S.splitLine) { S.splitLine = null; dzSpDraw(S); dzPanel(S); return true; } return false; }
function dzSpBar(S) { const O = dzSpOpt(S), b = (a, l, on, tip) => `<button type="button" class="dz-tb ${on ? 'on' : ''}" data-a="${a}" data-tip="${esc(tip)}">${l}</button>`;
  const num = (k, l, v, tip, ph = '') => `<label class="dz-num" data-tip="${esc(tip)}"><span>${l}</span><input inputmode="decimal" id="sp-${k}" value="${v === '' ? '' : r2(+v)}" placeholder="${ph}"></label>`, dm = dzSpDims(O, dzSpT(S));
  return `<span class="dz-lbl">Split</span>${DZ_SP_STYLES.map(([k, l, t]) => b('sp-s-' + k, l, O.style === k, t)).join('')}<span class="dz-div"></span>
    ${O.style === 'plain' ? '' : num('size', 'Size', O.size, 'How big each key is, in mm. Empty: three sheets thick, 8 to 20 mm', r2(dm.s)) + num('count', 'Keys', O.count, 'How many keys along each stretch of the cut. Empty: spaced by their size', 'auto')}
    ${num('fit', 'Fit', O.fit, 'The clearance between the halves, in mm: split between them')}
    ${O.style === 'plain' || O.style === 'finger' ? '' : b('sp-alt', 'Alternate', O.alt, 'Turn every other key the other way, so the halves cannot be pulled apart either way')}${O.style === 'plain' ? '' : b('sp-flip', 'Flip', O.flip, 'Turn the keys to the other side of the line')}<span class="dz-div"></span>
    ${b('sp-apply', 'Split', true, 'Cut the shapes the line crosses in two (Enter)')}${b('sp-join', 'Re-join', false, 'Join the pieces of the split shape picked back into one (all split shapes if none is picked). Undo also works')}${S.splitLine ? b('sp-clear', 'Clear', false, 'Take the line away (Esc)') : ''}<span class="dz-div"></span><span class="dz-hint" id="sp-stat">${esc(dzSpStat(S))}</span>`; }
function dzSpClick(S, a) { const O = dzSpOpt(S), k = a.slice(3);
  if (k === 'apply') return dzSpApply(S); if (k === 'join') return dzSpJoin(S); if (k === 'clear') S.splitLine = null; else if (k === 'alt') O.alt = !O.alt; else if (k === 'flip') O.flip = !O.flip; else if (k.startsWith('s-')) O.style = k.slice(2);
  dzSave(S); dzPanel(S); dzSpDraw(S); }
function dzSpInput(S, el) { const k = el.id.slice(3), raw = String(el.value).trim(), v = matNum(raw); const O = dzSpOpt(S);
  if (k === 'fit') { if (v >= 0) O.fit = v; } else O[k] = raw === '' ? '' : v > 0 ? v : O[k]; dzSave(S); dzSpDraw(S); }
