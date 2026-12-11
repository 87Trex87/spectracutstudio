'use strict';
/* SpectraCutStudio app layer: the build number and the app's own migrations, tables, views, settings,
   section files, tour stops and seed data. Laser tools (Phase 3+) register here. */
const App = {
  build: 148,
  news: NEWS,
  migrations: [],          /* append-only, tracked as mig:app */
  tables: {},              /* the app's own tables for merge: { table: { section, fk, refs, scan, key } } */
  order: [],
  sections: [],            /* extra merge sections: [id, label, note] */
  views: {},
  settings: [],            /* extra settings groups: { id, label, keys } */
  exportKinds: [],
  tour: [],
  seed: null,
  started: null
};
