'use strict';
/* Module: design-3d (build 31). The 3D view of the Box maker and the cabinet maker: the parts FORMAthing's engine
   makes, each stood where the engine's frame says it goes, so the model is the box as it will be assembled, to its
   real sizes. Drag to turn it, right-drag or Shift-drag to move it, wheel to zoom. Open swings a hinged lid or door,
   lifts a lift-off lid, slides a sliding lid and pulls the drawers out; Tray lifts a tray out; Reset closes it all
   and frames it again. It stands on a grid of 10 mm squares, bold every 100 mm, to judge its size by. One colour for
   every part, from the swatches. three.js r128 is fetched the first time the view opens, as FORMAthing does.
   Engine frame: A is the panel's corner at zero thickness, ea runs along its width, eh up its height, ec through
   its thickness; a flat outline's (u, v) sits at A + eh*H + ea*u - eh*v. Y is up and the front faces +Z. */
const DZ_3D_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
const DZ_3D_COLS = ['#c8a165', '#a0743f', '#e3c99a', '#6b4a2b', '#f1ece2', '#4a4a4a', '#b8473a', '#3f7cac'];
let dz3dLoading = null;
const dz3dLoad = () => window.THREE?.WebGLRenderer ? Promise.resolve() : (dz3dLoading ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = DZ_3D_URL; s.onload = ok; s.onerror = () => { dz3dLoading = null; s.remove(); no(new Error('offline')); }; document.head.append(s); }));
const dz3dCol = () => localStorage.getItem('scs_3d_col') || DZ_3D_COLS[0];

/* Rings to a three.js shape list: each ring inside an odd number of others is a hole in the smallest that holds it. */
function dz3dShapes(rings) {
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p.x * q.y - q.x * p.y; } return a / 2; };
  const inside = (pt, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  const L = rings.filter(r => r.length > 2).map(r => ({ r, a: Math.abs(area(r)) })).sort((a, b) => b.a - a.a), out = [];
  L.forEach((o, i) => { const hold = L.slice(0, i).filter(p => inside(o.r[0], p.r));
    if (hold.length % 2 === 0) { o.shape = new THREE.Shape(o.r.map(q => new THREE.Vector2(q.x, q.y))); out.push(o.shape); }
    else { const host = hold[hold.length - 1]; if (host.shape) host.shape.holes.push(new THREE.Path(o.r.map(q => new THREE.Vector2(q.x, q.y)))); } });
  return out; }
/* The matrix that takes a flat outline (x along the width, y down from the top, z through the thickness) to its place. */
function dz3dFrame(f, H, dy = 0) { const { A, ea, eh, ec } = f, o = { x: A.x + eh.x * H, y: A.y + eh.y * H + dy, z: A.z + eh.z * H };
  return new THREE.Matrix4().set(ea.x, -eh.x, ec.x, o.x, ea.y, -eh.y, ec.y, o.y, ea.z, -eh.z, ec.z, o.z, 0, 0, 0, 1); }
/* The parts of a model: [{ name, rings, m (Matrix4), t }]. src: [{ e, only, dy }], over: { panel name: rings }. */
function dz3dParts(model) { if (model.parts) { const out = model.parts.slice(); out.pl = model.pl || {}; return out; } const out = [];
  for (const src of model.src) { let pl; try { pl = DZ_BOX.plan(src.e); } catch (err) { return { error: err.message }; } if (pl.error) return { error: pl.error };
    const pans = DZ_BOX.panels(pl, Math.max(0, +src.e.fit || 0)), T = pl.T;
    for (const pn of pans) { if (pn.boardOnly || (src.only && !src.only.includes(pn.name))) continue;
      if (pn.asm?.kind === 'flat') { out.push({ name: pn.name, rings: pn.asm.rings, t: pn.asm.t || T, m: new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, pn.asm.y + (src.dy || 0), 0, 1, 0, 0, 0, 0, 0, 1) }); continue; }
      if (pn.asm?.kind === 'bend' || !pn.frame) continue;
      const rings = model.over?.[pn.name] || DZ_BOX.rings(pn, 0, 0, false); if (!rings.length) continue;
      out.push({ name: pn.name, rings, t: T, m: dz3dFrame(pn.frame, pn.H, src.dy || 0), door: pn.doorAxis, handleOf: pn.handleOf }); }
    if (!out.pl) out.pl = pl; }
  return out; }

