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
  Diode: { cut: ['line', 5, 100, 0, 2, 1, 0], engrave: ['fill', 150, 40, 0, 1, 1, 0.1], score: ['score', 40, 30, 0, 1, 1, 0] },
  CO2: { cut: ['line', 15, 60, 15, 1, 1, 0], engrave: ['fill', 300, 20, 10, 1, 1, 0.1], score: ['score', 150, 15, 10, 1, 1, 0] },
  Fiber: { cut: ['line', 500, 90, 0, 4, 0, 0], engrave: ['fill', 1500, 50, 0, 1, 0, 0.03], score: ['score', 2000, 30, 0, 1, 0, 0] },
  Galvo: { cut: ['line', 500, 90, 0, 4, 0, 0], engrave: ['fill', 1500, 50, 0, 1, 0, 0.03], score: ['score', 2000, 30, 0, 1, 0, 0] }
};
/* LightBurn's usual first three: 00 black cut, 01 blue engrave, 02 red score. */
const MCH_START = [['#000000', 'cut'], ['#0000FF', 'engrave'], ['#FF0000', 'score']];
function mchPreset(type, job, unit) {
  const p = (MCH_PRESETS[type] || MCH_PRESETS.Diode)[job], k = unit === 'mm/min' ? 60 : 1;
  return { mode: p[0], speed: p[1] * k, power: p[2], min: p[3], passes: p[4], air: p[5], interval: p[6], out: 1, job };
}
/* Scores made before the starting settings used the Score mode were saved as Line: read as Score. */
const mchLayers = (r) => { try { const a = JSON.parse(r?.layers || '[]'); return Array.isArray(a) ? a.map(l => l.mode === 'line' && l.job === 'score' ? { ...l, mode: 'score' } : l) : []; } catch { return []; } };
/* What a colour does, from its mode: 'cut', 'engrave' or 'score'. */
const mchJob = (l) => l.mode === 'fill' || l.mode === 'offset' ? 'engrave' : l.mode === 'score' ? 'score' : 'cut';
/* A colour's settings in one line, to type into LightBurn. */
const mchLine = (l, unit) => [MCH_MODES.find(m => m[0] === l.mode)?.[1] || 'Line', `${l.speed ?? '?'} ${unit || 'mm/s'}`, `${l.power ?? '?'}%${+l.min ? ` (min ${l.min}%)` : ''}`, `${l.passes || 1} pass${+l.passes > 1 ? 'es' : ''}`, mchJob(l) === 'engrave' ? `${l.interval || 0.1} mm lines` : '', l.air ? 'air' : ''].filter(Boolean).join(' · ');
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

/* ---------- Form ----------
   In tabs, like Settings: the machine, how it moves, what it charges, and its settings for each colour. Values live in
   the form's own copy (m, layers) and go in with Save. Number boxes are the makers' steppers (dzAf.stp, dzAfWire). */
