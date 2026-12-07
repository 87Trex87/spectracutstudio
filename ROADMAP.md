# SpectraCutStudio roadmap

Work in order. Each phase ends with: 375/768 checked, merge/settings/export/tour/seed updated, a What's new
note, pushed only when the user says. Settings, backup, export and tour upkeep run through every phase, not as a
phase of their own.

## Phase 1 - Shell and core
- Repo, PWA shell (index.html, manifest, sw.js), `core/` (DB worker, Snapshot, WS, TabLock, Settings, Media,
  per-owner migrations, Router, Modules registry, UI kit, backup/merge/settings file/section files/open-a-file,
  Tour + Practice, NEWS), `app/profile.js` with laser words, ScS brand tokens.
- Start screen with workspaces and modes (Laser shop / Design only). Settings > Modules switches.
- Done when: create, switch, back up, restore and merge a workspace; switches hide and show routes.

## Phase 2 - Basic shop records
- `clients` (Customers), `products` (Materials), `portfolio` (Gallery), on shared core pieces: profile field
  renderer, list page, folders/favourites, the one saved-work picker, `uid` on every table.
- Built basic first, one module at a time; the user then describes how each should work before it's finished.
- Done when: each works switched off and back on with its data intact, merges, exports and imports.

## Phase 3 - Design Studio vector base
- The `design` module: layers, pages, shapes, text, images, export PNG/PDF/SVG (InkForge pattern).
- Laser layers: cut / engrave / score by colour, line width shown true to mm, sheet size, SVG and DXF import.

## Phase 4 - FormaThing tools merged in
- Drawing Board tools, views, Parts list, Cut settings (per material and machine), Build settings, Quote from cut
  length and time, Assistant. Parity list ticked against formathing.html.

## Phase 5 - FORMA sections
- Parts and nesting on sheets, Blueprint step cards (camera, notes, material override, thumbnails), 3D assembled
  view (Three.js r128), Showcase export (stand-alone HTML viewer). Animation is its own section built on the
  `reel` module, not inside 3D. Parity list ticked against FORMA.

## Phase 6 - BOM, trace and suite
- FORMA BOM becomes `recipes` (build lists with costing). FORMAtrace becomes the trace tool in Design.
- FORMA SUITE pieces map onto modules: calendar -> bookings, phonebook -> clients, products -> products, quotes
  -> quotes, register/sales history/day end -> till, users/shifts -> team, notes -> rules. Nothing kept twice.
- Import from old FORMA databases (read-only, one way) if the user wants it.

## After Phase 5 - Shop modules
- `till`, `bookings` (Jobs), `stats`, `quotes`, then reminders, `loyalty`, `vouchers`. A job booked for a customer
  rings up on the till, gives a receipt, shows in day end and stats.
- Sculpt in the 3D view is left out until asked for.

## Later
- Lift `core/` and `modules/` into SpectraPlatform once they've settled; add `sync.ps1`; InkForge moves onto it
  only when the user asks.
