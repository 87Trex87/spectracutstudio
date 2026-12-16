'use strict';
/* What's new: newest first. { build, when, added: [...], test } */
const NEWS = [
  { build: 183, when: '2026-12-17', added: ['Design Studio, Export: a LightBurn project (.lbrn2) button. The file opens in LightBurn with the shapes at true size and the speed, power, min power, passes, interval and air of every colour already set from the machine', 'LightBurn project: pictures burn with the engrave settings, engraves run first, then scores, then cuts, and a colour with no settings on the machine arrives switched off'], test: 'Export a design as a LightBurn project, open it in LightBurn and check the sizes and the settings of each layer against the machine.' },
  { build: 182, when: '2026-12-17', added: ['Machines: the colour settings are now slim rows that line up, about a third of the height they were'], test: 'Open a machine, go to Colours and check that the rows line up on your screen.' },
  { build: 181, when: '2026-12-17', added: ['Machines: a new window in tabs (Machine, Movement, Rates, Colours), with arrows on every number, icon buttons for Line, Fill, Score and Offset, and a photo', 'Design Studio: Time and cost, with nothing selected. Shows how long each colour takes and what the job costs, from the speeds, acceleration, calibration and rates on the machine', 'Machines: Calibrate from a real job, change the colour of a set of settings, and changing the laser type now brings its starting settings along', 'Export leaves out colours switched off on the machine, and Score lines no longer get kerf'], test: 'Open a machine and look through the four tabs, then open a design with nothing selected and compare Time and cost with a job you have timed.' },
  { build: 180, when: '2026-12-16', added: ['Box and cabinet makers, step by step: Skip, Back and Next are at the top and stay there. On a phone, a finger on either preview now scrolls the window', 'New tightness settings, 0 (the usual gap) to 1 (the tightest), with the gap in mm beside each: Door fit, Lid fit, Hinge fit, Tray fit, Key fit (lid handle), Latch fit (book) and Shelf fit (shelves on pegs). Drawer fit moved in with the sizes', 'Catch grip: how tight lid, door and drawer catches hold'], test: 'Make a lift-off box, set Lid fit to 0.5 and watch the gap beside it halve. On a phone, swipe up over the 3D view: the window scrolls.' },
  { build: 179, when: '2026-12-16', added: [
    'Box maker: on a sloped box with a lid, the dividers now stop below the lid, so it closes.',
    'Box maker: small boxes with many sides keep at least 2 mm of wood between the base slots and the corners, so the walls do not snap there.',
    'Box maker: on a low box with a knuckle hinge, the compartment dividers no longer run into the hinge.',
    'Box maker: a Rounded box now gets its proper name when you send it to a design.',
    'Cabinet maker: with turn buttons on the doors, a top board stops level with the front so the buttons can swing up. Small knobs have a stronger neck in thick wood.',
    'Box and cabinet maker: a typed size that is too big, too small or not a number turns red and is put right when you leave the box. Boxes and drawers can now be up to 2400 mm wide.',
  ], test: 'In the Box maker type 9000 for Width and press Tab. It should change to 2400 and say why. Then make a Slope box with a hinged lid and Deep at 3, and check in 3D that the lid closes.' },
  { build: 178, when: '2026-12-16', added: ['Kerf: holes drawn as their own shapes now shrink instead of growing. If you drew holes smaller to make up for it, set them back to true size', 'Kerf: imported SVGs now take kerf on the cut outlines inside them; engraves, text and open lines stay as they came', 'Text exports as outlines, so the laser computer does not need the font', 'Text on the board shows in its laser colour again (it was nearly invisible)', 'Grid window: your kerf, joint, split and contour settings are kept when you press Done', 'Saving: an edit made just before you leave or close the app is kept', 'To path: an imported shape with holes keeps its outline and holes apart, with true curves'], test: 'Draw a 100 mm plate with a separate 20 mm circle inside and some text. Export with kerf, open it in LightBurn and check the text shows as outlines. Cut it: the hole should measure 20 mm.' },
  { build: 177, when: '2026-12-14', added: ['Box and cabinet makers: on tablets held upright and phones the tools go across the top, the drawing in the middle and the panel below (it was squashed into the top third), and they fill the screen. The top bar names the maker. Wizard: its Next button stays at the bottom and the steps fit on a phone', 'Typing: the box you type in is scrolled clear of the keyboard and the bottom bar hides while it is up', 'Full screen: only the full screen button leaves it. Anything else that drops it (Android back, a file picker) comes back on your next tap, and in full screen Esc closes windows instead of leaving'], test: 'On a tablet held upright open the Box maker: tools on top, drawing, then the panel. Go full screen, swipe back, then tap: full screen returns.' },
  { build: 176, when: '2026-12-13', added: ['Settings from InkForge: This device (iPad Pencil cannot select or swipe out while drawing), Pull down to refresh on or off (off adds a Refresh button), a What is new notes switch, First-time setup (name, country, contact), a Workspace password asked each time it opens, and a Practice workspace with made-up data'], test: 'Settings, Start tab: set a workspace password, switch workspace and back: it asks for it. Then remove it with Change and empty boxes.' },
  { build: 175, when: '2026-12-13', added: ['Settings is now in tabs, like InkForge: Start (install the app, workspaces, tour), Home, Business, Modules and Backup. The tab bar stays at the top while you scroll'], test: 'Open Settings and tap each tab: only its sections show.' },
  { build: 174, when: '2026-12-13', added: ['Phones: the main pages scroll with your finger again (the home screen was stuck and its top bar pushed off the top). Home screen icons are smaller, and Settings has a new Home screen section to pick Small, Medium or Large'], test: 'On a phone, open Settings and swipe up: it scrolls. Pick Small icon size: the home tiles shrink.' },
  { build: 165, when: '2026-12-12', added: ['Assemble layer list: a picked belt lists the two parts it joins, click one to pick it. In a stack, the first click on a row marks the card and a second click picks it for editing, still in its stack'], test: 'Pick a belt: its two parts show as rows. Pick a stack tag, click a row twice: its settings open.' },
  { build: 149, when: '2026-12-11', added: ['Drawer template: now has a front view like Cupboard and Cabinet. Drag the lines between drawers to trade size between them, or the right or bottom edge to change the last column or row; the Widths and Heights boxes follow', 'Drawer template: the add and remove buttons under the front view add or remove a column or row of drawers'], test: 'In the Cabinet app pick Drawer, set two columns and three rows, then drag a line between drawers in the front view: the drawers next to it should trade size.' },
  { build: 148, when: '2026-12-11', added: ['Book box: new Drawer option under Lid and hinge. Fore-edge puts a divider inside the book with a drawer under it that slides out through the fore-edge', 'Book box drawer: set its Depth (0 makes it half the inside) and its Drawer fit, 0 the usual gap to 1 no gap'], test: 'Make a book box, set Drawer to Fore-edge and send it: check the drawer, its face and the divider are cut, and in Assemble they sit inside the book.' },
  { build: 147, when: '2026-12-11', added: ['Drawer and Cabinet templates: new Drawer fit setting under Handles and catches. 0 leaves the usual gap round each drawer, 1 no gap at all; its tip shows the gap each side'], test: 'In the Cabinet app pick Drawer or Cabinet, open Handles and catches and move Drawer fit from 0 to 1: the drawers should fit their openings more tightly.' },
  { build: 144, when: '2026-12-11', added: ['Split tool: new Re-join button joins the pieces of a split shape back into one whole, keeping its Assemble card and belts. Pick a piece first, or with nothing picked it re-joins every split shape', 'Split tool: Fit now starts at 0 on new designs'], test: 'Split a shape, pick one piece and press Re-join: it should be one shape again with its old name, and Assemble should show one normal card.' },
  { build: 141, when: '2026-12-11', added: ['Assemble: a shape split with the Split tool now stays one part on one card, with the same edges, plugs and belts as before it was split. Its card says Split and shows the seam, and 3D shows both pieces with the seam between', 'Assemble: parts split in the last build (two cards and a split belt) are joined into one card when Assemble opens'], test: 'Split the cover of a book box and open Assemble: check it is one Cover card marked Split, its belts are kept, and the book goes together as before.' },
  { build: 140, when: '2026-12-11', added: ['Design: a new Split tool (K) for shapes too big for the bed. Drag a line across a shape and it is cut in two, keyed to lock back together: Dovetail, Jigsaw, Finger or Flat, with key size, how many, fit, alternate and flip. Keys with no room are left out and shown red', 'Assemble: the two halves of a split part come in joined by a split belt, as one card becomes two, and still stand where the whole part stood. Its belts move to the half that holds each edge. Delete the split belt to separate them'], test: 'Make a box, split one wall with the Split tool and open Assemble: check both halves stand where the wall stood with the seam showing, and that deleting their split belt separates them.' },
  { build: 139, when: '2026-12-11', added: ['Bend tool: the box has handles. Drag a corner or edge to resize it, or drag inside it to move it', 'Bend tool: each shape the box will cut is outlined, with its name and how many cuts it gets, and how many go through its edge', 'Bend tool: save your own bend patterns with Save, pick them from the Saved list, and delete them'], test: 'Drag a bend box, then resize it by its edges and move it. Check each shape under it is outlined with its count. Save a pattern, change the settings, pick it back from Saved.' },
  { build: 138, when: '2026-12-11', added: ['Design: a new Bend tool (B) for flex cuts. Drag a box over the board and every shape under it gets the bend pattern cut into it. Past a shape edge the cuts open through it; inside, the shape keeps a frame', 'Bend tool: seven patterns (Straight, Bone, Diamond, Hex, Oval, Wave and Custom), with slit, pitch, length, bridge and width, and a live preview of the cuts', 'Bend tool: Custom takes any selected closed shape as the cut', 'Assemble: Take from the cuts in the Bends window now finds the wider cut patterns too'], test: 'Draw a strip, pick the Bend tool, drag a box across it and Apply. Try each pattern and a custom shape, then in Assemble make it a Flex bend and take its bends from the cuts.' },
  { build: 137, when: '2026-12-11', added: ['Assemble: the selected card on the map now glows, so it stands out whether you picked it on the map or in 3D', 'Assemble: the part picked in 3D shows its edge colours as strips along each edge on both faces, matching the edge colours on its card, so you can see which way it faces'], test: 'Pick a part in the 3D view: check its card glows on the map and its edges show their colours in 3D, matching the card.' },
  { build: 136, when: '2026-12-11', added: ['Assemble: auto-close now works for notches too. Belt a divider into one crossing of a grid and its other notches that line up with free notches on crossing dividers are belted for you'], test: 'Unbelt a divider in a grid, belt it by its notch to one crossing divider and check its other crossings join by themselves. One undo takes them off.' },
  { build: 135, when: '2026-12-11', added: ['Box maker: dividers that cross now slot into each other by their own notches in Assemble, as you would join them by hand, so the grid holds itself together. Only one divider stands on the Bottom'], test: 'Make a box with a divider grid, send it to the board and open Assemble. Check the dividers are belted notch to notch and stand right in 3D.' },
  { build: 134, when: '2026-12-11', added: ['Assemble: the Slotted type is folded into Divider, as they did the same job. A Divider is an inside wall or a slot-together part, joined through slots or notches set in its Slots window. Parts set to Slotted before now show as Dividers, joined just as they were'], test: 'Open Assemble on a design that used Slotted parts and check they show as Dividers and still go together the same in 3D.' },
  { build: 133, when: '2026-12-11', added: ['Doors: the same opening settings as lids. A door can be hinged, lift off its hinges with a tilt, or slide across or along its edge like a sliding door, each with how far', 'Doors: a hinge line, moved back behind the edge or out from the face, and a Speed for how quickly it opens in the 3D view'], test: 'Make a part a Door, belt it to the side it hangs on and try Hinged, Lift-off and Slide. Move the hinge line and change the speed, and check Open in the 3D view follows.' },
  { build: 132, when: '2026-12-11', added: ['Lids: a hinged lid can have its hinge line set back behind the edge and raised, like a hinge mounted on the back', 'Lids: a lift-off lid can tilt up off the edge it is belted to as it lifts', 'Lids: a Speed setting for how quickly it opens in the 3D view, from slow to quick'], test: 'Pick a Lid in Assemble. For hinged, set Back and Up and open it in 3D. For lift-off, set a Tilt. Try a slow and a quick Speed.' },
  { build: 131, when: '2026-12-11', added: ['Assemble: lids get their own settings under Opens. A hinged lid sets how far it swings, up to 180 degrees, and which way. A lift-off lid sets how high it lifts. A sliding lid sets how far it slides and which way: out, in, left or right'], test: 'Make a part a Lid, belt it to a wall and try each way it opens. Change the swing, lift and slide and check Open in the 3D view follows.' },
  { build: 130, when: '2026-12-11', added: ['Assemble: a Set edges window for each part, from the Edge panel. The part is drawn with each edge in its plug colour; tap one to set it', 'Edges window: drag an edge ends in to use only part of it, or split it so each piece gets its own plug and belt', 'Edges window: pick the joint, and Cut fingers cuts them into the edge and the matching ones into the edge it is belted to, with width, depth and fit', 'Edges window: each belt on the edge shows its fold angle and its along, out and up nudges to type in, and can be removed'], test: 'Open Assemble, pick a part and press Set edges. Drag an edge end in, add a split, change a belt fold angle, then belt two parts and press Cut fingers and check both shapes get matching fingers. Undo takes the fingers out.' },
  { build: 129, when: '2026-12-11', added: ['Assemble: belts close up by themselves. Once a belt puts a part in place, its other free edges that now lie along another placed part get belts too, so a Top belted to one wall joins the other three, and walls belted to a Bottom join each other at the corners. Lids and doors that open, and bent parts, are left alone. One undo takes the extra belts off with the one you drew'], test: 'Make a box by hand: a Bottom, four walls and a Top. Belt the walls to the Bottom, then the Top to one wall, and check the Top joins the other three walls by itself. Undo once and check they all come off.' },
  { build: 128, when: '2026-12-11', added: ['Node tool: Smart nodes (M, or the new button). A smart node keeps itself smooth as the nodes round it move, and shows as a diamond. Dragging one of its handles makes it an ordinary smooth node', 'Node tool: Shift+Delete, or the new button, takes a node out and bends the curve either side to keep the shape as close as it can, instead of cutting straight across', 'Node tool: handles snap too, onto nodes and paths, when snapping is on', 'Node tool: a Show every handle button, so all handles can be seen and dragged without picking their nodes first'], test: 'With the Node tool on a curve: pick a node, press M and move its neighbours. Shift+Delete a node on a circle and check the curve stays round. Turn on Show every handle and drag a handle onto another node.' },
  { build: 127, when: '2026-12-11', added: ['Node tool: the picked nodes show in the bottom left as X and Y, or with several picked as a box with W and H too. Type to move or stretch them exactly', 'Node tool: a transform box button. With two or more nodes picked, drag a corner to scale just those nodes or the top handle to turn them. Shift keeps proportions or steps the angle', 'Node tool: with two or more nodes picked, line them up left, centre, right, top, middle or bottom, and with three or more space them evenly', 'Node tool keys: Tab and Shift+Tab step through the nodes, Ctrl+I inverts the pick, Ctrl+Shift+A picks every node on the paths you are in', 'Node tool: Shift while dragging a node or handle now steps by the Grid turn step, 15 degrees unless changed, and a tap just beside a thin outline counts as on it. Hover the Nodes label for every shortcut'], test: 'With the Node tool, pick a node and type a new X. Box several nodes, turn on the transform box and scale and turn them, then try Line up and Space evenly. Try Tab, Ctrl+I and Ctrl+Shift+A.' },
  { build: 126, when: '2026-12-11', added: ['Node tool: Shift or Ctrl and tap another path to edit its nodes too, and again to take it back out. Nodes on all of them can be picked, boxed, dragged, nudged and changed together, and Join can join an end of one path to an end of another'], test: 'Pick a path with the Node tool, Shift and tap a second path, then box nodes on both and drag them. Try Join on an end of each, then undo.' },
  { build: 125, when: '2026-12-11', added: ['Node tool: a tap on empty space lets go of the shape, as in Select', 'Designer: hold Space and drag to pan the view, in any tool. In the pen, mid-stroke, Space still moves the node being placed'], test: 'Pick a path with the Node tool and tap empty space: it should let go. Hold Space and drag the sheet in any tool: it should pan without moving anything.' },
  { build: 124, when: '2026-12-11', added: ['Node tool: snapping, switched on and off from the magnet button in the node bar. A dragged node catches on other nodes, on any point along a path, or lines up level or plumb with a node, with a dashed guide showing what it caught', 'Node tool: with Shift the node keeps to its 45 degree line and catches where that line crosses a path or passes a node. Alt drags free', 'Node tool: the button beside the magnet picks what nodes snap to. Nodes, paths, lining up, and whether the path being edited counts'], test: 'Pick a path with the Node tool, drag a node near a node on another shape or outline and check it snaps with a guide. Hold Shift and drag across an outline, then try Alt and the snap options.' },
  { build: 123, when: '2026-12-11', added: ['Bends window: a band and its ends snap to the flex cuts and slit runs on the shape, to the ends of the other bends, and to the edges and middle, with a dashed guide showing what it caught', 'Slots window: a slot dropped near a notch or slot cut in the shape snaps right onto it, and lines up with the middle and other slots. An end snaps onto the outline and squares to 15 degree steps, so a notch mouth sits exactly on the edge', 'Hold Alt to drag free with no snapping. Shift still steps in 5 mm'], test: 'Open the Bends or Slots window on a part, drag a band end or a slot near a cut or the edge and check it snaps with a dashed guide. Hold Alt and check it drags free.' },
  { build: 122, when: '2026-12-11', added: ['Assemble: Sort now lays the cards out by their plugs. Each part goes where its belts run shortest without doubling back round a card, and side plugs are lined up level so a notch to notch belt runs straight across. Sort no longer turns cards'], test: 'Open Assemble on a box with many parts, such as the Tea box, and press Sort. The walls should sit in a row with their belts running neatly underneath, and no belt should loop the long way round.' },
  { build: 121, when: '2026-12-11', added: ['Assemble: tidier belt routes. The shortest belts are laid first so they take the straight lanes, and a belt now shares a lane rather than taking a long way round, so on a Tea box the belts are about a tenth shorter and the worst detour a quarter shorter'], test: 'Open Assemble on a box with many parts, such as the Tea box, and check the belts take short, direct runs between their plugs.' },
  { build: 120, when: '2026-12-11', added: ['Assemble: each end of a belt is sleeved in the colour of the plug it goes into, like a wiring loom, so a belt can be followed by colour from either card', 'Assemble: hover a belt to thicken it, fade the others and show a tag of the two plugs it joins, such as R to L with their colours. A picked belt keeps its tag'], test: 'Open Assemble on a box. Check each belt end leaving a card is the colour of its plug, and that hovering a belt fades the rest and shows which plugs it joins.' },
  { build: 119, when: '2026-12-11', added: ['Assemble: a card grows taller when its part has many notches or slots, so every plug down its sides stays full size'], test: 'Give a part ten or more notches or slots and check its card on the map is taller, with every plug the same size and easy to grab.' },
  { build: 118, when: '2026-12-11', added: ['Assemble: cards are now plugboards. Every edge has a plug along the bottom of its card and every notch and slot a plug down its sides, each in its own colour, drawn on the shape in the same colour', 'Assemble: a four-sided part always has Top blue, Right red, Bottom green, Left yellow, labelled T R B L. Other shapes follow the resistor colour code; notches are N1, N2 and slots S1, S2', 'Assemble: belts run plug to plug, with a bead in the plug colour at each end. Drag a plug to another part plug to join them', 'Assemble: the Edge labels that covered slots are gone, a picked belt rings its two plugs instead, and the map no longer turns cards'], test: 'Open Assemble on a box and a notched part. Check each card shows coloured plugs, that the same colours show on its edges and notches, and that dragging one plug to another makes a belt.' },
  { build: 117, when: '2026-12-11', added: ['Assemble: notched parts belted notch to notch now slide together the right way, notch bottoms meeting and edges flush, like a waffle grid. Before, they could go in only halfway or back to front'], test: 'Make two strips with notches half their height, one set from the top and one from the bottom. Make both Slotted, Find the slots, and belt any notch of one to any notch of the other. They should cross flush top and bottom.' },
  { build: 116, when: '2026-12-11', added: ['Assemble: new Slotted part type, for parts that slot into each other like a 3D puzzle animal', 'Assemble: Set slots opens a Slots window on any part. Find the slots picks up notches cut in from the edge and thin slots cut right through, and you can drag a slot to move it or its ends to change its length and angle', 'Assemble: two parts belted notch to notch cross through each other at the middle of the board', 'Assemble: the old Slots switch in the panel is replaced by the Slots window. Slots already set are kept'], test: 'Draw two rectangles, each with a notch half its height and a board thick, one from the top and one from the bottom. In Assemble make both Slotted, open Set slots and use Find the slots on each, then drag a belt from one notch to the other. The 3D should show them crossed and locked.' },
  { build: 115, when: '2026-12-11', added: ['Book box: arrives on the Assemble map laid out as Sort lays it, so the Cover and Spine wall belts sit beside their cards instead of running off the edge of the view'], test: 'Send a Book box and open Assemble. The Cover should sit beside the Fore-edge wall with purple belts to it and to the Spine wall, all in view.' },
  { build: 114, when: '2026-12-11', added: ['Book box: the 3D view in New box and its step by step window now draws it, the cover bent round its walls'], test: 'Open New box, pick the Book box template and check the 3D view shows the book. Change its width and check the 3D follows.' },
  { build: 113, when: '2026-12-11', added: ['Assemble: a belt taken off a template and drawn again between the same edges goes back where it was', 'Assemble: belts use edge joints and a new Line up setting (Middles, Start, End) instead of hidden shifts', 'Assemble: any shift a belt still needs shows in its Nudge pad'], test: 'Send a box or cabinet to the map, take a belt off and draw it again between the same two edges. The part should land exactly where it was.' },
  { build: 112, when: '2026-12-11', added: [
    'Assemble: a Rounded box wall now arrives belted to the Bottom by a full side the same length as the Bottom edge, so taking the belt off and drawing it again between the same edges gives the same build. Before, it used a half side with a hidden shift that a belt drawn by hand did not get.',
  ], test: 'Send a Rounded box, take the belt between the Bottom and the Wall off, and draw it again between the same two edges.' },
  { build: 111, when: '2026-12-11', added: [
    'Assemble: fixed a Rounded box wall wrapping off to one side of the Bottom. A Flex bend part that is turned or turned over now takes its bends with it, so they stay on the shape where you set them and bend the right way.',
    'Assemble: a Rounded box with a closed, hinged or sliding top now arrives with the top belted to the wall.',
    'Assemble: a Book box cover now folds over its walls, not away from them.',
  ], test: 'Send a Rounded box with each kind of lid, and a Book box, and open Assemble. Turn a Flex bend card over and check its bends move with it.' },
  { build: 110, when: '2026-12-11', added: [
    'Assemble: every Box maker and Cabinet maker template now arrives joined the way you would join it by hand, with belts and Sits on, so taking the app placing away gives the same build.',
    'Assemble: hinged and sliding lids arrive belted to the wall they hinge or slide from.',
    'Assemble: a lift-off lid rim Sits on its lid, under it. Each drawer Sits on the part under it in the carcass, slid into its opening, and an overlay drawer face is belted to its drawer.',
    'Assemble: a Rounded box wall is belted to the Bottom by its first straight stretch.',
    'Assemble: a Book box now arrives assembled. Its cover is a Flex bend part with a hinge bend at the spine, so Open opens the book, and its walls stand on the cover.',
    'Assemble: a part that Sits on another can now be raised or sunk with Up, along with everything joined to it.',
    'Assemble: a part held only by Sits on lies inside down, or inside up when its card is Turned over.',
  ], test: 'Send a Book box, a Rounded box and a Dresser to designs and open Assemble on each. Press Open in 3D.' },
  { build: 109, when: '2026-12-11', added: [
    'Assemble: Find the bends in the Set bends window finds the bends for you. Each run of living hinge slits cut in the shape, and each Flex cut drawn over it, becomes a bend that covers it exactly, replacing any bend already sitting there.',
    'Assemble: a new hinge or corner bend now goes in the middle of the widest free stretch, so it no longer lands on top of the others.',
    'Assemble: no more white boxes round the bend lines in the Set bends window.',
  ], test: 'Open Set bends on a shape with living hinge slits, press Find the bends, then add a corner bend and see where it goes.' },
  { build: 108, when: '2026-12-11', added: [
    'Assemble: a Rounded box from the Box maker now arrives assembled. Its wall comes as a Flex bend part with a corner bend at each curve, wrapped round the Bottom, and the lift-off lid sits on top of it.',
    'Assemble: a Flex bend part now shows bent in 3D straight away, not only once it starts to open.',
  ], test: 'Make a Rounded box in the Box maker, send it to a design and open Assemble.' },
  { build: 107, when: '2026-12-11', added: [
    'Assemble: a Flex bend part can lie face to face on another part. Set Sits on to that part, then pick under Lies on it by which flat stretch between the bends lies on it. That stretch goes flat on the face and the bends carry the rest round.',
  ], test: 'Give a Flex bend part two corner bends, set Sits on to the Floor and Lies on it by to Stretch 2, and look at it in 3D.' },
  { build: 106, when: '2026-12-11', added: [
    'Assemble: the bends in the Set bends window are now thin lines exactly where each bend starts and ends, with a light band between. Drag a line to move that end, or the band to move the bend.',
    'Assemble: a bend splits the edges of a Flex bend part, so each flat stretch between bends has edges of its own. Belt a stretch to another part, like the Bottom, and that stretch sits on it while the bends curve the rest round.',
    'Assemble: when a hinge bend opens, the stretch that is belted stays put and the rest moves.',
  ], test: 'Give a Flex bend part two corner bends, belt the middle stretch of its bottom edge to a Floor, and look at it in 3D.' },
  { build: 105, when: '2026-12-11', added: [
    'Assemble: in the Set bends window, drag a band to move its bend, or drag either end of it to change where it starts or how long it is. Hold Shift for 5 mm steps.',
  ], test: 'Open Set bends on a Flex bend part and drag a band and its ends, then check the 3D view.' },
  { build: 104, when: '2026-12-11', added: [
    'Assemble: a Flex bend part gets a Set bends button. It opens a window with the shape where you add each bend, or take them from the flex cuts on it, and set its start, length, angle and which way it bends.',
    'Assemble: a Hinge bend opens and closes with Open in the 3D view, like a book cover. A Corner bend stays bent, like the rounded box.',
    'Assemble: Flex bend parts show bent in the 3D view.',
  ], test: 'Draw a rectangle with a Flex cut across its middle, open Assemble, make it a Flex bend, tap Set bends, then From the flex cuts, and press Open in 3D.' },
  { build: 103, when: '2026-12-11', added: [
    'Assemble: a new Flex bend type for the parts in the mind map. Pick it and the card tells you how many bend cuts are on that shape, or how to add one.',
  ], test: 'Draw a rectangle with a Flex cut over it, open Assemble, set its card to Flex bend and read the count.' },
  { build: 102, when: '2026-12-10', added: [
    'Box and cabinet maker: a Split button in the tool strip puts the front, top or parts view and the 3D side by side. Drag the bar between them to share the room. It is remembered for next time.',
    'The 3D view now stands further back when it is narrow, so the sides are not cut off.',
  ], test: 'Open the Cabinet maker, tap Split in the tool strip on the left, then drag the bar between the two views.' },
  { build: 101, when: '2026-12-10', added: [
    'Box and cabinet maker: in the step-by-step window, drag the handle between the drag view and the 3D view to give either more room. It is remembered for next time.',
    'Box and cabinet maker: the buttons at the top right of the step-by-step window hide or show each preview. Hide both for more room for the settings.',
    'Box and cabinet maker: + Column, - Column, + Row and - Row buttons under the front or top view. In a cabinet they work beside the picked section.',
  ], test: 'Open the Cabinet maker from Apps, drag the handle under the front view, try the Front view and 3D buttons, then add a column and a row.' },
  { build: 100, when: '2026-12-10', added: [
    'Box maker: a new Rounded box with rounded corners. The wall is one strip with a flex cut at each corner, bent round a base and top whose notches take its tabs. Set how round under Corners, and the top Closed, Open or Lift-off.',
  ], test: 'Pick the Rounded box template, look at it in 3D, then check the wall strip and its flex cuts in Parts.' },
  { build: 99, when: '2026-12-10', added: [
    'Cabinet maker: a wall hanging rail. Turn on Rail under Wall hanging for a rail glued across the back at the top with two keyhole slots. Hang it over two screws in the wall, and set the rail height and screw head size to suit.',
  ], test: 'Pick the Medicine cabinet, set Wall hanging to Rail and check the Hanging rail and its keyholes in Parts.' },
  { build: 98, when: '2026-12-10', added: [
    'Cabinet maker: drawer rows can have different heights. With more than one row, type each height into Heights, top to bottom, separated by commas. Changing Height puts them all back the same.',
  ], test: 'Pick Drawer, set Rows to 3, type 60, 120, 180 into Heights and look at it in 3D.' },
  { build: 97, when: '2026-12-10', added: [
    'Cabinet maker: for a Cabinet you can now leave the back off, for a room divider or a shelf against a wall.',
    'Cabinet maker: shelves can sit loose on pegs. Rows of holes every 32 mm either side let you move them, lined up with where each shelf is drawn. Set the peg size under Peg.',
  ], test: 'Pick the Bookcase, set Back to No back and Shelves to Pegs, then look at the sides in Parts.' },
  { build: 96, when: '2026-12-10', added: [
    'Cabinet maker: a new Base, top and doors section. Add a plinth under it, a top board that stands past the sides and front, and window doors with a frame of any width. Glue acrylic behind a window for a glass door.',
  ], test: 'Pick the Sideboard, turn on Plinth, set Top to 20 and Doors to Window, then look at it in 3D and Parts.' },
  { build: 95, when: '2026-12-10', added: [
    'Box maker: a new Knuckle hinge lid. Two hinges of three interlocking leaves sit behind the back wall and turn on a rod, such as a 3 mm dowel or printer filament. Set the rod size under Rod, and the holes are cut a little bigger.',
  ], test: 'Pick Knuckle under Lid and hinge, check the six hinge leaves in Parts and open the lid in 3D.' },
  { build: 94, when: '2026-12-10', added: [
    'Box maker: a new Living hinge lid. The back, a flex-cut bend and the lid are cut as one strip, and the bend curves over the back top edge so the lid opens with no pins. The sides get rounded back corners to match, and it works with compartments and a tray.',
  ], test: 'Pick Living hinge under Lid and hinge, look at the strip in Parts and open the lid in 3D.' },
  { build: 93, when: '2026-12-10', added: [
    'Cabinet maker: fixed the error when opening it from the Apps page.',
  ], test: 'Open Apps, Cabinet maker. The step by step window should open with no error.' },
  { build: 92, when: '2026-12-10', added: [
    'Box and Cabinet maker: the step by step window is bigger and has the drag view in it. Drag the box dividers from above, or the cabinet lines, edges and shelves from the front, with the 3D view under it. Tap a cabinet section to pick it.',
  ], test: 'Open the step by step window in each maker and drag a divider or a line in the big drawing.' },
  { build: 91, when: '2026-12-10', added: [
    'Box and Cabinet maker: tidier panels. They are a little wider, every icon button has its name under it, the choices sit in even rows of up to three, and the picked one is outlined.',
  ], test: 'Open the Box maker and Cabinet maker and look through every section of the panel and the step by step window.' },
  { build: 90, when: '2026-12-10', added: [
    'Box maker: a new Top view shows the box from above with each compartment and its inside size. Drag a divider to make the compartments either side bigger or smaller. Hold Shift for 10 mm steps.',
  ], test: 'In the Box maker set Across to 3, pick the Top view on the rail and drag a divider.' },
  { build: 89, when: '2026-12-10', added: [
    'Box maker: compartments can be different sizes. With more than one across or deep, type the sizes into Widths or Depths, separated by commas. They are scaled to fill the box, so 1, 2, 1 works too. Leave it blank for equal sizes.',
  ], test: 'Set Across to 3, type 100, 40, 40 into Widths, open the lid in 3D and check the left compartment is the big one.' },
  { build: 88, when: '2026-12-10', added: [
    'Cabinet maker: drawer columns can have different widths. With more than one column, type each width into Widths, separated by commas. Changing Width puts them all back the same.',
  ], test: 'Pick Drawer, set Columns to 3, type 200, 400, 150 into Widths and look at it in 3D.' },
  { build: 87, when: '2026-12-10', added: [
    'Cabinet maker: drawers can now go side by side as well as one above another. Set Columns and Rows in the Drawers section, up to 6 across and 8 high.',
  ], test: 'Pick Drawer in the Cabinet maker, set Columns to 3 and Rows to 2, and look at it in 3D.' },
  { build: 86, when: '2026-12-10', added: [
    'Finger joints now default to 6 mm wide instead of 10 mm, in the Box maker, Cabinet maker, the Joint tool on the board and the Finger joint part. Settings you already changed stay as they were.',
  ], test: 'Open the Box maker from Apps and check Finger reads 6 on the Material step.' },
  { build: 85, when: '2026-12-10', added: [
    'Box maker: the Playing card box template now works. The deck lies flat so the sliding lid fits.',
    'Cabinet maker: 11 more templates, including a drawer tower, tall cupboard, medicine cabinet, six door locker, cube shelf, dresser, wardrobe, kitchen base unit, display hutch and shoe cabinet.',
  ], test: 'Pick the Playing card box, then try the new cabinet templates.' },
  { build: 84, when: '2026-12-10', added: [
    'Cabinet maker: opening it from Apps now starts with a step by step window, the same as the Box maker. Pick from templates like a chest of drawers, wall cupboard, spice cupboard, bedside cabinet, bookcase, sideboard or TV unit.',
    'Cabinet maker: for a cabinet there is a Sections step where you tap a section to change it. A button on the left rail brings the window back.',
    'Cabinet maker: the column and section buttons now show their names under the icons.',
  ], test: 'Open Apps, Cabinet maker, try a few templates, pick sections in the Sections step, then Finish and use the step by step button on the rail.' },
  { build: 83, when: '2026-12-10', added: [
    'Box maker: the step by step window now starts from a template. Default is picked first, and there are boxes for business cards, playing cards, tea, trinkets, jewellery, pencils, watches, dice, coasters, gifts, recipe cards, books and more. Your sheet thickness stays as it was.',
    'Box maker: the buttons in the step by step window now show their names under the icons.',
    'Box maker: opening it from Apps starts a fresh box. A new button on the left rail brings the step by step window back with everything as it is.',
  ], test: 'Open Apps, Box maker, pick a few templates and step through. Finish, change something, then use the step by step button on the rail.' },
  { build: 82, when: '2026-12-10', added: [
    'Box maker: opening it now starts a step by step window with a small 3D view. Pick the type and size, then the lid, compartments and material, using Next and Back or the tabs. Finish takes you into the Box maker to change it further.',
  ], test: 'Open Apps, Box maker. Step through with Next and Back, change a few settings, watch the 3D view, then Finish and check the maker shows them.' },
  { build: 81, when: '2026-12-10', added: [
    'Box and Cabinet makers: panning and pinching the parts preview on a tablet is now as smooth as the board and the Assemble map.',
  ], test: 'On a tablet open the Box maker and the Cabinet maker, then pan and pinch the parts preview.' },
  { build: 80, when: '2026-12-10', added: [
    'Board: Duplicate, Bring to front and Send to back have new icons that no longer look like Copy, and the back button at the top left shows its arrow again.',
  ], test: 'Select a part on the board and compare the Copy, Duplicate, Bring to front and Send to back icons.' },
  { build: 79, when: '2026-12-10', added: [
    'Design studio: panning the Assemble map and the board on a tablet no longer stutters. The view is moved by the graphics chip as one layer and is only drawn again once you pause or let go.',
  ], test: 'On a tablet pan and pinch the Assemble map and the board for a while without letting go.' },
  { build: 78, when: '2026-12-10', added: [
    'Design studio: panning and pinching the board and the Assemble map is much smoother on a tablet. The view slides as a picture while you move and is drawn sharp again when you pause or let go.',
    'Board: the space around the bed is now a light grey, so parts set aside off the bed are easy to see, like a LightBurn workspace.',
    '3D views: zoom now stops at a close up and at a few times the fitted view, and you can no longer drag the model off into the distance.',
    'Design studio: buttons that shared a picture now have their own, including the mini map, inside belts, take belts off, clear the marks, forward and back, add a slot, Auto in the cabinet maker, and the no lid, no support, no tray and no handle choices.',
  ], test: 'On a tablet pan and pinch the board and the Assemble map. Zoom right in and out in a 3D view. Look over the Assemble and maker buttons for repeats.' },
  { build: 77, when: '2026-12-10', added: [
    'Design studio: pinch with two fingers to zoom and drag them to pan on the Assemble map, in the 3D view and in the Box and Cabinet maker previews. Whatever the first finger had started is undone when the second lands, so cards no longer jump.',
  ], test: 'On a phone or tablet, pinch and two finger pan on the Assemble map, the 3D view, a maker preview and the board.' },
  { build: 76, when: '2026-12-09', added: [
    'Assemble: a part set to sit on a part in the build now shows in 3D, so a lid can sit on the Floor again.',
    'Assemble: buttons that are switched on show their icon again instead of a plain orange block.',
  ], test: 'In Assemble press start again, then set the Lid to sit on the Bottom. Check the top bar and strip buttons all show icons.' },
  { build: 75, when: '2026-12-09', added: [
    'Assemble: a card with no belts left now leaves the 3D view until a belt joins it again. The Floor always stays.',
    'Assemble: pick a card for an eye button that hides its part in 3D to see behind it, and a button that takes every belt off that card.',
    'Assemble: a new map button starts the build again: every belt comes off and every part but the Floor leaves the 3D view. Lid attachments and knobs go with their part. Undo brings it all back.',
    'Assemble: while dragging a belt, the edge it will join lights up before you let go.',
  ], test: 'In Assemble pick a door, hide it, then take its belts off. Drag a belt from its edge to a side and watch the edge light up. Try the start again button, then Undo.' },
  { build: 73, when: '2026-12-09', added: [
    'Assemble: doors now hang on blue hinge belts from the edge they turn on. Pick a door to set how far it swings, which way it opens, and how far it sits out, up or in from its hinge.',
  ], test: 'Make a cabinet with doors, send it to a design, open Assemble and press Open. Pick a door, try Other way and change Swing.' },
  { build: 72, when: '2026-12-09', added: [
    'Assemble: shelves, dividers and partitions now join up with purple belts of their own. Each stands in a slot line drawn on the face it rests on, so moving or turning that slot moves the part along the face.',
    'Assemble: a new tool strip button shows or hides the purple belts, and the card of a shelf or divider says what it stands on, with a button to open that slot.',
    'Assemble: a cabinet is now built out from its own Bottom, not from a drawer.'
  ], test: 'Send a Cabinet from the Cabinet maker, pick a shelf in Assemble, open its slot and move it up or down.' },
  { build: 71, when: '2026-12-08', added: [
    'Assemble: rebuilt so every part stands only where its belts fold it from the Floor, the same way you would join it by hand. A part is never shown mirrored, and Turn it over on a card is what puts its other side inside.',
    'Assemble: Box maker and Cabinet maker designs now arrive joined up exactly as if you had joined them by hand, so unhooking and rejoining a belt leaves every part where it was.',
    'Assemble: assemblies from before this build are changed over once when opened, and still look the same.'
  ], test: 'Make a Cabinet in the Cabinet maker, unhook the Back from the Bottom, drag it back on, and check nothing turns or moves.' },
  { build: 70, when: '2026-12-08', added: [
    'Assemble: unhooking a belt from a Box maker box and joining it again now leaves every part where it was. A side held on by its other belts stays put, and a part you fully unhooked goes back to its own place.'
  ], test: 'In a Poly box, remove the belt between the Bottom and one side, check it stays put, then drag it back on.' },
  { build: 67, when: '2026-12-08', added: [
    'Assemble: the arrows on a belt now point the way the parts really fold, from the part that stays put to the part that folds onto it, whichever way you dragged it. Handle belts point from the part to its handle.',
    'Assemble: Sort no longer stops when a part is joined by one of its slots.'
  ], test: 'Make a Floor, join walls to it in either direction, and check every arrow points away from the Floor. Then press Sort.' },
  { build: 66, when: '2026-12-08', added: [
    'Assemble: on a phone held upright the mini map column is a little wider and its controls are packed tighter, so it fits without a scroll bar.'
  ], test: 'On a phone held upright, pick a part in Assemble and check the mini map column has no scroll bar.' },
  { build: 65, when: '2026-12-08', added: [
    'Assemble: on a phone held upright the mini map now sits beside the 3D view instead of over it, so it no longer covers the 3D buttons.',
    'Assemble: a new button on the tool strip shows or hides the mini map, and remembers your choice.'
  ], test: 'On a phone held upright, pick a part in Assemble, then hide and show the mini map from the tool strip.' },
  { build: 63, when: '2026-12-08', added: [
    'Assemble: the 3D view no longer piles up a new graphics context each time Assemble opens, so long sessions stay fast.',
    'Assemble: the side panel keeps its scroll spot while you change the same part, and goes back to the top when you pick another one.',
    'Assemble: on phones and tablets the panel and mini map share the space so both stay usable, and a box you type in stays above the on-screen keyboard.',
    'Full screen comes back on your next tap after a file picker or download, or after the app went to the background.'
  ], test: 'Open and close Assemble many times, then check the 3D view still turns smoothly.' },
  { build: 62, when: '2026-12-08', added: [
    'Assemble: changing a part on the board (cutting a hole or notch with Subtract, Weld, Combine, Separate, or editing its nodes) no longer drops it from Assemble. It keeps its card, place and joins, each join moved to the edge most like the one it was on.',
    'Assemble: Swap, under the Type of a card, puts another shape in the place of that part. The two trade cards and joins.',
    'Assemble: when a part is deleted, its card goes and the edges it was joined to on other cards show red and dashed, listed under Edge joints with a button to clear them. Joining something there clears the mark too.',
    'Assemble: the Edge label on a picked belt now sits inside the card, centred, clear of the belt.',
  ], test: 'Cut a hole in a part on the board, open Assemble (it should be in place), then delete a part and look for the red edges.' },
  { build: 61, when: '2026-12-08', added: [
    'Assemble: fixed the move arrows moving several parts at once. They were on the belt, so they shifted everything joined on past it. Now a card has a Position section that moves only that part from its spot (Across, Up and Back) and can turn it over, while what is joined to it stays put.',
    'Assemble: a belt now only shows its fold angle and Remove. Up in Position is the same as the Y lift by the little box.',
  ], test: 'Pick a part card, nudge it with the arrows and turn it over: only that part should move in 3D. Then press the middle to put it back.' },
  { build: 60, when: '2026-12-08', added: [
    'Assemble: the move pad is now a plain cross, left and right for Along (or Across), up and down for Up (or Back, or Down for a slot), with reset in the middle. In and out has its own minus and plus beside its value.',
  ], test: 'Pick a link in Assemble and nudge it with the cross and the In buttons.' },
  { build: 59, when: '2026-12-08', added: [
    'Assemble: the side panel now sits on the far left, with the tool strip across its top, the settings cards in the middle and the little box with its Y lift at the bottom, like a mini map. The map and 3D view get the rest of the screen.',
  ], test: 'Open Assemble on a wide screen, pick a part, and place it from the little box at the bottom of the panel.' },
  { build: 58, when: '2026-12-08', added: [
    'Assemble: the settings now sit in a column beside the map instead of under it, so the map keeps its full height. They are grouped into cards (Type, Sits on, Slots, Edge joints; for a link Fold and Move) that fold away, and stay as you left them.',
    'Assemble: a new button on the map strip hides or shows the settings column.',
  ], test: 'Open Assemble, pick a part and a link, fold a card, and hide the column from the strip.' },
  { build: 57, when: '2026-12-08', added: [
    'Board panel: a picked shape moves with an arrow pad (Shift for 10 mm) and the middle centres it on the sheet. Width, height, rotate, corners, sides, points and text size step with arrows, with a reset where there is a default.',
    'Board panel: Kerf test, Waffle grid, Grid and snapping, Unlock, Simplify and Edit nodes are icons, and the notes sit behind the little i and the tooltips.',
  ], test: 'Draw a rectangle, nudge it with the pad, centre it, turn it 15 degrees and reset it.' },
  { build: 56, when: '2026-12-08', added: [
    'Cabinet maker: the strip on the left now holds the Front, Parts and 3D views and the zoom buttons.',
    'Cabinet maker: sizes and shelves step with arrows either side of their box (Shift for ten times), with a button back to the default. Auto and Default are icons, and the help sits behind the little i and the tooltips.',
  ], test: 'Open the Cabinet maker, step a size with the arrows and reset it, then switch views from the strip.' },
  { build: 55, when: '2026-12-08', added: [
    'Box maker: the strip on the left now holds the Parts and 3D views and the zoom buttons, in place of the switch and buttons over the preview.',
    'Box maker: every size steps with arrows either side of its box (Shift for ten times), with a button beside it back to its default. The help sits behind the little i and the tooltips, and Default is an icon.',
  ], test: 'Open the Box maker, step a size up and back with the arrows and reset it, then switch to 3D from the strip.' },
  { build: 54, when: '2026-12-08', added: [
    'Assemble: a tool strip on the map holds Sort, zoom and fit, and the tools for what you picked: turn a card left or right, flip a link or remove it, or stop a part sitting.',
    'Assemble: a tidier panel. Choices are icon buttons, the help sits behind the little i and the tooltips, values step with arrows either side, and a reset button puts each back to its default.',
    'Assemble: moves (a link along, up and in, a sit across and back, a slot across and down) use an arrow pad. Shift steps ten times as far, and the middle puts it back.',
  ], test: 'Open Assemble, pick a part, then a link, and try the strip, arrows and resets.' },
  { build: 53, when: '2026-12-08', added: [
    'Assemble: belt crossings are simpler, the lower belt just breaks where the other passes over it, and belts now leave and reach a card in a straight line with no small kink.',
  ], test: 'Open a box map in Assemble and look where belts cross and where they meet the cards.' },
  { build: 52, when: '2026-12-08', added: [
    'Assemble: belt bridges now lie across the belt they pass over, and small arrows on each belt show its direction in place of the moving surface.',
  ], test: 'Open a box map in Assemble and look where two belts cross.' },
  { build: 51, when: '2026-12-08', added: [
    'Assemble: the map connections are now belts. Each runs round the cards in straight runs and square turns, never across a card, and goes over a little bridge where it has to cross another.',
    'Assemble: edge joins are teal belts with arrows showing their direction, handles are gold belts, Lid attachments a dotted teal string and Sits on a grey double string, all routed the same way. While a card is dragged they draw straight, and route again when it is let go.',
    'Assemble: new sends and Sort leave wider gaps between the cards, so the belts have room.' ], test: 'Open Assemble on a sent box or cabinet: no connection should cross a card, crossings show a bridge, and dragging a card stays smooth.' },
  { build: 50, when: '2026-12-08', added: [
    'Cabinet maker: knobs (cap, neck and peg) and bar handles sent to a design now arrive in Assemble as Handles on their own door or drawer front, joined by a gold handle string, and they open with it.',
    'Cabinet maker: fixed the cabinet itself sliding out with a drawer when you pressed Open in Assemble. Parts are now only joined up automatically to parts that move with them.' ], test: 'Send a Cabinet with doors, drawers and Knob handles, open Assemble: each knob piece is a Handle with a gold string to its door or drawer front, and Open moves only the drawers, doors and knobs.' },
  { build: 49, when: '2026-12-08', added: [
    'Box maker: a box sent to a design now uses Sits on in Assemble. A Lift-off lid sits on the Bottom, resting on the walls (or the Top support), and a tray sits right on the Bottom, so moving or nudging them keeps them lined up. They land exactly where the Box maker puts them. A hinged lid still hinges, and a slide lid stays in its grooves.',
    'Assemble: Sits on keeps the way a part faces, so a tray floor stays inside up and a lid inside down.' ], test: 'Send a Box with a Lift-off lid and a tray: the Lid and Tray Bottom show Sits on Bottom with grey strings, and the 3D box looks the same as in the Box maker.' },
  { build: 48, when: '2026-12-08', added: [
    'Assemble: Sits on. A part can sit over another, centred on it and turned the same way, like a lid on the Bottom. By default it rests on top of the walls, so it follows their height; On the part rests it right on that part. Across and Back slide it, Y lifts it, and anything riding on it comes along.',
    'Assemble: set it in the panel, or drag the new sit tool above a picked card onto the card it sits on. It shows on the map as a grey double line with an arrow at the part sat on.',
    'Assemble: in a Box or Poly project, a Lift-off or Slide lid put in the Lid place now sits on the Bottom; a Hinged lid still hinges off the back wall.' ], test: 'Pick a Lid, set Sits on to Bottom: it lands on top of the walls, centred. Try On the part, Across, and switching the lid between Lift-off and Hinged.' },
  { build: 47, when: '2026-12-08', added: [
    'Box maker: a box sent with a Key handle now brings the key into Assemble as a Handle on the Lid. The lid gets its two key holes as slots, the key stands in them exactly where the Box maker puts it, and it lifts off with the lid. Before, the key came over as a loose part.' ], test: 'Send a Box or Poly box with a Lift-off lid and a Key handle, open Assemble: the Lid card has two purple slots, the Key handle is a Handle joined to one, and in 3D the key stands on the lid and lifts with it.' },
  { build: 46, when: '2026-12-08', added: [
    'Assemble: the little box shows a handle symbol on whichever face each Handle is on (the lid, a wall, the bottom or the top support), side by side when there is more than one. Click it to pick that handle.' ], test: 'Make one part a Handle on the Lid and another on a wall: both faces on the little box show a gold handle symbol.' },
  { build: 45, when: '2026-12-08', added: [
    'Assemble: any part can have slots. Turn Slots on in its panel, then set each slot: Across and Down for where it sits on the part as drawn, Angle for which way it lies, Length, and whether what goes in it stands out of the Outside or into the Inside. Add as many as you like.',
    'Assemble: each slot is an extra purple edge on the card. Drag from it to another part, like a handle, and in 3D that part stands up through the slot, centred on it, and follows the slot when you move it.' ], test: 'Pick the Lid, turn Slots on, then drag from the purple slot to the edge of another part: it should stand up out of the lid in 3D and lift with it. Move the slot with Across and it moves too.' },
  { build: 44, when: '2026-12-08', added: [
    'Assemble: a new part type, Handle. Choose what it goes on (Lid, Door, Wall or Floor) and which one. On a lid or door it opens with it, unless you set Moves with to No.',
    'Assemble: a handle is tied to its part on the map by a gold dash-and-dot string out of the left of the cards, with a knob at the handle end, and shows as a little knob on the lid in the little box.',
    'Assemble: fixed a Lid attachment string always pointing at the first lid, whichever lid was picked.' ], test: 'Make a part a Handle: it goes on the Lid, a gold string joins them and Open moves both. Set Moves with to No, then try Wall.' },
  { build: 43, when: '2026-12-08', added: [
    'Assemble: a new part type, Top support, with its own place on the little box. A Box or Poly box now has two tops there: the Top support across the walls and the Lid above it, which sits a sheet higher when both are placed.',
    'Assemble: the little box shows each Lid attachment as a small plate hung under the lid. Click it to pick that part.',
    'Box maker: a box sent with a Support top arrives with it placed as the Top support, and the Front and Back places on the little box now match the Front and Back parts.' ], test: 'Send a Box with a Lift-off lid and a Support top, open Assemble and pick the Lid: the little box shows the Lid, the rim plate under it and the Top support. Re-place a part: the lid should stay a sheet above the support.' },
  { build: 42, when: '2026-12-08', added: [
    'Assemble: a Lid attachment is tied to its lid on the map by a dotted string, bowing out from the right of the two cards, so it reads apart from the edge links.',
    'Box maker: a box sent with a Lift-off lid now arrives with the lid rim as a Lid attachment of the Lid, so they lift off together.' ], test: 'Send a Box with a Lift-off lid and open Assemble: the Lid rim card is a Lid attachment with a dotted string to the Lid, and Open lifts both together.' },
  { build: 41, when: '2026-12-08', added: [
    'Assemble: a new part type, Lid attachment. It rides on a lid and lifts, slides or swings with it in the 3D view. It goes on the first lid by itself, and when there is more than one lid a Moves with list picks which.' ], test: 'Make one part a Lid (try Lift-off, then Hinged) and another a Lid attachment: press Open in 3D and both should move together. With two lids, switch the attachment between them.' },
  { build: 40, when: '2026-12-08', added: [
    'Assemble: the little box for placing a part now sits at the top left of the 3D view, with a Y slider and number box beside it. Y lifts the picked part up or down on its own, so a top or bottom can sit level with the slots it fits into.' ], test: 'Send a poly box, open Assemble, pick the Bottom and drag Y or type a value: only the Bottom moves in 3D, and Undo puts it back.' },
  { build: 39, when: '2026-12-08', added: [
    'Full screen button now also sits in the design editor and Assemble top bars, so it is always in reach.',
    'Assemble: picking a link fades the other links and tags both ends with which edge they join, so it stands out from the tangle.',
    'Assemble: lighter, easier to read text on the part cards.' ], test: 'In Assemble, click a link: both edges light up with an Edge tag and the other links fade. Try the full screen button in the editor and in Assemble.' },
  { build: 38, when: '2026-12-08', added: [
    'Box maker: a box or poly box sent to a design now arrives in Assemble already placed on the little exploded box, with the Project set to Box or Poly, so moving a part follows the same places.' ], test: 'Send a box and a poly box from the Box maker, open Assemble: no project question, every place on the little box is filled and the 3D box is the right size.' },
  { build: 37, when: '2026-12-08', added: [
    'Assemble: the first time it opens on a design with nothing joined, it asks what you are assembling: a Box, a Poly box (with how many walls) or Custom. Change it later in the panel, with nothing picked.',
    'Assemble: in a Box or Poly project, a picked part shows a little exploded box. Click where the part goes (Bottom, a wall, Top) and it takes that type and joins up by itself: walls stand on the Bottom, the Top hinges off the back wall. Next moves it to the next place, Custom hands it back to joining by hand.' ], test: 'Open Assemble on a new design and pick Box. Then on a sent box, set the project to Box and click each part into its place on the little box: it should build the same box.' },
  { build: 36, when: '2026-12-08', added: [
    'Assemble: the edge tools now show only for the card you have picked, always in one place under it, as icon buttons. Rest on an edge a moment to choose it; the chosen edge lights up.',
    'Assemble: a Sort button in the top bar lays the map out like an unfolded box, each part turned to face the part it joins, so the links run short. Nothing moves in 3D.',
    'Assemble: turning a card now only turns it on the map, so a part made by the Box maker or cabinet maker stays where it was. Turning a card over still turns the part over.' ], test: 'Send a box, open Assemble and press Sort. Pick a card and hover its edges: the tools sit under the card. Turn the Bottom card: the 3D box should not move.' },
  { build: 35, when: '2026-12-08', added: [
    'Assemble: a box or cabinet sent from the Box maker or cabinet maker now arrives already joined up on the map, laid out as a tree, and goes together in 3D just as the app shows it. Doors, drawers, trays and lids open as they do there.',
    'Assemble: hover over an edge for quick tools: Detach takes away everything joined to it, and Fingers, Slots, Tabs and Plain set its joint.',
    'Assemble: the picked card has a turn handle (click for 15 degrees, drag to turn in 15 degree steps, Shift-click to turn back) and a turn-over button, so the other side faces out.',
    'Assemble: drag the bar between the map and the 3D view to give either one more room. Double-click it for half and half.' ], test: 'Send a cabinet from the cabinet maker and open Assemble: it should match the cabinet maker 3D. Hover an edge and Detach it, turn and turn over a card, drag the middle bar, then undo it all.' },
  { build: 34, when: '2026-12-08', added: [
    'Design Studio: Assemble, in the top bar. A map of every part as a card beside a 3D view. Give a part a type (Floor, Wall, Lid, Door, Divider), then drag from one of its edges to an edge of another part and watch it fold up in 3D.',
    'Assemble: click an edge to set its joint (Fingers, Slots, Tabs or Plain). Click a link to change its fold angle, nudge it along, up or in, or flip it. Lids open hinged, lift-off or sliding with the Open button. Click a part in 3D to pick its card.',
    'Assemble: show the map, the 3D view, or both side by side. Undo, redo and Esc work while it is open, and the links are saved with the design.' ], test: 'Send a box from the Box maker, open Assemble, make the Bottom the Floor and drag its four edges to the bottom edges of the walls. Then link the Back top edge to the Top, make the Top a Lid and press Open.' },
  { build: 33, when: '2026-12-08', added: [
    'Box maker and cabinet maker: undo and redo. Use the arrow buttons beside the app name, or Ctrl+Z and Ctrl+Y (Ctrl+Shift+Z also redoes). Every change counts, including drags in the front view and Reset.' ], test: 'Change a few settings and drag a line in the cabinet front view, then undo and redo them all with the buttons and the keys.' },
  { build: 32, when: '2026-12-08', added: [
    'Box maker: a warning when the tray could not lift out, because a hinged lid has pins across the top or a support top overhangs the walls.' ], test: 'Turn on Tray, then pick Hinged, or Lift-off with a Support top: an orange warning shows above the parts count.' },
  { build: 31, when: '2026-12-08', added: [
    'Box maker and cabinet maker: a 3D view. It builds the box or cabinet put together, to its real sizes, on a grid of 10 mm squares (bold every 100 mm). Drag to turn it, right-drag or Shift-drag to move, wheel to zoom.',
    '3D view: Open swings a hinged lid or the doors, lifts a lift-off lid, slides a sliding lid and pulls the drawers out. Tray lifts the tray out. Reset closes everything and frames it again. Swatches change its colour. It follows every change you make.',
    'The 3D view needs the internet the first time it opens, to fetch its drawing library. The book box is not drawn in 3D yet.'],
    test: 'Box maker, tick Tray, Hinged lid, then 3D: Open and Tray. In the cabinet maker, 3D then Open: doors swing and drawers slide out.' },
  { build: 30, when: '2026-12-08', added: [
    'Box maker and cabinet maker: choices are icon buttons in a single row (hover for the name and what each does), long lists like the flex cut pattern are a drop-down, and the panel is narrower.'],
    test: 'Open Box maker and the cabinet maker: every choice sits on one line as icons, and hovering one names it.' },
  { build: 29, when: '2026-12-08', added: [
    'Box maker, Support top: the hole can be Same shape as the box or Round. With a lift-off lid, the lid rim takes the same shape so it drops into the hole.',
    'Box maker, Key handle: four grip styles, Rounded, Square, Arch (with a finger hole) and Ring.'],
    test: 'Box maker, Poly, Lift-off, Support top Round and Key Ring: the top has a round hole, the rim is round, and the key is a loop.' },
  { build: 28, when: '2026-12-08', added: [
    'Box maker, Box and Poly with a Lift-off or Open lid: Support top. A top plate jointed into the walls like the bottom, with a hole in it, holds a tall box square. A lift-off lid drops its rim into the hole. Ledge sets how far it reaches in.',
    'Box maker, Lift-off lid: Key handle. Two slots go through the lid and its rim, and a key piece pushes into them as a handle. Prongs sets how far apart they are.'],
    test: 'Box maker, Poly, Lift-off, turn on Support top and Key: check the Top support has a hole, the lid rim fits it, and the lid and rim both have two slots for the Key handle.' },
  { build: 27, when: '2026-12-08', added: [
    'Apps has its own place in the main strip on the left, under Design, so Box maker and the cupboard and cabinet maker are one tap away. The Apps section in the Design side panel is gone.'],
    test: 'Tap Apps in the left strip and open Box maker: Apps stays lit while you are in it.' },
  { build: 26, when: '2026-12-08', added: [
    'Pen and pencil: Own, Add and Subtract in the bar. Add welds a closed shape or pencil stroke into whatever it overlaps (same colour), so an outline can be drawn in several goes. Subtract cuts it out of what is under it, then it disappears. Own keeps each shape separate, as before.'],
    test: 'Pick the pencil, choose Add, draw two overlapping loops: they become one outline. Choose Subtract and draw a loop inside it: a hole is cut.' },
  { build: 25, when: '2026-12-08', added: [
    'Cupboard and cabinet maker: a Front view beside Parts. Click a section to change it, drag the lines between sections, the right or bottom edge, or a shelf to resize. Shift moves 10 mm at a time.',
    'Cabinet: the long column list is now one Column and one Section editor for whatever you pick in the front view, with Split, Merge, Auto and add left or right.',
    'Box and cabinet panels are smaller and simpler: folding sections, sliders with a box beside them, and the longer words moved into tooltips.',
    'Fixed: custom shelf heights in a cabinet or cupboard no longer stop it being made.'],
    test: 'Open Apps, Cupboard drawer and cabinet, pick Cabinet, then drag the line between the two columns and click a section to edit it. Try the Parts button, and the sliders in Box maker.' },
  { build: 24, when: '2026-12-08', added: [
    'Selection box: drag left to right to take only what is wholly inside the box (solid outline), or right to left to take anything the box touches (dashed green).',
    'The Design Studio side panel has an Apps section, so Box maker and the cabinet maker open from there as well as from the top bar.'
  ], test: 'Draw a ring. Drag right to left across just its edge and it is selected; drag left to right over half of it and nothing is. Open a design with nothing selected and find Apps in the side panel.' },
  { build: 23, when: '2026-12-08', added: [
    'Cupboard, drawer and cabinet maker is open in Apps: Drawer, Cupboard and Cabinet tabs on FORMAthing joints, with a live preview of the parts and Send to a design.',
    'Cabinet: columns of sections, each open, a door or a drawer, with heights and widths you set or leave on Auto, shelves, single or double doors, and inset or overlay fronts.',
    'Cupboard and cabinet: cut-out, slot, knob, bar or no handles, five door catches and a drawer catch. Handles sit on the opening edge, opposite the hinge.',
    'Box maker and the cabinet maker lay the parts out tallest first, so the rows are tidier.'
  ], test: 'Open Apps, then Cupboard, drawer and cabinet. Try each tab, add a column and a section in Cabinet, try Overlay, then Send to a design.' },
  { build: 22, when: '2026-12-08', added: [
    'Fixed: Box maker stopped with an error when a book used any spine pattern other than Straight. Bone, diamond, hex, oval and wave all work now.',
    'Box maker: if a setting cannot be built, the panel says so instead of the whole screen failing.'
  ], test: 'In Box maker pick Book, then try every spine pattern and latch.' },
  { build: 21, when: '2026-12-08', added: [
    'Box maker is open in Apps: Box, Slope and Poly in one section, with FORMAthing finger joints, a live preview of the flat parts, and Send to a design.',
    'Box maker lids: closed, open, hinged, lift-off and sliding. Book is a lid choice too: the cover bends at the spine with a flex cut, with a round or square spine, a latch and five cut patterns.',
    'Box maker: Poly offers a closed, open or lift-off top and leaves out the hinged wall doors. Boxes can have compartments and a lift-out tray. Parts are drawn without kerf; Export adds it.'
  ], test: 'Open Apps, then Box maker. Try each lid, then Slope and Poly, then pick Book and tap Send to a design.' },
  { build: 20, when: '2026-12-08', added: [
    'Kerf now lives in one place: Export. Draw without kerf, then Export adds it to a copy of every cut outline (holes shrink by half). Your drawing never changes.',
    'Kerf: Export can bake it into selected shapes instead. Those shapes show a K tag with the amount, and Export never adds kerf to them twice. Kerf has left the Laser menu.',
    'New Apps button in the Design Studio top bar: a launcher for apps that make parts in their own screen. Box maker and the cupboard, drawer and cabinet maker come next.'
  ], test: 'Draw a ring, Export with 0.2 mm kerf and check the SVG is 0.2 mm bigger. Then bake kerf into it and look for the K tag. Tap Apps and open Box maker.' },
  { build: 19, when: '2026-12-08', added: [
    'New Shapes button on the left: one menu holds rectangle, ellipse, polygon and star, plus every shape from FORMAthing: rounded, triangle, diamond, trapezoid, L-shape, capsule, cross, arrow, double and square stars, pie, ring, segment, crescent, spiral, teardrop, heart, cloud and speech balloon.',
    'Shapes: gears and motion parts with real involute teeth: spur gear, ring gear, rack, crown gear, flat rack, ratchet and pawl.',
    'Shapes: a Documents section with page, card, flyer, envelope, US and poster sizes, as listed, tall or wide, with square or rounded corners.'
  ], test: 'Open a design, tap the Shapes button, add a gear and an A4 page, then try Wide with rounded corners on a business card.' },
  { build: 18, when: '2026-12-07', added: [
    'Contour is now a tool on the left (O): select a shape and drag across the board, right to grow and left to shrink (Shift for whole millimetres), or type the width.',
    'Contour: a dashed outline shows the result before you tap Apply (or press Enter). The bar shows the new size, and warns if a shape would shrink to nothing.',
    'Contour: Round, Miter (with a limit) or Bevel corners, the ± button to swap between growing and shrinking, and Keep original to add the contour as a new shape.',
    'Contour: holes shrink as the outline grows, open lines get the width either side, and it works on several shapes at once.',
  ], test: 'Draw a rectangle, press O, drag right across it, then tick Keep original and press Enter.' },
  { build: 17, when: '2026-12-07', added: [
    'Corner tool: four kinds, Rounded, Concave, Straight (a chamfer) and Inset (a notch), with the radius or size in the bar above.',
    'Corner tool: pick nothing and every corner of the selected shapes is cut, or click a corner and Shift and click more. Ctrl+A picks them all, Esc lets go.',
    'Corner tool: a dashed outline shows the result before you tap Apply (or press Enter), and it changes as you type the size.',
    'Corner tool: drag a corner inwards to size it by eye; it cuts when you let go (half millimetre steps, Alt for finer).',
    'Corner tool: works on several shapes at once and straight on rectangles, polygons and stars. Cuts never run past half way along an edge (the bar says when one was made smaller), and corners beside a curve are left alone.',
  ], test: 'Draw a rectangle, Corner tool, set Radius 8 and watch the dashed outline, then drag one corner inwards.' },
  { build: 16, when: '2026-12-07', added: [
    'Joint tool: Row cuts a row of fingers along a whole straight edge, evenly spaced to fit it exactly. Single puts one tab, socket or slot where you click.',
    'Joint tool: Tabs, Sockets or Slots, with Depth, Finger width, Fit and Inset (for slots) in the bar above. Tab first or Gap first sets how an edge starts.',
    'Joint tool: with Pair on, the next edge you click gets the mating row with the same number of fingers, so the two parts fit together. Turn Pair off to do each edge on its own.',
    'Joint tool: Flush makes an end finger that stops just short of the corner run right to it, and Tidy cleans up slivers and spikes.',
    'Joint tool: it checks for room first. Hover an edge to see the joint (red if it will not fit, and why), and joints cannot go on top of other joints.',
    'Hold to snap: the slider no longer has a tooltip covering the shape.',
  ], test: 'Draw two rectangles, Joint tool, Row, Tabs, Pair on: click the bottom edge of one, then the top edge of the other.' },
  { build: 15, when: '2026-12-07', added: [
    'Pencil hold to snap: once it snaps, keep holding and drag away from the middle to make the shape bigger, or toward it to make it smaller, then let go.',
    'After a snap a bar sits under the shape with a slider. Left follows what you drew more closely, right makes it plainer (an ellipse toward a circle, a box toward a square, a triangle toward an even one).',
    'Tap Accept to keep it, or Reset to go back to the shape it snapped to. Enter accepts and Esc resets.',
    'If no shape fits, holding still still gives a much smoother curve, and the slider sets how smooth.',
  ], test: 'Pencil: draw a rough oval, hold still, drag outwards, let go, then slide the bar right and tap Accept.' },
  { build: 14, when: '2026-12-07', added: [
    'Pen: click for a corner, drag for a curve. While dragging, Shift turns the handle in 45 degree steps, Alt makes a sharp turn, and Space moves the node.',
    'Pen: Shift and click keeps the next node at 45 degree steps. Click the node you just laid to start the next segment straight. A dotted line shows where the next segment goes.',
    'Pen: click the first node to close (drag there to shape the closing curve). Enter, double-click or Esc finish it open, and Backspace takes the last node back. The bar above has Finish, Close and Undo node.',
    'Pen and pencil: start on an end of the selected open path to carry it on.',
    'Pencil: strokes become smooth curves with few nodes. Set Steady (the line trails the pointer so wobbles go) and Smoothing in the bar above, and choose whether loops close.',
    'Pencil: Shift draws a straight line. Holding still still snaps to a shape; hold Alt to stop that.',
  ], test: 'Pen: click, drag, then drag with Alt held, and click the first node. Pencil: draw a wobbly circle with Steady on High.' },
  { build: 13, when: '2026-12-07', added: [
    'Node tool: pick several nodes by dragging a box round them, or tap them with Shift or Ctrl held. Alt with a box takes nodes away. Ctrl+A picks every node.',
    'Node tool: dragging a picked node moves all the picked ones. Shift keeps it to 45 degree steps, Alt stops it snapping.',
    'Node tool handles: a smooth node keeps its handles in line. Alt moves one handle on its own and makes a corner, Shift turns it in 45 degree steps, Ctrl mirrors both handles the same length.',
    'Node tool: tap the outline to add a node there, drag the outline to bend it, or Ctrl and drag to move that whole segment. Double-tap a node to switch it between corner and smooth.',
    'Node tool keys: arrows nudge (Shift 10 mm, Alt 0.1 mm), C corner, S smooth, E even, L straight, B break, K close, R reverse, J join two open ends, Delete. Esc lets go of the nodes, then the tool.',
    'Corner nodes show as squares and smooth ones as circles, and the open ends of a path have an orange ring.',
  ], test: 'Draw a rectangle, Edit nodes, box two corners, press S, then drag one handle with Alt held.' },
  { build: 12, when: '2026-12-07', added: [
    'Design Studio has a new layout: tools down the left, a bar along the top with what you can do with the selection, a folding panel on the right, and position, size, Shift, Alt, Ctrl and zoom at the bottom left.',
    'Side handles: drag the middle of any side to make a shape wider or taller on its own.',
    'Weld, Subtract, Contour, Kerf and the joint tools now give smooth curves with few nodes, not hundreds of tiny straight bits.',
    'Node bar: Corner, Smooth, Even, Straight, All, Add, Delete, Simplify, Break, Close, Reverse and Join.',
    'Combine puts shapes into one path without cutting them; Separate splits a path back into its pieces, holes kept.',
    'Copy, cut and paste (Ctrl+C, X, V), bring forward and back (Ctrl+] and [), 0 to fit, + and - to zoom, and R, E, L, T for the shape tools. Laser part tools are in the Laser menu.'
  ], test: 'Draw a rectangle and a circle overlapping, Ctrl+A, Weld, then tap Edit nodes and Simplify.' },
  { build: 11, when: '2026-12-07', added: [
    'Joint tool (J): tap the edge of a shape for a tab or a socket, or tap anywhere for a slot across or up and down. Set the width and material thickness in the panel.',
    'Kerf test: a comb of slots, each narrower by your kerf steps and numbered, with a tab to try in each.',
    'Waffle grid: slotted strips that lock together, from the width, depth, height and number of cells.',
    'Split: select a shape and a straight line across it to cut it in two, straight or with a dovetail or jigsaw key.',
    'Clean now also merges straight lines lying on top of each other, so nothing is cut twice.'
  ], test: 'Draw a rectangle, pick the Joint tool and tap its top edge for a tab.' },
  { build: 10, when: '2026-12-07', added: [
    'Design Studio part tools, in the panel under Parts when something is selected.',
    'Kerf grows outlines by half the beam width and shrinks holes, so parts come out the size you drew.',
    'Repeat makes copies in a row or grid; Pack lines the parts up close together across the sheet.',
    'Flex cuts fill a box with living hinge cuts, either direction. Fingers turns a straight line into a finger joint edge.',
    'Labels numbers the parts in reading order on the colour you pick, for assembly.',
    'Clean removes segments too short to cut and shapes stacked twice. Check marks pieces that drop out and places too thin to survive, in red.'
  ], test: 'Draw a rectangle, Repeat it 3 across and 2 down, then tap Labels and Check.' },
  { build: 9, when: '2026-12-07', added: [
    'Pencil (N): draw freehand and it becomes an editable outline. Hold still at the end to snap it to a line, box, circle, triangle or polygon.',
    'Corners (C): pick corners on a path and round, chamfer or notch them to a size you type.',
    'Measure (M): drag across the sheet for a distance, then scale the selection so that distance becomes the length you type.',
    'Grid and snapping: square or isometric grid, grid step, turn step, and snapping to other shapes. Symmetry copies pen and pencil strokes mirrored or radially. Hold Alt to draw freely.',
    'Touch keys: on-screen Shift, Ctrl and Alt for a stylus or phone.',
    'Lock shapes so they cannot be picked or moved, and space three or more out evenly across or down.'
  ], test: 'Open Grid and snapping, pick Radial with 6 copies, then draw with the Pencil near the middle of the sheet.' },
  { build: 8, when: '2026-12-07', added: [
    'Design Studio: the Pen tool draws an outline a click at a time; drag while clicking for curves, tap the first point to close.',
    'Node tool: drag anchors and curve handles, and add, delete, straighten, curve, smooth or break nodes. To path turns shapes and SVG imports into editable outlines.',
    'Select several: drag a box on empty space with a mouse, Shift-click to add, Ctrl+A for all. Move, resize and turn them together; group and ungroup with Ctrl+G.',
    'Weld, Subtract, Intersect and Exclude for overlapping shapes, and Contour to grow or shrink an outline.',
    'Align left, centre, right, top, middle or bottom, and flip with Shift+H and Shift+V.'
  ], test: 'Draw a rectangle and a circle overlapping, select both, tap Weld, then edit the result with the Node tool.' },
  { build: 7, when: '2026-12-07', added: [
    'Design Studio: draw for the laser in millimetres on a sheet the size of your machine bed.',
    'Shapes (rectangle, circle, line, polygon, star), text, pictures and SVG import at true size. Drag to move, corner handles to resize, the top handle to rotate.',
    'Colour bar with your machine colours: Cut, Engrave and Score. Engrave colours show filled; More opens all 30 LightBurn colours.',
    'Exact sizes, rotation, corners, points and fonts in the panel. Undo and redo, duplicate, front and back, and it saves as you go.',
    'Export an SVG for LightBurn (true mm, 0.1 mm hairline cuts) or a 300 dpi PNG. Designs have a list with previews, the table, and workspace export and import.'
  ], test: 'Start a design, draw a few shapes in different colours, import an SVG, then export the SVG and open it in LightBurn.' },
  { build: 6, when: '2026-12-07', added: [
    'Machines: add your lasers with type, power, bed size, speed unit (mm/s or mm/min), acceleration, rapid, calibration and fast whitespace.',
    'Rates per machine: cut and engrave per minute, and a set-up charge per job.',
    'Cut settings by colour, using LightBurn layer colours (00 Black, 01 Blue, 02 Red… up to 29): mode, speed, power, min power, passes, interval and air.',
    'Starting settings for Diode, CO2, Fiber and Galvo lasers: 00 Black cut, 01 Blue engrave, 02 Red score. Switching mm/s and mm/min converts the speeds.',
    'Machines table with CSV and Print / PDF, and export or import between workspaces.'
  ], test: 'Add your laser, add a colour from the LightBurn palette, then switch the speed unit and check the speeds convert.' },
  { build: 5, when: '2026-12-07', added: [
    'Gallery: photos of your finished cuts in a picture grid, with a title, kind (Product, Commission, Sign, Award, Gift…), customer, date, materials, size, price, tags and notes.',
    'Add several photos at once, label them, reorder them (the first is the cover), and tap one to see it full size.',
    'Gallery has search, a kind filter, folders, favourites, and the table with CSV and Print / PDF.',
    'Export gallery entries to another workspace, photos and all (prices and customer names can be left out), and import them with a tag or read-only.',
    'Settings › Gallery: change the list of kinds.',
    'Phones: the bottom bar now shows four sections and a More button for the rest (Settings included), instead of a bar you had to swipe sideways. Menus fit the screen and scroll inside.'
  ], test: 'Add a gallery entry with two photos, swap their order, then open it and tap a photo.' },
  { build: 4, when: '2026-12-07', added: [
    'Materials: everything you stock, from sheets (material, thickness, size, cost per m²) to varnish, wood stain, glue, screws, hinges and tape, each with its own unit (sheet, ml, L, piece, pair, roll…).',
    'Quick counts with − and + on the list (each item can count in its own steps, like 50 ml). Running low items show first.',
    'Stock takes: count everything, see what differs, and keep a history.',
    'Shopping list of everything running low, to share or copy, and printed stock sheets (current stock or a blank count sheet).',
    'Materials table with columns, filters, CSV and Print / PDF, and export or import between workspaces with tags and read-only.',
    'Settings › Materials: change the category and unit lists.'
  ], test: 'Add a sheet and a bottle of varnish, tap + and − a few times, then do a stock take.' },
  { build: 3, when: '2026-12-07', added: [
    'Importing customers: ones deleted in the other workspace can now be put back with Undo after you remove them.',
    'Choosing a customer from a list now also searches their extra details.'
  ], test: 'Import a customer file where one was deleted, tick it to remove, then tap Undo.' },
  { build: 2, when: '2026-12-07', added: [
    'Customers: add, edit and delete, with a photo, type (Trade, Retail, School, Supplier), tags and notes. Call, text, WhatsApp or email from their card.',
    'Customer lists have search, folders, favourites, and a type filter.',
    'New table view: pick columns and filters, then export a CSV, print, or save as PDF.',
    'South Africa by default: R and 15% VAT, and phone numbers get +27 when you leave the box. Settings › Country and money switches to another country.',
    'Export customers to another workspace (the ones shown, all of yours, or one), and import them with a preview, a coloured tag, and a for-real or read-only choice.',
    'The folder button at the top now imports any app file: a backup, settings, or a list.'
  ], test: 'Export customers from one workspace and import them into another, tagged and read-only.' },
  { build: 1, when: '2026-12-07', added: [
    'First build: workspaces (Laser shop or Design only), switch between them, rename, copy and delete.',
    'Settings › Modules turns sections on and off; their data is kept.',
    'Backups: save the whole workspace to one file, open it as a new workspace, replace or merge.',
    'Settings files and the Open a file button show what is in a file before you import it.',
    'A guided tour in a practice workspace.'
  ], test: 'Make two workspaces, back one up, open the backup as a new one, merge it into the other.' }
];
