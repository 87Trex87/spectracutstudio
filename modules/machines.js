'use strict';
/* Module: machines. The lasers in the shop, combining FORMA's machine form (type, wattage, bed, rates, cut settings by
   stroke colour) with FormaThing's (speed unit, acceleration, rapid, calibration, set-up fee, fast whitespace).
   Cut settings are kept per colour in `layers` (JSON [{ c, mode, speed, power, min, passes, air, interval, out }]),
   using LightBurn's layer palette (00 to 29) so files coloured for LightBurn line up. Speeds are stored in the
   machine's own unit. The default machine (is_default) is the one new designs and quotes will pick first. */
const LB_COLORS = [['00', '#000000', 'Black'], ['01', '#0000FF', 'Blue'], ['02', '#FF0000', 'Red'], ['03', '#00E000', 'Green'], ['04', '#D0D000', 'Yellow'],
  ['05', '#FF8000', 'Orange'], ['06', '#00E0E0', 'Cyan'], ['07', '#FF00FF', 'Magenta'], ['08', '#B4B4B4', 'Light grey'], ['09', '#0000A0', 'Dark blue'],
  ['10', '#A00000', 'Dark red'], ['11', '#00A000', 'Dark green'], ['12', '#A0A000', 'Olive'], ['13', '#C08000', 'Brown'], ['14', '#00A0FF', 'Sky blue'],
  ['15', '#A000A0', 'Purple'], ['16', '#808080', 'Grey'], ['17', '#7D87B9', 'Slate'], ['18', '#BB7784', 'Rose'], ['19', '#4A6FE3', 'Royal blue'],
  ['20', '#D33F6A', 'Raspberry'], ['21', '#8CD78C', 'Mint'], ['22', '#F0B98D', 'Peach'], ['23', '#F6C4E1', 'Pink'], ['24', '#FA9ED4', 'Bubblegum'],
  ['25', '#500A78', 'Violet'], ['26', '#B45A00', 'Rust'], ['27', '#004754', 'Deep teal'], ['28', '#86FA88', 'Lime'], ['29', '#FFDB66', 'Sand']];
const LB_BY = new Map(LB_COLORS.map(([n, c, name]) => [c, { n, name }]));
const MCH_MODES = [['line', 'Line'], ['fill', 'Fill'], ['score', 'Score'], ['offset', 'Offset fill']];
const MCH_TYPES = () => WordList.get('mch_types', P.kinds.machine || ['Diode', 'CO2', 'Fiber', 'Galvo', 'Other']);
/* Starting points by laser type, in mm/s: [mode, speed, power %, min %, passes, air, interval mm]. A guide to test from,
   not a promise; every material and machine differs. */
