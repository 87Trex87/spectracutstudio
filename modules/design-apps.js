'use strict';
/* Module: design-apps (build 20). Kerf in one place, and the apps launcher.
   Designs are drawn without kerf. Export asks for it once and grows a copy of every closed cut outline by half of it
   (holes shrink by half); the drawing itself never changes. A shape that already has kerf baked in carries o.kerf (mm),
   shows a tag on the board, and is skipped at export so it is never applied twice. */
const dzKerfOpt = (S) => Object.assign({ on: true, mm: +(localStorage.getItem('scs_dz_kerf') || 0.15) }, S.doc.board?.kerf || {});
/* Which shapes the kerf goes on: closed outlines on a cut or score colour, not engraves, text or pictures.
   An imported SVG takes it on the cut outlines inside it (modules/design-outline.js). */
const dzKerfable = (S, o) => o.t === 'svg' ? dzSvgCuts(S, o).length > 0 : !o.kerf && !['text', 'image', 'svg', 'line'].includes(o.t) && !dzIsFill(S, o.c) && dzClosed(o).length > 0;
/* Holes are often shapes of their own, so whether an outline grows or shrinks is judged against every cut outline on the
   sheet: inside an odd number of others it is a hole. Engraves and scores round a part don't make it one. */
const dzIsScore = (S, c) => { const l = dzLayers(S).get(String(c).toUpperCase()); return !!l && !dzIsFill(S, c) && l.power != null && l.power <= 40 && l.passes <= 1; };
const dzRing = (id, pts) => { let a = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; pts.forEach(([x, y], i) => { const q = pts[(i + 1) % pts.length]; a += x * q[1] - q[0] * y; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  return { id, pts, a: Math.abs(a) / 2, x0, y0, x1, y1 }; };
function dzKerfRings(S) { const out = [];
  for (const o of S.doc.objs) { if (['text', 'image', 'line'].includes(o.t)) continue;
    const L = o.t === 'svg' ? dzSvgCuts(S, o).filter(e => !dzIsScore(S, e.c)).flatMap(e => dzFlatten(e.subs)) : dzIsFill(S, o.c) || dzIsScore(S, o.c) ? [] : dzClosed(o);
    for (const p of L) if (p.z && p.pts.length > 2) out.push(dzRing(o.id, p.pts)); }
  return out; }
/* How many of these rings a ring sits wholly inside. */
const dzRingDepth = (r, rings) => rings.filter(q => q !== r && q.a > r.a * 1.0001 && q.x0 <= r.x0 && q.y0 <= r.y0 && q.x1 >= r.x1 && q.y1 >= r.y1 && r.pts.every(p => dzPip(p, q.pts))).length;
function dzKerfHole(o, rings) { const P = dzClosed(o).map(p => dzRing(o.id, p.pts)).sort((a, b) => b.a - a.a)[0]; return !!P && dzRingDepth(P, rings.filter(q => q.id !== o.id)) % 2 === 1; }
/* One shape, or an imported SVG, with its kerf: the objects that take its place, or null. */
const dzKerfAny = (S, o, mm, rings) => { if (o.t === 'svg') return dzKerfSvg(S, o, mm, rings.filter(q => q.id !== o.id)); const r = dzKerfOne(o, dzKerfHole(o, rings) ? -mm : mm); return r && [r]; };
function dzKerfOne(o, mm) { const C = ClipperLib, polys = dzClosed(o);
  const clean = C.Clipper.SimplifyPolygons(dzToC(polys), C.PolyFillType.pftEvenOdd), co = new C.ClipperOffset(2, 0.005 * DZ_CS), sol = new C.Paths();
  co.AddPaths(clean, C.JoinType.jtMiter, C.EndType.etClosedPolygon); co.Execute(sol, mm / 2 * DZ_CS); const subs = dzFromC(sol); if (!subs.length) return null;
  const r = { id: o.id, t: 'path', c: o.c, g: o.g, name: o.name }; dzSetSubs(r, subs); return r; }
/* The objects as they go to the laser: a copy, with kerf on the ones that take it. */
function dzKerfObjs(S, mm) { if (!mm || typeof ClipperLib === 'undefined') return S.doc.objs;
  const rings = dzKerfRings(S); return S.doc.objs.flatMap(o => dzKerfable(S, o) ? dzKerfAny(S, o, mm, rings) || o : o); }
/* Bake it into the drawing instead, for when it has to be seen: tagged so export leaves it alone. */
function dzKerfBake(S, mm) { const L = dzObjs(S).filter(o => dzKerfable(S, o)); if (!L.length) return toast('Select closed cut shapes without kerf first.');
  dzPush(S); let n = 0; const sel = [], rings = dzKerfRings(S); for (const o of L) { const r = dzKerfAny(S, o, mm, rings); if (!r) { sel.push(o.id); continue; }
    const g = o.g || (r.length > 1 ? dzId() : null); for (const q of r) { if (g) q.g = g; if (q.t === 'path') q.kerf = mm; sel.push(q.id); }
    S.doc.objs.splice(S.doc.objs.indexOf(o), 1, ...r); n++; }
  S.sel = sel;
  dzChanged(S); toast(`Kerf of ${r2(mm)} mm baked into ${n} shape${n === 1 ? '' : 's'}. Export will not add it again.`, 3000); }
/* The tag on the board: the amount, at the top left of the shape. */
/* Sized in screen pixels, so it reads the same at any zoom: redrawn whenever the view changes. */
function dzKerfTags(S) { const k = S.view ? dzPx(S) : 0.3, s = 10 * k;
  return S.doc.objs.filter(o => o.kerf).map(o => `<text class="dz-ktag" x="${r2(o.x)}" y="${r2(o.y - 3 * k)}" font-size="${s}" stroke-width="${3 * k}">K ${r2(o.kerf)} mm</text>`).join(''); }
function dzKerfTagsDraw(S) { const g = $('#dz-ktags', S.el); if (g) g.innerHTML = dzKerfTags(S); }

/* ---------- Apps ---------- */
/* Separate screens that make parts and send them into a design, the way InkForge has its own apps. Each one gets the
   same layout: tools on the left, a preview to zoom and pan in the middle, settings on the right. */
const DZ_APPS = [
  { id: 'box', name: 'Box maker', about: 'Boxes, sloped boxes and polygon boxes with finger joints, lids and hinges, including a book with a bending flex hinge.', ready: true, icon: '<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>' },
  { id: 'cabinet', name: 'Cupboard, drawer and cabinet', about: 'Cupboards with doors and handles, drawers that fit them, and cabinets that hold both.', ready: true, icon: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 12h16M12 3v9"/><path d="M10 7.5v1M14 7.5v1M10.5 16.5h3"/>' }];
/* An app opened from this page starts fresh; one come back to (a reload, Back) carries on where it was */
document.addEventListener('click', (e) => { if (e.target.closest?.('a.dz-app')) sessionStorage.setItem('scs_app_new', '1'); }, true);
function dzAppsPage() {
  return `<div class="dz-apps"><p class="muted">Apps make parts in their own screen and send them into a design. They are built one at a time.</p>
    <div class="dz-appgrid">${DZ_APPS.map(a => `<a class="dz-app" href="#design-app/${a.id}"><svg viewBox="0 0 24 24">${a.icon}</svg><b>${esc(a.name)}</b><span>${esc(a.about)}</span>${a.ready ? '' : '<em>Coming next</em>'}</a>`).join('')}</div></div>`;
}
/* Compact panel parts shared by the apps: folding sections that remember open or shut, buttons in a row, and
   number rows with a slider and a box that follow each other. The longer words live in the tooltips. */
/* Icons for the app buttons, by setting and choice. A button with one shows only the icon; its name and what it does
   are in the tooltip. 24 by 24, drawn in the line colour. */
const DZ_AF_IC = {
  'kind:box': '<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
  'kind:slope': '<path d="M4 9l16-5v16H4z"/><path d="M4 9v11"/>',
  'kind:poly': '<path d="M8 3h8l5 9-5 9H8l-5-9z"/>',
  'kind:round': '<rect x="3" y="5" width="18" height="14" rx="5"/><path d="M6 9v6M18 9v6"/>',
  'kind:drawer': '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M9 12h6"/>',
  'kind:cupboard': '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M10 11v2M14 11v2"/>',
  'kind:cabinet': '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M11 3v18M3 9h8M3 15h8M6 6h2M6 12h2M15 11v2"/>',
  'inside:0': '<rect x="7" y="7" width="10" height="10"/><path d="M3 4v4M21 4v4M3 6h18"/>',
  'inside:1': '<rect x="4" y="4" width="16" height="16"/><path d="M8 12h8M8 10v4M16 10v4"/>',
  'lid:closed': '<rect x="4" y="8" width="16" height="12"/><path d="M3 8h18"/>',
  'lid:open': '<path d="M4 9v11h16V9"/><path d="M4 9L17 3.5"/>',
  'lid:knuckle': '<path d="M3 20V12h13"/><circle cx="18" cy="11" r="2.5"/><path d="M16 9V5M20 9V5"/>',
  'lid:flex': '<path d="M4 20V11a5 5 0 0 1 5-5h11"/><path d="M5.5 8l1 1M8 6.3l.4 1.3M4.2 10.6l1.3.3"/><path d="M20 20V12"/>',
  'lid:hinged': '<path d="M4 10v10h16V10"/><path d="M4 10l14-6"/><circle cx="4" cy="10" r="1.2"/>',
  'lid:lift': '<path d="M4 12v8h16v-8"/><path d="M3 6h18M7 6v3h10V6"/>',
  'lid:slide': '<path d="M4 10v10h16V10"/><path d="M2 7h14M13 4l3 3-3 3"/>',
  'lid:book': '<path d="M5 4h12a2 2 0 012 2v14H7a2 2 0 01-2-2z"/><path d="M5 18a2 2 0 012-2h12"/>',
  'support:0': '<path d="M4 6v14h16V6"/><path d="M4 6h5M15 6h5" stroke-dasharray="1.5 2"/><path d="M3 21L21 3" opacity=".7"/>',
  'support:1': '<path d="M4 6v14h16V6"/><path d="M4 6h5M15 6h5"/>',
  'holeShape:same': '<path d="M8 3h8l5 9-5 9H8l-5-9z"/><path d="M10 8h4l2 4-2 4h-4l-2-4z"/>',
  'holeShape:round': '<path d="M8 3h8l5 9-5 9H8l-5-9z"/><circle cx="12" cy="12" r="4"/>',
  'liftKey:0': '<path d="M3 16h18M7 16v3h10v-3"/>',
  'liftKey:1': '<path d="M3 16h18M7 16v3h10v-3"/><path d="M8 16V8a2 2 0 012-2h4a2 2 0 012 2v8"/>',
  'keyStyle:round': '<path d="M4 17V9a3 3 0 013-3h10a3 3 0 013 3v8z"/><path d="M8 17v3M16 17v3"/>',
  'keyStyle:square': '<path d="M4 17V6h16v11z"/><path d="M8 17v3M16 17v3"/>',
  'keyStyle:arch': '<path d="M4 17a8 8 0 0116 0z"/><circle cx="12" cy="13" r="2"/><path d="M8 17v3M16 17v3"/>',
  'keyStyle:ring': '<circle cx="12" cy="9" r="6"/><circle cx="12" cy="9" r="3"/><path d="M8 15v2h8v-2M9 17v3M15 17v3"/>',
  'tray:0': '<path d="M4 6v14h16V6"/><path d="M7 10v6h10v-6" stroke-dasharray="1.5 2"/><path d="M3 21L21 3" opacity=".7"/>',
  'tray:1': '<path d="M4 6v14h16V6"/><path d="M7 10v6h10v-6"/>',
  'bkSpine:round': '<path d="M16 4H10a6 8 0 000 16h6"/>',
  'bkSpine:square': '<path d="M16 4H6v16h10"/>',
  'cab.front:inset': '<rect x="3" y="4" width="18" height="16"/><rect x="6" y="7" width="12" height="10"/>',
  'cab.front:overlay': '<rect x="5" y="6" width="14" height="12"/><rect x="3" y="4" width="18" height="16" stroke-dasharray="2 2"/>',
  'hinge:left': '<rect x="6" y="3" width="12" height="18"/><path d="M6 7v2M6 15v2"/><circle cx="15" cy="12" r="1"/>',
  'hinge:right': '<rect x="6" y="3" width="12" height="18"/><path d="M18 7v2M18 15v2"/><circle cx="9" cy="12" r="1"/>',
  'hinge:out': '<rect x="3" y="3" width="18" height="18"/><path d="M12 3v18M3 7v2M3 15v2M21 7v2M21 15v2"/>',
  'sel.hinge:L': '<rect x="6" y="3" width="12" height="18"/><path d="M6 7v2M6 15v2"/><circle cx="15" cy="12" r="1"/>',
  'sel.hinge:R': '<rect x="6" y="3" width="12" height="18"/><path d="M18 7v2M18 15v2"/><circle cx="9" cy="12" r="1"/>',
  'sel.hinge:D': '<rect x="3" y="3" width="18" height="18"/><path d="M12 3v18M3 7v2M3 15v2M21 7v2M21 15v2"/>',
  'sel.type:open': '<rect x="4" y="3" width="16" height="18"/><path d="M4 12h16"/>',
  'sel.type:door': '<rect x="4" y="3" width="16" height="18"/><circle cx="16" cy="12" r="1"/>',
  'sel.type:drawer': '<rect x="3" y="6" width="18" height="12"/><path d="M9 10h6"/>',
  'handle:cutout': '<rect x="3" y="5" width="18" height="14"/><path d="M9 5a3 3 0 006 0"/>',
  'handle:slot': '<rect x="3" y="5" width="18" height="14"/><rect x="8" y="9" width="8" height="2" rx="1"/>',
  'handle:knob': '<rect x="3" y="5" width="18" height="14"/><circle cx="12" cy="12" r="2.5"/>',
  'handle:bar': '<rect x="3" y="5" width="18" height="14"/><path d="M8 13V9h8v4"/>',
  'handle:none': '<rect x="3" y="5" width="18" height="14"/><circle cx="12" cy="12" r="2.5"/><path d="M8 16l8-8"/>',
  'doorCatch:none': '<path d="M5 3v18M19 3v18"/>',
  'doorCatch:stop': '<path d="M5 3v18"/><rect x="11" y="10" width="6" height="4"/>',
  'doorCatch:magnet': '<path d="M5 3v18"/><path d="M11 8v5a3 3 0 006 0V8M11 10h2M15 10h2"/>',
  'doorCatch:turn': '<path d="M5 3v18"/><rect x="9" y="10" width="10" height="4" rx="1"/><circle cx="14" cy="12" r=".8"/>',
  'doorCatch:grip': '<path d="M5 3v18"/><path d="M5 7h5l1 2-1 2H5M5 13h5l1 2-1 2H5"/>',
  'drawerCatch:none': '<rect x="3" y="6" width="18" height="12"/>',
  'drawerCatch:grip': '<rect x="3" y="6" width="18" height="12"/><path d="M3 9h3M3 15h3"/>',
  'bkLatchType:tab': '<path d="M4 4h12v16H4"/><path d="M16 10h3v4h-3"/>',
  'bkLatchType:snap': '<path d="M4 4h12v16H4"/><path d="M16 8c3 2 3 6 0 8"/>',
  'bkLatchType:key': '<path d="M4 4h12v16H4"/><circle cx="18" cy="12" r="2"/><path d="M18 14v4"/>',
  'bkLatchType:magnet': '<path d="M4 4h12v16H4"/><path d="M17 8v5a2 2 0 004 0V8"/>',
  'bkLatchType:none': '<path d="M4 4h12v16H4"/>',
  'view:front': '<rect x="4" y="3" width="16" height="18"/><path d="M12 3v18M4 10h8"/>',
  'view:3d': '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  'view:parts': '<rect x="3" y="4" width="8" height="7"/><rect x="13" y="4" width="8" height="7"/><rect x="3" y="13" width="8" height="7"/><rect x="13" y="13" width="8" height="7"/>',
  'x:addleft': '<rect x="11" y="4" width="10" height="16"/><path d="M3 12h6M6 9v6"/>',
  'x:addright': '<rect x="3" y="4" width="10" height="16"/><path d="M15 12h6M18 9v6"/>',
  'x:delcol': '<rect x="7" y="4" width="10" height="16"/><path d="M9 9l6 6M15 9l-6 6"/>',
  'x:split': '<rect x="4" y="4" width="16" height="16"/><path d="M4 12h16"/>',
  'x:mergeup': '<rect x="4" y="4" width="16" height="16"/><path d="M12 16V8M9 11l3-3 3 3"/>',
  'x:mergedown': '<rect x="4" y="4" width="16" height="16"/><path d="M12 8v8M9 13l3 3 3-3"/>' };
const dzAfIc = (k, v) => DZ_AF_IC[k + ':' + v] ? `<svg viewBox="0 0 24 24">${DZ_AF_IC[k + ':' + v]}</svg>` : '';
const DZ_AF_KEY = 'scs_app_secs';
function dzAfOpen(k, def) { try { const o = JSON.parse(localStorage.getItem(DZ_AF_KEY) || '{}'); return o[k] ?? def; } catch { return def; } }
/* TIGHTNESS. Each gap between parts that move or lift out has a setting t from 0 (the usual gap) to 1 (the least
   there can be): none for parts that just drop in, a hair for parts that have to turn or slide. Kerf is added at
   Export, so these are the gaps as drawn. The box engine uses this too. */
const boxEase = (t, base, min) => base - (base - Math.min(base, min || 0)) * Math.max(0, Math.min(1, +t || 0));
const dzFitNow = (g, m, t) => boxEase(t, g, m).toFixed(2) + ' mm';
/* the gap beside a tightness keeps up as it changes, without drawing the panel again */
document.addEventListener('input', (e) => { const em = e.target.parentElement?.querySelector('em[data-fitg]'); if (em) em.textContent = dzFitNow(+em.dataset.fitg, +em.dataset.fitm, matNum(e.target.value)); });
const dzAf = {
  sec: (k, title, body, open = true, note = '') => `<details class="dz-sec dz-afsec" data-afsec="${k}" ${dzAfOpen(k, open) ? 'open' : ''}><summary><span>${title}</span>${note ? `<i>${esc(note)}</i>` : ''}</summary><div class="dz-sb">${body}</div></details>`,
  /* one row: icon buttons where there are icons, a drop-down list where there are many choices and none */
  seg: (attr, k, v, opts) => { const ic = opts.some(o => dzAfIc(k, o[0]));
    if (!ic && opts.length > 4) return `<select class="in dz-segsel" data-segattr="${attr}" data-segk="${k}" data-tip="${esc(opts.find(o => String(o[0]) === String(v))?.[2] || '')}">${opts.map(([id, l]) => `<option value="${id}" ${String(v) === String(id) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `<div class="dz-seg ${ic ? 'dz-segic' : ''}">${opts.map(([id, l, t]) => { const i = dzAfIc(k, id); return `<button type="button" class="dz-tb ${String(v) === String(id) ? 'on' : ''}" data-${attr}="${k}" data-v="${id}" data-tip="${esc(i ? l + ': ' + t : t)}" aria-label="${esc(l)}">${i ? i + `<span class="dz-tbl">${esc(l)}</span>` : l}</button>`; }).join('')}</div>`; },
  /* a heading with its help behind a little i */
  hd: (t, tip) => `<div class="dz-shg dz-aphd">${t}${tip ? `<span class="dz-apinfo" data-tip="${esc(tip)}">${dzAsmI('info')}</span>` : ''}</div>`,
  /* one value: its name, arrows either side of the box, and a button back to its default */
  stp: (attr, k, l, v, t, min, max, step = 1, u = 'mm', def, em) => `<div class="dz-apstp" data-tip="${esc(t + '. The arrows step ' + step + (u ? ' ' + u : '') + ', with Shift ten times that')}"><span>${l}</span>`
    + `<button type="button" class="dz-ib" data-afv="${k}" data-afattr="${attr}" data-d="${-step}" data-min="${min}" data-max="${max}" aria-label="Less">${dzAsmI('al')}</button><span class="dz-apv"><input class="in" inputmode="decimal" data-${attr}="${k}" value="${v ?? def ?? ''}" aria-label="${esc(l)}">${em || (u ? `<em>${u}</em>` : '')}</span>`
    + `<button type="button" class="dz-ib" data-afv="${k}" data-afattr="${attr}" data-d="${step}" data-min="${min}" data-max="${max}" aria-label="More">${dzAsmI('ar')}</button>`
    + (def == null ? '<i></i>' : `<button type="button" class="dz-ib dz-apdef ${+(v ?? def) === +def ? 'off' : ''}" data-afdef="${k}" data-afattr="${attr}" data-v="${def}" data-tip="Back to ${def}${u ? ' ' + u : ''}" aria-label="Default">${dzAsmI('reset')}</button>`) + `</div>`,
  /* a tightness, 0 to 1, with the gap it leaves beside it: g the usual gap, m the gap at 1 */
  fit: (attr, k, l, v, what, g, m = 0) => { const t = Math.max(0, Math.min(1, +v || 0));
    return dzAf.stp(attr, k, l, r2(t), `${what}: 0 leaves the usual gap, 1 ${m ? 'the closest that still moves' : 'no gap at all'}. The gap is shown beside it (kerf is added at Export)`, 0, 1, 0.05, '', 0, `<em data-fitg="${g}" data-fitm="${m}" class="dz-fitnow">${dzFitNow(g, m, t)}</em>`); },
  grip: (attr, s) => dzAf.stp(attr, 'catchGrip', 'Catch grip', s.catchGrip ?? 0.15, 'How much narrower the notch is than the tab that presses into it: more holds tighter, 0 barely holds', 0, 0.6, 0.05, 'mm', 0.15),
  num: (attr, k, l, v, t, min, max, step = 1, u = 'mm') => `<div class="dz-af" data-tip="${esc(t)}"><span>${l}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v ?? min}" data-${attr}="${k}" aria-label="${esc(l)}"><span class="dz-afv"><input class="in" inputmode="decimal" data-${attr}="${k}" value="${v ?? ''}" aria-label="${esc(l)}">${u ? `<em>${u}</em>` : ''}</span></div>` };
/* The view switch over the preview (Front, Parts, 3D) and the 3D view shown or hidden in place of the drawing. */
function dzAppViewSeg(el, s, opts, redraw) { $('#dz-appstage', el).insertAdjacentHTML('beforeend', `<div class="dz-viewseg" id="dz-appview">${dzAf.seg('view', 'view', s.view || opts[0][0], opts)}</div>`);
  $('#dz-appview', el).addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; s.view = b.dataset.v; $$('#dz-appview [data-v]', el).forEach(x => x.classList.toggle('on', x === b)); redraw(); }); }
/* Undo and redo for an app's settings: a snapshot after every change (the view switch left out),
   buttons beside the app's name, and Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) while no box has the focus. */
function dzAppHist(el, s, restore) { const snap = () => { const o = { ...s }; delete o.view; return JSON.stringify(o); };
  const H = { past: [], fut: [], cur: snap() };
  $('.dz-apppanel h3', el).insertAdjacentHTML('beforeend', `<span class="dz-apphist"><button type="button" class="dz-ib" data-hist="u" data-tip="Undo (Ctrl+Z)" aria-label="Undo"><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button><button type="button" class="dz-ib" data-hist="r" data-tip="Redo (Ctrl+Y)" aria-label="Redo"><svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg></button></span>`);
  const bu = $('[data-hist="u"]', el), br = $('[data-hist="r"]', el), upd = () => { bu.disabled = !H.past.length; br.disabled = !H.fut.length; };
  const go = (from, to) => { if (!from.length) return; to.push(H.cur); H.cur = from.pop(); const v = s.view;
    Object.keys(s).forEach(k => delete s[k]); Object.assign(s, JSON.parse(H.cur)); if (v !== undefined) s.view = v; restore(); upd(); };
  H.undo = () => go(H.past, H.fut); H.redo = () => go(H.fut, H.past);
  H.note = () => { const n = snap(); if (n === H.cur) return; H.past.push(H.cur); if (H.past.length > 100) H.past.shift(); H.fut = []; H.cur = n; upd(); };
  bu.addEventListener('click', H.undo); br.addEventListener('click', H.redo);
  const key = (e) => { if (!el.isConnected) return removeEventListener('keydown', key); if (!(e.ctrlKey || e.metaKey) || e.target.matches?.('input:not([type=range]), textarea, select') || DlgStack.length) return;
    const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); H.undo(); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); H.redo(); } };
  addEventListener('keydown', key); upd(); return H; }
