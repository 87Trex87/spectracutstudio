'use strict';
/* Spectra UI kit: dialogs, toasts, help tips, tooltips, form pieces, Undo for deletes, unsaved changes. */

function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms); }
/* A toast with one button (Undo after a delete). */
function toastAct(msg, label, fn, ms = 10000) {
  const t = $('#toast'); t.textContent = msg + ' '; const b = document.createElement('button'); b.className = 'btn small toast-act'; b.textContent = label;
  b.onclick = () => { t.hidden = true; fn(); }; t.append(b); t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms);
}

/* Back closes the top dialog. Open dialogs share one history entry: it's pushed when the first opens and
   popped a moment after the last closes (so a dialog that opens another straight after reuses it). */
const DlgStack = []; let popSkip = 0, histHeld = false;
addEventListener('popstate', () => { if (popSkip) { popSkip--; return; } histHeld = false; const top = DlgStack[DlgStack.length - 1]; if (top) top.close(false); });
/* A card dialog. html: inner HTML. Returns { el, close(v), done: Promise }. Escape and Back close it with false. */
function dialog(html, { wide, cls } = {}) {
  const o = document.createElement('div'); o.className = 'dlg-cover';
  o.innerHTML = `<div class="card dlg-card ${wide ? 'wide' : ''} ${cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
  let res; const d = { el: o, done: new Promise(r => res = r) };
  d.close = (v) => { if (d.closed) return; d.closed = true; removeEventListener('keydown', key, true); o.remove(); DlgStack.splice(DlgStack.indexOf(d), 1);
    setTimeout(() => { if (!DlgStack.length && histHeld) { histHeld = false; popSkip++; history.back(); } }, 400); res(v); };
  const key = (e) => { if (DlgStack[DlgStack.length - 1] !== d) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); d.close(false); } };
  o.addEventListener('pointerdown', (e) => { if (e.target === o) d.close(false); });
  addEventListener('keydown', key, true); document.body.appendChild(o);
  if (!histHeld) { history.pushState({ dlg: 1 }, ''); histHeld = true; } DlgStack.push(d);
  return d;
}
/* OK / Cancel. The first line is the question; text after a blank line is the detail. A verb at the start
   (Delete, Remove...) labels the button and makes it red. */
function ask(msg, def) {
  const parts = String(msg).split('\n\n'), q = parts.shift(), text = def !== undefined;
  const verb = !text && /^(Delete|Remove|Wipe|Clear|Reset|Restore|Replace|Overwrite|Discard|Stop|Leave)\b/.exec(q)?.[1];
  const d = dialog(`<p class="ask-q">${esc(q)}</p>${parts.length ? `<p class="muted ask-d">${esc(parts.join('\n\n'))}</p>` : ''}
    ${text ? `<input class="in" id="ask-in" value="${esc(def ?? '')}">` : ''}
    <div class="row end"><button class="btn" data-ask="0">Cancel</button><button class="btn primary ${verb ? 'danger' : ''}" data-ask="1">${verb || 'OK'}</button></div>`);
  const inp = $('#ask-in', d.el);
  d.el.addEventListener('click', (e) => { const b = e.target.closest('[data-ask]'); if (b) d.close(b.dataset.ask === '1'); });
  d.el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); d.close(true); } });
  setTimeout(() => (inp || $('[data-ask="1"]', d.el)).focus(), 30); if (inp) inp.select();
  return d.done.then(v => text ? (v ? inp.value : null) : !!v);
}
const askText = (msg, def = '') => ask(msg, def);

/* Small "?" button whose tooltip holds the explanation. */
const help = (text) => `<button type="button" class="help" data-tip="${esc(text)}" aria-label="Help">?</button>`;
/* A form section. opts: { fold, open, hint, id } */
function fsec(title, body, o = {}) {
  const head = `${esc(title)}${o.hint ? ' ' + help(o.hint) : ''}`;
  return o.fold ? `<details class="fsec" ${o.open ? 'open' : ''} ${o.id ? `id="${o.id}"` : ''}><summary>${head}</summary><div class="fsec-b">${body}</div></details>`
    : `<section class="fsec" ${o.id ? `id="${o.id}"` : ''}><h3>${head}</h3><div class="fsec-b">${body}</div></section>`;
}
const field = (label, input, hint) => `<label class="field"><span>${esc(label)}${hint ? ' ' + help(hint) : ''}</span>${input}</label>`;
/* Segmented buttons: items [[value, label]]. */
const seg = (name, items, cur) => `<div class="seg" data-seg="${name}">${items.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
const segVal = (root, name) => $(`[data-seg="${name}"] .on`, root)?.dataset.v;
document.addEventListener('click', (e) => { const b = e.target.closest('.seg > button'); if (!b) return; $$('button', b.parentNode).forEach(x => x.classList.toggle('on', x === b)); b.parentNode.dispatchEvent(new CustomEvent('seg', { bubbles: true, detail: b.dataset.v })); });
const toggle = (id, label, on, hint) => `<label class="toggle"><span>${esc(label)}${hint ? ' ' + help(hint) : ''}</span><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></label>`;
const slider = (id, label, v, min, max, step = 1, unit = '') => `<label class="slider"><span>${esc(label)}</span><b id="${id}-v">${v}${unit}</b><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}" data-unit="${esc(unit)}"></label>`;
document.addEventListener('input', (e) => { const r = e.target; if (r.matches?.('.slider input[type=range]')) { const v = $('#' + r.id + '-v'); if (v) v.textContent = r.value + (r.dataset.unit || ''); } });
const fmtBytes = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
const fmtDate = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };

/* Number boxes accept sums: "10+5" becomes 15 when you leave the box. */
document.addEventListener('focusout', (e) => { const i = e.target; if (!i.matches?.('input[inputmode=decimal]')) return;
  const v = i.value.replace(/\s/g, ''); if (!/^[-+*/().\d]+$/.test(v) || !/[-+*/]/.test(v.slice(1))) return;
  try { const n = Function('"use strict";return (' + v + ')')(); if (isFinite(n)) { i.value = String(Math.round(n * 1000) / 1000); i.dispatchEvent(new Event('change', { bubbles: true })); } } catch {} }, true);

/* Saves a blob through the browser's download (or the share sheet when the browser can't download). */
function download(blob, name) { UI.away(); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
/* Opens the file chooser; resolves a File or null. */
/* many: resolves an array of files (empty when cancelled). */
function pickFile(accept, many) { UI.away(); return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.multiple = !!many;
  i.onchange = () => res(many ? [...i.files] : i.files[0] || null); addEventListener('focus', () => setTimeout(() => { if (!i.files.length) res(many ? [] : null); }, 800), { once: true }); i.click(); }); }
