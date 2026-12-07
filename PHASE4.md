# Phase 4 - FormaThing tools merged in

Parity list against `FORMAFILES/FORMAhtml/formathing.html` (about 52,000 lines). Each tool is rebuilt into the
Design Studio's mm vector base (modules/design.js), not copied wholesale. Tick a line when ScS does what FormaThing
does. FormaThing's 3D scene, sculpting, slicing and the .glb / SpectraCraft exports belong to the 3D space phase,
not this one.

## 4a - Drawing Board core
- [x] Paths as a real object kind (lines and Béziers, open and closed, several sub-paths, even-odd holes)
- [x] Pen tool: an outline a click at a time, drag for curves (P)
- [x] Node tool: move anchors and handles, add, delete, break, join, line or curve a run, smooth or corner (A)
- [x] Pencil: freehand, fitted back to an editable outline; holding still snaps to a line, box, circle, triangle or polygon (N)
- [x] Convert shapes and SVG imports to editable paths
- [x] Select several (box select, Shift), group and ungroup (Ctrl+G) (lock)
- [x] Align, flip and mirror (space out) (Shift+H / Shift+V)
- [x] Weld, subtract, intersect, exclude (divide and flatten still to do) (Clipper, already in lib/)
- [x] Contour: grow or shrink an outline, keep or replace the original (O)
- [x] Corner tool: round, chamfer or notch picked corners (C)
- [x] Symmetry while drawing: mirror X, both ways, radial
- [x] Grid (square or isometric), grid step, rotation step, snap to other shapes
- [x] Measure: the distance between two nodes; scale a picture so a line measures what you type
- [x] Touch keys: on-screen Shift, Ctrl and Alt for a pen or phone

## 4b - Laser part tools
- [x] Joint tool: finger joints along a straight edge, or one tab, socket or slot at a click (J)
- [x] Kerf: grow shapes by half the kerf; kerf test sheet of slots at a row of kerf figures of joints at a row of kerf figures
- [x] Split a part along a line, with jigsaw or dovetail keys
- [x] Flex cuts (living hinge) over a box drawn on the part, either direction
- [x] Slots for parts standing up through a panel (joint tool); waffle grid with slotted crossings
- [x] Repeat along an axis and in a grid; pack picked shapes close together (nest)
- [x] Clean a cut outline: remove segments too short to cut, stacked copies, overlapping straight lines
- [x] Find parts that would fall out and places too thin to survive
- [x] Labels: part numbers engraved in assembly order on their own layer

## 4c - Pictures for engraving
- [ ] Trace a picture to outlines (detail, smoothing, holes, speckle removal)
- [ ] Darkroom: exposure, contrast, gamma, sharpen, posterise
- [ ] Gradient: a shape cut into bands of darkness, each on its own laser layer, power ramp
- [ ] Halftone screens: pitch, angle, lattice
- [ ] Pattern: draw a seamless tile and repeat it

## 4d - Makers
- [ ] Box designer: finger-jointed boxes, lids and drawers, presets, laid out ready to cut
- [ ] Cabinet designer: columns, sections, doors, drawers, shelves
- [ ] Gear designer: build a train, watch it run, carrier plate, tooth-count labels, lay it out to cut

## 4e - Machine time, cost and output
- [ ] Time per layer from the machine's speed, acceleration, rapid and calibration (fast whitespace for fills)
- [ ] Report: cut length, time, material and cost per job and quantity; set-up charge once
- [ ] Quote from cut length and time (feeds the Quotes module later)
- [ ] LightBurn .lbrn2 export with every layer's settings
- [ ] Parts list and Build settings carried with a design

## 4f - Assistant
- [ ] FormaThing's assistant, scoped to the Design Studio
