'use strict';
/* Spectra tour and Practice workspace.
   Stops come from the core, each switched-on module (tour: [...]) and the app (App.tour). A stop is
   { route, el, title, text }: the page to open, what to highlight (CSS selector), and one or two short lines.
   The "?" button (or the ? key) runs the stops of the page you're on. The full tour runs in a Practice
   workspace seeded with made-up data by each module's seed(P) and App.seed(P); your own workspaces are untouched. */

const CORE_TOUR = [
  { route: 'home', title: 'Welcome', text: 'This is a practice workspace full of made-up data. Try anything here.' },
  { route: 'home', el: '#nav', title: 'Moving around', text: 'Every section is one tap away. Sections you switch off in Settings disappear.' },
  { route: 'home', el: '#ws-badge', title: 'Workspaces', text: 'The workspace you are in. Tap it to switch or make another.' },
  { route: 'home', el: '#open-btn', title: 'Open a file', text: 'Open a backup, settings or section file to see what\'s inside before importing.' },
  { route: 'settings', el: '#set-modules', title: 'Modules', text: 'Switch sections on and off. Their data is kept while they\'re off.' },
  { route: 'settings', el: '#set-backup', title: 'Backups', text: 'Save the whole workspace to one file, merge another one in, or move settings.' }
];

const Tour = {
  on: false, list: [], i: 0, el: null,
  steps() { return [...CORE_TOUR, ...Modules.active().flatMap(m => m.tour || []), ...(App.tour || [])]; },
  /* The stops of the page you're on; with none, offers the full tour. */
  async page() {
    const [route] = Router.parse(), list = this.steps().filter(s => s.route === route && s.el);
    if (list.length) return this.run(list);
    this.full();
  },
  async full() {
    if (WS.cur?.practice) return this.run(this.steps());
    if (!await ask('Take the tour?\n\nIt opens a practice workspace with made-up data. Your own workspace is untouched, and you can come back to it at the end.')) return;
    Practice.start();
  },
  resume() { let run = false; try { run = sessionStorage.getItem('tour-run') === '1'; sessionStorage.removeItem('tour-run'); } catch {} if (run) setTimeout(() => this.run(this.steps(), true), 400); },
  async run(list, full) { this.list = list; this.i = 0; this.on = true; this.fullRun = !!full; await this.show(); },
  async show() {
    const s = this.list[this.i]; if (!s) return this.end();
    if (s.route && Router.parse()[0] !== s.route) { location.hash = s.route; await sleep(300); }
    let target = null; if (s.el) for (let k = 0; k < 30 && !(target = $(s.el)); k++) await sleep(80);
    this.draw(s, target);
  },
  draw(s, target) {
    this.close(true);
    const o = document.createElement('div'); o.id = 'tour'; o.className = 'tour-cover';
    const hole = document.createElement('div'); hole.className = 'tour-hole';
    if (target) { target.scrollIntoView?.({ block: 'nearest' }); const r = target.getBoundingClientRect(); Object.assign(hole.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' }); }
    else hole.classList.add('none');
    const last = this.i === this.list.length - 1;
    const card = document.createElement('div'); card.className = 'card tour-card';
    const title = typeof s.title === 'function' ? s.title() : s.title;
    card.innerHTML = `<small class="muted">${this.i + 1} / ${this.list.length}</small>${title ? `<h3>${esc(title)}</h3>` : ''}<p>${esc(s.text)}</p>
      <div class="row end"><button class="btn" data-t="x">Close</button>${this.i ? '<button class="btn" data-t="b">Back</button>' : ''}<button class="btn primary" data-t="n">${last ? 'Done' : 'Next'}</button></div>`;
    o.append(hole, card); document.body.appendChild(o); this.el = o;
    const r = hole.getBoundingClientRect(), ch = card.offsetHeight;
    if (target) { const below = r.bottom + 12, top = below + ch < innerHeight - 8 ? below : Math.max(8, r.top - ch - 12); card.style.top = top + 'px'; }
    else { card.style.top = Math.max(8, (innerHeight - ch) / 2) + 'px'; }
    card.onclick = (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'x') this.end(); if (t === 'b') { this.i--; this.show(); } if (t === 'n') { this.i++; this.show(); } };
  },
  close(keep) { this.el?.remove(); this.el = null; if (!keep) this.on = false; },
  async end() {
    const full = this.fullRun; this.close(); this.fullRun = false;
    if (!full || !WS.cur?.practice) return;
    const back = WS.get(WS.last);
    const d = dialog(`<h2>That's the tour</h2><p class="muted">Keep playing in this practice workspace, or go back to your own. The practice one is deleted when you leave it.</p>
      <div class="row end"><button class="btn" data-a="stay">Keep playing</button>${back ? `<button class="btn primary" data-a="back">Back to "${esc(back.name)}"</button>` : ''}</div>`);
    d.el.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close(); if (a === 'back') WS.switchTo(back.id); });
  }
};
addEventListener('resize', () => { if (Tour.on && Tour.el) Tour.show(); });

const Practice = {
  /* Only one practice workspace is kept: an old one is replaced by a fresh one. */
  async start(o = {}) {
    for (const w of WS.list.filter(x => x.practice && x !== WS.cur)) await WS.remove(w);
    const w = await WS.create('Practice', P.modes[0]?.id, { practice: true });
    try { if (o.tour !== false) sessionStorage.setItem('tour-run', '1'); sessionStorage.setItem('practice-seed', w.id); } catch {}
    WS.switchTo(w.id);
  },
  /* Seeds the newly opened practice workspace once. Each module's seed gets the profile (words, kinds, fields). */
  async seed() {
    let id = ''; try { id = sessionStorage.getItem('practice-seed') || ''; sessionStorage.removeItem('practice-seed'); } catch {}
    if (id !== WS.cur?.id || Settings.get('tour_seeded')) return;
    await Settings.set('biz_name', 'Zz Practice ' + P.app.short);
    for (const m of Modules.list()) if (m.seed) try { await m.seed(P); } catch (e) { console.warn('Seed failed for', m.id, e); }
    if (App.seed) try { await App.seed(P); } catch (e) { console.warn('App seed failed', e); }
    await Settings.set('tour_seeded', '1');
  },
  /* Leaving the practice workspace deletes it (called when any other workspace opens). */
  async tidy() { for (const w of WS.list.filter(x => x.practice && x !== WS.cur)) try { await WS.remove(w); } catch {} }
};