/* ---------- Bends (Assemble's Flex bend parts) ----------
   A bend is { kind: 'hinge' | 'corner', axis: 'w' (the fold runs top to bottom, across the width) | 'h' (runs side to
   side, down the height), at: where it starts, mm from the left or top edge, len: how long the bending stretch is,
   ang: its angle in degrees (a hinge's angle when shut), open: a hinge's angle when open, dir: 1 or -1 }.
   The fold is FORMAthing's (and FORMA's) bend chain: every layer through the thickness rides its own radius, and each
   fold carries on from wherever the one before it left the strip. A corner stays put; a hinge moves with Open. */
function dz3dBendChain(zones) {
  let frame = { x: zones.length ? zones[0].start : 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1 }, cursor = frame.x; const first = frame.x;
  const built = zones.map(zone => { const zs = zone.start, zl = Math.max(0.01, zone.length), dir = (zone.dir === -1 ? -1 : 1) * -1, th = Math.max(0, zone.theta), has = th > 1e-6;
    const Rn = has ? zl / th : 0, kappa = has ? th / zl : 0, lead = zs - cursor;
    if (lead > 0) frame = { ...frame, x: frame.x + lead * frame.tx, z: frame.z + lead * frame.tz }; cursor = zs + zl;
    const f = frame, eTx = has ? Math.cos(th) : 1, eTz = has ? -dir * Math.sin(th) : 0, eNx = has ? dir * Math.sin(th) : 0, eNz = has ? Math.cos(th) : 1;
    const eU = has ? Rn * Math.sin(th) : zl, eZ = has ? -dir * Rn * (1 - Math.cos(th)) : 0;
    frame = { x: f.x + eU * f.tx + eZ * f.nx, z: f.z + eU * f.tz + eZ * f.nz, tx: eTx * f.tx + eTz * f.nx, tz: eTx * f.tz + eTz * f.nz, nx: eNx * f.tx + eNz * f.nx, nz: eNx * f.tz + eNz * f.nz };
    return { zs, zl, dir, Rn, kappa, has, sf: f, ef: frame }; });
  return { first, built }; }
function dz3dBendMap(u, zr, C) { const { first, built } = C, B = built; if (!B.length || u <= first) return [u, zr];
  for (let k = 0; k < B.length; k++) { const b = B[k];
    if (u <= b.zs) { const f = k ? B[k - 1].ef : B[0].sf, d = u - (k ? B[k - 1].zs + B[k - 1].zl : first); return [f.x + d * f.tx + zr * f.nx, f.z + d * f.tz + zr * f.nz]; }
    if (u <= b.zs + b.zl) { const d = u - b.zs, f = b.sf; let lu = d, lz = zr;
      if (b.has) { const ph = b.kappa * d; lu = (b.Rn + b.dir * zr) * Math.sin(ph); lz = -b.dir * b.Rn * (1 - Math.cos(ph)) + zr * Math.cos(ph); }
      return [f.x + lu * f.tx + lz * f.nx, f.z + lu * f.tz + lz * f.nz]; } }
  const L = B[B.length - 1], f = L.ef, d = u - (L.zs + L.zl); return [f.x + d * f.tx + zr * f.nx, f.z + d * f.tz + zr * f.nz]; }
/* the rings with points added across every bend, so a plain rectangle has enough mesh to curve */
function dz3dBendRings(rings, bends) { let out = rings;
  for (const z of bends) { const ax = z.axis !== 'h', lo = +z.at || 0, hi = lo + Math.max(0.1, +z.len || 0), lines = []; for (let i = 0; i <= 24; i++) lines.push(lo + (hi - lo) * i / 24);
    out = out.map(r => { const o = []; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], av = ax ? a.x : a.y, bv = ax ? b.x : b.y; o.push(a); if (av === bv) continue;
      lines.filter(L => (av < L) !== (bv < L)).sort((p, q) => av < bv ? p - q : q - p).forEach(L => { const f = (L - av) / (bv - av); o.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }); }); } return o; }); }
  return out; }
