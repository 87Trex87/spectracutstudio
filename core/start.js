'use strict';
/* Spectra start screen (choose or make a workspace), workspace switcher, Home and Settings pages. */

const ICON = {
  home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  file: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1"/><path d="M3 7v11a2 2 0 0 0 2 2h13l3-9H7l-3 9"/></svg>',
  table: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 13v7h14v-7"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>'
};

const Start = {
  el: null,
  hide() { this.el?.remove(); this.el = null; document.body.classList.remove('on-start'); },
  show(err) {
    this.hide(); document.body.classList.add('on-start');
    const o = document.createElement('div'); o.id = 'start'; this.el = o; document.body.appendChild(o);
    const list = WS.own().sort((a, b) => (b.opened || b.created || '').localeCompare(a.opened || a.created || ''));
    const modeName = (id) => P.mode(id)?.label || '';
    o.innerHTML = `<div class="start-in">
      <div class="start-brand"><img src="icon.svg" alt=""><div><h1>${esc(P.app.name)} <span class="badge ea" data-tip="${esc(P.app.name)} is still being built. Features may change and some things may not work yet.">Early Access</span></h1><p class="muted">${esc(P.app.tagline || '')}</p></div></div>
      ${err ? `<p class="warn">${esc(err)}</p>` : ''}
      <div class="start-acts">
        <button class="btn primary big" id="st-new">${ICON.plus}<span>New workspace</span></button>
        <button class="btn big" id="st-file">${ICON.file}<span>Open a backup</span></button>
        <button class="btn big" id="st-tour">${ICON.home}<span>Take the tour</span></button>
      </div>
      <h3 class="start-h">Your workspaces</h3>
      <div class="ws-list">${list.length ? list.map(w => `<div class="ws-row" data-id="${w.id}">
          <button class="ws-open" data-act="open"><b>${esc(w.name)}</b><small class="muted">${esc(modeName(w.mode))}${w.opened ? ' · opened ' + esc(fmtDate(w.opened)) : ''}</small></button>
          <button class="tb-btn" data-act="more" aria-label="More" data-tip="Rename, copy, back up or delete">${ICON.dots}</button></div>`).join('')
        : '<p class="muted">None yet. Make one to get started.</p>'}</div>
      ${AppInstall.card()}
      <label class="toggle"><span>Open the last one automatically</span><input type="checkbox" id="st-auto" ${WS.auto ? 'checked' : ''}><i></i></label>
      <p class="muted tiny">Build ${App.build} · your data stays on this device</p></div>`;
    $('#st-new', o).onclick = () => this.newDlg();
    $('#st-file', o).onclick = async () => { const f = await pickFile(`.${P.app.ext},.sqlite,.db`); if (!f) return;
      try { if (!await Backup.isBackup(f)) return toast('That file is not a workspace backup.');
        const B = await Backup.parse(f), name = await askText('Name for the restored workspace', B.man.name || 'Restored'); if (name === null) return;
        const w = await Backup.openAsNew(f, name.trim() || 'Restored'); Boot.start(w); } catch (e) { toast(e.message, 5000); } };
    $('#st-tour', o).onclick = () => Practice.start();
    $('#st-auto', o).onchange = async (e) => { WS.auto = e.target.checked; await WS.save(); };
    o.addEventListener('click', (e) => { const row = e.target.closest('.ws-row'); const act = e.target.closest('[data-act]')?.dataset.act; if (!row || !act) return;
      const w = WS.get(row.dataset.id); if (act === 'open') Boot.start(w); else this.wsMenu(w, () => this.show()); });
  },
  /* New workspace: a name and a mode (a preset of which modules are on). */
  newDlg() {
    const modes = P.modes.map(m => [m.id, m.label]);
    const d = dialog(`<h2>New workspace</h2>${field('Name', '<input class="in" id="nw-name" placeholder="My shop">')}
      ${modes.length > 1 ? field('Type', seg('nw-mode', modes, modes[0][0])) + `<p class="muted tiny" id="nw-note">${esc(P.modes[0].note || '')}</p>` : ''}
      <div class="row end"><button class="btn" data-a="0">Cancel</button><button class="btn primary" data-a="1">Create</button></div>`);
    setTimeout(() => $('#nw-name', d.el).focus(), 30);
    d.el.addEventListener('seg', (e) => { const n = $('#nw-note', d.el); if (n) n.textContent = P.mode(e.detail)?.note || ''; });
    const go = async () => { const name = $('#nw-name', d.el).value.trim(); if (!name) return $('#nw-name', d.el).focus(); const mode = segVal(d.el, 'nw-mode') || P.modes[0]?.id;
      d.close(); const w = await WS.create(name, mode); if (Boot.booted) WS.switchTo(w.id); else Boot.start(w, { mode }); };
    d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === '0') d.close(); if (a === '1') go(); });
    d.el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  },
  wsMenu(w, redraw) {
    const cur = w === WS.cur;
    const d = dialog(`<h2>${esc(w.name)}</h2><div class="col">
      <button class="btn" data-a="ren">Rename</button><button class="btn" data-a="dup">Make a copy</button><button class="btn" data-a="bak">Save a backup file</button>
      ${cur ? '' : '<button class="btn danger-o" data-a="del">Delete…</button>'}<button class="btn" data-a="x">Close</button></div>`);
    d.el.addEventListener('click', async (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close();
      try {
        if (a === 'ren') { const n = await askText('New name', w.name); if (n?.trim()) { await WS.rename(w, n.trim()); if (cur) { UI.wsBadge(); await Settings.set('biz_name', Settings.get('biz_name') || n.trim()); } } }
        if (a === 'dup') { const n = await askText('Name for the copy', w.name + ' copy'); if (n?.trim()) { await WS.duplicate(w, n.trim()); toast('Copy made.'); } }
        if (a === 'bak') await Backup.save(w);
        if (a === 'del') { if (!await ask(`Delete "${w.name}"?\n\nIts records and files on this device are deleted for good. Save a backup first if you may want it back.`)) return;
          await WS.remove(w); toast('Deleted.'); }
      } catch (err) { toast(err.message, 5000); }
      redraw?.(); });
  },
  /* The workspace badge: switch, make a new one, or go to the start screen. */
  switcher() {
    const others = WS.own().filter(w => w !== WS.cur);
    const d = dialog(`<h2>Workspaces</h2><div class="col">
      ${others.map(w => `<button class="btn" data-id="${w.id}">${esc(w.name)}</button>`).join('') || '<p class="muted">No other workspaces.</p>'}
      <button class="btn primary" data-a="new">${ICON.plus} New workspace</button><button class="btn" data-a="start">Start screen</button><button class="btn" data-a="x">Close</button></div>`);
    d.el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; d.close();
      if (b.dataset.id) WS.switchTo(b.dataset.id); if (b.dataset.a === 'new') this.newDlg(); if (b.dataset.a === 'start') WS.toStart(); });
  }
};

