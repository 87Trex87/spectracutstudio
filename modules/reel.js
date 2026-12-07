'use strict';
/* Module: reel (Reels). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'reel', label: 'Reels', about: 'Short videos from your photos and clips', defaultOn: false,
  icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/></svg>',
  migrations: [], tables: {},
  views: {
    'reel': { title: () => Modules.label(Modules.get('reel')), get icon() { return Modules.get('reel').icon; },
      render: () => modulePlaceholder('reel') }
  },
  home: [{ route: 'reel', group: 'Work' }]
});
