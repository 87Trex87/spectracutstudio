'use strict';
/* Module: vouchers (Vouchers). Placeholder registration for Phase 1: switch, tile and page only.
   Its tables, views, export kind, tour stops and seed data are built in Phase 2 (see PLATFORM.md section 4). */
Modules.define({
  id: 'vouchers', label: 'Vouchers', about: 'Gift vouchers to sell and redeem', defaultOn: false,
  icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M9 6v12" stroke-dasharray="2 2"/></svg>',
  migrations: [], tables: {},
  views: {
    'vouchers': { title: () => Modules.label(Modules.get('vouchers')), get icon() { return Modules.get('vouchers').icon; },
      render: () => modulePlaceholder('vouchers') }
  },
  home: [{ route: 'vouchers', group: 'Money' }]
});
