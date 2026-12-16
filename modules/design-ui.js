'use strict';
/* Design Studio layout, laid out the InkForge way and dressed like FormaThing: a top bar (back, name, undo, view and
   export), a context bar that shows what you can do with the selection, a tool rail down the left (across the top in
   portrait), a foldable properties panel on the right, a HUD at the bottom left (position and size, Shift / Alt / Ctrl,
   zoom) and the laser colours along the bottom. */
const DZ_IC = {
  back: '<path d="M15 5l-7 7 7 7"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', grid: '<path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16"/>', export: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 14v6h14v-6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>', svg: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 14l2 3 4-6"/>',
  dup: '<rect x="3" y="3" width="11" height="11" rx="1.5"/><path d="M18 13v8M14 17h8"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V4h11v1"/>',
  cut: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 16L19 4M16 16L5 4"/>', paste: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2"/>',
  front: '<path d="M12 2v7M9 5l3-3 3 3"/><path d="M4 14l8-4 8 4-8 4z" fill="currentColor" fill-opacity=".3"/><path d="M4 18l8 4 8-4"/>',
  toback: '<path d="M4 6l8-4 8 4-8 4z"/><path d="M4 10l8 4 8-4" fill="currentColor" fill-opacity=".3"/><path d="M12 15v7M9 19l3 3 3-3"/>',
  fliph: '<path d="M12 3v18"/><path d="M9 7L3 12l6 5zM15 7l6 5-6 5z"/>', flipv: '<path d="M3 12h18"/><path d="M7 9l5-6 5 6zM7 15l5 6 5-6z"/>',
  group: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M2 2h20v20H2z" stroke-dasharray="2 2"/>', ungroup: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  node: '<path d="M4 18C8 6 16 18 20 6"/><rect x="2.5" y="16.5" width="3" height="3"/><rect x="18.5" y="4.5" width="3" height="3"/>', contour: '<rect x="7" y="7" width="10" height="10" rx="1"/><rect x="3" y="3" width="18" height="18" rx="4" stroke-dasharray="3 2"/>',
  topath: '<path d="M4 20L12 4l8 16z"/><circle cx="12" cy="4" r="1.6"/><circle cx="4" cy="20" r="1.6"/><circle cx="20" cy="20" r="1.6"/>',
  selall: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 2"/><path d="M8 12l3 3 5-6"/>', selnone: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 2"/><path d="M9 9l6 6M15 9l-6 6"/>',
  al: '<path d="M4 3v18"/><rect x="7" y="6" width="10" height="4"/><rect x="7" y="14" width="6" height="4"/>', ac: '<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4"/><rect x="8" y="14" width="8" height="4"/>',
  ar: '<path d="M20 3v18"/><rect x="7" y="6" width="10" height="4"/><rect x="11" y="14" width="6" height="4"/>', at: '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="10"/><rect x="14" y="7" width="4" height="6"/>',
  am: '<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12"/><rect x="14" y="8" width="4" height="8"/>', ab: '<path d="M3 20h18"/><rect x="6" y="7" width="4" height="10"/><rect x="14" y="11" width="4" height="6"/>',
  sx: '<path d="M3 4v16M21 4v16"/><rect x="7" y="8" width="3" height="8"/><rect x="14" y="8" width="3" height="8"/>', sy: '<path d="M4 3h16M4 21h16"/><rect x="8" y="7" width="8" height="3"/><rect x="8" y="14" width="8" height="3"/>',
  weld: '<path d="M9 4a6 6 0 1 0 0 12 6 6 0 0 0 6 4 6 6 0 1 0 0-12A6 6 0 0 0 9 4z"/>', sub: '<circle cx="9" cy="10" r="6"/><circle cx="15" cy="14" r="6" stroke-dasharray="2 2"/>',
  int: '<circle cx="9" cy="10" r="6" stroke-dasharray="2 2"/><circle cx="15" cy="14" r="6" stroke-dasharray="2 2"/><path d="M15 8a6 6 0 0 1-6 8 6 6 0 0 1 6-8z" fill="currentColor"/>',
  xor: '<circle cx="9" cy="10" r="6"/><circle cx="15" cy="14" r="6"/>', combine: '<rect x="3" y="3" width="8" height="8"/><circle cx="16" cy="16" r="5"/><path d="M11 7h3v4"/>',
  separate: '<rect x="3" y="3" width="8" height="8"/><circle cx="17" cy="17" r="4"/><path d="M13 13l-1-1"/>',
  laser: '<path d="M12 2v6M12 22v-4"/><path d="M5 12h14"/><circle cx="12" cy="12" r="3"/>', menu: '<path d="M6 9l6 6 6-6"/>',
  fold: '<path d="M9 5l7 7-7 7"/>', unfold: '<path d="M15 5l-7 7 7 7"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  nCorner: '<path d="M4 18L12 6l8 12"/><rect x="10" y="4" width="4" height="4"/>', nSmooth: '<path d="M4 18C6 8 18 8 20 18"/><circle cx="12" cy="10.5" r="2"/>',
  nEven: '<path d="M3 10h18"/><circle cx="12" cy="10" r="2"/><circle cx="3" cy="10" r="1.4"/><circle cx="21" cy="10" r="1.4"/><path d="M5 18C8 12 16 12 19 18"/>',
  nLine: '<path d="M4 18L20 6"/><rect x="10" y="10" width="4" height="4"/>', nAll: '<rect x="4" y="4" width="4" height="4"/><rect x="16" y="4" width="4" height="4"/><rect x="4" y="16" width="4" height="4"/><rect x="16" y="16" width="4" height="4"/>',
  nSimp: '<path d="M3 17c2-6 4 2 6-4s3 3 5-3 3 4 7-3"/><path d="M3 21h18"/>', nBreak: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l12 12M8 16L20 4"/>',
  nSnap: '<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 7h4M14 7h4"/>', nSnapO: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  nSmartN: '<path d="M3 17C7 5 17 5 21 17"/><rect x="9.5" y="5.5" width="5" height="5" transform="rotate(45 12 8)"/>', nDelK: '<path d="M3 16C7 6 17 6 21 16"/><path d="M9 3l6 6M15 3l-6 6"/>',
  nAllH: '<circle cx="12" cy="12" r="2.5"/><path d="M4 12h16"/><circle cx="4" cy="12" r="1.6"/><circle cx="20" cy="12" r="1.6"/><path d="M12 4v16"/><circle cx="12" cy="4" r="1.6"/><circle cx="12" cy="20" r="1.6"/>',
  nTx: '<rect x="5" y="5" width="14" height="14" stroke-dasharray="3 2"/><rect x="3" y="3" width="4" height="4"/><rect x="17" y="17" width="4" height="4"/>',
  nClose: '<circle cx="12" cy="12" r="8"/>', nRev: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>', nJoin: '<path d="M4 12h6M14 12h6"/><circle cx="12" cy="12" r="2"/>',
  nAdd: '<path d="M4 18C8 6 16 18 20 6"/><path d="M12 3v6M9 6h6"/>', nDel: '<path d="M4 18C8 6 16 18 20 6"/><path d="M9 4l6 6M15 4l-6 6"/>'
};
const dzI = (k) => `<svg viewBox="0 0 24 24">${DZ_IC[k] || k}</svg>`;
const dzB = (a, ic, tip, cls = '') => `<button type="button" class="dz-ib ${cls}" data-a="${a}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${dzI(ic)}</button>`;
const DZ_PARTS = [['p-repeat', 'Repeat', 'Copies in a row or grid'], ['p-nest', 'Pack', 'Pack the parts close together on the sheet'],
  ['p-flex', 'Flex cut', 'Living hinge cuts over the selected box'], ['p-fingers', 'Finger joint', 'Finger joint along a straight line'], ['p-split', 'Split', 'Cut the shape in two along the line selected with it'],
  ['p-labels', 'Labels', 'Number the parts in reading order'], ['p-clean', 'Clean', 'Remove tiny segments, stacked copies and overlapping lines'], ['p-check', 'Check', 'Find pieces that drop out and places too thin']];