const dz3dBendAng = (z, k) => z.kind === 'hinge' ? (+z.ang || 0) + ((+z.open || 0) - (+z.ang || 0)) * k : +z.ang || 0;
/* the fold as a function of a point in the part's own flat space, at Open k */
function dz3dBendXf(bends, t, k) { const half = t / 2, zz = (ax) => bends.filter(z => (z.axis !== 'h') === ax).map(z => ({ start: +z.at || 0, length: Math.max(0.1, +z.len || 0), theta: dz3dBendAng(z, k) * Math.PI / 180, dir: z.dir === -1 ? -1 : 1 })).sort((a, b) => a.start - b.start);
  const cw = dz3dBendChain(zz(true)), ch = dz3dBendChain(zz(false));
  return (x, y, zf) => { let z = zf - half; if (cw.built.length) [x, z] = dz3dBendMap(x, z, cw); if (ch.built.length) [y, z] = dz3dBendMap(y, z, ch); return [x, y, half + z]; }; }
/* where a flat stretch of a bent part has gone: the matrix that takes its flat points (near x, y) to their bent place */
function dz3dBendFrame(bends, t, k, x, y) { const f = dz3dBendXf(bends, t, k), P = f(x, y, 0), d = (q) => new THREE.Vector3(q[0] - P[0], q[1] - P[1], q[2] - P[2]);
  const ex = d(f(x + 1, y, 0)), ey = d(f(x, y + 1, 0)), ez = d(f(x, y, 1)), m = new THREE.Matrix4().makeBasis(ex, ey, ez), o = new THREE.Vector3(x, y, 0).applyMatrix4(m);
  return m.setPosition(P[0] - o.x, P[1] - o.y, P[2] - o.z); }
/* bend a part's mesh to Open k (0 shut, 1 open), from the flat points kept when it was made */
function dz3dBendPose(p, k, line) { const g = p.mesh.geometry, flat = g.userData.flat; if (!flat || p.bk === k) return false; p.bk = k;
  const f = dz3dBendXf(p.bends, p.t, k), arr = g.attributes.position.array;
  for (let j = 0; j < flat.length; j += 3) { const q = f(flat[j], flat[j + 1], flat[j + 2]); arr[j] = q[0]; arr[j + 1] = q[1]; arr[j + 2] = q[2]; }
  g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  const e = p.mesh.children.find(c => c.isLineSegments); if (e) { e.geometry.dispose(); e.geometry = new THREE.EdgesGeometry(g, 25); } return true; }
/* The view itself, made once per app screen and rebuilt into whenever the settings change. */
/* every 3D view made; one whose page has gone is let go of when the next is made */
const DZ_3D_LIVE = new Set();
function dz3dShow(el, model) { const st = $('#dz-appstage', el); let V = el._3d;
  for (const W of DZ_3D_LIVE) if (!W.box.isConnected && W.el !== el) dz3dFree(W.el);
  if (!V) { st.insertAdjacentHTML('beforeend', `<div class="dz-3d" id="dz-3d"><div class="dz-3dmsg muted">Loading the 3D view…</div>
      <div class="dz-3dbar"><button type="button" class="dz-tb" data-3d="open" data-tip="Open or close the lid, doors and drawers">Open</button><button type="button" class="dz-tb" data-3d="tray" data-tip="Lift the tray out, or put it back" hidden>Tray</button><button type="button" class="dz-tb" data-3d="reset" data-tip="Close everything and frame it again">Reset</button>
        <span class="dz-3dsw">${DZ_3D_COLS.map(c => `<button type="button" data-3dc="${c}" style="background:${c}" data-tip="Colour of the preview" aria-label="Colour ${c}"></button>`).join('')}</span></div>
      <div class="dz-3dinfo muted tiny"></div></div>`);
    V = el._3d = { box: $('#dz-3d', st), el, open: 0, openT: 0, tray: 0, trayT: 0 }; DZ_3D_LIVE.add(V); dz3dWire(el, V); }
  V.box.hidden = false; V.model = model;
  if (model.error) { $('.dz-3dmsg', V.box).textContent = model.error; $('.dz-3dmsg', V.box).hidden = false; if (V.group) V.group.visible = false; V.draw?.(); return; }
  dz3dLoad().then(() => { if (!V.scene) dz3dInit(V); if (V.model === model) dz3dBuild(V, model); })
    .catch(() => { $('.dz-3dmsg', V.box).textContent = 'The 3D view needs the internet the first time, to fetch its drawing library. Check the connection and try again.'; }); }
