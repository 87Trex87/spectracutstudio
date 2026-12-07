'use strict';
/* Module: forms (Forms). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'forms', label: 'Forms', about: 'Forms to fill in and sign', defaultOn: false,
  icon: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  migrations: [], tables: {},
  views: {
    'forms': { title: () => Modules.label(Modules.get('forms')), get icon() { return Modules.get('forms').icon; },
      render: () => modulePlaceholder('forms') }
  },
  home: [{ route: 'forms', group: 'People' }]
});