function dzBuild(S) {
  const box = $('#dz', S.el), ro = !!S.rec.ghost; S.mods = {}; S.fold = localStorage.getItem('scs_dz_fold') === '1';
  box.innerHTML = `<div class="dz-top">
      ${dzB('leave', 'back', 'Back to your designs')}<input class="dz-name" id="dz-name" value="${esc(S.rec.name)}" aria-label="Design name" ${ro ? 'readonly' : ''}>
      <span class="dz-st" id="dz-st">Saved</span><span class="dz-sp"></span>
      ${dzB('undo', 'undo', 'Undo (Ctrl+Z)')}${dzB('redo', 'redo', 'Redo (Ctrl+Y)')}<span class="dz-div"></span>
      ${dzB('board', 'grid', 'Grid, snapping and symmetry')}${dzB('fit', 'fit', 'Fit the sheet on screen (0)')}${dzB('image', 'image', 'Add a picture (engraves)')}${dzB('svg', 'svg', 'Import an SVG file')}
      <button type="button" class="dz-tb dz-appslink" data-a="asm" data-tip="Assemble: join the parts edge to edge on a map, and see them go together in 3D"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="14" width="7" height="6" rx="1"/><path d="M10 7c5 0 4 10 4 10"/></svg><span>Assemble</span></button>
      <a class="dz-tb dz-appslink" href="#design-apps" data-tip="Box maker, cabinet maker and other apps that make parts">${dzI('grid')}<span>Apps</span></a>
      <button type="button" class="dz-ib" data-fs aria-label="Full screen" data-tip="Full screen"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <button type="button" class="dz-export" data-a="export" data-tip="Save it as a LightBurn project with settings, SVG or PNG">${dzI('export')}<span>Export</span></button></div>
    <div class="dz-ctx" id="dz-ctx"></div>
    <div class="dz-main ${S.fold ? 'folded' : ''}" id="dz-main">
      <nav class="dz-rail" aria-label="Tools">${DZ_TOOLS.map(([k, tip, ic, inMenu]) => inMenu ? '' : k === 'shapes' ? dzShapeRail(S) : `<button type="button" class="dz-ib dz-tool ${k === S.tool ? 'on' : ''}" data-tool="${k}" data-tip="${esc(tip)}" aria-label="${esc(tip)}"><svg viewBox="0 0 24 24">${ic}</svg></button>`).join('')}</nav>
      <div class="dz-stage" id="dz-stage"><svg id="dz-svg" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="dz-hud" id="dz-hud"></div>
        <div class="dz-keys">${[['shift', 'Shift', 'Straight moves, 15° turns, add to the selection'], ['alt', 'Alt', 'Free resize, no snapping'], ['ctrl', 'Ctrl', 'Held for the shortcuts']].map(([k, l, t]) => `<button type="button" data-mod="${k}" data-tip="${t}">${l}</button>`).join('')}</div>
        <div class="dz-zoom">${dzB('zout', 'minus', 'Zoom out (-)')}<button type="button" class="dz-pct" data-a="fit" data-tip="Fit the sheet (0)" id="dz-pct">100%</button>${dzB('zin', 'plus', 'Zoom in (+)')}</div>
        <button type="button" class="dz-unfold" data-a="fold" data-tip="Show the panel">${dzI('unfold')}</button></div>
      <aside class="dz-panel" id="dz-panel"></aside></div>
    <div class="dz-cols" id="dz-cols"></div>`;
  if (ro) toast('Read-only: imported for reference. Make a copy from the list to edit.', 4000);
  dzColours(S); dzFit(S); dzDraw(S); dzPanel(S); dzWire(S);
  $('#dz-name', box).addEventListener('change', (e) => { if (ro) return; S.rec.name = e.target.value.trim() || 'Untitled'; dzSave(S); });
}