/* The true box round a group's meshes, from their corners: setFromObject boxes each part's own box, which grows
   when a part is stored turned (Assemble's turned cards). */
function dz3dBox(g) { const bb = new THREE.Box3(), v = new THREE.Vector3();
  g.traverse(o => { if (!o.isMesh || !o.geometry?.attributes?.position) return; const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) bb.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); });
  return bb; }
function dz3dHide(el) { if (el._3d) el._3d.box.hidden = true; }
/* Lets go of a 3D view for good: its frame, observer, meshes and the WebGL context (a page may only hold a few). */
function dz3dFree(el) { const V = el?._3d; if (!V) return; el._3d = null; DZ_3D_LIVE.delete(V); if (V.raf) cancelAnimationFrame(V.raf); V.raf = 1; V.ro?.disconnect();
  V.scene?.traverse(o => { o.geometry?.dispose(); }); V.mat?.dispose(); V.line?.dispose(); V.matHi?.dispose();
  if (V.renderer) { V.renderer.dispose(); V.renderer.forceContextLoss?.(); V.renderer.domElement.remove(); } }
function dz3dInit(V) {
  const R = V.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); V.box.prepend(R.domElement);
  V.scene = new THREE.Scene(); V.cam = new THREE.PerspectiveCamera(35, 1, 1, 100000);
  V.scene.add(new THREE.HemisphereLight(0xffffff, 0x554433, 0.75)); const sun = new THREE.DirectionalLight(0xffffff, 0.75); sun.position.set(0.6, 1, 0.8); V.scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.25); fill.position.set(-0.8, 0.4, -0.6); V.scene.add(fill);
  V.orb = { th: -0.6, ph: 1.05, d: 800, tx: 0, ty: 0, tz: 0 };
  V.draw = () => { if (V.raf) return; V.raf = requestAnimationFrame(() => { V.raf = 0; dz3dFrameDraw(V); }); };
  (V.ro = new ResizeObserver(() => V.draw())).observe(V.box); }
function dz3dBuild(V, model) { $('.dz-3dmsg', V.box).hidden = true;
  const parts = dz3dParts(model); if (parts.error) { $('.dz-3dmsg', V.box).textContent = parts.error; $('.dz-3dmsg', V.box).hidden = false; return; }
  if (V.group) { V.scene.remove(V.group); V.group.traverse(o => { o.geometry?.dispose(); }); }
  const g = V.group = new THREE.Group(), mat = V.mat ||= new THREE.MeshStandardMaterial({ color: dz3dCol(), roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), line = V.line ||= new THREE.LineBasicMaterial({ color: 0x2a1d10, transparent: true, opacity: 0.45 });
  V.parts = [];
  for (const p of parts) { const shapes = dz3dShapes(p.bends?.length ? dz3dBendRings(p.rings, p.bends) : p.rings); if (!shapes.length) continue;
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: p.t, bevelEnabled: false, curveSegments: 8 }), mesh = new THREE.Mesh(geo, mat);
    if (p.bends?.length) geo.userData.flat = geo.attributes.position.array.slice();
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), line)); mesh.matrixAutoUpdate = false; mesh.matrix.copy(p.m); g.add(mesh);
    V.parts.push({ ...p, mesh, base: p.m.clone() }); if (p.bends?.length) dz3dBendPose(V.parts[V.parts.length - 1], 0); }
  if (model.key) dz3dKey(V, model.key, mat, line);
  /* set down on the grid, in the middle */
  g.updateMatrixWorld(true); const bb = dz3dBox(g), c = bb.getCenter(new THREE.Vector3());
  g.position.set(-c.x, -bb.min.y, -c.z); V.size = bb.getSize(new THREE.Vector3()); V.scene.add(g);
  dz3dRoles(V, parts.pl, model);
  dz3dGrid(V); $('[data-3d="tray"]', V.box).hidden = !V.parts.some(p => p.role === 'tray'); $('[data-3d="open"]', V.box).hidden = !V.parts.some(p => p.role && p.role !== 'tray');
  $('.dz-3dinfo', V.box).textContent = `${Math.round(V.size.x)} × ${Math.round(V.size.y)} × ${Math.round(V.size.z)} mm · grid 10 mm, bold lines every 100 mm`;
  if (!V.framed) dz3dFit(V); dz3dPose(V); dz3dHi(V, V.hiId); V.draw(); }
