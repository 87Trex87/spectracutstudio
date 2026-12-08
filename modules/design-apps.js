'use strict';
/* Module: design-apps (build 20). Kerf in one place, and the apps launcher.
   Designs are drawn without kerf. Export asks for it once and grows a copy of every closed cut outline by half of it
   (holes shrink by half); the drawing itself never changes. A shape that already has kerf baked in carries o.kerf (mm),
   shows a tag on the board, and is skipped at export so it is never applied twice. */
const dzKerfOpt = (S) => Object.assign({ on: true, mm: +(localStorage.getItem('scs_dz_kerf') || 0.15) }, S.doc.board?.kerf || {});
/* Which shapes the kerf goes on: closed outlines on a cut or score colour, not engraves, text, pictures or imported SVG. */
const dzKerfable = (S, o) => !o.kerf && !['text', 'image', 'svg', 'line'].includes(o.t) && !dzIsFill(S, o.c) && dzClosed(o).length > 0;
function dzKerfOne(o, mm) { const C = ClipperLib, polys = dzClosed(o);
  const clean = C.Clipper.SimplifyPolygons(dzToC(polys), C.PolyFillType.pftEvenOdd), co = new C.ClipperOffset(2, 0.005 * DZ_CS), sol = new C.Paths();
  co.AddPaths(clean, C.JoinType.jtMiter, C.EndType.etClosedPolygon); co.Execute(sol, mm / 2 * DZ_CS); const subs = dzFromC(sol); if (!subs.length) return null;
  const r = { id: o.id, t: 'path', c: o.c, g: o.g, name: o.name }; dzSetSubs(r, subs); return r; }
/* The objects as they go to the laser: a copy, with kerf on the ones that take it. */
function dzKerfObjs(S, mm) { if (!mm || typeof ClipperLib === 'undefined') return S.doc.objs;
  return S.doc.objs.map(o => dzKerfable(S, o) ? dzKerfOne(o, mm) || o : o); }