function dzApp3d(el, on, model) { const svg = $('#dz-appsvg', el); svg.style.visibility = on ? 'hidden' : ''; $('.dz-zoom', el)?.toggleAttribute('hidden', on);
  /* ScS: split, the flat view and the 3D side by side, with a handle between them to share the room */
  const sp = !on && !!el._splitOk && dzAppSplit().on, st = $('#dz-appstage', el); st.classList.toggle('dz-appsplit', sp);
  const was = st.dataset.sp === '1'; st.dataset.sp = sp ? '1' : '';
  if (sp) { st.style.setProperty('--sp', (dzAppSplit().at * 100).toFixed(1) + '%'); if (!$('#dz-appsh', st)) dzAppSplitHandle(st); }
  if (was !== sp && (on || sp)) dzAppRefit(st);
  if (on || sp) dz3dShow(el, model()); else dz3dHide(el); }
/* frame the 3D again once its room has changed size */
function dzAppRefit(st) { requestAnimationFrame(() => { const V = [...DZ_3D_LIVE].find(W => st.contains(W.box)); if (V?.scene) { dz3dFit(V); V.draw(); } }); }
function dzAppSplit() { let v = {}; try { v = JSON.parse(localStorage.getItem('scs_app_split') || '{}'); } catch {} return { on: !!v.on, at: Math.max(0.2, Math.min(0.8, +v.at || 0.5)) }; }
const dzAppSplitSet = (o) => localStorage.setItem('scs_app_split', JSON.stringify({ ...dzAppSplit(), ...o }));
const dzAppSplitIc = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="M12 5v14"/></svg>';
function dzAppSplitHandle(st) { st.insertAdjacentHTML('beforeend', '<div class="dz-appsh" id="dz-appsh" data-tip="Drag to share the room between the two views"></div>'); const h = $('#dz-appsh', st);
  h.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId); const r = st.getBoundingClientRect(); let at = dzAppSplit().at;
    const mv = (ev) => { at = Math.max(0.2, Math.min(0.8, (ev.clientX - r.left) / r.width)); st.style.setProperty('--sp', (at * 100).toFixed(1) + '%'); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); dzAppSplitSet({ at }); dzAppRefit(st); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); }); }
