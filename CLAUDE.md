# SpectraCutStudio (ScS) - Project instructions

Read this file in full before any change. Also read `../SpectraPlatform/PLATFORM.md`,
`../SpectraPlatform/MODULES.md` and `ROADMAP.md`. `../InkForge/ARCHITECTURE.md` shows working code for every
shared pattern: copy the pattern, never tattoo-specific code. Never change InkForge from this project.

## What it is
A laser-cutting studio app: design and cut parts, plan builds, quote jobs, and run the shop (customers, jobs,
till, gallery). It replaces FORMA (`../FORMAFILES/FORMAhtml/forma_phase6_66_merged_139.html`) and FormaThing
(`../FORMAFILES/FORMAhtml/formathing.html`), rebuilt on the InkForge system. Those files are **read-only
references** for what the tools do; their code is not pasted in (it's single-file, different data layer). Ported
features match or beat the original (parity rule: before a FORMA/FormaThing tool is marked done, list what the
old one did and tick each item).

- Folder: `C:\Users\gavin\Documents\Spectra Cut\SpectraCutStudio`, repo `87Trex87/spectracutstudio`, branch
  `master`, GitHub Pages.
- Local test: `python -m http.server 8091` here, then http://localhost:8091. Never `file://`. One tab only.
- Files: `.scs` workspace, `.scssettings`, `.scs<kind>` sections (`.scsclients`, `.scsjobs`, `.scspos`,
  `.scsparts`, `.scsdesigns`...).

## Modules (each switchable in Settings > Modules, data kept when off)
- `clients` (on) - called "Customers"
- `bookings` (on) - called "Jobs": cut jobs, collections, consultations; resource = machine
- `till` (on) - takings, receipts, day end; jobs ring up from the calendar
- `portfolio` (on) - called "Gallery": finished cuts with photos
- `products` (on) - materials (sheet sizes, thickness, cost) and finished items
- `recipes` (on) - build lists: a product made from parts and materials (from FORMA BOM)
- `design` (on) - the vector Design Studio, extended with laser layers
- `quotes` (on), `forms` (off), `reel` (off), `stats` (on), `team` (off), `vouchers` (off), `loyalty` (off)

Modes on creation: "Laser shop" (all above), "Design only" (design, parts, materials; no till/jobs/customers).

## Laser tools (this app only, in `app/`)
Vector board (from FormaThing's Drawing Board), parts list, nesting on sheets, cut settings per material and
machine (power, speed, passes, kerf), cut/engrave/score layers by colour, SVG/DXF in and out, cut length and time
estimate feeding the quote, Blueprint (FORMA's assembly step cards, camera, thumbnails), Showcase export
(stand-alone viewer), trace (from FORMAtrace), the 3D assembled view.

## Units and words
Millimetres everywhere (inch display optional in settings). Country defaults to South Africa: money ZAR (R), VAT 15%, phones +27; Settings › Country switches
to another country's standards. Words from
`app/profile.js`: customer, job, cut, gallery, material, machine.

## Rules
1. Vanilla JS, classic scripts, no build, no frameworks. Libraries vendored in `lib/` (Three.js r128 for 3D,
   clipper for offsets/nesting, SQLite WASM).
2. Born modular: shared code in `core/` and `modules/` follows `PLATFORM.md`. Until SpectraPlatform has code,
   write them here, keeping them free of laser words, so they can be lifted out later. After that, never edit
   them here: fix in SpectraPlatform and run `sync.ps1`.
3. Migrations append-only, per owner (core, each module, app), tracked in `app_meta`.
4. No binary in the database: media files by content hash, `*_ref` columns. SVG, GLB, thumbnails too.
5. Every new table in merge (`tables` of its module, or the app's list); every new setting in a settings group;
   every section has export/import that accepts old files; every feature gets tour stops and Practice seed data;
   What's new note on each release.
6. Delete releases media, offers Undo, asks first for big ones. Till sales, voids and day ends are permanent.
7. Imports of saved work use the one picker (folders + search).
8. Phone first: check 375 px and 768 px; test data starts with `Zz` and is cleaned up afterwards. Never copy
   the user's own backups or databases into the project; use made-up test data.
9. Plain short words on screen; help behind "?" tips; Full screen button last at the top right.
10. Release ("push it with notes"): NEWS entry, bump `APP_BUILD`, `sw.js` VERSION (`scs-vN`), `--app-build`
    (end of app.css); clear the service worker; syntax-check every changed `.js` with `node --check`; commit
    ending `Co-Authored-By: Claude ...`; **push only when the user says**. Stack fixes unpushed; on "push", ask
    which What's new lines to drop.
11. In any file with long one-line code, never put a `//` comment mid-line; use `/* */`.
12. Surgical edits; search before editing; say which functions/tables a change touches. Work in the roadmap's
    phase order; if a request would grow into a new structure, confirm scope first.