/* A tick list in a dialog. items [{ id, label, note, on }]. Resolves the ticked ids, or null. */
async function tickList(title, items, okLabel = 'OK') {
  const d = dialog(`<h2>${esc(title)}</h2><div class="tick-all"><button class="link" data-all="1">All</button> · <button class="link" data-all="0">None</button></div>
    <div class="ticks">${items.map(it => `<label class="tick"><input type="checkbox" value="${esc(it.id)}" ${it.on !== false ? 'checked' : ''}><span><b>${esc(it.label)}</b>${it.note ? `<small class="muted">${esc(it.note)}</small>` : ''}</span></label>`).join('')}</div>
    <div class="row end"><button class="btn" data-x="0">Cancel</button><button class="btn primary" data-x="1">${esc(okLabel)}</button></div>`);
  d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-all]'); if (a) $$('.ticks input', d.el).forEach(c => c.checked = a.dataset.all === '1');
    const x = e.target.closest('[data-x]'); if (x) d.close(x.dataset.x === '1' ? $$('.ticks input:checked', d.el).map(c => c.value) : null); });
  return d.done.then(v => v || null);
}

/* Undo for deletes: rows are copied first; their files are released only once the Undo has gone (10 s, or the next delete). */
const Undel = {
  cur: null,
  async snap(parts) { const out = []; for (const [table, where, params] of parts) out.push({ table, rows: await DB.all(`SELECT * FROM "${table}" WHERE ${where}`, params) }); return out; },
  async offer(msg, snap, refs, redraw) {
    await this.finish(); const me = { snap, refs: (refs || []).filter(Boolean), redraw }; this.cur = me;
    toastAct(msg, 'Undo', async () => { if (this.cur !== me) return; this.cur = null; clearTimeout(me.t);
      try { for (const { table, rows } of snap) for (const r of rows) { const k = Object.keys(r); await DB.run(`INSERT INTO "${table}" (${k.map(c => `"${c}"`).join(', ')}) VALUES (${k.map(() => '?').join(', ')})`, k.map(c => r[c])); } toast('Put back.', 1600); }
      catch (err) { toast('Could not put it back: ' + err.message, 4000); }
      try { await redraw?.(); } catch {} });
    me.t = setTimeout(() => this.finish(), 10500);
  },
  async finish() { const me = this.cur; if (!me) return; this.cur = null; clearTimeout(me.t); for (const r of new Set(me.refs)) await Media.release(r); }
};