const MCH_TABS = [['mc', 'Machine'], ['move', 'Movement'], ['rates', 'Rates'], ['cols', 'Colours']];
const MCH_MI = { line: '<path d="M4 18L20 6"/>', fill: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>', score: '<path d="M4 18L20 6" stroke-dasharray="3 3"/>', offset: '<rect x="4" y="5" width="16" height="14" rx="1"/><rect x="8" y="9" width="8" height="6" rx="1"/>' };
const MCH_MT = { line: 'Follows the line at full power: cuts through', fill: 'Sweeps back and forth over the inside: engraves', score: 'Follows the line lightly: marks without cutting through. Kerf is not added to it', offset: 'Fills with rings following the shape, and runs the outline' };
const MCH_NEW = () => ({ name: '', type: 'Diode', watts: 20, bed_w: 400, bed_h: 400, speed_unit: 'mm/s', accel: 3000, rapid: 200, calibration: 1, cut_rate: 0, engrave_rate: 0, setup_fee: 0, fast_white: 1 });
const mchStart = (type, unit) => MCH_START.map(([c, j]) => ({ c, ...mchPreset(type, j, unit) }));
const mchSame = (a, b) => { const k = (L) => JSON.stringify(L.map(l => [l.c, l.mode, +l.speed, +l.power, +l.min || 0, +l.passes || 1, l.air ? 1 : 0, +l.interval || 0, l.out === 0 ? 0 : 1])); return k(a) === k(b); };
async function mchForm(id) {
  const r = id === 'new' ? MCH_NEW() : await Rec.get('machines', id);
  if (!r) return '<div class="card">Not found. It may have been deleted.</div>';
  if (r.ghost) return `<div class="page narrow"><div class="card"><h2>${esc(r.name)}</h2><p class="muted">${Xchg.badge(r)} Read-only: imported for reference.</p><p>${esc(mchSpec(r))}</p>
    <div class="row end"><button class="btn danger-o" id="m-del">Delete</button><button class="btn primary" id="m-mine">Make editable</button></div></div></div>`;
  const types = [...new Set([...MCH_TYPES(), ...(r.type ? [r.type] : [])])], sym = Region.symbol(), icon = Modules.get('machines').icon;
  const n = (k, l, tip, lo, hi, st, u, def) => dzAf.stp('mc', k, l, r[k] ?? def ?? 0, tip, lo, hi, st, u, def);
  const pane = (k, body) => `<div class="mc-pane" data-pane="${k}" ${k === 'mc' ? '' : 'hidden'}>${body}</div>`;
  return `<form class="page mc" id="mc-form" autocomplete="off">
    <div class="set-tabs">${MCH_TABS.map(([k, t], i) => `<button type="button" data-mtab="${k}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div>
    ${pane('mc', `${fsec('Machine', `<div class="photo-pick" data-drop>${r.photo_ref ? `<img data-ref="${esc(r.photo_ref)}" alt="">` : `<span class="li-ph">${icon}</span>`}<button type="button" class="btn small" id="mc-photo">Photo</button><button type="button" class="btn small" id="mc-photo-x" ${r.photo_ref ? '' : 'hidden'}>Remove</button></div>
        ${field('Name', `<input class="in" name="name" value="${esc(r.name || '')}" placeholder="e.g. Creality Falcon A1 Pro">`)}
        <div class="field"><span>Type ${help('Decides the starting settings on the Colours tab.')}</span>${seg('mc-type', types.map(t => [t, t]), r.type)}</div>
        <div class="mc-grid">${n('watts', 'Power', 'The laser\'s rated output, for your own reference', 0, 20000, 1, 'W')}${n('bed_w', 'Bed width', 'New designs, boxes and cabinets start with a sheet this wide', 0, 10000, 10, 'mm')}${n('bed_h', 'Bed depth', 'New designs, boxes and cabinets start with a sheet this deep', 0, 10000, 10, 'mm')}</div>
        ${toggle('mc-def', 'Default machine', !!r.is_default, 'Picked first for new designs, and used by designs that have not picked one.')}`)}
      ${fsec('Notes', `<textarea class="in" rows="3" name="notes" placeholder="Lens, focus height, serial number, service dates">${esc(r.notes || '')}</textarea>`)}`)}
    ${pane('move', fsec('Movement', `<p class="muted tiny">How long a design takes is worked out from these. It shows in the Design Studio under Time and cost, with nothing selected.</p>
        <div class="field"><span>Speeds in ${help('Use what LightBurn shows for this laser. Changing it converts the speeds on the Colours tab.')}</span>${seg('mc-unit', [['mm/s', 'mm/s'], ['mm/min', 'mm/min']], r.speed_unit)}</div>
        <div class="mc-grid">${n('accel', 'Accelerate', 'How hard it speeds up and slows down. Decides most of an engraving\'s time, as short strokes never reach full speed. 3000 suits a typical belt-driven gantry', 1, 100000, 100, 'mm/s²', 3000)}${n('rapid', 'Rapid', 'How fast it moves when not burning', 1, 20000, 10, 'mm/s', 200)}${n('calibration', 'Calibrate', 'Every time estimate is multiplied by this', 0.05, 20, 0.05, '×', 1)}</div>
        <button type="button" class="btn small" id="mc-cal" data-tip="Type what the app estimated and what a real job took">Calibrate from a real job</button>
        ${toggle('mc-fw', 'Fast whitespace in fills', r.fast_white !== 0, 'Crosses blank gaps in a fill at rapid speed, like LightBurn\'s fast whitespace scan. Match what your machine is set to.')}`))}
    ${pane('rates', fsec('Rates', `<p class="muted tiny">What machine time costs. Leave them at 0 to see times without a cost.</p>
        <div class="mc-grid">${n('cut_rate', 'Cutting', 'For each minute of colours set to Line', 0, 100000, 0.5, sym + '/min', 0)}${n('engrave_rate', 'Engraving', 'For each minute of colours set to Fill, Score or Offset fill', 0, 100000, 0.5, sym + '/min', 0)}${n('setup_fee', 'Set-up', 'Added once to each job', 0, 100000, 5, sym, 0)}</div><p class="mc-eg muted" id="mc-eg"></p>`))}
    ${pane('cols', `<div class="fsec"><h3>Settings by colour ${help('The laser colours are LightBurn\'s layers (00 Black, 01 Blue, 02 Red). In a design, shapes take the settings of their colour, and an exported SVG lands on the same layers in LightBurn.')}</h3>
        <p class="muted tiny" id="mc-hint"></p><div class="row wrap"><button type="button" class="btn small" id="mc-add">${ICON.plus}<span>Add colour</span></button><button type="button" class="btn small" id="mc-preset" data-tip="Replace these with the starting settings for this laser type">Starting settings</button></div></div><div id="mc-layers"></div>`)}
    <div class="form-foot">${id === 'new' ? '' : '<button type="button" class="btn danger-o" id="m-del">Delete</button>'}<button type="button" class="btn" id="mc-cancel">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
}
async function mchFormMount(id, el) {
  fillThumbs(el); const old = id === 'new' ? null : await Rec.get('machines', id);
  $('#m-del', el)?.addEventListener('click', () => mchRemove(old, () => Router.go('machines')));
  $('#m-mine', el)?.addEventListener('click', async () => { if (await Xchg.makeMine(Xchg.kinds.machines, old)) Router.render(); });
  const form = $('#mc-form', el); if (!form) return;
  const m = old ? { ...old } : MCH_NEW(); let layers = old ? mchLayers(old) : mchStart(m.type, m.speed_unit), photo;
  const box = $('#mc-layers', form);
  const tab = (k) => { $$('[data-mtab]', form).forEach(b => b.classList.toggle('on', b.dataset.mtab === k)); $$('.mc-pane', form).forEach(p => { p.hidden = p.dataset.pane !== k; }); $('#view')?.scrollTo(0, 0); };
  const say = () => { const known = !!MCH_PRESETS[m.type]; $('#mc-hint', form).textContent = !mchSame(layers, mchStart(m.type, m.speed_unit)) ? 'Your own settings. Shapes in a design take the ones for their colour.' : `Starting points for a ${known ? m.type : 'Diode'} laser${known ? '' : ` (there are none for ${m.type || 'this type'})`}. Test on scrap: every material differs.`;
    const cost = 10 * (+m.cut_rate || 0) + 5 * (+m.engrave_rate || 0) + (+m.setup_fee || 0); $('#mc-eg', form).textContent = cost ? `10 minutes of cutting and 5 of engraving: ${money(cost)}` : ''; };
  const draw = () => {
    box.innerHTML = layers.length ? layers.map((l, i) => { const n = (k, lb, v, tip, lo, hi, st, u) => dzAf.stp('mly', i + '.' + k, lb, v, tip, lo, hi, st, u);
      const tg = (k, lb, on, tip) => `<button type="button" class="mc-tg ${on ? 'on' : ''}" data-tg="${k}" aria-pressed="${!!on}" data-tip="${esc(tip)}">${lb}</button>`;
      return `<div class="mc-ly ${l.out === 0 ? 'off' : ''}" data-i="${i}"><div class="mc-lyh"><button type="button" class="mc-sw" data-recol style="background:${esc(l.c)}" data-tip="Use another colour for these settings" aria-label="Change the colour"></button><b>${esc(mchName(l.c))}</b>
        <div class="mc-modes">${MCH_MODES.map(([k, t]) => `<button type="button" class="${k === l.mode ? 'on' : ''}" data-mode="${k}" data-tip="${esc(t + ': ' + MCH_MT[k])}"><svg viewBox="0 0 24 24">${MCH_MI[k]}</svg><span>${t.replace(' fill', '')}</span></button>`).join('')}</div>${tg('air', 'Air', l.air, 'Air assist for this colour')}${tg('out', l.out === 0 ? 'Off' : 'On', l.out !== 0, 'Off: this colour is not timed, and Export can leave it out')}<button type="button" class="tb-btn" data-rm data-tip="Remove this colour" aria-label="Remove">✕</button></div>
        <div class="mc-grid">${n('speed', 'Speed', l.speed ?? 0, 'How fast the head moves while burning', 0.1, 1000000, m.speed_unit === 'mm/min' ? 60 : 1, m.speed_unit)}${n('power', 'Power', l.power ?? 0, 'The most power it uses', 0, 100, 5, '%')}${n('min', 'Min power', l.min ?? 0, 'The power it drops to when it slows for a corner. Diodes usually use 0', 0, 100, 5, '%')}${n('passes', 'Passes', l.passes ?? 1, 'How many times it goes over', 1, 50, 1, '')}${mchJob(l) === 'engrave' ? n('interval', 'Interval', l.interval || 0.1, 'From one line of the fill to the next: smaller is darker and slower', 0.005, 5, 0.01, 'mm') : '<span class="mc-na" data-tip="Only fills have lines to space out">Interval<b>–</b></span>'}</div></div>`; }).join('')
      : '<p class="muted center">No colours yet. Add one, or use the starting settings.</p>'; say();
  };
  draw(); dzAfWire(form);
  form.addEventListener('input', (e) => { const d = e.target.dataset; if (d.mc) m[d.mc] = matNum(e.target.value);
    if (d.mly) { const [i, k] = d.mly.split('.'), v = matNum(e.target.value); layers[+i][k] = k === 'passes' ? Math.round(v) : v; } Dirty.set(true); say(); });
  form.addEventListener('change', (e) => { if (e.target.type === 'checkbox') Dirty.set(true); });
  form.addEventListener('seg', (e) => { const k = e.target.dataset.seg, v = e.detail; Dirty.set(true);
    /* a new type brings its own starting settings along, unless the colours have been changed by hand */
    if (k === 'mc-type' && v !== m.type) { const plain = !layers.length || mchSame(layers, mchStart(m.type, m.speed_unit)); m.type = v;
      if (plain) { layers = mchStart(v, m.speed_unit); if (MCH_PRESETS[v]) toast(`Colours set to the ${v} starting settings.`, 2200); } else toast('Your colour settings were kept. Starting settings on the Colours tab replaces them.', 3500); }
    if (k === 'mc-unit' && v !== m.speed_unit) { const f = v === 'mm/min' ? 60 : 1 / 60; for (const l of layers) if (l.speed != null) l.speed = +(l.speed * f).toFixed(2); m.speed_unit = v; }
    draw(); });
  const pick = async (change) => { const used = new Set(layers.map(l => String(l.c).toUpperCase())); let job = 'cut';
    const d = dialog(`<h2>${change ? 'Change the colour' : 'Add a colour'}</h2>${change ? '' : `<div class="field"><span>Use it for</span>${seg('lb-job', [['cut', 'Cut'], ['engrave', 'Engrave'], ['score', 'Score']], 'cut')}</div>`}<p class="muted tiny">Pick one of LightBurn's layer colours. Ones already in use are dimmed.</p>
      <div class="lb-pal">${LB_COLORS.map(([n, c, name]) => `<button type="button" data-c="${c}" ${used.has(c) ? 'disabled' : ''} data-tip="${n} ${name}"><span style="background:${c}"></span><small>${n}</small></button>`).join('')}</div><div class="row end"><button class="btn" data-x>Cancel</button></div>`);
    d.el.addEventListener('seg', (e) => { job = e.detail; });
    d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b && !b.disabled) d.close(b.dataset.c); else if (e.target.closest('[data-x]')) d.close(null); });
    const c = await d.done; return c && { c, job }; };
  box.addEventListener('click', async (e) => { const row = e.target.closest('.mc-ly'), b = e.target.closest('[data-rm],[data-mode],[data-tg],[data-recol]'); if (!row || !b) return; const i = +row.dataset.i, l = layers[i];
    if (b.hasAttribute('data-recol')) { const p = await pick(true); if (!p) return; l.c = p.c; }
    else if (b.hasAttribute('data-rm')) layers.splice(i, 1);
    else if (b.dataset.mode) { l.mode = b.dataset.mode; l.job = mchJob(l); if (l.job === 'engrave' && !+l.interval) l.interval = 0.1; }
    else if (b.dataset.tg === 'air') l.air = l.air ? 0 : 1; else l.out = l.out === 0 ? 1 : 0;
    Dirty.set(true); draw(); });
  $('.set-tabs', form).onclick = (e) => { const b = e.target.closest('[data-mtab]'); if (b) tab(b.dataset.mtab); };
  $('#mc-add', form).onclick = async () => { const p = await pick(); if (!p) return; layers.push({ c: p.c, ...mchPreset(m.type, p.job, m.speed_unit) }); Dirty.set(true); draw(); box.lastElementChild?.scrollIntoView({ block: 'nearest' }); };
  $('#mc-preset', form).onclick = async () => { if (layers.length && !await ask(`Use the starting settings for a ${MCH_PRESETS[m.type] ? m.type : 'Diode'} laser?\n\nThe colours below are replaced with 00 Black cut, 01 Blue engrave and 02 Red score.`)) return;
    layers = mchStart(m.type, m.speed_unit); Dirty.set(true); draw(); };
  $('#mc-cal', form).onclick = async () => { const d = dialog(`<h2>Calibrate from a real job</h2><p class="muted tiny">Run a design and time it. Both in minutes, such as 12.5.</p><div class="two">${field('The app said', '<input class="in" inputmode="decimal" id="cal-e">')}${field('It really took', '<input class="in" inputmode="decimal" id="cal-r">')}</div><div class="row end"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Set it</button></div>`);
    d.el.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) return d.close(null); if (!e.target.closest('[data-ok]')) return;
      const a = matNum($('#cal-e', d.el).value), b = matNum($('#cal-r', d.el).value); if (!(a > 0 && b > 0)) return toast('Type both times, in minutes.'); d.close(b / a); });
    const k = await d.done; if (!k) return; const inp = $('[data-mc="calibration"]', form); inp.value = Math.max(0.05, Math.min(20, r2((+m.calibration || 1) * k))); inp.dispatchEvent(new Event('input', { bubbles: true })); toast(`Calibration is now ${inp.value}.`, 2000); };
  const face = (n) => { $('.photo-pick img, .photo-pick .li-ph', form).replaceWith(n); Dirty.set(true); };
  const setPhoto = async (file) => { if (!file) return; photo = await savePhoto(file, 800); const im = document.createElement('img'); im.src = await Media.url(photo); face(im); $('#mc-photo-x', form).hidden = false; };
  $('#mc-photo', form).onclick = async () => setPhoto(await pickFile('image/*'));
  $('#mc-photo-x', form).onclick = (e) => { photo = ''; const ph = document.createElement('span'); ph.className = 'li-ph'; ph.innerHTML = Modules.get('machines').icon; face(ph); e.currentTarget.hidden = true; };
  $('.photo-pick', form).addEventListener('drop', (e) => { e.preventDefault(); setPhoto(e.dataTransfer.files[0]); });
  $('#mc-cancel', form).onclick = () => history.back();
  let busy = false;
  const save = async () => { if (busy) return;
    const bad = $('.dz-apbad', form); if (bad) { tab(bad.closest('.mc-pane').dataset.pane); bad.focus(); return toast('Check that number.'); }
    const o = { name: form.name.value.trim(), notes: form.notes.value.trim() || null, type: m.type || null, speed_unit: m.speed_unit, fast_white: $('#mc-fw', form).checked ? 1 : 0, is_default: $('#mc-def', form).checked ? 1 : 0 };
    if (!o.name) { tab('mc'); toast('Give it a name.'); return form.name.focus(); }
    const low = layers.find(l => +l.min > +l.power); if (low) { tab('cols'); return toast(`${mchName(low.c)}: Min power is higher than Power.`, 3000); }
    for (const k of ['watts', 'bed_w', 'bed_h', 'accel', 'rapid', 'calibration', 'cut_rate', 'engrave_rate', 'setup_fee']) o[k] = m[k] ?? null;
    if (!o.calibration) o.calibration = 1;
    o.layers = JSON.stringify(layers); if (photo !== undefined) o.photo_ref = photo || null;
    busy = true; try {
      /* the only machine is always the default */
      if (!o.is_default && !await DB.one('SELECT id FROM machines WHERE ghost = 0 AND id <> ?', [old?.id || 0])) o.is_default = 1;
      if (o.is_default) await DB.run('UPDATE machines SET is_default = 0');
      if (old) await Rec.update('machines', id, o); else await Rec.insert('machines', o);
    } finally { busy = false; }
    if (old && photo !== undefined && old.photo_ref && old.photo_ref !== photo) Media.release(old.photo_ref);
    Dirty.set(false); toast('Saved.', 1200); location.replace('#machines');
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
