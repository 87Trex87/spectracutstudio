'use strict';
/* SpectraCutStudio business profile: shapes the generic modules for a laser-cutting studio. */
Profile.set({
  app: { name: 'SpectraCutStudio', short: 'ScS', ext: 'scs', tagline: 'Design, cut and run your laser shop', accent: '#ff7a1a' },
  words: {
    client: 'customer', clients: 'customers', booking: 'job', bookings: 'jobs', piece: 'cut', pieces: 'cuts',
    portfolio: 'gallery', product: 'material', products: 'materials', resource: 'machine', resources: 'machines'
  },
  units: { length: 'mm', money: 'ZAR', vat: 0.15, country: 'ZA' },
  modes: [
    { id: 'shop', label: 'Laser shop', note: 'Everything: customers, jobs, till, gallery, design and build lists.' },
    { id: 'design', label: 'Design only', note: 'Design, parts and materials. No till, jobs or customers.', off: ['till', 'bookings', 'clients', 'quotes', 'stats', 'portfolio'] }
  ],
  moduleText: {
    clients: { label: 'Customers', about: 'People and companies you cut for' },
    bookings: { label: 'Jobs', about: 'Cut jobs, collections and consultations, by machine' },
    portfolio: { label: 'Gallery', about: 'Finished cuts with photos' },
    products: { label: 'Materials', about: 'Sheets (size, thickness, cost) and finished items' },
    recipes: { label: 'Build lists', about: 'A product made from parts and materials, with costing' },
    design: { label: 'Design', about: 'Vector design studio with cut, engrave and score layers' }
  },
  fields: {},
  kinds: {
    client: ['Trade', 'Retail', 'School', 'Supplier'],
    booking: ['Cut job', 'Engrave job', 'Collection', 'Consultation'],
    product: ['Sheet', 'Finished item', 'Hardware', 'Service']
  },
  home: ['Work', 'People', 'Money'],
  modules: { clients: true, bookings: true, till: true, portfolio: true, products: true, recipes: true, design: true, quotes: true, stats: true,
    forms: true, reel: true, team: true, vouchers: true, loyalty: true }
});