/* The shared screen. The preview zooms with the wheel or the buttons and pans by dragging. */
function dzAppPage(id) { const a = DZ_APPS.find(x => x.id === id); if (!a) return '<p class="muted">No app by that name.</p>';
  return `<div class="dz-appx" id="dz-appx"><nav class="dz-rail dz-apprail"><button type="button" class="dz-ib on" data-tip="Move the view"><svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg></button></nav>
    <div class="dz-stage dz-appstage" id="dz-appstage"><svg id="dz-appsvg" viewBox="-20 -20 440 440"><rect class="dz-sheet" width="400" height="400"/><text x="200" y="205" text-anchor="middle" font-size="14" fill="currentColor" opacity=".45">${esc(a.name)} preview</text></svg>
      <div class="dz-zoom"><button type="button" class="dz-ib" data-z="0.8" data-tip="Zoom in">+</button><button type="button" class="dz-ib" data-z="1.25" data-tip="Zoom out">−</button><button type="button" class="dz-ib" data-z="0" data-tip="Fit">⤢</button></div></div>
    <aside class="dz-panel dz-apppanel"><h3>${esc(a.name)}</h3>${a.ready
      ? `<div id="dz-bxform"></div><div id="dz-bxstat"></div><div class="dz-bxact"><button class="btn primary" id="dz-bxsend" data-tip="Puts the parts into a new design on your machine's bed">Send to a design</button><button class="btn small" id="dz-bxreset" data-tip="Every setting back to its default">Default</button></div>`
      : `<p class="muted tiny">${esc(a.about)}</p><p class="muted tiny">Its settings arrive when this app is built.</p><button class="btn primary dz-off" disabled>Send to a design</button>`}</aside></div>`; }
