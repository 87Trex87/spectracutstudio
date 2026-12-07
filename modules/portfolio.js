'use strict';
/* Module: portfolio (Portfolio). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'portfolio', label: 'Portfolio', about: 'Finished work with photos', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/></svg>',
  migrations: [], tables: {},
  views: {
    'portfolio': { title: () => Modules.label(Modules.get('portfolio')), get icon() { return Modules.get('portfolio').icon; },
      render: () => modulePlaceholder('portfolio') }
  },
  home: [{ route: 'portfolio', group: 'Work' }]
});