/* Everything that follows the selection: the context bar, the panel and the HUD. */
function dzPanel(S) { dzCtx(S); dzSide(S); dzHud(S); }

function dzCtx(S) {
  const c = $('#dz-ctx', S.el); if (!c) return; const L = dzObjs(S), o = dzOne(S), ro = !!S.rec.ghost, many = L.length > 1;
  const m = S.meas, J = dzJoint(S), sep = '<span class="dz-div"></span>';
  let tool = dzPenBar(S);
  if (S.tool === 'measure') tool = `<span class="dz-lbl">Measure</span><b class="dz-measbar"><b>${m ? r2(Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y)) + ' mm' : 'Drag across the sheet'}</b></b>
    ${m && L.length ? '<button class="dz-tb" data-a="measfit" data-tip="Scale the selection so this distance becomes a length you type">Scale to…</button>' : ''}`;
  if (S.tool === 'joint') tool = dzJointBar(S);
  if (S.tool === 'corner') tool = dzCnBar(S);
  if (S.tool === 'contour') tool = dzCtBar(S);
  if (S.tool === 'bend') tool = dzBdBar(S);
  if (S.tool === 'split') tool = dzSpBar(S);
  if (S.tool === 'node' && dzNodeObj(S)?.t === 'path') tool = `<span class="dz-lbl" data-tip="Shift or Ctrl + tap a node: add it. Shift + tap another path: edit it too. Tab: next node. M: smart node. Shift+Del: delete keeping the shape. Ctrl+I: invert. Ctrl+Shift+A: all on these paths. Space: pan. Alt: no snapping. Shift while dragging: angle steps">Nodes</span>${dzB('n-corner', 'nCorner', 'Corner: the handles move on their own')}${dzB('n-smooth', 'nSmooth', 'Smooth: the handles stay in line')}${dzB('n-even', 'nEven', 'Even: in line and the same length')}${dzB('n-smart', 'nSmartN', 'Smart: keeps itself smooth as the nodes round it move (M)')}
    ${dzB('n-line', 'nLine', 'Straight: no handles')}${dzB('n-all', 'nAll', 'Pick every node (Ctrl+A)')}${sep}${dzB('n-add', 'nAdd', 'Add a node in the middle of the next segment')}${dzB('n-del', 'nDel', 'Delete the node (Del)')}${dzB('n-delk', 'nDelK', 'Delete the node, keeping the shape of the curve (Shift+Del)')}
    ${dzB('n-simp', 'nSimp', 'Simplify: fewer nodes, the same shape (tap again for simpler)')}${dzB('n-break', 'nBreak', 'Break the path at this node')}${dzB('n-close', 'nClose', 'Close the path (K)')}
    ${dzB('n-rev', 'nRev', 'Reverse the direction')}${dzB('n-join', 'nJoin', 'Join this end to the nearest other end')}${sep}${dzB('n-snap', 'nSnap', 'Snap nodes: a dragged node catches on nodes and paths (Alt drags free)', dzNSnap().on ? 'on' : '')}${dzB('n-snapo', 'nSnapO', 'What nodes snap to')}${dzB('n-allh', 'nAllH', 'Show every handle, not only the picked nodes\' (they can be dragged too)', dzNSnap().allh ? 'on' : '')}${dzB('n-tx', 'nTx', 'Transform box: scale or turn the picked nodes (Shift keeps proportions, or steps the angle)', dzNSnap().tx ? 'on' : '')}${(S.nsel?.size || 0) > 1 ? sep + [['l', 'al', 'Left'], ['c', 'ac', 'Centre'], ['r', 'ar', 'Right'], ['t', 'at', 'Top'], ['m', 'am', 'Middle'], ['b', 'ab', 'Bottom']].map(([q, ic, l]) => dzB('n-al-' + q, ic, 'Line the picked nodes up: ' + l)).join('') + ((S.nsel?.size || 0) > 2 ? dzB('n-dx', 'sx', 'Space the picked nodes evenly across') + dzB('n-dy', 'sy', 'Space the picked nodes evenly down') : '') : ''}`;
  if (!L.length || ro) { c.innerHTML = tool || `<span class="dz-hint">${ro ? 'Read-only.' : 'Select something to see its tools here. Pick a tool on the left to draw.'}</span>`; return; }
  const al = [['l', 'al', 'Left'], ['c', 'ac', 'Centre'], ['r', 'ar', 'Right'], ['t', 'at', 'Top'], ['m', 'am', 'Middle'], ['b', 'ab', 'Bottom']].map(([k, ic, l]) => `<button type="button" class="dz-ib" data-al="${k}" data-tip="Align: ${l}${many ? '' : ' of the sheet'}">${dzI(ic)}</button>`).join('');
  const parts = `<details class="dz-menu"><summary class="dz-tb" data-tip="Laser part tools">${dzI('laser')}<span>Laser</span>${dzI('menu')}</summary><div class="dz-pop">${DZ_PARTS.filter(([k]) => k !== 'p-split' || many).map(([k, l, t]) => `<button type="button" data-a="${k}" data-tip="${esc(t)}">${l}</button>`).join('')}</div></details>`;
  c.innerHTML = (tool ? tool + sep : '')
    + (many ? dzB('selall', 'selall', 'Select all (Ctrl+A)') + dzB('selnone', 'selnone', 'Select none (Esc)') + sep : '')
    + dzB('copy', 'copy', 'Copy (Ctrl+C)') + dzB('cutclip', 'cut', 'Cut (Ctrl+X)') + dzB('dup', 'dup', 'Duplicate (Ctrl+D)') + sep
    + dzB('front', 'front', 'Bring to front (Ctrl+])') + dzB('back', 'toback', 'Send to back (Ctrl+[)') + dzB('fliph', 'fliph', 'Flip left to right (Shift+H)') + dzB('flipv', 'flipv', 'Flip upside down (Shift+V)') + sep
    + al + (L.length > 2 ? dzB('spacex', 'sx', 'Space across: even gaps') + dzB('spacey', 'sy', 'Space down: even gaps') : '') + sep
    + (many ? dzB('weld', 'weld', 'Weld: join into one outline') + dzB('sub', 'sub', 'Subtract the ones on top from the one at the back') + dzB('int', 'int', 'Intersect: only where they all overlap') + dzB('xor', 'xor', 'Exclude: everything except where they overlap')
      + dzB('combine', 'combine', 'Combine into one path, without cutting (holes stay holes)') : '')
    + (L.some(x => x.t === 'path' && x.subs?.length > 1) ? dzB('separate', 'separate', 'Separate: each piece its own path') : '')
    + dzB('contour', 'contour', 'Contour: grow or shrink the outline (O)')
    + (L.some(x => x.t !== 'path' && x.t !== 'text' && x.t !== 'image') ? dzB('topath', 'topath', 'To path: editable outlines') : '')
    + dzB('nodeedit', 'node', 'Edit nodes (A)') + sep + parts + sep
    + (many ? dzB('group', 'group', 'Group (Ctrl+G)') : '') + (L.some(x => x.g) ? dzB('ungroup', 'ungroup', 'Ungroup (Ctrl+Shift+G)') : '')
    + dzB('lock', 'lock', 'Lock: unlock from the sheet panel') + dzB('del', 'del', 'Delete (Del)', 'danger');
}

