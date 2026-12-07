'use strict';
/* Module: bookings (Bookings). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'bookings', label: 'Bookings', about: 'Calendar of work, collections and visits', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  migrations: [], tables: {},
  views: {
    'bookings': { nav: true, navOrder: 20, title: () => Modules.label(Modules.get('bookings')), get icon() { return Modules.get('bookings').icon; },
      render: () => modulePlaceholder('bookings') }
  },
  home: [{ route: 'bookings', group: 'People' }]
});
