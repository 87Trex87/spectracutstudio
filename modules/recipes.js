'use strict';
/* Module: recipes (Build lists). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'recipes', label: 'Build lists', about: 'Items made from parts and materials, with costing', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><path d="M9 5h11M9 12h11M9 19h11"/><path d="M4 5h.01M4 12h.01M4 19h.01"/></svg>',
  migrations: [], tables: {},
  views: {
    'recipes': { title: () => Modules.label(Modules.get('recipes')), get icon() { return Modules.get('recipes').icon; },
      render: () => modulePlaceholder('recipes') }
  },
  home: [{ route: 'recipes', group: 'Work' }]
});
