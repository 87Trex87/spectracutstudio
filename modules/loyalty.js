'use strict';
/* Module: loyalty (Loyalty). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'loyalty', label: 'Loyalty', about: 'Points and rewards for regulars', defaultOn: false,
  icon: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  migrations: [], tables: {},
  views: {
    'loyalty': { title: () => Modules.label(Modules.get('loyalty')), get icon() { return Modules.get('loyalty').icon; },
      render: () => modulePlaceholder('loyalty') }
  },
  home: [{ route: 'loyalty', group: 'Money' }]
});