/* What every app panel's controls do, wherever they are (the app screen, or a step-by-step window over it): a
   stepper's arrows and its default button set the box, which then acts as if typed in; a slider and its box follow
   each other; a drop-down choice acts as the button it stands for. */
function dzAfWire(root) {
  /* a typed value outside what the arrows allow, or not a number, is not used: the box is marked while it is typed, and
     on leaving it the nearest allowed value (or the last good one) goes in, and a message says so */
  const lim = (e) => { const row = e.target.closest?.('.dz-apstp'), b = row?.querySelector('[data-afv]'); return b && e.target.matches('input.in') ? { lo: +b.dataset.min, hi: +b.dataset.max, v: matNum(e.target.value), u: row.querySelector('em')?.textContent || '', name: row.querySelector('span')?.textContent || 'This' } : null; };
  root.addEventListener('input', (e) => { const L = lim(e); if (!L) return; const bad = L.v == null || L.v < L.lo || L.v > L.hi; e.target.classList.toggle('dz-apbad', bad);
    if (bad) e.stopPropagation(); else e.target.dataset.ok = L.v; }, true);
  root.addEventListener('change', (e) => { const L = lim(e), inp = e.target; if (!L || !inp.classList.contains('dz-apbad')) return; const u = L.u ? ' ' + L.u : '';
    inp.value = L.v == null ? inp.dataset.ok ?? inp.defaultValue : Math.max(L.lo, Math.min(L.hi, L.v)); inp.classList.remove('dz-apbad');
    toast(L.v == null ? `${L.name} needs a number${L.u ? ' in ' + L.u : ''}.` : `${L.name} can be ${L.lo} to ${L.hi}${u}.`); inp.dispatchEvent(new Event('input', { bubbles: true })); }, true);
  root.addEventListener('click', (e) => { const sv = e.target.closest('[data-afv],[data-afdef]'); if (!sv) return; const k = sv.dataset.afv || sv.dataset.afdef, inp = $(`input.in[data-${sv.dataset.afattr}="${k}"]`, root); if (!inp) return;
    const v = sv.dataset.afv ? Math.max(+sv.dataset.min, Math.min(+sv.dataset.max, r2((matNum(inp.value) || 0) + +sv.dataset.d * (e.shiftKey ? 10 : 1)))) : +sv.dataset.v;
    inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); const row = sv.closest('.dz-apstp'), df = row?.querySelector('.dz-apdef'); df?.classList.toggle('off', +v === +df.dataset.v); });
  root.addEventListener('input', (e) => { const r = e.target.closest('.dz-af'); if (r) r.querySelectorAll('input').forEach(i => { if (i !== e.target) i.value = e.target.value; }); }, true);
  root.addEventListener('change', (e) => { const s = e.target.closest?.('select.dz-segsel'); if (!s) return; const b = document.createElement('button'); b.type = 'button'; b.hidden = true;
    b.setAttribute('data-' + s.dataset.segattr, s.dataset.segk); b.dataset.v = s.value; s.after(b); b.click(); b.remove(); }); }
