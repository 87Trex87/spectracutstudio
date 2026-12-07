'use strict';
/* Module: quotes (Quotes). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'quotes', label: 'Quotes', about: 'Prices to send, accept and book', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/></svg>',
  migrations: [], tables: {},
  views: {
    'quotes': { title: () => Modules.label(Modules.get('quotes')), get icon() { return Modules.get('quotes').icon; },
      render: () => modulePlaceholder('quotes') }
  },
  home: [{ route: 'quotes', group: 'Money' }]
});