/* One part shown picked, in the accent colour (Assemble). */
function dz3dHi(V, id) { if (!V) return; V.hiId = id; if (!V.parts || !window.THREE) return;
  const hi = V.matHi ||= new THREE.MeshStandardMaterial({ color: '#e89a45', emissive: 0x3a2000, roughness: 0.7, metalness: 0, side: THREE.DoubleSide });
  for (const p of V.parts) if (p.mesh && V.mat) p.mesh.material = id && p.id === id ? hi : V.mat;
  if (V.hiG) { V.hiG.parent?.remove(V.hiG); V.hiG.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); V.hiG = null; }
  const P = id && V.parts.find(p => p.id === id); if (P?.mesh) dz3dHiEdges(V, P);
  V.draw?.(); }
/* The picked part's edges, each a solid strip in its edge colour on both faces, just inside the edge, so it shows
   which way the part faces. On a bent part the strips are built in short lengths that follow the bend as it is now,
   and are built again as it opens and closes. */
function dz3dHiEdges(V, P) { if (V.hiG) { V.hiG.parent?.remove(V.hiG); V.hiG.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); V.hiG = null; }
  const E = V.hiEdges?.(P.id); if (!E?.length) return; const G = V.hiG = new THREE.Group(), t = P.t || 3, c = E.reduce((s, e) => s.add(new THREE.Vector2(e.a.x + e.b.x, e.a.y + e.b.y)), new THREE.Vector2()).multiplyScalar(0.5 / E.length);
  const span = Math.max(...E.map(e => Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y))), w = Math.max(2, Math.min(8, span * 0.035)), h = 0.4, bent = P.bends?.length ? dz3dBendXf(P.bends, t, P.bk || 0) : null;
  const at = (x, y, z) => bent ? new THREE.Vector3(...bent(x, y, z)) : new THREE.Vector3(x, y, z);
  for (const e of E) { const a = new THREE.Vector2(e.a.x, e.a.y), b = new THREE.Vector2(e.b.x, e.b.y), L = a.distanceTo(b); if (L < 0.5) continue; const mat = new THREE.MeshBasicMaterial({ color: e.col });
    const d = b.clone().sub(a).normalize(), n = new THREE.Vector2(-d.y, d.x), mid = a.clone().add(b).multiplyScalar(0.5); if (c.clone().sub(mid).dot(n) < 0) n.negate();
    const s0 = a.clone().addScaledVector(d, t + 1).addScaledVector(n, w / 2 + t), len = Math.max(1, L - 2 * t - 2), steps = bent ? Math.max(1, Math.ceil(len / 4)) : 1;
    for (const z of [-h / 2, t + h / 2]) for (let k = 0; k < steps; k++) { const p0 = s0.clone().addScaledVector(d, len * k / steps), p1 = s0.clone().addScaledVector(d, len * (k + 1) / steps);
      const A3 = at(p0.x, p0.y, z), B3 = at(p1.x, p1.y, z), W3 = at(p0.x + n.x, p0.y + n.y, z), X = B3.clone().sub(A3), l = X.length(); if (l < 1e-6) continue; X.normalize();
      const Y = W3.sub(A3); Y.addScaledVector(X, -Y.dot(X)).normalize(); const Z = X.clone().cross(Y);
      const m = new THREE.Mesh(new THREE.BoxGeometry(l, w, h), mat); m.matrixAutoUpdate = false; m.matrix.makeBasis(X, Y, Z).setPosition(A3.clone().add(B3).multiplyScalar(0.5)); G.add(m); } }
  P.mesh.add(G); }