/* ---------- Home: tiles from switched-on modules, grouped in the profile's order, plus What's new ---------- */
CORE_VIEWS.home = {
  title: 'Home', nav: true, navOrder: 0, icon: ICON.home, tip: 'Home',
  render() {
    const tiles = Modules.active().flatMap(m => (m.home || []).map(h => ({ ...h, m })));
    const V = Router.views(), groups = [...(P.home || [])]; for (const t of tiles) if (!groups.includes(t.group || 'More')) groups.push(t.group || 'More');
    const news = News.note();
    return `${news}<div class="home ico-${esc(Settings.get('home_ico', 'm') || 'm')}">${groups.map(g => { const ts = tiles.filter(t => (t.group || 'More') === g && V[t.route]); if (!ts.length) return '';
      return `<h3 class="home-g">${esc(g)}</h3><div class="tiles">${ts.map(t => `<button class="tile" data-go="${t.route}">${t.m.icon || ''}<span>${esc(t.label || Router.title(V[t.route]))}</span></button>`).join('')}</div>`; }).join('')
      || '<div class="card"><p class="muted">Everything is switched off. Turn sections on in Settings › Modules.</p></div>'}</div>`;
  },
  mount(_, el) { el.addEventListener('click', (e) => { const t = e.target.closest('[data-go]'); if (t) Router.go(t.dataset.go); }); News.mount(el); }
};