/* Bake it into the drawing instead, for when it has to be seen: tagged so export leaves it alone. */
function dzKerfBake(S, mm) { const L = dzObjs(S).filter(o => dzKerfable(S, o)); if (!L.length) return toast('Select closed cut shapes without kerf first.');
  dzPush(S); let n = 0; for (const o of L) { const r = dzKerfOne(o, mm); if (!r) continue; r.kerf = mm; S.doc.objs[S.doc.objs.indexOf(o)] = r; n++; }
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
function dzAppsPage() {
  return `<div class="dz-apps"><p class="muted">Apps make parts in their own screen and send them into a design. They are built one at a time.</p>
    <div class="dz-appgrid">${DZ_APPS.map(a => `<a class="dz-app" href="#design-app/${a.id}"><svg viewBox="0 0 24 24">${a.icon}</svg><b>${esc(a.name)}</b><span>${esc(a.about)}</span>${a.ready ? '' : '<em>Coming next</em>'}</a>`).join('')}</div></div>`;
}
/* Compact panel parts shared by the apps: folding sections that remember open or shut, buttons in a row, and
   number rows with a slider and a box that follow each other. The longer words live in the tooltips. */
const DZ_AF_KEY = 'scs_app_secs';
function dzAfOpen(k, def) { try { const o = JSON.parse(localStorage.getItem(DZ_AF_KEY) || '{}'); return o[k] ?? def; } catch { return def; } }
const dzAf = {
  sec: (k, title, body, open = true, note = '') => `<details class="dz-sec dz-afsec" data-afsec="${k}" ${dzAfOpen(k, open) ? 'open' : ''}><summary><span>${title}</span>${note ? `<i>${esc(note)}</i>` : ''}</summary><div class="dz-sb">${body}</div></details>`,
  seg: (attr, k, v, opts) => `<div class="dz-seg">${opts.map(([id, l, t]) => `<button type="button" class="dz-tb ${String(v) === String(id) ? 'on' : ''}" data-${attr}="${k}" data-v="${id}" data-tip="${esc(t)}">${l}</button>`).join('')}</div>`,
  num: (attr, k, l, v, t, min, max, step = 1, u = 'mm') => `<div class="dz-af" data-tip="${esc(t)}"><span>${l}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v ?? min}" data-${attr}="${k}" aria-label="${esc(l)}"><span class="dz-afv"><input class="in" inputmode="decimal" data-${attr}="${k}" value="${v ?? ''}" aria-label="${esc(l)}">${u ? `<em>${u}</em>` : ''}</span></div>` };
/* The shared screen. The preview zooms with the wheel or the buttons and pans by dragging. */
function dzAppPage(id) { const a = DZ_APPS.find(x => x.id === id); if (!a) return '<p class="muted">No app by that name.</p>';
  return `<div class="dz-appx" id="dz-appx"><nav class="dz-rail dz-apprail"><button type="button" class="dz-ib on" data-tip="Move the view"><svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg></button></nav>
    <div class="dz-stage dz-appstage" id="dz-appstage"><svg id="dz-appsvg" viewBox="-20 -20 440 440"><rect class="dz-sheet" width="400" height="400"/><text x="200" y="205" text-anchor="middle" font-size="14" fill="currentColor" opacity=".45">${esc(a.name)} preview</text></svg>
      <div class="dz-zoom"><button type="button" class="dz-ib" data-z="0.8" data-tip="Zoom in">+</button><button type="button" class="dz-ib" data-z="1.25" data-tip="Zoom out">−</button><button type="button" class="dz-ib" data-z="0" data-tip="Fit">⤢</button></div></div>
    <aside class="dz-panel dz-apppanel"><h3>${esc(a.name)}</h3>${a.ready
      ? `<div id="dz-bxform"></div><div id="dz-bxstat"></div><div class="dz-bxact"><button class="btn primary" id="dz-bxsend" data-tip="Puts the parts into a new design on your machine's bed">Send to a design</button><button class="btn small" id="dz-bxreset" data-tip="Every setting back to its default">Default</button></div>`
      : `<p class="muted tiny">${esc(a.about)}</p><p class="muted tiny">Its settings arrive when this app is built.</p><button class="btn primary dz-off" disabled>Send to a design</button>`}</aside></div>`; }
function dzAppMount(el, id) { const svg = $('#dz-appsvg', el); if (!svg) return; let v = [-20, -20, 440, 440], drag = null;
  const set = () => svg.setAttribute('viewBox', v.join(' '));
  const zoom = (k, cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2) => { if (!k) { v = el._fit ? [...el._fit] : [-20, -20, 440, 440]; return set(); } v = [cx - (cx - v[0]) * k, cy - (cy - v[1]) * k, v[2] * k, v[3] * k]; set(); };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (b) zoom(+b.dataset.z); });
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(), s = v[2] / r.width; zoom(e.deltaY < 0 ? 0.85 : 1.18, v[0] + (e.clientX - r.left) * s, v[1] + (e.clientY - r.top) * s); }, { passive: false });
  svg.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-drag],[data-cell]')) return; drag = { x: e.clientX, y: e.clientY, v: [...v] }; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', (e) => { if (!drag) return; const s = v[2] / svg.getBoundingClientRect().width; v = [drag.v[0] - (e.clientX - drag.x) * s, drag.v[1] - (e.clientY - drag.y) * s, v[2], v[3]]; set(); });
  svg.addEventListener('pointerup', () => { drag = null; });
  /* a slider and its box follow each other; a folded section stays folded next time */
  el.addEventListener('input', (e) => { const r = e.target.closest('.dz-af'); if (r) r.querySelectorAll('input').forEach(i => { if (i !== e.target) i.value = e.target.value; }); }, true);
  el.addEventListener('toggle', (e) => { const d = e.target; if (!d.matches?.('[data-afsec]')) return; let o = {}; try { o = JSON.parse(localStorage.getItem(DZ_AF_KEY) || '{}'); } catch {} o[d.dataset.afsec] = d.open; localStorage.setItem(DZ_AF_KEY, JSON.stringify(o)); }, true);
  el._zoomFit = () => zoom(0); if (id === 'box') dzBoxMount(el); if (id === 'cabinet') dzCabMount(el); }