/* The step-by-step window over an app: the app's own panel, one part of it at a time, with templates to start from on
   the first step and a small 3D view of it as it is so far. Every change goes straight into the app, so Finish, Skip,
   Escape or a click outside all leave it in the app as set so far. cfg: title, app (its name, for Skip), steps() as
   [{ k, t, secs, kind, extra }], form(), presets, presetOn(), presetSize(P), preset(id), model(), onClick, onInput, onChange. */
function dzAppWizard(el, cfg) { let at = null;
  const d = dialog(`<div class="dz-wiz"><div class="dz-wztop"><div class="dz-wzhd"><b>${esc(cfg.title)}</b><span class="muted tiny" id="dz-wzof"></span><span class="dz-sp"></span><span class="dz-wzvw">${cfg.flat ? `<button type="button" class="dz-wzv" data-wzv="flat" data-tip="Show or hide the ${esc(cfg.flatName || 'drag')} view">${esc(cfg.flatName || 'Drag view')}</button>` : ''}<button type="button" class="dz-wzv" data-wzv="d3" data-tip="Show or hide the 3D view">3D</button></span>
    <div class="row dz-wzfoot"><button class="btn small" data-wz="skip" data-tip="${esc('Go straight to the ' + cfg.app + ' with it as it is')}">Skip</button><button class="btn small" data-wz="prev">Back</button><button class="btn small primary" data-wz="next">Next</button></div></div><div class="dz-wztabs" id="dz-wztabs"></div></div>
    <div class="dz-wzbody"><div class="dz-wzform dz-panel dz-apppanel" id="dz-wzform"></div><div class="dz-wzprev">${cfg.flat ? '<div class="dz-wzflat" id="dz-wzflat"><svg id="dz-wzsvg" class="dz-wzsvg" preserveAspectRatio="xMidYMid meet"></svg><div class="dz-wzgrid" id="dz-wzgrid"></div><p class="muted tiny" id="dz-wzflath"></p></div><div class="dz-wzsplit" id="dz-wzsplit" data-tip="Drag to share the space between the two views"></div>' : ''}<div class="dz-wzstage" id="dz-appstage"></div><p class="muted tiny" id="dz-wzstat"></p></div></div></div>`, { wide: true, cls: 'dz-wizcard' });
  const w = d.el, form = $('#dz-wzform', w);
  const render = (full) => { const S = cfg.steps(); let i = S.findIndex(x => x.k === at); if (i < 0) { i = at == null ? 0 : Math.min(S.length - 1, 1); at = S[i].k; } const st = S[i];
    $('#dz-wztabs', w).innerHTML = S.map((x, j) => `<button type="button" class="dz-wztab ${j === i ? 'on' : ''} ${j < i ? 'done' : ''}" data-wzt="${x.k}"><i>${j + 1}</i>${esc(x.t)}</button>`).join('');
    $('#dz-wzof', w).textContent = `Step ${i + 1} of ${S.length}`;
    if (full !== false) { const pre = st.kind && cfg.presets ? `<div class="dz-wzpre"><div class="dz-shg dz-aphd">Start from</div><div class="dz-wzpres">${cfg.presets.map(P => `<button type="button" class="dz-wzp ${cfg.presetOn() === P.id ? 'on' : ''}" data-wzpre="${P.id}" data-tip="${esc(P.note)}"><b>${esc(P.name)}</b><span>${esc(cfg.presetSize(P))}</span></button>`).join('')}</div></div>` : '';
      const keep = form.querySelector('.dz-wzpres')?.scrollLeft || 0;
      form.innerHTML = pre + (st.extra ? `<div class="dz-wzx">${st.extra()}</div>` : '') + cfg.form();
      if (keep) { const r = form.querySelector('.dz-wzpres'); if (r) r.scrollLeft = keep; }
      /* only this step's part of the panel shows, open, without its fold; what sits above the first part (the type) only on the first step */
      let seen = false; [...form.children].forEach(c => { if (c.matches('.dz-wzpre,.dz-wzx')) return; const sec = c.dataset?.afsec; if (sec) { seen = true; c.hidden = !st.secs.includes(sec); c.open = true; } else c.hidden = !st.kind || seen; }); }
    $('[data-wz="prev"]', w).disabled = i === 0; $('[data-wz="next"]', w).textContent = i === S.length - 1 ? 'Finish' : 'Next';
    const P = el._box; $('#dz-wzstat', w).textContent = P?.error ? P.error : P ? `${P.items.length} parts · ${r2(P.pl.T)} mm stock` : '';
    /* the drag view, while nothing is being dragged in it (the drag redraws it itself) */
    const fl = $('#dz-wzflat', w); if (fl && !el._drag && !el._topDrag) { let hint = ''; try { hint = P && !P.error ? cfg.flat($('#dz-wzsvg', w)) : ''; } catch (err) { console.warn(err); } fl.hidden = !hint; $('#dz-wzflath', w).textContent = hint || ''; w.querySelector('.dz-wiz').classList.toggle('dz-wzhasflat', !!hint); }
    if (cfg.grid) { const g = cfg.grid.can(), b = (k, l, t) => `<button type="button" class="btn small" data-wzg="${k}" data-tip="${esc(t)}" ${g[k] ? '' : 'disabled'}>${l}</button>`;
      $('#dz-wzgrid', w).innerHTML = b('col+', '+ Column', g.tips['col+']) + b('col-', '− Column', g.tips['col-']) + b('row+', '+ Row', g.tips['row+']) + b('row-', '− Row', g.tips['row-']); }
    views();
    try { dz3dShow(w, P && !P.error ? cfg.model() : { error: P?.error || '' }); } catch (err) { console.warn(err); } };
  /* ScS: which previews show, and how the space is shared between them - kept for next time */
  let VW = {}; try { VW = JSON.parse(localStorage.getItem('scs_wz_view') || '{}'); } catch {}
  const views = () => { const z = w.querySelector('.dz-wiz'), svg = $('#dz-wzsvg', w), st = $('#dz-appstage', w), has = z.classList.contains('dz-wzhasflat');
    z.classList.toggle('dz-wzno-flat', !!VW.noFlat); z.classList.toggle('dz-wzno-3d', !!VW.no3d); z.classList.toggle('dz-wzno-prev', !!VW.no3d && (!!VW.noFlat || !has));
    w.querySelectorAll('[data-wzv]').forEach(b => b.classList.toggle('on', !(b.dataset.wzv === 'flat' ? VW.noFlat : VW.no3d)));
    const both = has && !VW.noFlat && !VW.no3d;
    if (svg) svg.style.height = both && VW.flatH ? VW.flatH + 'px' : ''; st.style.flexBasis = both && VW.stageH ? VW.stageH + 'px' : ''; };
  const keepVW = () => localStorage.setItem('scs_wz_view', JSON.stringify(VW));
  w.addEventListener('click', (e) => { const v = e.target.closest('[data-wzv]'); if (v) { VW[v.dataset.wzv === 'flat' ? 'noFlat' : 'no3d'] = !VW[v.dataset.wzv === 'flat' ? 'noFlat' : 'no3d']; keepVW(); return views(); }
    const g = e.target.closest('[data-wzg]'); if (g && !g.disabled && cfg.grid) cfg.grid.go(g.dataset.wzg); });
  const sp = $('#dz-wzsplit', w); if (sp) sp.addEventListener('pointerdown', (e) => { e.preventDefault(); const svg = $('#dz-wzsvg', w), st = $('#dz-appstage', w), y0 = e.clientY, h0 = svg.getBoundingClientRect().height, s0 = st.getBoundingClientRect().height;
    sp.setPointerCapture(e.pointerId);
    const mv = (ev) => { const dy = Math.max(120 - h0, Math.min(s0 - 120, ev.clientY - y0)); VW.flatH = Math.round(h0 + dy); VW.stageH = Math.round(s0 - dy); views(); };
    const up = () => { sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); sp.removeEventListener('pointercancel', up); keepVW(); };
    sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up); });
  el._wiz = { redo: (f) => render(f) }; if (cfg.bindFlat) cfg.bindFlat($('#dz-wzsvg', w));
  dzAfWire(w); w.addEventListener('click', cfg.onClick); w.addEventListener('input', cfg.onInput); if (cfg.onChange) w.addEventListener('change', cfg.onChange);
  w.addEventListener('click', (e) => { const pr = e.target.closest('[data-wzpre]'); if (pr) { if (w._3d) w._3d.framed = false; return cfg.preset(pr.dataset.wzpre); }
    const tb = e.target.closest('[data-wzt]'); if (tb) { at = tb.dataset.wzt; return render(); }
    const b = e.target.closest('[data-wz]'); if (!b) return; const S = cfg.steps(), i = S.findIndex(x => x.k === at);
    if (b.dataset.wz === 'skip' || (b.dataset.wz === 'next' && i === S.length - 1)) return d.close(true);
    at = S[Math.max(0, Math.min(S.length - 1, i + (b.dataset.wz === 'next' ? 1 : -1)))].k; render(); });
  d.done.then(() => { el._wiz = null; dz3dFree(w); });
  render(); }
