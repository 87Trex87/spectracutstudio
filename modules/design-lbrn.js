'use strict';
/* LightBurn project (.lbrn2): the shapes with every colour's settings from the machine. The format isn't published, so
   what is written here was read from projects saved by LightBurn 1.0 to 2.1 and the field names in LightBurn itself:
   - mm, with Y counted up from the bottom left of the bed (MirrorX and MirrorY False), so every Y is turned over;
   - speeds are always mm/s;
   - type Cut, Scan (fill), Offset (offset fill); pictures have a CutSetting_Img of their own, which may share its
     index with a CutSetting; a layer's number is its place in LightBurn's palette;
   - settings left out fall back to LightBurn's own (20% power, air ON), so all of ours are always written;
   - each outline is a Path of its own: V x y, with c0 the handle going out and c1 the one coming in (x1 alone means none),
     then L (line) or B (curve) from one point to the next. Outlines that belong together sit in a Group;
   - a picture stands on its middle, its natural size is its pixels at 3780 a metre, and its
     rows are stored from the bottom up, as Y runs. */
const dzLbN = (v) => { const n = +(+v).toFixed(5); return Object.is(n, -0) ? 0 : n; };
/* The layer number of a colour: its own, the same one for a shade you can't tell apart, or else the nearest free one. */
function dzLbIndex(c, map) {
  const k = String(c).toUpperCase(); if (map.has(k)) return map.get(k);
  const rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) || 0), a = rgb(/^#[0-9A-F]{3}$/.test(k) ? '#' + [...k.slice(1)].map(x => x + x).join('') : k), used = new Set(map.values());
  const near = LB_COLORS.map(([n, h]) => { const b = rgb(h); return { n: +n, d: Math.max(...a.map((v, i) => Math.abs(v - b[i]))) }; }).sort((x, y) => x.d - y.d);
  const n = near[0].d <= 12 ? near[0].n : (near.find(q => !used.has(q.n)) || near[0]).n; map.set(k, n); return n;
}
function dzLbPath(s, H, idx) {
  const no = (n, i) => Math.abs(n[i] - n[0]) < 1e-6 && Math.abs(n[i + 1] - n[1]) < 1e-6, P = [];
  for (const n of s.p) { const l = P.at(-1); if (l && no(l, 4) && no(n, 2) && Math.hypot(l[0] - n[0], l[1] - n[1]) < 1e-4) { l[4] = n[4]; l[5] = n[5]; continue; } P.push(n.slice(0, 6)); }
  if (s.z && P.length > 2) { const a = P[0], l = P.at(-1); if (no(l, 4) && no(a, 2) && Math.hypot(l[0] - a[0], l[1] - a[1]) < 1e-4) { a[2] = l[2]; a[3] = l[3]; P.pop(); } }
  const n = P.length, cnt = s.z ? n : n - 1, out = new Set(), inn = new Set(); if (n < 2) return ''; let L = '';
  /* a straight closed pair runs there and back; where either end of a stretch has a handle it is a curve, and both ends say theirs */
  for (let i = 0; i < cnt; i++) { const j = (i + 1) % n, line = no(P[i], 4) && no(P[j], 2); if (!line) { out.add(i); inn.add(j); } L += `${line ? 'L' : 'B'}${i} ${j}`; }
  const V = P.map((q, i) => `V${dzLbN(q[0])} ${dzLbN(H - q[1])}` + (out.has(i) ? `c0x${dzLbN(q[4])}c0y${dzLbN(H - q[5])}` : 'c0x1') + (inn.has(i) ? `c1x${dzLbN(q[2])}c1y${dzLbN(H - q[3])}` : 'c1x1')).join('');
  return `<Shape Type="Path" CutIndex="${idx}"><XForm>1 0 0 1 0 0</XForm><VertList>${V}</VertList><PrimList>${L}</PrimList></Shape>\n`;
}
const dzLbGroup = (list, idx) => list.length < 2 ? list.join('') : `<Shape Type="Group" CutIndex="${idx}"><XForm>1 0 0 1 0 0</XForm><Children>\n${list.join('')}</Children></Shape>\n`;
/* The pixels as a PNG on white, so a see-through background doesn't burn, bottom row first. */
async function dzLbPng(url) { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.translate(0, c.height); x.scale(1, -1); x.drawImage(im, 0, 0); return { pw: c.width, ph: c.height, data: c.toDataURL('image/png').split(',')[1] }; }
/* An imported SVG's elements read from the markup being exported, which kerf and left out colours may have changed from what is on the board. */
function dzLbSvgEls(S, o) {
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-5000px;top:0;width:1000px;height:1000px;opacity:0;pointer-events:none';
  host.innerHTML = `<svg id="dz-svg" width="1000" height="1000" viewBox="0 0 ${S.rec.sheet_w} ${S.rec.sheet_h}">${dzOG(S, o)}</svg>`; document.body.append(host);
  try { return dzSvgEls({ ...S, el: host }, o); } finally { host.remove(); }
}
/* { xml, notes }: the project, and what the user should know about it. */
async function dzLbrnOut(S, objs) {
  await dzDataUrls(S); await dzTextFonts(objs);
  const H = +S.rec.sheet_h, L = dzLayers(S), map = new Map(), use = new Map(), notes = [], units = []; let lost = 0, open = 0, noPic = 0;
  const layer = (c, img) => { const idx = dzLbIndex(c, map), k = (img ? 'i' : 's') + idx; if (!use.has(k)) use.set(k, { idx, img, c: LB_COLORS[idx][1], l: L.get(String(c).toUpperCase()) || L.get(LB_COLORS[idx][1]) }); return use.get(k); };
  /* colours with their own number first, so a shade from an imported file never takes one */
  const svg = new Map(objs.filter(o => o.t === 'svg').map(o => [o, dzLbSvgEls(S, o)]));
  for (const c of [...objs.filter(o => o.t !== 'svg' && o.t !== 'image').map(o => o.c), ...[...svg].flatMap(([o, E]) => E.map(e => e.c || o.c)), ...L.keys()]) if (LB_BY.has(String(c).toUpperCase())) dzLbIndex(c, map);
  /* a picture is never burnt with cut settings: it takes the machine's first engrave colour */
  const eng = [...L].find(([, l]) => mchJob(l) === 'engrave' && l.out !== 0)?.[0]; let moved = false;
  const add = (o, subs, c) => { if (!subs?.length) return ''; const y = layer(c); if (y.l && mchJob(y.l) === 'engrave') open += subs.filter(s => !s.z).length; return dzLbGroup(subs.map(s => dzLbPath(s, H, y.idx)).filter(Boolean), y.idx); };
  for (const o of objs) { let x = '';
    if (o.t === 'image') {
      const u = S._data.get(o.ref); let p = null; try { p = u && await dzLbPng(u); } catch {} if (!p) { noPic++; continue; }
      const own = L.get(String(o.c).toUpperCase()), cut = !own || mchJob(own) === 'cut', y = layer(cut && eng ? eng : o.c, true); if (cut && eng) moved = true; if (cut && !eng) y.hold = true;
      const W = p.pw / 3.78, Hn = p.ph / 3.78, a = (o.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), kx = o.w / W * (o.fx ? -1 : 1), ky = o.h / Hn * (o.fy ? -1 : 1), n = (v) => +v.toPrecision(9);
      x = `<Shape Type="Bitmap" CutIndex="${y.idx}" W="${n(W)}" H="${n(Hn)}" Gamma="1" Contrast="0" Brightness="0" EnhanceAmount="0" EnhanceRadius="0" EnhanceDenoise="0" File="" SourceHash="0" Data="${p.data}"><XForm>${n(ca * kx)} ${n(-sa * kx)} ${n(sa * ky)} ${n(ca * ky)} ${dzLbN(o.x + o.w / 2)} ${dzLbN(H - o.y - o.h / 2)}</XForm></Shape>\n`; }
    else if (o.t === 'svg') { const b = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); b.innerHTML = o.markup; lost += [...b.querySelectorAll('text, image, use')].filter(e => !e.closest('defs, clipPath, mask, symbol, marker, pattern')).length;
      const E = svg.get(o).map(e => add(o, e.subs, e.c || o.c)).filter(Boolean); if (E.length) x = dzLbGroup(E, layer(svg.get(o)[0].c || o.c).idx); }
    else x = add(o, o.t === 'text' ? dzMapSubs(dzTextSubs(o), dzLocal2World(o)) : dzToSubs(o), o.c);
    if (!x) continue; const g = o.g && units.find(q => q.g === o.g); if (g) g.x.push(x); else units.push({ g: o.g, x: [x] }); }
  /* the running order: engrave, then score, then cut, so nothing drops out or shifts before it is marked */
  const rank = (y) => y.img ? 0 : y.l ? { engrave: 1, score: 2, cut: 3 }[mchJob(y.l)] : 4, at = [...L.keys()], U = [...use.values()].sort((a, b) => rank(a) - rank(b) || at.indexOf(a.c) - at.indexOf(b.c) || a.idx - b.idx), kps = S.mach?.speed_unit === 'mm/min' ? 1 / 60 : 1;
  const sets = U.map((y, i) => { const l = y.l, fills = l && mchJob(l) === 'engrave', on = !!l && +l.speed > 0 && l.out !== 0 && !y.hold, num = (v, d) => Number.isFinite(+v) && v !== '' && v != null ? +v : d;
    const tag = y.img ? 'CutSetting_Img' : 'CutSetting', type = y.img ? 'Image' : !fills ? 'Cut' : l.mode === 'offset' ? 'Offset' : 'Scan', job = y.img ? 'picture' : l ? { cut: 'cut', engrave: 'engrave', score: 'score' }[mchJob(l)] : 'no settings', power = l ? num(l.power, 0) : 20;
    const F = { index: y.idx, name: `${LB_COLORS[y.idx][2]} ${job}`, minPower: l ? Math.min(power, num(l.min, 0)) : 0, maxPower: power, speed: l && +l.speed > 0 ? l.speed * kps : 100, kerf: 0, runBlower: l?.air ? 1 : 0, numPasses: Math.max(1, Math.round(+l?.passes || 1)), ...(fills || y.img ? { interval: +l?.interval > 0 ? +l.interval : 0.1 } : {}), priority: i, doOutput: on ? 1 : 0, ...(y.img ? { ditherMode: 'stucki' } : {}) };
    return `<${tag} type="${type}">\n${Object.entries(F).map(([k, v]) => `  <${k} Value="${typeof v === 'number' ? dzLbN(v) : esc(v)}"/>\n`).join('')}</${tag}>\n`; });
  const names = (f) => [...new Set(U.filter(f).map(y => mchName(y.c)))].join(', '), none = names(y => !y.l && !y.hold);
  if (none) notes.push(`${none}: the machine has no settings for ${none.includes(',') ? 'these, so they are' : 'this, so it is'} switched off in the file.`);
  const slow = names(y => y.l && !(+y.l.speed > 0)); if (slow) notes.push(`${slow}: no speed set on the machine, so switched off in the file.`);
  if (moved) notes.push(`Pictures use the ${mchName(eng)} engrave settings, not the cut settings of their colour.`);
  if (U.some(y => y.hold)) notes.push('Pictures are switched off in the file: the machine has no engrave colour to burn them with.');
  if (open) notes.push(`${open} open line${open === 1 ? ' is' : 's are'} on a fill colour. LightBurn fills closed shapes only.`);
  if (lost) notes.push(`Text, pictures or copies inside an imported SVG (${lost}) are left out. The SVG export keeps them.`);
  if (noPic) notes.push(`${noPic} picture${noPic === 1 ? '' : 's'} could not be read and ${noPic === 1 ? 'is' : 'are'} left out.`);
  return { n: units.length, notes, xml: `<?xml version="1.0" encoding="UTF-8"?>\n<LightBurnProject AppVersion="1.5.00" FormatVersion="1" MaterialHeight="0" MirrorX="False" MirrorY="False">\n${sets.join('')}${units.map(q => dzLbGroup(q.x, 0)).join('')}</LightBurnProject>\n` };
}
