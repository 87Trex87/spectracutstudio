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
    products: { label: 'Materials', about: 'Sheets, finishes, glue, hardware and everything else you stock' },
    machines: { label: 'Machines', about: 'Your lasers: bed, speeds, rates and cut settings by colour' },
    recipes: { label: 'Build lists', about: 'A product made from parts and materials, with costing' },
    design: { label: 'Design', about: 'Vector design studio with cut, engrave and score layers' }
  },
  fields: {
    /* Materials: sheet details show only for sheet stock (when: the item's category). */
    products: [
      { id: 'material', label: 'Material', type: 'pick', from: 'material', when: ['Sheet material'] },
      { id: 'thickness', label: 'Thickness', type: 'number', unit: 'mm', when: ['Sheet material'] },
      { id: 'width', label: 'Width', type: 'number', unit: 'mm', when: ['Sheet material'] },
      { id: 'height', label: 'Height', type: 'number', unit: 'mm', when: ['Sheet material'] },
      { id: 'colour', label: 'Colour or finish', type: 'text' },
      { id: 'size', label: 'Size or spec', type: 'text', hint: 'For hardware and the rest, e.g. M3 x 12 mm, 25 mm brass, 10 x 2 mm.', when: ['Finish', 'Adhesive', 'Hardware', 'Packaging', 'Consumable', 'Tool', 'Other', ''] }
    ]
  },
  kinds: {
    client: ['Trade', 'Retail', 'School', 'Supplier'],
    booking: ['Cut job', 'Engrave job', 'Collection', 'Consultation'],
    product: ['Sheet material', 'Finish', 'Adhesive', 'Hardware', 'Packaging', 'Consumable', 'Tool', 'Other'],
    material: ['Acrylic', 'MDF', 'Plywood', 'Birch ply', 'Bamboo', 'Solid wood', 'Veneer', 'Cardboard', 'Paper and card', 'Leather', 'Cork', 'Felt',
      'Fabric', 'Rubber', 'Slate', 'Glass', 'Anodised aluminium', 'Other'],
    portfolio: ['Product', 'Commission', 'Sign', 'Award', 'Gift', 'Wedding and events', 'School project', 'Other'],
    machine: ['Diode', 'CO2', 'Fiber', 'Galvo', 'Other'],
    unit: ['sheet', 'piece', 'pack', 'box', 'pair', 'roll', 'm', 'm²', 'ml', 'L', 'g', 'kg', 'tube', 'bottle', 'can']
  },
  home: ['Work', 'People', 'Money'],
  modules: { clients: true, bookings: true, till: true, portfolio: true, products: true, machines: true, recipes: true, design: true, quotes: true, stats: true,
    forms: true, reel: true, team: true, vouchers: true, loyalty: true }
});