/* opened from the Apps page (a fresh start), once: the app asks as it mounts */
function dzAppFresh() { const f = sessionStorage.getItem('scs_app_new') === '1'; sessionStorage.removeItem('scs_app_new'); return f; }
function dzAppMount(el, id) { const svg = $('#dz-appsvg', el); if (!svg) return; let v = [-20, -20, 440, 440], drag = null;
  /* while a finger pans or pinches, the drawing slides as a picture and is drawn again once the move pauses or ends */
  const L = svg._lv = { vx: v[0], vy: v[1], vw: v[2], vh: v[3] };
  const real = () => { dzLiveEnd(svg, L); Object.assign(L, { vx: v[0], vy: v[1], vw: v[2], vh: v[3] }); svg.setAttribute('viewBox', v.join(' ')); };
  const set = (live) => live ? dzLive(svg, L, { x: v[0], y: v[1], w: v[2], h: v[3] }, real) : real();
  const zoom = (k, cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2, live) => { if (!k) { v = el._fit ? [...el._fit] : [-20, -20, 440, 440]; return set(); } v = [cx - (cx - v[0]) * k, cy - (cy - v[1]) * k, v[2] * k, v[3] * k]; set(live); };
  /* the stage does not move, so it gives the untransformed place and size of the drawing */
  const box = () => { const r = svg.parentElement.getBoundingClientRect(); return { left: r.left, top: r.top, width: svg.clientWidth || r.width }; };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (b) zoom(+b.dataset.z); });
  dzAfWire(el);
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = box(), s = v[2] / r.width; zoom(e.deltaY < 0 ? 0.85 : 1.18, v[0] + (e.clientX - r.left) * s, v[1] + (e.clientY - r.top) * s); }, { passive: false });
  /* one finger or the mouse pans; two fingers pinch to zoom and pan together */
  const ptrs = new Map(); let pin = null;
  const two = () => { const [a, b] = [...ptrs.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, dd: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  svg.addEventListener('pointerdown', (e) => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2) { drag = null; pin = two(); try { svg.setPointerCapture(e.pointerId); } catch {} e.stopImmediatePropagation(); return; }
    if (e.target.closest('[data-drag],[data-cell]')) return; drag = { x: e.clientX, y: e.clientY, v: [...v] }; try { svg.setPointerCapture(e.pointerId); } catch {} }, true);
  svg.addEventListener('pointermove', (e) => { if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pin) { e.stopImmediatePropagation(); if (ptrs.size < 2) return; const n = two(), r = box(), s = v[2] / r.width;
      v = [v[0] - (n.cx - pin.cx) * s, v[1] - (n.cy - pin.cy) * s, v[2], v[3]]; zoom(pin.dd / n.dd, v[0] + (n.cx - r.left) * s, v[1] + (n.cy - r.top) * s, true); pin = n; return; }
    if (!drag) return; const s = v[2] / box().width; v = [drag.v[0] - (e.clientX - drag.x) * s, drag.v[1] - (e.clientY - drag.y) * s, v[2], v[3]]; set(true); }, true);
  const lift = (e) => { ptrs.delete(e.pointerId); if (pin) { e.stopImmediatePropagation(); if (!ptrs.size) pin = null; } drag = null; };
  svg.addEventListener('pointerup', lift, true); svg.addEventListener('pointercancel', lift, true);
  /* a folded section stays folded next time */
  el.addEventListener('toggle', (e) => { const d = e.target; if (!d.matches?.('[data-afsec]')) return; let o = {}; try { o = JSON.parse(localStorage.getItem(DZ_AF_KEY) || '{}'); } catch {} o[d.dataset.afsec] = d.open; localStorage.setItem(DZ_AF_KEY, JSON.stringify(o)); }, true);
  el._zoomFit = () => zoom(0); if (id === 'box') dzBoxMount(el); if (id === 'cabinet') dzCabMount(el); }