/* Page of a module that isn't built yet. */
function modulePlaceholder(id) { const m = Modules.get(id);
  return `<div class="page narrow"><div class="card center"><div class="ph-icon">${m.icon}</div><h2>${esc(Modules.label(m))}</h2><p class="muted">${esc(Modules.about(m))}</p><p class="muted tiny">This section is being built.</p></div></div>`; }

/* ---------- What's new: one note on Home until it's closed; entries come from app/news.js ---------- */
const News = {
  note() { const n = (App.news || [])[0]; if (!n || Settings.get('news_off') === '1' || Settings.get('news_seen') === String(n.build)) return '';
    return `<div class="card news" id="news"><div class="row"><b>What's new · build ${n.build}</b><button class="tb-btn" id="news-x" aria-label="Close" data-tip="Hide until the next update">×</button></div>
      <ul>${n.added.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>`; },
  mount(el) { const x = $('#news-x', el); if (x) x.onclick = async () => { await Settings.set('news_seen', String(App.news[0].build)); $('#news', el).remove(); }; }
};

/* ---------- Settings ---------- */
/* Settings as tabs, like InkForge: which tab each section (by its id) sits in */
const SET_TABS = [['start', 'Start', 'This app, your workspaces and the tour.'], ['home', 'Home', 'Your home screen: how it looks.'], ['biz', 'Business', 'Your business details, country, money and units.'], ['mods', 'Modules', 'Which sections are switched on, and their own settings.'], ['backup', 'Backup', 'Keep your work safe: save it, restore it, and check your storage.']];
const SET_SEC = [[/^set-(app|ws|wsx)$/, 'start'], [/^set-home$/, 'home'], [/^set-(biz|units)$/, 'biz'], [/^set-(modules|m-)/, 'mods'], [/^set-(backup|storage)$/, 'backup']];
const SET_TAB = { cur: 'start' };
CORE_VIEWS.settings = {
  title: 'Settings', nav: true, navOrder: 99, icon: ICON.settings, tip: 'Settings, modules and backups',
  render() {
    const S = (k, d) => esc(Settings.get(k, d));
    const mods = Modules.list();
    const lastBk = Settings.get('last_backup');
    return `<div class="page narrow set-page"><div class="set-tabs" role="tablist">${SET_TABS.map(([k, n]) => `<button type="button" role="tab" data-stab="${k}">${n}</button>`).join('')}</div><p class="set-intro muted tiny"></p>
      ${fsec('This app', `${AppInstall.card()}
        ${setRow('This device', 'Fits the app to the device: on an iPad, the Apple Pencil can\u2019t select the screen or swipe out of full screen while you draw. Kept on this device only.', `<span class="seg">${OS_LIST.map(([v, n]) => `<button type="button" data-osset="${v}" class="${DevOS.get() === v ? 'on' : ''}">${n}</button>`).join('')}</span>`)}
        ${setRow('Pull down to refresh', 'Pulling the page down reloads the app and drops whatever is open. Off: a Refresh button sits beside full screen instead. Kept on this device only.', `<label class="toggle"><input type="checkbox" id="s-ptr" ${Ptr.off() ? '' : 'checked'}><i></i></label>`)}`, { id: 'set-app' })}
      ${fsec('Workspace', `${setRow('First-time setup', 'Your business name, country and contact details in three quick steps.', '<button type="button" class="btn small" id="s-setup">Run setup</button>')}
        ${setRow('Workspace password', WsPass.on() ? 'On: asked each time this workspace opens.' : 'Off. Add one so others can\u2019t open this workspace on this device.', `<button type="button" class="btn small" id="s-pass">${WsPass.on() ? 'Change' : 'Set'}</button>`)}
        ${setRow('Practice workspace', WS.cur?.practice ? 'You\u2019re in it: made-up data to try things on. It is deleted when you leave it.' : 'A separate workspace full of made-up data to try things on. Only one is kept, and it is deleted when you leave it.', WS.cur?.practice ? (WS.get(WS.last) ? '<button type="button" class="btn small" id="s-pback">Back to my workspace</button>' : '') : '<button type="button" class="btn small" id="s-practice">Open one</button>')}`, { id: 'set-wsx' })}
      ${fsec('Business', `${field('Name', `<input class="in" data-set="biz_name" value="${S('biz_name')}">`)}
        <div class="two">${field('Phone', `<input class="in" type="tel" data-set="biz_phone" value="${S('biz_phone')}">`)}${field('Email', `<input class="in" type="email" data-set="biz_email" value="${S('biz_email')}">`)}</div>
        ${field('Address', `<textarea class="in" rows="2" data-set="biz_address">${S('biz_address')}</textarea>`)}`, { id: 'set-biz' })}
      ${fsec('Country and money', `${field('Country', `<select class="in" id="set-country">${COUNTRIES.map(c => `<option value="${c.id}" ${c.id === Region.country().id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`, 'Picking a country sets its dialling code, currency and VAT. You can still change each below.')}
        <div class="two">${field('Dialling code', `<input class="in" inputmode="numeric" data-set="country_code" value="${S('country_code')}">`, 'Added to phone numbers that start with 0.')}${field('VAT rate %', `<input class="in" inputmode="decimal" data-set="vat_rate" value="${S('vat_rate')}">`)}</div>
        <div class="two">${field('Currency', `<input class="in" data-set="currency" value="${S('currency')}">`)}${field('Money sign', `<input class="in" data-set="currency_symbol" value="${S('currency_symbol')}">`)}</div>
        ${P.units.length === 'mm' ? toggle('set-inch', 'Show inches as well as mm', Settings.get('units_inch') === '1', 'Measurements are kept in mm; this only adds inches on screen.') : ''}`, { id: 'set-units' })}
      ${fsec('Home screen', `${field('Icon size', seg('home_ico', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], Settings.get('home_ico', 'm') || 'm'))}
        ${toggle('s-news', 'What\u2019s new notes', Settings.get('news_off') !== '1', 'A note on the home screen about each new build, and what to try.')}`, { id: 'set-home', hint: 'How big the app tiles are on the home screen' })}
      ${fsec('Modules', `<p class="muted tiny">Switched-off sections are hidden. Their data is kept.</p>${mods.map(m => toggle('mod-' + m.id, Modules.label(m), Modules.on(m.id), Modules.about(m))).join('')}`, { id: 'set-modules', hint: 'Turn whole sections of the app on or off for this workspace.' })}
      ${Modules.active().filter(m => m.settingsUi).map(m => fsec(Modules.label(m), m.settingsUi.render(), { id: 'set-m-' + m.id, fold: true })).join('')}
      ${fsec('Backup', `<p class="muted tiny">${lastBk ? 'Last backup ' + esc(fmtDate(lastBk)) : 'No backup saved yet.'}</p>
        <div class="col"><button class="btn primary" id="bk-save">Save a backup file</button>
        <button class="btn" id="bk-open">Open a backup (merge, replace or new)…</button>
        <div class="two"><button class="btn" id="sx-save">Save settings…</button><button class="btn" id="sx-load">Load settings…</button></div>
        ${Sections.list().length ? `<details class="sub"><summary>Export a section</summary><div class="col">${Sections.list().map(k => `<button class="btn" data-sx="${k.kind}">${esc(k.label)}</button>`).join('')}</div></details>` : ''}
        </div>`, { id: 'set-backup', hint: 'A backup is one file with everything in this workspace, photos too. Keep it somewhere safe.' })}
      ${fsec('Workspaces', `<div class="col"><button class="btn" id="ws-sw">Switch or make a workspace</button><button class="btn" id="ws-menu">Rename, copy or back up "${esc(WS.cur.name)}"</button>
        <button class="btn" id="ws-tour">Take the tour</button></div>`, { id: 'set-ws' })}
      ${fsec('Storage', `<p class="muted tiny" id="st-info">Checking…</p><button class="btn" id="st-sweep">Tidy unused files</button>`, { fold: true, id: 'set-storage' })}
      <p class="muted tiny center">${esc(P.app.name)} · build ${App.build}</p></div>`;
  },
  /* one tab's sections at a time; the sections stay built, so their controls keep working */
  tabs(el) { const secs = [...el.querySelectorAll('.set-page > .fsec')], tabOf = (x) => SET_SEC.find(([re]) => re.test(x.id || ''))?.[1] || 'mods';
    if (typeof Tour !== 'undefined' && Tour.on) SET_TAB.cur = 'backup';
    const bar = $('.set-tabs', el), intro = $('.set-intro', el);
    const show = () => { secs.forEach(x => { x.hidden = tabOf(x) !== SET_TAB.cur; }); bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.stab === SET_TAB.cur)); intro.textContent = SET_TABS.find(t => t[0] === SET_TAB.cur)[2]; };
    bar.onclick = (e) => { const b = e.target.closest('[data-stab]'); if (!b) return; SET_TAB.cur = b.dataset.stab; show(); $('#view')?.scrollTo(0, 0); }; show(); },
  async mount(_, el) { this.tabs(el);
    el.addEventListener('change', async (e) => { const i = e.target;
      if (i.dataset.set) { await Settings.set(i.dataset.set, i.value.trim()); if (i.dataset.set === 'biz_name') UI.wsBadge(); toast('Saved.', 1200); }
      if (i.id === 'set-country') { await Region.apply(i.value); toast(`Set to ${Region.country().name}.`, 1600); return Router.render(); }
      if (i.id === 'set-inch') await Settings.set('units_inch', i.checked ? '1' : '0');
      if (i.id === 's-news') { await Settings.set('news_off', i.checked ? '' : '1'); toast('Saved.', 1200); }
      if (i.id === 's-ptr') { Ptr.set(!i.checked); toast(i.checked ? 'Pull down to refresh is on.' : 'Off: use the Refresh button beside full screen.', 2000); }
      if (i.id?.startsWith('mod-')) { await Modules.set(i.id.slice(4), i.checked); toast(i.checked ? 'Switched on.' : 'Switched off. Data kept.', 1600); } });
    for (const m of Modules.active()) if (m.settingsUi?.mount) m.settingsUi.mount($('#set-m-' + m.id, el));
    $('#bk-save', el).onclick = () => Backup.save();
    $('#bk-open', el).onclick = async () => { const f = await pickFile(`.${P.app.ext},.sqlite,.db`); if (f) Files.open(f); };
    $('#sx-save', el).onclick = () => SettingsFile.save();
    $('#sx-load', el).onclick = async () => { const f = await pickFile(`.${P.app.ext}settings`); if (!f) return; const o = await JsonFile.read(f); if (o?.kind === 'settings') SettingsFile.load(o); else toast('That is not a settings file.'); };
    el.addEventListener('click', async (e) => { const b = e.target.closest('[data-sx]'); if (b) Sections.export(b.dataset.sx);
      const os = e.target.closest('[data-osset]'); if (os) { DevOS.set(os.dataset.osset); os.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === os)); toast('Saved on this device.', 1400); }
      if (e.target.closest('#s-setup')) Setup.run();
      if (e.target.closest('#s-pass')) WsPass.change();
      if (e.target.closest('#s-practice')) { if (await ask('Open a practice workspace?\n\nIt is full of made-up data to try things on, and is deleted when you leave it. Your own workspaces are not touched.')) Practice.start({ tour: false }); }
      if (e.target.closest('#s-pback')) WS.switchTo(WS.last);
      const z = e.target.closest('[data-seg="home_ico"] [data-v]'); if (z) { await Settings.set('home_ico', z.dataset.v); z.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === z)); toast('Saved.', 1200); } });
    $('#ws-sw', el).onclick = () => Start.switcher();
    $('#ws-menu', el).onclick = () => Start.wsMenu(WS.cur, () => Router.render());
    $('#ws-tour', el).onclick = () => Tour.full();
    $('#st-sweep', el).onclick = async () => { const r = await Media.sweep(); toast(r.n ? `Removed ${r.n} files (${fmtBytes(r.bytes)}).` : 'Nothing to tidy.'); };
    try { const est = await navigator.storage.estimate(); $('#st-info', el).textContent = `Using ${fmtBytes(est.usage || 0)} of about ${fmtBytes(est.quota || 0)} on this device.`; } catch { $('#st-info', el).textContent = ''; }
  }
};

/* ---------- A shortcut to the app: on the desktop, the home screen or the taskbar ----------
   Chrome and Edge (Windows, Android, ChromeOS, Mac) and Samsung Internet offer to install the app: the button opens
   that offer straight away. Safari (iPad, iPhone, Mac) and Firefox have no button a page can press, so the button
   shows the taps to do it there. Once the app runs on its own (from the shortcut), the card says so. */
const AppInstall = {
  ev: null, done: false,
  standalone: () => matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || navigator.standalone === true,
  where() { const ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return ios ? 'ios' : /Android/i.test(ua) ? (/Firefox/i.test(ua) ? 'android-ff' : 'android') : /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua) ? 'mac-safari' : /Firefox/i.test(ua) ? 'firefox' : 'desktop'; },
  card() { const on = this.standalone() || this.done, n = esc(P.app.name);
    return `<div class="card app-inst"><div><b>Install ${n}</b><span class="muted tiny">${on ? `${n} is installed: open it from its icon on your desktop or home screen.` : 'Put it on your desktop, taskbar or home screen, to open it like an app in its own window. It also lets the browser protect its storage.'}</span></div>
      <button type="button" class="btn small ${on ? '' : 'primary'}" data-install ${on ? 'disabled' : ''}>${on ? 'Installed' : 'Install'}</button></div>`; },
  async go() { const n = P.app.name;
    if (this.standalone()) return toast(`${n} is already running from its shortcut.`, 2500);
    if (this.ev) { const e = this.ev; this.ev = null; e.prompt(); const r = await e.userChoice.catch(() => null); if (r?.outcome === 'accepted') { this.done = true; toast(`Done: ${n} is on your device. Open it from its icon.`, 4000); this.refresh(); } return; }
    const w = this.where(), steps = {
      ios: ['Tap the Share button <b>⬆</b> (at the top on an iPad, the bottom on an iPhone).', 'Scroll down and tap <b>Add to Home Screen</b>.', `Tap <b>Add</b>. ${n} opens full screen from its new icon.`],
      'mac-safari': ['In the menu bar, choose <b>File › Add to Dock</b> (or Share ⬆ › Add to Dock).', `Click <b>Add</b>. ${n} then opens in its own window from the Dock.`],
      'android-ff': ['Tap the menu <b>⋮</b>.', 'Tap <b>Install</b> or <b>Add to Home screen</b>.'],
      android: ['Tap the browser menu <b>⋮</b>.', 'Tap <b>Install app</b> or <b>Add to Home screen</b>.', 'Tap <b>Install</b>.'],
      firefox: ['Firefox on a computer can\u2019t install web apps.', `Open ${n} in <b>Chrome</b> or <b>Edge</b> and press Install there, or drag the address bar\u2019s lock icon onto the desktop for a plain shortcut.`],
      desktop: ['In the address bar, click the <b>install</b> icon (a screen with an arrow), or open the menu <b>⋮</b> › <b>Cast, save and share</b> › <b>Install page as app</b> (Edge: <b>Apps › Install this site as an app</b>).', `Click <b>Install</b>. ${n} gets its own window and a desktop and Start menu shortcut.`] }[w];
    const d = dialog(`<h2>Install ${esc(n)}</h2><p class="muted" style="margin-top:0">${w === 'ios' || w === 'mac-safari' ? 'Safari doesn\u2019t let a page add the shortcut itself, so it takes these taps:' : w === 'firefox' ? '' : `This browser didn\u2019t offer the install straight away (it may need a moment, or ${esc(n)} is already installed). Do it from the browser:`}</p>
      <ol class="inst-steps">${steps.map(x => `<li>${x}</li>`).join('')}</ol><button type="button" class="btn primary" data-ix style="width:100%;margin-top:10px">OK</button>`);
    d.el.style.zIndex = 200; $('[data-ix]', d.el).onclick = () => d.close(true); },
  refresh() { document.querySelectorAll('.app-inst').forEach(c => { c.outerHTML = this.card(); }); }
};
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); AppInstall.ev = e; });   /* kept for the button, instead of the browser's own pop-up */
addEventListener('appinstalled', () => { AppInstall.done = true; AppInstall.ev = null; AppInstall.refresh(); });
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-install]')) { e.preventDefault(); AppInstall.go(); } });

/* A settings row: a title and what it does on the left, its control on the right */
const setRow = (t, d, ctl) => `<div class="set-row"><div><b>${esc(t)}</b><span class="muted tiny">${esc(d)}</span></div><div class="set-ctl">${ctl}</div></div>`;

/* ---------- This device: which kind it is, kept on the device. On an iPad the Apple Pencil can't select the page,
   bring up the hold menu or swipe out of full screen while drawing on a design surface. ---------- */
const OS_LIST = [['windows', 'Windows'], ['android', 'Android'], ['ios', 'iPad']];
const DevOS = {
  guess() { const ua = navigator.userAgent; return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'windows'; },
  get() { let v = null; try { v = localStorage.getItem('scs_os'); } catch {} return OS_LIST.some(x => x[0] === v) ? v : this.guess(); },
  set(v) { try { localStorage.setItem('scs_os', v); } catch {} this.apply(); },
  apply() { document.documentElement.dataset.os = this.get(); }
};
DevOS.apply();
(function iosPencil() {
  const ios = () => document.documentElement.dataset.os === 'ios';
  const editable = (el) => el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
  const drawing = (el) => el?.closest?.('canvas, .dz-stage, .dz-appstage, #dz-asmsvg, .dz-3d, .dz-wzstage, .dz-wzsvg, .dz-bzsvg');
  document.addEventListener('selectstart', (e) => { if (ios() && !editable(e.target)) e.preventDefault(); });
  document.addEventListener('touchstart', (e) => { if (!ios() || !drawing(e.target) || editable(e.target)) return;
    if ([...e.touches].some(t => t.touchType === 'stylus')) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', (e) => { if (ios() && drawing(e.target) && !editable(e.target)) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (ios() && drawing(e.target)) e.preventDefault(); });
})();

/* ---------- Pull down to refresh: on by default. Off on this device, the page can't be pulled down to reload, and a
   Refresh button sits beside full screen instead. ---------- */
const Ptr = { off: () => { try { return localStorage.getItem('scs_noptr') === '1'; } catch { return false; } },
  set(off) { try { localStorage.setItem('scs_noptr', off ? '1' : ''); } catch {} Ptr.apply(); },
  apply() { const off = Ptr.off(); document.documentElement.classList.toggle('no-ptr', off); const b = document.getElementById('rf-btn'); if (b) b.hidden = !off; } };
Ptr.apply();
document.getElementById('rf-btn')?.addEventListener('click', () => location.reload());

/* ---------- Workspace password: a hash kept in the workspace's own settings, asked each time it opens ---------- */
const WsPass = {
  async hash(pw) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('scs-ws:' + pw)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); },
  on: () => !!Settings.get('ws_pass'),
  async check(pw) { return (await WsPass.hash(pw)) === Settings.get('ws_pass'); },
  async set(pw) { return Settings.set('ws_pass', pw ? await WsPass.hash(pw) : ''); },
  /* password boxes (hidden typing): the typed values, or null on Cancel */
  ask(title, detail = '', fields = ['Password']) {
    const d = dialog(`<h2>${esc(title)}</h2>${detail ? `<p class="muted">${esc(detail)}</p>` : ''}
      ${fields.map((f, i) => `<label class="field"><span>${esc(f)}</span><input class="in" type="password" data-pw="${i}" autocomplete="off"></label>`).join('')}
      <div class="row end"><button type="button" class="btn" data-ask="0">Cancel</button><button type="button" class="btn primary" data-ask="1">OK</button></div>`);
    d.el.style.zIndex = 300; const vals = () => [...d.el.querySelectorAll('[data-pw]')].map(i => i.value);
    d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (b) d.close(b.dataset.ask === '1' ? vals() : null); });
    d.el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); d.close(vals()); } });
    setTimeout(() => d.el.querySelector('[data-pw]')?.focus(), 30);
    return d.done.then(v => v || null); },
  /* on opening: asks until it's right or the person gives up; true when the workspace may open */
  async unlock(w) { if (!WsPass.on()) return true;
    for (let tries = 0; ; tries++) { const v = await WsPass.ask(`"${w.name}" is locked`, tries ? 'That password is not right. Try again.' : 'Type the workspace password to open it.');
      if (v == null) return false; if (await WsPass.check(v[0])) return true; } },
  async change() {
    if (WsPass.on()) { const old = await WsPass.ask('Type the current password', 'To change or remove the workspace password, type the one you use now.'); if (old == null) return;
      if (!await WsPass.check(old[0])) return toast('That password is not right.', 2500); }
    const v = await WsPass.ask(WsPass.on() ? 'New workspace password' : 'Set a workspace password', 'Asked each time this workspace opens. Leave both empty to have no password. There is no way to reset a forgotten one, so keep it somewhere safe.', ['New password', 'Type it again']);
    if (v == null) return; if (v[0] !== v[1]) return toast('The two passwords are not the same. Nothing changed.', 3000);
    await WsPass.set(v[0]); toast(v[0] ? 'Workspace password set.' : 'Workspace password removed.', 2500); Router.render(); }
};

/* ---------- First-time setup: business name, country, then contact details. Offered when a workspace is made,
   and from Settings. Each step saves as it goes; Skip leaves the rest. ---------- */
const Setup = {
  async run() { let step = 0; const S = (k) => esc(Settings.get(k));
    const steps = [
      ['Your business', 'The name on your quotes, invoices and labels.', () => `<label class="field"><span>Business name</span><input class="in" id="su-name" value="${S('biz_name')}"></label>`,
        async (el) => { const v = $('#su-name', el).value.trim(); if (v) await Settings.set('biz_name', v); }],
      ['Where you are', 'Sets the currency, VAT and phone code. You can change any of them later.', () => `<label class="field"><span>Country</span><select class="in" id="su-country">${COUNTRIES.map(c => `<option value="${c.id}" ${c.id === Region.country().id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`,
        async (el) => { const v = $('#su-country', el).value; if (v !== Region.country().id) await Region.apply(v); }],
      ['How to reach you', 'Shown on quotes and invoices. Leave any empty.', () => `<div class="two"><label class="field"><span>Phone</span><input class="in" type="tel" id="su-phone" value="${S('biz_phone')}"></label><label class="field"><span>Email</span><input class="in" type="email" id="su-email" value="${S('biz_email')}"></label></div>
        <label class="field"><span>Address</span><textarea class="in" rows="2" id="su-addr">${S('biz_address')}</textarea></label>`,
        async (el) => { for (const [id, k] of [['su-phone', 'biz_phone'], ['su-email', 'biz_email'], ['su-addr', 'biz_address']]) await Settings.set(k, $('#' + id, el).value.trim()); }]];
    while (step < steps.length) { const [t, d, body, save] = steps[step];
      const dl = dialog(`<p class="muted tiny">Step ${step + 1} of ${steps.length}</p><h2>${esc(t)}</h2><p class="muted">${esc(d)}</p>${body()}
        <div class="row end"><button type="button" class="btn" data-su="skip">${step ? 'Back' : 'Skip'}</button><button type="button" class="btn primary" data-su="next">${step === steps.length - 1 ? 'Done' : 'Next'}</button></div>`);
      dl.el.addEventListener('click', (e) => { const b = e.target.closest('[data-su]'); if (b) dl.close(b.dataset.su); });
      const a = await dl.done; if (!a) break;
      if (a === 'skip') { if (!step) break; step--; continue; }
      await save(dl.el); step++; }
    await Settings.set('setup_done', '1'); UI.wsBadge?.(); if (step) Router.render();
  }
};
