'use strict';
/* Spectra table view: any module's records as a table. Pick columns, filter, sort by tapping a header,
   export CSV, print or save as PDF. Route: #table/<kind>. Column choice, sort and filters are kept per kind
   in the setting tbl_<kind>.
   Table.add({ kind, module, title(), table, where?, open(row) -> route,
               cols: [{ id, label, type: text|number|money|date|pick, get?(row), options?() }], show: [default column ids] }) */
Settings.groups.push({ id: 'tables', label: 'Table columns and filters', keys: [/^tbl_/] });

const TABLE_OPS = {
  text: [['has', 'contains'], ['is', 'is'], ['not', 'is not'], ['empty', 'is empty'], ['full', 'is not empty']],
  pick: [['is', 'is'], ['not', 'is not'], ['empty', 'is empty'], ['full', 'is not empty']],
  number: [['eq', '='], ['gt', 'more than'], ['lt', 'less than'], ['empty', 'is empty'], ['full', 'is not empty']],
  date: [['after', 'after'], ['before', 'before'], ['on', 'on'], ['empty', 'is empty'], ['full', 'is not empty']]
};
const opsFor = (c) => TABLE_OPS[c.type === 'money' ? 'number' : c.type] || TABLE_OPS.text;

const Table = {
  kinds: {},
  add(cfg) { this.kinds[cfg.kind] = cfg; },
  cols(cfg) { return [...cfg.cols, ...Fields.list(cfg.module).filter(f => f.type !== 'long' && f.type !== 'photo').map(f => ({ id: 'x:' + f.id, label: f.label, type: f.type === 'check' ? 'text' : f.type, get: (r) => { const v = Fields.parse(r.extra)[f.id]; return f.type === 'check' ? (v ? 'Yes' : '') : v; }, options: f.options || (f.from && (() => P.kinds?.[f.from] || [])) }))]; },
  state(cfg) { const s = Fields.parse(Settings.get('tbl_' + cfg.kind)); return { show: s.show?.length ? s.show : cfg.show, sort: s.sort || null, filters: s.filters || [] }; },
  save(cfg, st) { return Settings.set('tbl_' + cfg.kind, JSON.stringify(st)); },
  val: (c, r) => c.get ? c.get(r) : r[c.id],
  text(c, v) { if (v == null || v === '') return ''; if (c.type === 'money') return money(v); if (c.type === 'date') return fmtDate(v); return String(v); },
  test(c, f, r) {
    const v = this.val(c, r), s = v == null ? '' : String(v).trim(), q = String(f.v ?? '').trim();
    switch (f.op) {
      case 'empty': return !s; case 'full': return !!s;
      case 'has': return s.toLowerCase().includes(q.toLowerCase());
      case 'is': return s.toLowerCase() === q.toLowerCase(); case 'not': return s.toLowerCase() !== q.toLowerCase();
      case 'eq': return s !== '' && +v === +q; case 'gt': return s !== '' && +v > +q; case 'lt': return s !== '' && +v < +q;
      case 'after': return s.slice(0, 10) > q; case 'before': return !!s && s.slice(0, 10) < q; case 'on': return s.slice(0, 10) === q;
    } return true;
  },
  fdesc(c, f) { const op = opsFor(c).find(o => o[0] === f.op)?.[1] || f.op; return `${c.label} ${op}${['empty', 'full'].includes(f.op) ? '' : ' ' + (c.type === 'date' ? fmtDate(f.v) : f.v)}`; },
  /* The rows shown: filters, search, then sort. */
  async rows(cfg, st, q) {
    const C = this.cols(cfg); let rows = await DB.all(`SELECT * FROM "${cfg.table}" ${cfg.where ? 'WHERE ' + cfg.where : ''}`);
    for (const f of st.filters) { const c = C.find(x => x.id === f.col); if (c) rows = rows.filter(r => this.test(c, f, r)); }
    if (q) { const s = q.toLowerCase(), vis = C.filter(c => st.show.includes(c.id)); rows = rows.filter(r => vis.some(c => this.text(c, this.val(c, r)).toLowerCase().includes(s))); }
    const sc = st.sort && C.find(c => c.id === st.sort.col);
    if (sc) { const num = sc.type === 'number' || sc.type === 'money', d = st.sort.dir === 'desc' ? -1 : 1;
      rows.sort((a, b) => { const x = this.val(sc, a), y = this.val(sc, b); if (x == null || x === '') return 1; if (y == null || y === '') return -1;
        return (num ? (+x - +y) : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' })) * d; }); }
    return rows;
  },
  csv(cfg, cols, rows) {
    const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [cols.map(c => cell(c.label)).join(','), ...rows.map(r => cols.map(c => { const v = this.val(c, r); return cell(c.type === 'date' && v ? String(v).slice(0, 10) : v); }).join(','))];
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }), `${cfg.title()} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.csv`);
  },
  /* Prints through a hidden frame: the browser's print dialog also offers Save as PDF. */
  async print(cfg, cols, rows, st) {
    const d = dialog(`<h2>Print or save as PDF</h2>${field('Title', `<input class="in" id="pt-title" value="${esc(cfg.title())}">`)}
      ${field('Page', seg('pt-or', [['portrait', 'Portrait'], ['landscape', 'Landscape']], cols.length > 5 ? 'landscape' : 'portrait'))}
      <p class="muted tiny">Pick "Save as PDF" as the printer to get a PDF.</p>
      <div class="row end"><button class="btn" data-a="0">Cancel</button><button class="btn primary" data-a="1">Print</button></div>`);
    d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) d.close(a === '1' ? { title: $('#pt-title', d.el).value, or: segVal(d.el, 'pt-or') } : null); });
    const o = await d.done; if (!o) return;
    const C = this.cols(cfg), fl = st.filters.map(f => { const c = C.find(x => x.id === f.col); return c ? this.fdesc(c, f) : ''; }).filter(Boolean);
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>
      @page { size: A4 ${o.or}; margin: 12mm; } body { font: 10pt/1.35 Inter, system-ui, sans-serif; color: #111; margin: 0; }
      h1 { font-size: 15pt; margin: 0 0 2mm; } .meta { color: #555; font-size: 8.5pt; margin-bottom: 4mm; }
      table { width: 100%; border-collapse: collapse; } th, td { text-align: left; padding: 1.6mm 2mm; border-bottom: 0.2mm solid #ccc; vertical-align: top; }
      th { background: #eee; font-weight: 600; } td.n, th.n { text-align: right; } tr { break-inside: avoid; } thead { display: table-header-group; }</style></head><body>
      <h1>${esc(o.title)}</h1><div class="meta">${esc(Settings.get('biz_name'))} · ${esc(fmtDate(new Date().toISOString()))} · ${rows.length} rows${fl.length ? ' · ' + esc(fl.join(', ')) : ''}</div>
      <table><thead><tr>${cols.map(c => `<th class="${c.type === 'money' || c.type === 'number' ? 'n' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.type === 'money' || c.type === 'number' ? 'n' : ''}">${esc(this.text(c, this.val(c, r)))}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }, 300);
  },
  async pickCols(cfg, st) {
    const picked = await tickList('Columns', this.cols(cfg).map(c => ({ id: c.id, label: c.label, on: st.show.includes(c.id) })), 'Show');
    if (picked?.length) { const order = this.cols(cfg).map(c => c.id); st.show = picked.sort((a, b) => order.indexOf(a) - order.indexOf(b)); await this.save(cfg, st); }
  },
  async addFilter(cfg, st) {
    const C = this.cols(cfg);
    const d = dialog(`<h2>Add a filter</h2>${field('Column', `<select class="in" id="tf-col">${C.map(c => `<option value="${c.id}">${esc(c.label)}</option>`).join('')}</select>`)}
      ${field('Rule', '<select class="in" id="tf-op"></select>')}<div id="tf-vbox">${field('Value', '<span id="tf-v"></span>')}</div>
      <div class="row end"><button class="btn" data-a="0">Cancel</button><button class="btn primary" data-a="1">Add</button></div>`);
    const col = () => C.find(c => c.id === $('#tf-col', d.el).value);
    const sync = () => { const c = col(), op = $('#tf-op', d.el).value; $('#tf-vbox', d.el).hidden = ['empty', 'full'].includes(op);
      const opts = c.options?.() || (c.type === 'pick' ? [] : null);
      const box = $('#tf-v', d.el); box.innerHTML = opts ? `<select class="in" id="tf-in">${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
        : `<input class="in" id="tf-in" ${c.type === 'date' ? 'type="date"' : c.type === 'number' || c.type === 'money' ? 'inputmode="decimal"' : ''}>`; };
    const ops = () => { $('#tf-op', d.el).innerHTML = opsFor(col()).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); sync(); };
    $('#tf-col', d.el).onchange = ops; $('#tf-op', d.el).onchange = () => { $('#tf-vbox', d.el).hidden = ['empty', 'full'].includes($('#tf-op', d.el).value); }; ops();
    d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) d.close(a === '1' ? { col: col().id, op: $('#tf-op', d.el).value, v: $('#tf-in', d.el)?.value ?? '' } : null); });
    const f = await d.done; if (!f) return false; st.filters.push(f); await this.save(cfg, st); return true;
  }
};

