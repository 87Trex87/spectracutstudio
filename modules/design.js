'use strict';
/* Module: design (Design). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'design', label: 'Design', about: 'Design studio with layers and pages', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><path d="M14 3l7 7-9 9H5v-7z"/><path d="M11 6l7 7M5 19l-2 2"/></svg>',
  migrations: [], tables: {},
  views: {
    'design': { nav: true, navOrder: 40, title: () => Modules.label(Modules.get('design')), get icon() { return Modules.get('design').icon; },
      render: () => modulePlaceholder('design') }
  },
  home: [{ route: 'design', group: 'Work' }]
});