/* What moves when it opens, and how: a part's role and, for turning ones, its axis. */
function dz3dRoles(V, pl, model) { if (model.parts) return; const P = V.parts, wb = (p) => new THREE.Box3().setFromObject(p.mesh), Z = pl.Z || V.size.z, Y = pl.Y || V.size.y;
  const lid = P.filter(p => /^Lid( |$)/.test(p.name) || p.name === 'Key handle'), lidKind = model.lid || pl.lid;
  if (lid.length) { const bb = lid.reduce((b, p) => b.union(wb(p)), new THREE.Box3()), T = pl.T || 3;
    for (const p of lid) { p.role = 'lid';
      if (lidKind === 'knuckle' && pl.knuckle) p.turn = { o: new THREE.Vector3(0, pl.Y + pl.knuckle.rb, -pl.Z / 2 - pl.knuckle.c), ax: new THREE.Vector3(1, 0, 0), a: -95 };
      else if (lidKind === 'flex') p.turn = { o: new THREE.Vector3(0, bb.max.y - T / 2, bb.min.z), ax: new THREE.Vector3(1, 0, 0), a: -100 };
      else if (lidKind === 'hinged') p.turn = { o: new THREE.Vector3(0, bb.max.y - T / 2, bb.min.z + T / 2), ax: new THREE.Vector3(1, 0, 0), a: -105 };
      else if (lidKind === 'slide') p.move = new THREE.Vector3(0, 0, Z * 0.8);
      else p.move = new THREE.Vector3(0, Math.max(40, Y * 0.5), -Z * 0.15); } }
  for (const p of P) { if (/^Tray /.test(p.name)) { p.role = 'tray'; p.move = new THREE.Vector3(0, Y + 20, 0); }
    const dr = /^(Drawer [\d.]+)/.exec(p.name); if (dr) { p.role = 'drawer'; p.move = new THREE.Vector3(0, 0, Z * 0.65); }
    if (p.door) { const d = p.door, ctr = wb(p).getCenter(new THREE.Vector3()), o = new THREE.Vector3(d.x, 0, d.z), ax = new THREE.Vector3(0, 1, 0);
      /* the way that brings its middle forward */
      const a = d.angle || 100, fw = (s) => ctr.clone().sub(o).applyAxisAngle(ax, s * a * Math.PI / 180).z;
      p.role = 'door'; p.turn = { o, ax, a: fw(1) > fw(-1) ? a : -a };
      for (const h of P) if (h.handleOf === p.name) { h.role = 'door'; h.turn = p.turn; } } } }
/* Every part at its place for how far open (0 to 1) and how far the tray is lifted. */
function dz3dPose(V) {
  for (const p of V.parts) { const k = p.role === 'tray' ? V.trayT : p.role ? V.openT : 0; let m = p.base.clone(); if (p.bends?.length && dz3dBendPose(p, k) && V.hiG && V.hiG.parent === p.mesh) dz3dHiEdges(V, p);
    if (k && p.turn) { const { o, ax, a } = p.turn, R = new THREE.Matrix4().makeRotationAxis(ax, a * k * Math.PI / 180);
      m = new THREE.Matrix4().makeTranslation(o.x, o.y, o.z).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-o.x, -o.y, -o.z)).multiply(m); }
    /* a lid that lifts and tilts has both: it turns, then the whole lifts */
    if (k && p.move) m = new THREE.Matrix4().makeTranslation(p.move.x * k, p.move.y * k, p.move.z * k).multiply(m);
    /* a bent part joined by one flat stretch keeps that stretch where it was joined while its hinges open */
    if (k && p.bends?.length && p.bendAt) m.multiply(dz3dBendFrame(p.bends, p.t, 0, p.bendAt.x, p.bendAt.y)).multiply(dz3dBendFrame(p.bends, p.t, k, p.bendAt.x, p.bendAt.y).invert());
    p.mesh.matrix.copy(m); p.mesh.matrixWorldNeedsUpdate = true; } }
