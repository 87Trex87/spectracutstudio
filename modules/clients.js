'use strict';
/* Module: clients (Clients). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'clients', label: 'Clients', about: 'People and companies you work for', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5"/></svg>',
  migrations: [], tables: {},
  views: {
    'clients': { nav: true, navOrder: 10, title: () => Modules.label(Modules.get('clients')), get icon() { return Modules.get('clients').icon; },
      render: () => modulePlaceholder('clients') }
  },
  home: [{ route: 'clients', group: 'People' }]
});
