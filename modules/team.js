'use strict';
/* Module: team (Team). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'team', label: 'Team', about: 'People who work here and their shifts', defaultOn: false,
  icon: '<svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c0-3 3-5 6-5s6 2 6 5M14 15c3 0 8 1 8 5"/></svg>',
  migrations: [], tables: {},
  views: {
    'team': { title: () => Modules.label(Modules.get('team')), get icon() { return Modules.get('team').icon; },
      render: () => modulePlaceholder('team') }
  },
  home: [{ route: 'team', group: 'People' }]
});