/* Unsaved changes: leaving the page asks first. */
const Dirty = {
  on: false, hash: location.hash,
  set(v) { this.on = !!v; this.hash = location.hash; },
  /* Called on hashchange: true lets the page change. A dirty page asks, and puts the old hash back if the answer is no. */
  guard() {
    if (!this.on) { this.hash = location.hash; return true; }
    const to = location.hash; history.replaceState(null, '', this.hash || '#');
    ask('Leave without saving?\n\nYour changes on this page will be lost.').then(ok => { if (ok) { this.on = false; location.hash = to; } });
    return false;
  }
};
addEventListener('beforeunload', (e) => { if (Dirty.on) { e.preventDefault(); e.returnValue = ''; } });

const UI = {
  init() {
    this.tips();
    const fs = $('#fs-btn');
    if (!document.fullscreenEnabled) fs.hidden = true;
    fs.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
    /* Pages that hide the top bar carry their own [data-fs] button. */
    document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-fs]'); if (b && document.fullscreenEnabled) fs.onclick(); });
    const fsOn = () => document.querySelectorAll('#fs-btn, [data-fs]').forEach(b => b.classList.toggle('fs-on', !!document.fullscreenElement));
    document.addEventListener('fullscreenchange', fsOn);
    let want = false, back = false;
    /* the button leaves it on purpose */
    const fsBtn = fs.onclick; fs.onclick = () => { if (document.fullscreenElement) { want = false; back = false; } return fsBtn(); };
    /* Only the full screen button leaves it for good. Any other drop (a picker, Android's back gesture, Esc where the
       browser keeps it) comes back with the next tap. In full screen Esc goes to the app (closing a window), not to
       the browser; holding Esc still leaves (Chrome and Edge on a computer). */
    document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) { want = true; back = false; try { navigator.keyboard?.lock?.(['Escape']).catch(() => {}); } catch {} }
      else if (want) back = true; });
    const again = () => { if (!back || document.fullscreenElement || !document.fullscreenEnabled) return; back = false; document.documentElement.requestFullscreen().catch(() => { back = true; }); };
    addEventListener('pointerup', again, true); addEventListener('keyup', again, true);
    $('#open-btn').onclick = () => Files.open();
    $('#help-btn').onclick = () => Tour.page();
    $('#ws-badge').onclick = () => Start.switcher();
    addEventListener('keydown', (e) => {
      const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
      if (e.key === '?' && !typing && Boot.booted && !DlgStack.length) { e.preventDefault(); Tour.page(); }
    });
    document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (!f || e.target.closest('[data-drop]')) return; e.preventDefault(); if (Boot.booted) Files.open(f); });
  },
  away() { UI._away = Date.now(); },
  wsBadge() { const b = $('#ws-badge'); if (b && WS.cur) { b.textContent = WS.cur.practice ? 'Practice' : WS.cur.name; b.classList.toggle('practice', !!WS.cur.practice); } },
  /* Tooltips: hover with a mouse or pen, press and hold on touch. */
  tips() {
    const tip = $('#tip'); let holdT = null;
    const show = (el) => { tip.textContent = el.dataset.tip; tip.hidden = false;
      const r = el.getBoundingClientRect(), tr = tip.getBoundingClientRect();
      tip.style.left = Math.min(Math.max(8, r.left + r.width / 2 - tr.width / 2), innerWidth - tr.width - 8) + 'px';
      let y = r.top - tr.height - 8; if (y < 8) y = r.bottom + 8; tip.style.top = y + 'px'; };
    const hide = () => { tip.hidden = true; clearTimeout(holdT); };
    document.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch') return; const el = e.target.closest('[data-tip]'); if (el) show(el); else hide(); });
    document.addEventListener('pointerdown', (e) => { hide(); if (e.pointerType !== 'touch') return; const el = e.target.closest('[data-tip]'); if (el) holdT = setTimeout(() => show(el), 500); });
    document.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') { clearTimeout(holdT); setTimeout(hide, 1800); } });
    document.addEventListener('scroll', hide, true);
  }
};

