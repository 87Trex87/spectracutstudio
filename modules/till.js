'use strict';
/* Module: till (Till). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'till', label: 'Till', about: 'Take payments, receipts and day end', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="9" rx="1.5"/><path d="M8 7h8"/><path d="M3 12h18l-1 8H4z"/><path d="M8 16h2M14 16h2"/></svg>',
  migrations: [], tables: {},
  views: {
    'till': { nav: true, navOrder: 30, title: () => Modules.label(Modules.get('till')), get icon() { return Modules.get('till').icon; },
      render: () => modulePlaceholder('till') }
  },
  home: [{ route: 'till', group: 'Money' }]
});