/* The key handle stands up through its slots, its grip on top of the lid. */
function dz3dKey(V, key, mat, line) { const lid = V.parts.find(p => p.name === 'Lid'), rim = V.parts.find(p => p.name === 'Lid rim'); if (!lid || !rim) return;
  lid.mesh.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(lid.mesh), C = bb.getCenter(new THREE.Vector3());
  const e = new THREE.Vector3().setFromMatrixColumn(rim.base, 0).setY(0).normalize(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3().crossVectors(e, up).normalize();
  const o = new THREE.Vector3(C.x, bb.max.y + key.base, C.z).addScaledVector(e, -key.w / 2).addScaledVector(c, -key.t / 2);
  const m = new THREE.Matrix4().set(e.x, 0, c.x, o.x, e.y, -1, c.y, o.y, e.z, 0, c.z, o.z, 0, 0, 0, 1);
  const geo = new THREE.ExtrudeGeometry(dz3dShapes(key.rings), { depth: key.t, bevelEnabled: false, curveSegments: 8 }), mesh = new THREE.Mesh(geo, mat);
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), line)); mesh.matrixAutoUpdate = false; mesh.matrix.copy(m); V.group.add(mesh);
  V.parts.push({ name: 'Key handle', mesh, base: m.clone(), rings: key.rings, m: m.clone() }); }
function dz3dGrid(V) { if (V.grid) { V.scene.remove(V.grid); V.grid.traverse(o => o.geometry?.dispose()); }
  const n = Math.max(300, Math.ceil(Math.max(V.size.x, V.size.z) * 2.2 / 100) * 100), G = V.grid = new THREE.Group();
  const minor = new THREE.GridHelper(n, n / 10, 0x8a8f94, 0x8a8f94); minor.material.transparent = true; minor.material.opacity = 0.18;
  const major = new THREE.GridHelper(n, n / 100, 0xe89a45, 0xb0b5ba); major.material.transparent = true; major.material.opacity = 0.55; major.position.y = 0.05;
  G.add(minor, major); G.position.y = -0.2; V.scene.add(G); }
function dz3dFit(V) { const s = V.size || new THREE.Vector3(200, 200, 200), r = Math.max(s.x, s.y, s.z);
  /* a narrow view (a split, a phone) stands further back, so the sides are not cut off */
  const bw = V.box?.clientWidth || 0, bh = V.box?.clientHeight || 0, nar = bw && bh ? Math.max(1, 1.3 / (bw / bh)) : 1;
  Object.assign(V.orb, { th: -0.6, ph: 1.05, d: (r * 2.6 + 60) * nar, tx: 0, ty: s.y / 2, tz: 0 }); V.framed = true; }
function dz3dFrameDraw(V) { if (!V.renderer || V.box.hidden) return;
  const w = V.box.clientWidth, h = V.box.clientHeight; if (!w || !h) return;
  const R = V.renderer; if (R.domElement.width !== Math.round(w * R.getPixelRatio()) || R.domElement.height !== Math.round(h * R.getPixelRatio())) R.setSize(w, h, false);
  /* ease the lid and tray toward where they are going */
  let more = false; for (const k of ['open', 'tray']) { const d = V[k] - V[k + 'T']; if (Math.abs(d) > 0.002) { V[k + 'T'] += d * Math.min(0.9, 0.18 * (k === 'open' ? V.speed || 1 : 1)); more = true; } else V[k + 'T'] = V[k]; }
  dz3dPose(V);
  /* zoom stays between close up and a few times the fitted view; the view cannot be dragged far off the model */
  const o = V.orb, sz = V.size || new THREE.Vector3(200, 200, 200), rr = Math.max(sz.x, sz.y, sz.z), fit = rr * 2.6 + 60;
  o.d = Math.min(fit * 4, Math.max(fit * 0.12, o.d)); const cl = (x, a, b) => Math.min(b, Math.max(a, x));
  o.tx = cl(o.tx, -rr * 1.5, rr * 1.5); o.tz = cl(o.tz, -rr * 1.5, rr * 1.5); o.ty = cl(o.ty, -rr, sz.y + rr);
  const t = new THREE.Vector3(o.tx, o.ty, o.tz);
  V.cam.aspect = w / h; V.cam.near = o.d / 100; V.cam.far = o.d * 100; V.cam.updateProjectionMatrix();
  V.cam.position.set(t.x + o.d * Math.sin(o.ph) * Math.sin(o.th), t.y + o.d * Math.cos(o.ph), t.z + o.d * Math.sin(o.ph) * Math.cos(o.th)); V.cam.lookAt(t);
  R.render(V.scene, V.cam); if (more) V.draw(); }
