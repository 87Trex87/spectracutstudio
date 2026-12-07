'use strict';
/* Module: products (Products). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'products', label: 'Products', about: 'Stock, materials and items for sale', defaultOn: true,
  icon: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5 9 5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>',
  migrations: [], tables: {},
  views: {
    'products': { title: () => Modules.label(Modules.get('products')), get icon() { return Modules.get('products').icon; },
      render: () => modulePlaceholder('products') }
  },
  home: [{ route: 'products', group: 'Money' }]
});