const MCH_PRESETS = {
  Diode: { cut: ['line', 5, 100, 0, 2, 1, 0], engrave: ['fill', 150, 40, 0, 1, 1, 0.1], score: ['line', 40, 30, 0, 1, 1, 0] },
  CO2: { cut: ['line', 15, 60, 15, 1, 1, 0], engrave: ['fill', 300, 20, 10, 1, 1, 0.1], score: ['line', 150, 15, 10, 1, 1, 0] },
  Fiber: { cut: ['line', 500, 90, 0, 4, 0, 0], engrave: ['fill', 1500, 50, 0, 1, 0, 0.03], score: ['line', 2000, 30, 0, 1, 0, 0] },
  Galvo: { cut: ['line', 500, 90, 0, 4, 0, 0], engrave: ['fill', 1500, 50, 0, 1, 0, 0.03], score: ['line', 2000, 30, 0, 1, 0, 0] }
};
/* LightBurn's usual first three: 00 black cut, 01 blue engrave, 02 red score. */
const MCH_START = [['#000000', 'cut'], ['#0000FF', 'engrave'], ['#FF0000', 'score']];
function mchPreset(type, job, unit) {
  const p = (MCH_PRESETS[type] || MCH_PRESETS.Diode)[job], k = unit === 'mm/min' ? 60 : 1;
  return { mode: p[0], speed: p[1] * k, power: p[2], min: p[3], passes: p[4], air: p[5], interval: p[6], out: 1, job };
}
const mchLayers = (r) => { try { const a = JSON.parse(r?.layers || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
const mchName = (c) => { const l = LB_BY.get(String(c).toUpperCase()); return l ? `${l.n} ${l.name}` : String(c).toUpperCase(); };
const mchSpec = (r) => [r.type, +r.watts ? r.watts + ' W' : '', +r.bed_w && +r.bed_h ? `${r.bed_w} × ${r.bed_h} mm` : ''].filter(Boolean).join(' · ');

const MCH_LIST = {
  kind: 'machines', table: 'machines', get label() { return P.word('Resources'); }, exchange: 'machines',
  newRoute: 'machine-edit/new', open: (r) => 'machine-edit/' + r.id,
  row: (r) => ({ badge: Xchg.badge(r), title: r.name + (r.is_default ? ' ★ default' : ''), sub: [mchSpec(r), `${mchLayers(r).length} colour setting${mchLayers(r).length === 1 ? '' : 's'}`].join(' · '), ref: r.photo_ref }),
  search: ['name', 'type', 'notes', 'tag'],
  facet: { col: 'type', label: 'Type', all: 'All types', values: MCH_TYPES },
  sorts: [['def', 'Default first', 'is_default DESC, name COLLATE NOCASE'], ['az', 'A–Z', 'name COLLATE NOCASE']],
  get empty() { return `No ${P.word('resources')} yet. Tap New to add your laser.`; },
  remove: (r, redraw) => mchRemove(r, redraw)
};
Pick.add(MCH_LIST);
async function mchRemove(r, redraw) {
  if (!await ask(`Delete ${r.name}?\n\nIts cut settings go with it. You can undo for a few seconds.`)) return;
  await Rec.remove('machines', r.id, { label: `${r.name} deleted`, refs: [r.photo_ref], redraw: redraw || (() => Router.render()) });
  await redraw?.();
}

const MCH_COLS = ['name', 'type', 'watts', 'bed_w', 'bed_h', 'speed_unit', 'accel', 'rapid', 'calibration', 'cut_rate', 'engrave_rate', 'setup_fee', 'fast_white', 'layers', 'notes', 'photo_ref', 'extra'];
Xchg.add({ kind: 'machines', module: 'machines', table: 'machines', ext: 'machines', v: 1, label: () => P.word('Resources'), one: () => P.word('resource'),
  fields: MCH_COLS, photo: 'photo_ref', name: (r) => r.name || 'Untitled',
  labels: { name: 'Name', type: 'Type', watts: 'Watts', bed_w: 'Bed width', bed_h: 'Bed height', speed_unit: 'Speed in', accel: 'Acceleration', rapid: 'Rapid', calibration: 'Calibration',
    cut_rate: 'Cut rate', engrave_rate: 'Engrave rate', setup_fee: 'Set-up', fast_white: 'Fast whitespace', layers: 'Cut settings', notes: 'Notes', photo_ref: 'Photo', extra: 'Details' },
  detail: (r) => mchSpec(r), keys: (r) => r.name ? ['n:' + String(r.name).trim().toLowerCase()] : [],
  exportOpts: [{ id: 'rates', label: 'Include rates', fields: ['cut_rate', 'engrave_rate', 'setup_fee'] }] });

Modules.define({
  id: 'machines', label: 'Machines', about: 'Your lasers, their beds, speeds, rates and cut settings by colour', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M7 17v3M17 17v3M8 9h8"/><path d="M12 9v4"/></svg>',
  migrations: [
    `CREATE TABLE machines (
       id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', type TEXT, watts REAL,
       bed_w REAL, bed_h REAL, speed_unit TEXT NOT NULL DEFAULT 'mm/s', accel REAL, rapid REAL, calibration REAL NOT NULL DEFAULT 1,
       cut_rate REAL, engrave_rate REAL, setup_fee REAL, fast_white INTEGER NOT NULL DEFAULT 1, layers TEXT,
       is_default INTEGER NOT NULL DEFAULT 0, notes TEXT, photo_ref TEXT, extra TEXT,
       src_uid TEXT, src_ws TEXT, tag TEXT, tag_color TEXT, ghost INTEGER NOT NULL DEFAULT 0,
       created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
     CREATE INDEX idx_mch_src ON machines (src_ws, src_uid);`
  ],
  tables: { machines: { key: ['uid'], refs: ['photo_ref'] } },
  order: ['machines'],
  get mergeNote() { return `${P.word('Resources')} and their cut settings`; },
  settings: { group: 'Machines', keys: ['mch_types'] },
  settingsUi: {
    render: () => field('Laser types', WordList.render('mch_types', P.kinds.machine || [], 'Diode, CO2, Fiber and Galvo get starting cut settings.')),
    mount: (root) => WordList.mount(root, 'mch_types', P.kinds.machine || [])
  },
  views: {
    machines: { nav: true, navOrder: 16, title: () => P.word('Resources'), get icon() { return Modules.get('machines').icon; }, ...listPage(MCH_LIST) },
    'machine-edit': { parent: 'machines', title: (id) => id === 'new' ? 'New ' + P.word('resource') : P.word('Resource'), render: (id) => mchForm(id), mount: (id, el) => mchFormMount(id, el) }
  },
  home: [{ route: 'machines', group: 'Work' }],
  exportKind: Xchg.section('machines'),
  tour: [
    { route: 'machines', el: '.list-bar', title: () => P.word('Resources'), text: 'Your lasers: bed size, speeds and rates, and cut settings for each LightBurn colour.' }
  ],
  seed: async () => {
    const L = (type, unit) => JSON.stringify(MCH_START.map(([c, j]) => ({ c, ...mchPreset(type, j, unit) })));
    await Rec.insert('machines', { name: 'Diode 20 W', type: 'Diode', watts: 20, bed_w: 400, bed_h: 400, speed_unit: 'mm/s', accel: 3000, rapid: 200, cut_rate: 4, engrave_rate: 5, setup_fee: 50, is_default: 1, layers: L('Diode', 'mm/s') });
    await Rec.insert('machines', { name: 'CO2 60 W', type: 'CO2', watts: 60, bed_w: 600, bed_h: 400, speed_unit: 'mm/s', accel: 3000, rapid: 400, cut_rate: 8, engrave_rate: 10, setup_fee: 80, layers: L('CO2', 'mm/s') });
  }
});

/* ---------- Form ---------- */
async function mchForm(id) {
  const r = id === 'new' ? { type: 'Diode', speed_unit: 'mm/s', accel: 3000, rapid: 200, calibration: 1, fast_white: 1, layers: JSON.stringify(MCH_START.map(([c, j]) => ({ c, ...mchPreset('Diode', j, 'mm/s') }))) } : await Rec.get('machines', id);
  if (!r) return '<div class="card">Not found. It may have been deleted.</div>';
  if (r.ghost) return `<div class="page narrow"><div class="card"><h2>${esc(r.name)}</h2><p class="muted">${Xchg.badge(r)} Read-only: imported for reference.</p><p>${esc(mchSpec(r))}</p>
    <div class="row end"><button class="btn danger-o" id="m-del">Delete</button><button class="btn primary" id="m-mine">Make editable</button></div></div></div>`;
  const v = (k) => esc(r[k] ?? ''), types = [...new Set([...MCH_TYPES(), ...(r.type ? [r.type] : [])])], sym = esc(Region.symbol());
  const num = (name, val, unit, ph = '') => `<div class="unit-in"><input class="in" inputmode="decimal" name="${name}" value="${esc(val ?? '')}" placeholder="${ph}"><span>${unit}</span></div>`;
  return `<form class="page narrow" id="mc-form" autocomplete="off">
    ${fsec('Machine', `${field('Name', `<input class="in" name="name" value="${v('name')}" placeholder="e.g. Creality Falcon A1 Pro">`)}
      <div class="two">${field('Type', `<select class="in" name="type">${types.map(t => `<option ${t === r.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`)}${field('Power', num('watts', r.watts, 'W'))}</div>
      ${field('Bed size', `<div class="row bed">${num('bed_w', r.bed_w, 'mm', 'Width')}<span class="muted">×</span>${num('bed_h', r.bed_h, 'mm', 'Height')}</div>`)}
      ${toggle('mc-def', 'Default machine', !!r.is_default, 'Picked first for new designs and quotes.')}`)}
    ${fsec('Movement', `<div class="two">${field('Speed in', `<select class="in" name="speed_unit">${['mm/s', 'mm/min'].map(u => `<option ${u === r.speed_unit ? 'selected' : ''}>${u}</option>`).join('')}</select>`, 'Use what LightBurn shows for this laser. Changing it converts the cut settings below.')}${field('Calibration', num('calibration', r.calibration ?? 1, '×'), 'Time estimates are multiplied by this. Time a real job and set it so estimates match.')}</div>
      <div class="two">${field('Acceleration', num('accel', r.accel, 'mm/s²'), 'Decides most of an engraving\'s time: short strokes never reach full speed. 3000 suits a typical belt-driven gantry.')}${field('Rapid', num('rapid', r.rapid, 'mm/s'), 'How fast it moves when not burning.')}</div>
      ${toggle('mc-fw', 'Fast whitespace in fills', r.fast_white !== 0, 'Crosses blank gaps in a fill at rapid speed, like LightBurn\'s fast whitespace scan.')}`, { open: id === 'new' })}
    ${fsec('Rates', `<div class="two">${field('Cut rate', num('cut_rate', r.cut_rate, sym + '/min'))}${field('Engrave rate', num('engrave_rate', r.engrave_rate, sym + '/min'))}</div>
      ${field('Set-up per job', num('setup_fee', r.setup_fee, sym), 'Charged once per job. Leave rates at 0 to quote without machine time.')}
      <p class="muted tiny">Line counts as cut time; Fill, Score and Offset fill count as engrave time.</p>`)}
    ${fsec('Cut settings by colour', `<p class="muted tiny">Starting settings for each stroke colour, using LightBurn's layer colours (00 Black, 01 Blue, 02 Red…). A design layer with a matching colour picks these up. Test on scrap: every material differs.</p>
      <div id="mc-layers"></div>
      <div class="row wrap"><button type="button" class="btn" id="mc-add">${ICON.plus}<span>Add colour</span></button><button type="button" class="btn" id="mc-preset" data-tip="Replace these with the starting settings for this laser type">Starting settings</button></div>`)}
    ${fsec('Notes', `<textarea class="in" rows="2" name="notes">${v('notes')}</textarea>`)}
    <div class="form-foot">${id === 'new' ? '' : '<button type="button" class="btn danger-o" id="m-del">Delete</button>'}<button type="button" class="btn" id="mc-cancel">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
}
async function mchFormMount(id, el) {
  const old = id === 'new' ? null : await Rec.get('machines', id);
  $('#m-del', el)?.addEventListener('click', () => mchRemove(old, () => Router.go('machines')));
  $('#m-mine', el)?.addEventListener('click', async () => { if (await Xchg.makeMine(Xchg.kinds.machines, old)) Router.render(); });
  const form = $('#mc-form', el); if (!form) return;
  let layers = id === 'new' ? MCH_START.map(([c, j]) => ({ c, ...mchPreset(form.type.value, j, 'mm/s') })) : mchLayers(old), unit = form.speed_unit.value;
  const box = $('#mc-layers', form);
  const draw = () => {
    box.innerHTML = layers.length ? layers.map((l, i) => `<div class="lyr" data-i="${i}">
      <div class="lyr-h"><span class="lyr-sw" style="background:${esc(l.c)}"></span><b>${esc(mchName(l.c))}</b>
        <select class="in" data-k="mode" aria-label="Mode">${MCH_MODES.map(([k, t]) => `<option value="${k}" ${k === l.mode ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <label class="lyr-out" data-tip="Output: off skips this colour when cutting"><input type="checkbox" data-k="out" ${l.out !== 0 ? 'checked' : ''}> On</label>
        <button type="button" class="tb-btn" data-rm aria-label="Remove">✕</button></div>
      <div class="lyr-g">
        <label><span>Speed</span><input class="in" inputmode="decimal" data-k="speed" value="${esc(l.speed ?? '')}" placeholder="${unit}"></label>
        <label><span>Power %</span><input class="in" inputmode="decimal" data-k="power" value="${esc(l.power ?? '')}"></label>
        <label><span>Min %</span><input class="in" inputmode="decimal" data-k="min" value="${esc(l.min ?? '')}"></label>
        <label><span>Passes</span><input class="in" inputmode="numeric" data-k="passes" value="${esc(l.passes ?? 1)}"></label>
        <label ${l.mode === 'fill' || l.mode === 'offset' ? '' : 'hidden'}><span>Interval mm</span><input class="in" inputmode="decimal" data-k="interval" value="${esc(l.interval ?? '')}"></label>
        <label class="lyr-air"><input type="checkbox" data-k="air" ${l.air ? 'checked' : ''}> Air</label></div></div>`).join('')
      : '<p class="muted">No colours yet.</p>';
  };
  draw();
  const set = (e) => { const row = e.target.closest('.lyr'), k = e.target.dataset.k; if (!row || !k) return; const l = layers[+row.dataset.i];
    if (e.target.type === 'checkbox') l[k] = e.target.checked ? 1 : 0; else if (k === 'mode') { l.mode = e.target.value; draw(); } else { const n = matNum(e.target.value); l[k] = n == null ? null : n; }
    Dirty.set(true); };
  box.addEventListener('input', set); box.addEventListener('change', set);
  box.addEventListener('click', (e) => { const row = e.target.closest('.lyr'); if (row && e.target.closest('[data-rm]')) { layers.splice(+row.dataset.i, 1); Dirty.set(true); draw(); } });
  $('#mc-add', form).onclick = async () => {
    const used = new Set(layers.map(l => String(l.c).toUpperCase()));
    const d = dialog(`<h2>Add a colour</h2><p class="muted tiny">LightBurn's layer colours.</p><div class="lb-pal">${LB_COLORS.map(([n, c, name]) => `<button type="button" data-c="${c}" ${used.has(c) ? 'disabled' : ''} data-tip="${n} ${name}"><span style="background:${c}"></span><small>${n}</small></button>`).join('')}</div>
      ${field('Use for', seg('lb-job', [['cut', 'Cut'], ['engrave', 'Engrave'], ['score', 'Score']], 'cut'))}<div class="row end"><button class="btn" data-x>Cancel</button></div>`);
    let job = 'cut'; d.el.addEventListener('seg', (e) => { job = e.detail; });
    d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b && !b.disabled) d.close(b.dataset.c); else if (e.target.closest('[data-x]')) d.close(null); });
    const c = await d.done; if (!c) return; layers.push({ c, ...mchPreset(form.type.value, job, form.speed_unit.value) }); Dirty.set(true); draw();
  };
  $('#mc-preset', form).onclick = async () => {
    if (!await ask(`Use the starting settings for a ${form.type.value} laser?\n\nThe colours below are replaced with 00 Black cut, 01 Blue engrave and 02 Red score.`)) return;
    layers = MCH_START.map(([c, j]) => ({ c, ...mchPreset(form.type.value, j, form.speed_unit.value) })); Dirty.set(true); draw();
  };
  form.speed_unit.addEventListener('change', () => { const to = form.speed_unit.value, k = to === 'mm/min' ? 60 : 1 / 60; if (to === unit) return;
    for (const l of layers) if (l.speed != null) l.speed = +(l.speed * k).toFixed(2); unit = to; draw(); });
  form.addEventListener('input', (e) => { if (!e.target.closest('#mc-layers')) Dirty.set(true); });
  $('#mc-cancel', form).onclick = () => history.back();
  const save = async () => {
    const f = form, o = { name: f.name.value.trim(), type: f.type.value || null, speed_unit: f.speed_unit.value, notes: f.notes.value.trim() || null,
      fast_white: $('#mc-fw', f).checked ? 1 : 0, is_default: $('#mc-def', f).checked ? 1 : 0, layers: JSON.stringify(layers) };
    if (!o.name) { toast('Give it a name.'); return f.name.focus(); }
    for (const k of ['watts', 'bed_w', 'bed_h', 'accel', 'rapid', 'calibration', 'cut_rate', 'engrave_rate', 'setup_fee']) {
      const raw = f[k].value.trim(), n = raw === '' ? null : matNum(raw); if (raw !== '' && n == null) { toast('Check that number.'); return f[k].focus(); } o[k] = n; }
    if (!o.calibration) o.calibration = 1;
    let nid = id;
    if (o.is_default) await DB.run('UPDATE machines SET is_default = 0');
    if (old) await Rec.update('machines', id, o); else nid = await Rec.insert('machines', o);
    Dirty.set(false); toast('Saved.', 1200); location.replace('#machines'); return nid;
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  form.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
}

/* ---------- Table view ---------- */
Table.add({
  kind: 'machines', module: 'machines', title: () => P.word('Resources'), table: 'machines', open: (r) => 'machine-edit/' + r.id,
  cols: [
    { id: 'name', label: 'Name' }, { id: 'type', label: 'Type', type: 'pick', options: MCH_TYPES }, { id: 'watts', label: 'Watts', type: 'number' },
    { id: 'bed', label: 'Bed (mm)', get: (r) => +r.bed_w && +r.bed_h ? `${r.bed_w} × ${r.bed_h}` : '' }, { id: 'speed_unit', label: 'Speed in' },
    { id: 'accel', label: 'Acceleration', type: 'number' }, { id: 'rapid', label: 'Rapid', type: 'number' }, { id: 'calibration', label: 'Calibration', type: 'number' },
    { id: 'cut_rate', label: 'Cut rate /min', type: 'money' }, { id: 'engrave_rate', label: 'Engrave rate /min', type: 'money' }, { id: 'setup_fee', label: 'Set-up', type: 'money' },
    { id: 'colours', label: 'Colours', get: (r) => mchLayers(r).map(l => mchName(l.c)).join(', ') },
    { id: 'is_default', label: 'Default', type: 'pick', get: (r) => r.is_default ? 'Yes' : 'No', options: () => ['Yes', 'No'] },
    { id: 'notes', label: 'Notes' }, { id: 'tag', label: 'Tag' }, { id: 'source', label: 'Source', type: 'pick', get: Xchg.source, options: () => ['Mine', 'Imported', 'Read-only'] },
    { id: 'updated_at', label: 'Changed', type: 'date' }
  ],
  show: ['name', 'type', 'watts', 'bed', 'cut_rate', 'engrave_rate', 'colours']
});