CORE_VIEWS.table = {
  title: (kind) => `${Table.kinds[kind]?.title() || ''} table`,
  render(kind) {
    const cfg = Table.kinds[kind]; if (!cfg || (cfg.module && !Modules.on(cfg.module))) return `<div class="card">That table isn't available here.</div>`;
    return `<div class="page wide-page"><div class="list-bar">
      <button class="tb-btn" id="tb-back" data-tip="Back to the list"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>
      <input class="in list-q" type="search" placeholder="Search the table" id="tb-q" aria-label="Search">
      <button class="btn" id="tb-cols">Columns</button><button class="btn" id="tb-filter">+ Filter</button>
      ${Xchg.kinds[kind] ? '<button class="btn" id="tb-exp" data-tip="Export to another workspace">Export</button><button class="btn" id="tb-imp" data-tip="Import from another workspace\'s file">Import</button>' : ''}
      <button class="btn" id="tb-csv" data-tip="Spreadsheet file of what's shown">CSV</button><button class="btn" id="tb-print" data-tip="Print, or Save as PDF">Print / PDF</button></div>
      <div class="chips" id="tb-chips"></div><p class="muted tiny" id="tb-count"></p><div class="tbl-wrap" id="tb-wrap"></div></div>`;
  },
  async mount(kind, el) {
    const cfg = Table.kinds[kind]; if (!cfg || (cfg.module && !Modules.on(cfg.module))) return;
    const st = Table.state(cfg); let q = '', rows = [];
    const draw = async () => {
      const C = Table.cols(cfg), cols = C.filter(c => st.show.includes(c.id));
      rows = await Table.rows(cfg, st, q);
      $('#tb-chips', el).innerHTML = st.filters.map((f, i) => { const c = C.find(x => x.id === f.col); return c ? `<span class="chip on">${esc(Table.fdesc(c, f))} <button class="wl-x" data-rf="${i}" aria-label="Remove filter">×</button></span>` : ''; }).join('');
      $('#tb-count', el).textContent = `${rows.length} row${rows.length === 1 ? '' : 's'}`;
      const num = (c) => c.type === 'money' || c.type === 'number' ? 'n' : '';
      $('#tb-wrap', el).innerHTML = `<table class="tbl"><thead><tr>${cols.map(c => `<th class="${num(c)}" data-sort="${c.id}">${esc(c.label)}${st.sort?.col === c.id ? (st.sort.dir === 'desc' ? ' ▼' : ' ▲') : ''}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(r => `<tr data-id="${r.id}">${cols.map(c => `<td class="${num(c)}">${esc(Table.text(c, Table.val(c, r)))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="muted">Nothing matches.</td></tr>`}</tbody></table>`;
      el._cols = cols;
    };
    $('#tb-back', el).onclick = () => history.length > 1 ? history.back() : Router.go(cfg.kind);
    $('#tb-q', el).oninput = (e) => { q = e.target.value.trim(); clearTimeout(draw._t); draw._t = setTimeout(draw, 150); };
    $('#tb-cols', el).onclick = async () => { await Table.pickCols(cfg, st); draw(); };
    $('#tb-filter', el).onclick = async () => { if (await Table.addFilter(cfg, st)) draw(); };
    $('#tb-csv', el).onclick = () => Table.csv(cfg, el._cols, rows);
    $('#tb-exp', el)?.addEventListener('click', () => Xchg.export(kind, rows));
    $('#tb-imp', el)?.addEventListener('click', async () => { const f = await pickFile(`.${P.app.ext}${Xchg.kinds[kind].ext},application/json`); if (!f) return; const o = await JsonFile.read(f); if (o?.kind === kind && await Xchg.import(kind, o)) draw(); });
    $('#tb-print', el).onclick = () => Table.print(cfg, el._cols, rows, st);
    el.addEventListener('click', async (e) => {
      const rf = e.target.closest('[data-rf]'); if (rf) { st.filters.splice(+rf.dataset.rf, 1); await Table.save(cfg, st); return draw(); }
      const th = e.target.closest('[data-sort]'); if (th) { const id = th.dataset.sort;
        st.sort = st.sort?.col !== id ? { col: id, dir: 'asc' } : st.sort.dir === 'asc' ? { col: id, dir: 'desc' } : null; await Table.save(cfg, st); return draw(); }
      const tr = e.target.closest('tr[data-id]'); if (tr && cfg.open) Router.go(cfg.open(rows.find(r => String(r.id) === tr.dataset.id)));
    });
    await draw();
  }
};