function dz3dWire(el, V) { const box = V.box; let drag = null;
  /* one finger or the mouse turns the view (right button or Shift pans); two fingers pinch to zoom and drag to pan */
  const ptrs = new Map(); let pin = null;
  const two = () => { const [a, b] = [...ptrs.values()]; return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, dd: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  const pan = (o0, dx, dy) => { const o = V.orb, k = o0.d / box.clientHeight * 0.8, c = Math.cos(o0.th), s = Math.sin(o0.th); o.tx = o0.tx - (dx * c) * k; o.tz = o0.tz + (dx * s) * k; o.ty = o0.ty + dy * k; };
  box.addEventListener('pointerdown', (e) => { if (e.target.tagName !== 'CANVAS') return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { e.target.setPointerCapture(e.pointerId); } catch {}
    if (ptrs.size >= 2) { drag = null; pin = { ...two(), o: { ...V.orb } }; return; }
    drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, o: { ...V.orb } }; });
  box.addEventListener('pointermove', (e) => { if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pin) { if (ptrs.size < 2) return; const n = two(); pan(pin.o, n.cx - pin.cx, n.cy - pin.cy); V.orb.d = pin.o.d * pin.dd / n.dd; return V.draw(); }
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, o = V.orb;
    if (drag.pan) pan(drag.o, dx, dy);
    else { o.th = drag.o.th - dx * 0.008; o.ph = Math.max(0.08, Math.min(Math.PI - 0.08, drag.o.ph - dy * 0.008)); }
    V.draw(); });
  const lift = (e) => { ptrs.delete(e.pointerId); if (pin) { if (!ptrs.size) pin = null; return true; } };
  box.addEventListener('pointercancel', (e) => { lift(e); drag = null; });
  /* a click that did not turn the view picks the part under it, where the screen asks (Assemble) */
  box.addEventListener('pointerup', (e) => { if (lift(e)) return; const dn = drag; drag = null; if (!dn || !V.onPick || !V.parts || !V.cam || Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 4) return;
    const r = V.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), V.cam);
    const hit = ray.intersectObjects(V.parts.map(p => p.mesh), false)[0]; V.onPick(hit ? V.parts.find(p => p.mesh === hit.object) : null); });
  box.addEventListener('contextmenu', (e) => e.preventDefault());
  box.addEventListener('wheel', (e) => { if (e.target.tagName !== 'CANVAS') return; e.preventDefault(); V.orb.d *= e.deltaY < 0 ? 0.88 : 1.14; V.draw(); }, { passive: false });
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-3d],[data-3dc]'); if (!b) return;
    if (b.dataset['3dc']) { localStorage.setItem('scs_3d_col', b.dataset['3dc']); V.mat?.color.set(b.dataset['3dc']); return V.draw?.(); }
    const a = b.dataset['3d'];
    /* opening, closing or resetting lets go of the picked part first: its edge strips would be rebuilt on every frame */
    if ((a === 'open' || a === 'tray' || a === 'reset') && V.hiId) V.onPick ? V.onPick(null) : dz3dHi(V, null);
    if (a === 'open') V.open = V.open ? 0 : 1; if (a === 'tray') V.tray = V.tray ? 0 : 1;
    if (a === 'reset') { V.open = 0; V.tray = 0; if (V.scene) dz3dFit(V); }
    $('[data-3d="open"]', box).textContent = V.open ? 'Close' : 'Open'; $('[data-3d="tray"]', box).textContent = V.tray ? 'Tray back' : 'Tray'; V.draw?.(); }); }