/* The panel: the sheet when nothing is picked, else what was picked, in folding sections. Numbers step with arrows
   (Shift ten times), positions move with an arrow pad, and help sits behind tooltips. */
const DZ_PIC = { kerf: '<path d="M3 6h18M5 6v12M9 6v9M13 6v12M17 6v9M21 6v12"/>', waffle: '<path d="M3 8h18M3 16h18M8 3v18M16 3v18"/>', unlock: '<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  simp: '<path d="M4 18C8 6 16 18 20 6" stroke-dasharray="2 3"/><path d="M4 18L20 6"/>', centre: '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>' };
function dzSide(S) {
  const p = $('#dz-panel', S.el); if (!p) return; const L = dzObjs(S), o = dzOne(S), I = (k) => `<svg viewBox="0 0 24 24">${DZ_PIC[k] || DZ_ASM_SIC[k] || DZ_IC[k] || ''}</svg>`;
  const stp = (k, v, l, u = 'mm', attr = 'data-p', st = 1, def = null, tip = l) => `<div class="dz-apstp" data-tip="${esc(tip + '. The arrows step ' + st + (u ? ' ' + u : '') + ', with Shift ten times that')}"><span>${l}</span>`
    + `<button type="button" class="dz-ib" data-bdv="${k}" data-bda="${attr}" data-d="${-st}" aria-label="Less">${I('al')}</button><span class="dz-apv"><input class="in" inputmode="decimal" ${attr}="${k}" value="${r2(v ?? 0)}" aria-label="${esc(l)}">${u ? `<em>${u}</em>` : ''}</span>`
    + `<button type="button" class="dz-ib" data-bdv="${k}" data-bda="${attr}" data-d="${st}" aria-label="More">${I('ar')}</button>`
    + (def == null ? '<i></i>' : `<button type="button" class="dz-ib dz-apdef ${r2(+v) === +def ? 'off' : ''}" data-bddef="${k}" data-bda="${attr}" data-v="${def}" data-tip="Back to ${def}${u ? ' ' + u : ''}" aria-label="Default">${I('reset')}</button>`) + `</div>`;
  const ib = (a, ic, tip) => `<button type="button" class="dz-ib" data-a="${a}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${I(ic)}</button>`;
  const sec = (key, title, body, open = true, tip = '') => `<details class="dz-sec" data-sec="${key}" ${(S.secs?.[key] ?? open) ? 'open' : ''}><summary>${title}${tip ? `<span class="dz-apinfo" data-tip="${esc(tip)}">${I('info')}</span>` : ''}</summary><div class="dz-sb">${body}</div></details>`;
  const head = (t, sub = '') => `<div class="dz-lh"><b>${esc(t)}</b>${sub}<span class="dz-sp"></span>${dzB('fold', 'fold', 'Fold the panel away')}</div>`;
  if (!L.length) {
    p.innerHTML = head('Sheet', `<span class="dz-apinfo" data-tip="${esc(`${S.doc.objs.length} object${S.doc.objs.length === 1 ? '' : 's'}. Drag on empty space with a mouse to select several: left to right takes what is wholly inside, right to left anything the box touches. Shift adds to the selection. Two fingers pan and pinch`)}">${I('info')}</span>`)
      + sec('sheet', 'Size and machine', stp('sheet_w', S.rec.sheet_w, 'Width', 'mm', 'data-s', 10, null, 'The sheet width') + stp('sheet_h', S.rec.sheet_h, 'Height', 'mm', 'data-s', 10, null, 'The sheet height')
        + (Modules.on('machines') ? `<div class="dz-pg"><label class="wide"><span>Machine</span><select class="in" data-s="machine_id" id="dz-mach"><option value="">The default machine</option></select></label></div>` : ''))
      + (Modules.on('machines') ? sec('time', 'Time and cost', '<div id="dz-time"></div>', true, 'How long this takes on the machine and what that costs, from its speeds, acceleration, rates and the settings for each colour') : '')
      + sec('make', 'Make', `<div class="dz-acts dz-icacts">${ib('kerftest', 'kerf', 'Kerf test: a comb of slots to find your kerf')}${ib('waffle', 'waffle', 'Waffle grid: slotted strips for a lattice')}${ib('board', 'grid', 'Grid, snapping and symmetry')}${S.doc.objs.some(x => x.lock) ? ib('unlock', 'unlock', 'Unlock everything') : ''}</div>`);
    dzTimeFill(S);
    if ($('#dz-mach', p)) DB.all('SELECT id, name, bed_w, bed_h FROM machines WHERE ghost = 0 ORDER BY is_default DESC, name').then(ms => { const s = $('#dz-mach', p); if (!s) return;
      s.innerHTML += ms.map(m => `<option value="${m.id}" ${m.id === S.rec.machine_id ? 'selected' : ''}>${esc(m.name)} (${r2(m.bed_w || 0)} × ${r2(m.bed_h || 0)})</option>`).join(''); });
    return; }
  const layer = (c) => { const l = dzLayers(S).get(String(c).toUpperCase()); return `<div class="dz-layer"><span class="dz-sw" style="background:${esc(c)}"></span><span>${esc(mchName(c))}</span><small>${{ cut: 'cuts', engrave: 'engraves', score: 'scores' }[l ? mchJob(l) : 'cut']}</small></div>${l ? `<p class="muted tiny dz-lset">${esc(mchLine(l, S.mach.speed_unit))}</p>` : ''}`; };
  if (!o) { const b = dzBoxOf(L), cols = [...new Set(L.map(x => String(x.c).toUpperCase()))];
    p.innerHTML = head(`${L.length} selected`, `<small class="muted">${r2(b.w)} × ${r2(b.h)} mm</small>`) + sec('layers', 'Colours', cols.map(layer).join(''), true, 'Pick a colour along the bottom to move them all to it'); return; }
  if (!p._onm) { p._onm = 1; p.addEventListener('change', (e) => { if (e.target.id !== 'dz-oname') return; const ob = dzOne(S); if (!ob) return;
    dzPush(S); const v = e.target.value.trim().slice(0, 40); if (v) ob.name = v; else delete ob.name; dzSave(S); }); }
  const kind = { rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', poly: o.star ? 'Star' : 'Polygon', text: 'Text', image: 'Picture', svg: o.name || 'Imported SVG', path: o.name || 'Path' }[o.t];
  const nodes = o.t === 'path' ? o.subs.reduce((k, s) => k + s.p.length, 0) : 0;
  const ar = (k, d, ic, t) => `<button type="button" class="dz-ib" data-bdv="${k}" data-bda="data-p" data-d="${d}" data-tip="${esc(t)}" aria-label="${esc(t)}">${I(ic)}</button>`;
  const pad = `<div class="dz-appad" data-tip="Move it: each arrow moves 1 mm, with Shift 10 mm. The middle centres it on the sheet"><div class="dz-appadg dz-bdpad"><i></i>${ar('y', -1, 'au', 'Up')}<i></i>${ar('x', -1, 'al', 'Left')}<button type="button" class="dz-ib" data-bdc="1" data-tip="Centre it on the sheet" aria-label="Centre">${I('centre')}</button>${ar('x', 1, 'ar', 'Right')}<i></i>${ar('y', 1, 'ad', 'Down')}<i></i></div>`
    + `<div class="dz-appadv"><label><span>X</span><input class="in" inputmode="decimal" data-p="x" value="${r2(o.x ?? 0)}" aria-label="X"></label><label><span>Y</span><input class="in" inputmode="decimal" data-p="y" value="${r2(o.y ?? 0)}" aria-label="Y"></label></div></div>`;
  p.innerHTML = head(kind, o.g ? '<small class="muted">in a group</small>' : nodes ? `<small class="muted">${nodes} node${nodes === 1 ? '' : 's'}</small>` : '')
    /* the shape's own name: shown on its card in Assemble and in the box and cabinet parts lists */
    + `<label class="dz-oname" data-tip="Name this shape. Assemble shows it on the part's card"><span>Name</span><input class="in" id="dz-oname" value="${esc(o.name || '')}" placeholder="${esc(kind)}" maxlength="40" aria-label="Shape name"></label>`
    + sec('pos', 'Position and size', pad + stp('w', o.w, 'Width', 'mm', 'data-p', 1, null, 'Its width') + stp('h', o.h, 'Height', 'mm', 'data-p', 1, null, 'Its height') + (o.t === 'path' ? '' : stp('rot', o.rot, 'Rotate', '°', 'data-p', 15, 0, 'Turn it'))
      + `<label class="dz-lock" data-tip="Width and height change together"><input type="checkbox" id="dz-lock" ${S.lock !== false ? 'checked' : ''}> Keep proportions</label>`)
    + (['rect', 'poly', 'text'].includes(o.t) ? sec('shape', o.t === 'text' ? 'Text' : 'Shape', (o.t === 'rect' ? stp('rx', o.rx, 'Corners', 'mm', 'data-p', 1, 0, 'Round the corners') : '') + (o.t === 'poly' ? stp('n', o.n || (o.star ? 5 : 6), o.star ? 'Points' : 'Sides', '', 'data-p', 1, o.star ? 5 : 6, o.star ? 'How many points' : 'How many sides') : '') + (o.t === 'poly' && o.star ? stp('inner', (o.inner || 0.45) * 100, 'Inner', '%', 'data-p', 5, 45, 'How deep the points go') : '')
      + (o.t === 'text' ? `<div class="dz-pg"><label class="wide"><span>Text</span><input class="in" data-p="text" value="${esc(o.text)}"></label><label class="wide"><span>Font</span><select class="in" data-p="font">${DZ_FONTS.map(f => `<option ${f === o.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label></div>` + stp('size', o.size, 'Size', 'mm', 'data-p', 1, null, 'The letter height') : '')) : '')
    + sec('layer', 'Laser colour', layer(o.c), true, 'The colour is the LightBurn layer. Pick another along the bottom')
    + (o.t === 'path' && nodes > 12 ? sec('simp', 'Nodes', `<div class="dz-acts dz-icacts">${ib('simpobj', 'simp', 'Simplify: fewer nodes, the same shape')}${ib('nodeedit', 'node', 'Edit nodes (A)')}</div>`) : '');
}

/* Bottom left: position and size of the selection (a node's position in the node tool), and the zoom. */
function dzHud(S) {
  const h = $('#dz-hud', S.el), L = dzObjs(S); if (!h) return;
  const pc = $('#dz-pct', S.el); if (pc && S.view) pc.textContent = Math.round(100 / dzPx(S) / (96 / 25.4)) + '%';
  if (!L.length) { h.innerHTML = `<span class="dz-hint">${S.rec.sheet_w} × ${S.rec.sheet_h} mm sheet</span>`; return; }
  if (S.tool === 'node' && S.nsel?.size) { const B = dzNodeBox(dzNodeObj(S), S); if (B) { const g = (k, v, t) => `<label class="dz-num" data-tip="${t}"><span>${k.toUpperCase()}</span><input inputmode="decimal" data-nv="${k}" value="${r2(v)}"></label>`;
    h.innerHTML = (B.n === 1 ? g('x', B.x, 'The node: across from the left') + g('y', B.y, 'The node: down from the top') : g('x', B.x, 'Picked nodes: left edge') + g('y', B.y, 'Picked nodes: top edge') + g('w', B.w, 'Picked nodes: width, stretched from the left') + g('h', B.h, 'Picked nodes: height, stretched from the top')) + `<span class="dz-u">mm · ${B.n} node${B.n > 1 ? 's' : ''}</span>`; return; } }
  const b = dzBoxOf(L), f = (k, v, t, dis) => `<label class="dz-num" data-tip="${t}"><span>${k.toUpperCase()}</span><input inputmode="decimal" data-hb="${k}" value="${r2(v)}" ${dis ? 'disabled' : ''}></label>`;
  h.innerHTML = f('x', b.x, 'Across from the left of the sheet') + f('y', b.y, 'Down from the top of the sheet') + f('w', b.w, 'Width') + f('h', b.h, 'Height') + '<span class="dz-u">mm</span>';
}