/* The on-screen keyboard (from InkForge): when a text box in a pop-up window is focused and the keyboard would cover
   it, the window's card slides up just enough to show it (never off the top), and back when the keyboard closes or
   the focus leaves. A box on the page is scrolled clear of the keyboard, and the bottom tab bar steps aside. */
(function kbGuard() {
  const vv = window.visualViewport; if (!vv) return;
  let cur = null;
  const reset = () => { if (cur) { cur.el.style.transform = cur.t; cur.el.style.transition = cur.tr; cur = null; } };
  const fit = () => {
    const a = document.activeElement;
    if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName) || /^(range|checkbox|radio|color|file|button)$/.test(a.type)) return reset();
    let f = a; while (f && f !== document.body && getComputedStyle(f).position !== 'fixed') f = f.parentElement;
    const kb = innerHeight - (vv.height + vv.offsetTop);
    if (!f || f === document.body) { reset(); document.body.classList.toggle('kb-up', kb >= 80);
      const r = a.getBoundingClientRect(), top = ($('#topbar')?.getBoundingClientRect().bottom || 0) + 8, bottom = vv.offsetTop + vv.height - 14;
      if (r.bottom > bottom || r.top < top) a.scrollIntoView({ block: 'center' }); return; }
    const card = a.closest('.card, [role="dialog"]') || f;
    if (cur && cur.el !== card) reset();
    if (kb < 80) return reset();
    if (!cur) cur = { el: card, shift: 0, t: card.style.transform, tr: card.style.transition };
    const r = a.getBoundingClientRect(), cr = card.getBoundingClientRect(), bottom = vv.offsetTop + vv.height - 14;
    let shift = cur.shift + Math.max(0, r.bottom - bottom);
    shift = Math.min(shift, cur.shift + Math.max(0, cr.top - 8));
    if (Math.abs(shift - cur.shift) < 1) return;
    cur.shift = shift; card.style.transition = 'transform .15s'; card.style.transform = shift ? `translateY(${-shift}px)` : cur.t;
  };
  vv.addEventListener('resize', () => requestAnimationFrame(fit));
  document.addEventListener('focusin', () => setTimeout(fit, 350));
  document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement || !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { reset(); document.body.classList.remove('kb-up'); } }, 100));
})();
