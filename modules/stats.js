'use strict';
/* Module: stats (Stats). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'stats', label: 'Stats', about: 'Takings and totals over time', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  migrations: [], tables: {},
  views: {
    'stats': { title: () => Modules.label(Modules.get('stats')), get icon() { return Modules.get('stats').icon; },
      render: () => modulePlaceholder('stats') }
  },
  home: [{ route: 'stats', group: 'Money' }]
});
