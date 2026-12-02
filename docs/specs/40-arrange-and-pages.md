# Spec 40: Arrange and custom pages. Hold to edit, drag to order, a size per tile, hide and add, a page of your own in the dock, a wide layout and a swipe between sections

Parent: [v3-parity-plan-2026-11-30.md](../v3-parity-plan-2026-11-30.md), phase 3. Issue: #688.
Recipe: [23 Lights](23-lights.md) for Arrange as it is today (the drag controller, the order in Home Assistant's system data), [ADR 0039](../adr/0039-room-views.md) for room views, [ADR 0044](../adr/0044-one-device-tile.md) for the tile that is arranged.
Depends on: Home in the new look and the dock of [30 Design refresh](30-design-refresh.md) (its tickets A6, A7 and A8) for the tickets that draw; the device kinds of [31 Every kind of device](31-device-tiles.md) (its B4 and B16) for the library's full choice. The pure tickets depend on nothing.
Blocks: [41 Make it yours and the wall tablet](41-yours-and-wall-tablet.md) (a person's own layout, a tablet's start page) and [42 Install and settings on screen](42-install-and-settings.md) (nothing in this spec is a YAML option, so that spec has nothing of it to edit).
Ships as: the pull requests of "The moves", one per ticket; the visible ones are minor releases of 3.x, the pure ones patch releases in which nothing visible changes.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The panel decides where everything goes. Home shows the same blocks in the same order in every house; a room view lists its tiles by subject; the dock lists the sections in the registry's order. A household that never opens Air cannot take it out of the dock, one that wants the front door's lock on Home cannot put it there, and a wall tablet in the kitchen shows the same Home as the one in the hall. Only the Lights tab can be reordered, by an admin, through a button.

**The owner.** The reference dashboard's answer is a blank canvas and an editor. The owner approved a sketch of an edit mode (tiles that wobble, a library to add from) and asked that Home keep today's status view. So the panel must stay composed by default and become arrangeable on top of that, not instead of it.

**The maintainer.** The order of the Lights tab is one key of Home Assistant's system data and one controller. There is no model for "what is on a page": Home's blocks are placed by its pane's stylesheet, a room view by the registry's order. Arranging anything else today means a second and a third copy of what Lights does.

## Solution

A household member who is an admin holds a finger on a page for a second. The tiles wobble, each shows a remove badge and a size handle, and a bar offers **Add**, **Undo** and **Done**. They drag a tile to its place, tap the handle to make it wider, remove what they do not look at, add the garage door from a library of everything the panel can draw, and tap Done. Every screen of the house shows the result. Nothing has a Save button.

- **Order and size, not free placement.** A page is an ordered list of items; each item has a size (small, wide, large or full row) from the sizes its kind allows; the items flow into a grid of two columns on a phone, four on a tablet and six on a wide screen. The household chooses the order and the sizes, and the panel does the placing. A device added to the house later appears at the end without leaving a hole.
- **Composed by default.** Every page has a default layout that is exactly what the panel shows today. A saved layout is a list of changes of mind against it, read tolerantly: an item that no longer exists is dropped, a new one goes at the end. **Reset this page** returns to the default.
- **What can be arranged:** Home, each room view, the Lights tab (its Arrange button becomes this), the Devices pane and custom pages. The other subjects' panes (Climate, Energy, Car and so on) stay composed.
- **Hide and add.** Anything on an arrangeable page can be removed from it, and comes back from the library. The **library** is a sheet listing what the house has, by group: Rooms (room cards), Devices (device tiles, by room), Scenes, Cameras, Sensors (any numeric or on/off sensor, as a figure tile), and Cards (the weather hero, Who's home, the smart stack, the Security card, the glance tiles, the scenes row).
- **The dock is arranged too.** In edit mode the dock's sections can be dragged into order and a section hidden; a hidden section is reached from a "Hidden sections" list in edit mode only. Home cannot be hidden.
- **Custom pages.** An admin adds a page from the dock in edit mode: a name, one of the panel's icons, and then the library. The page is a dock section like any other, for every screen of the house. Up to eight.
- **A wide layout.** From 1500 px of width the panel uses six columns and a layout of its own (the tablet's until one is saved), so a monitor or a television is not a stretched tablet.
- **Swipe between sections** on a phone: a sideways swipe on a page's ground shows the next or previous section of the dock.
- **Forgiving.** Each change is saved as it is made and can be undone (the last twenty, until Done). Edit mode ends by Done, by Escape, by leaving the page, or after three minutes without a touch. With Reduce Motion the tiles do not wobble; they take a dashed outline.
- **Without a drag.** Every move has a control: in edit mode a tile's menu offers Move earlier, Move later, each size, and Remove, and the arrow keys move a focused tile as they do on Lights today.

## User Stories

The household:

1. As an admin, I want to hold a finger on a page to edit it, so that I do not look for a settings screen.
2. As an admin, I want to drag a tile where I want it and see the others make room, so that the result is in front of me before I let go.
3. As an admin, I want to make the thermostat's tile wide and the plug's small, so that what matters takes more room.
4. As an admin, I want to remove a tile from Home without deleting anything in Home Assistant, and to find it again in a library.
5. As an admin, I want to add the front door's lock, a camera or a room to Home, so that Home is what my household looks at.
6. As an admin, I want to pin any sensor as a figure, from the library, so that I do not write YAML for it.
7. As an admin, I want Undo after a move or a removal, so that a slip costs nothing.
8. As an admin, I want Reset this page, so that I can always return to what the panel composed.
9. As an admin, I want to change the order of the dock and hide the sections we never open.
10. As an admin, I want a page of my own in the dock ("Kitchen wall", "Guests") with a name and an icon, filled from the library.
11. As an admin, I want to rename, re-icon and delete a page I made, and to be asked before it is deleted.
12. As an admin, I want the phone and the tablet to keep separate layouts, so that a wide tile on the wall is not forced on the phone.
13. As an admin with a monitor or a television, I want a wide layout with more columns.
14. As an admin, I want a room view arranged the same way, so that the lamp I use most comes first.
15. As a household member who is not an admin, I want holding a tile to do nothing surprising, and the pages to be as the admin arranged them.
16. As a household member, I want a device added to Home Assistant to appear in its room without anyone arranging it.
17. As a household member on a phone, I want to swipe sideways between sections, and the swipe never to fight a tile's slide or a chart.
18. As a household member, I want a tile I slide to dim not to enter edit mode because my finger rested.
19. As a person who cannot drag, I want Move earlier and Move later on each tile, and the arrow keys.
20. As a person using a screen reader, I want to be told "Edit mode", each move ("Front door, position 3 of 9") and "Done".
21. As a person who turned on Reduce Motion, I want no wobble and no flying tiles.
22. As a French-speaking person, I want the editor, the library and the sizes in French.
23. As a household with the Lights tab already arranged, I want its order and its linked rooms kept as they are.
24. As a household whose admin left edit mode open on the wall, I want it to close by itself.

The owner:

25. As the owner, I want Home to open on today's status view until I change it, and to come back to it with one button.
26. As the owner, I want two tablets to show different pages, by giving each its own custom page and leaving it open there.

The maintainer:

27. As the maintainer, I want one layout model for every arrangeable page, so that a new page is a default list and nothing else.
28. As the maintainer, I want the layout rules as pure functions with table tests, so that "what happens to a saved layout when a device is removed" is one row.
29. As the maintainer, I want each kind of item to declare its sizes and its element in one registry, so that the page never knows a subject.

## Implementation Decisions

### The decisions this spec records (two ADRs)

- **ADR: a page is an ordered list of sized items, flowed by the panel.** Records order-and-size over a free grid: why (the composed look, one drag controller, no per-breakpoint bookkeeping for the household, a new device never leaves a hole), and what it costs (a tile cannot be put "in that corner"; a large tile can leave a gap at a row's end, which the editor shows). It also records that the grid does not pack densely: the visual order is the list's order, so the reading order, the keyboard order and the screen reader's order agree (WCAG 1.3.2).
- **ADR: layouts and pages are the house's, in Home Assistant's system data.** One value for every screen, written only by an admin, read by everyone: the key `home_panel` that already holds `light_order` and `light_links`. No integration and no YAML is needed, and a zip install has it. It records the migration of `light_order` and that a person's own layout is spec 41's.

### The layout model (core, pure)

- A **page id** is `home`, `lights`, `devices`, `room:<area_id>` or `page:<id>` for a custom page. A **layout class** is `phone`, `tablet` or `wide`.
- An **item key** is a string with a prefix: `card:<name>` for a composed block (`card:weather`, `card:people`, `card:stack`, `card:security`, `card:scenes`, `card:glance.<subject>`), `device:<entity_id>`, `light:<area or group key>` (the Lights tiles' existing keys), `room:<area_id>` (a room card), `scene:<entity_id>`, `camera:<entity_id>` and `sensor:<entity_id>`.
- A **size** is `s` (1 × 1), `w` (2 × 1), `l` (2 × 2) or `row` (every column, the height of its content).
- A saved layout is, per page and per class, `{items: [{key, size}], hidden: [key]}`. `hidden` holds the keys of default items the admin removed, so that a removed default item stays removed, while an item that was never on the page is simply absent from `items`.
- `resolveLayout(defaults, saved, known) → items`, in a new core module, is the whole rule:
  1. start from `saved.items`, dropping any key not in `known` (the device is gone) and any size its kind no longer allows (it takes the kind's default size);
  2. append, in default order, every default item that is neither in `saved.items` nor in `saved.hidden`;
  3. with no saved layout, the result is `defaults`.
     It never throws and never returns a key twice.
- `wide` falls back to the saved `tablet` layout when it has none of its own, with its order and its hidden keys but, for an item that is one of the wide defaults, the size the wide defaults give it (the tablet's sizes fill four columns, not six); an item that is not a default keeps its saved size, and the first edit on a wide screen saves those wide sizes. `phone` never falls back to another class.
- The edits are pure functions too, each returning a new saved layout: `move(layout, key, beforeKey)`, `resize(layout, key, size)`, `remove(layout, key, isDefault)`, `add(layout, key, size)` and `materialise(defaults, saved, known)`, the saved layout an edit starts from. Reset is not a pure edit: it removes the page's class key from `layouts` (C8). Undo is a stack of saved layouts kept by the edit controller, not a set of inverse operations.
- Linked rooms (spec 23) stay one unit: `move` moves a linked pair together, as `order.ts` does today. The link list stays where it is.

### What is saved, and the migration

- `PanelSystemData` gains `layouts?: Record<pageId, Partial<Record<class, SavedLayout>>>`, `dock?: {order: string[], hidden: string[]}` and `pages?: [{id, name, icon}]`. The API client's `setSystemData` and `SystemDataController` are used as they are; a refused save puts the old value back and shows the toast Lights shows today.
- **`light_order` migrates on read**: when `layouts.lights` is absent and `light_order` is present, the Lights page's layout for every class is that order with each tile's default size. The first save writes `layouts.lights` and leaves `light_order` in place, untouched, for a panel of an older version on another screen; a later major release removes it.
- The whole value is parsed at the edge (a superstruct schema beside the config's, ADR 0015's rule): a bad layout is dropped and the default applies; it is never a config problem on the admin's card, because nobody typed it.
- Two screens editing at once: the last save wins, per key of the patch. The controller already re-reads when the pane is shown.

### The item registry and the page grid

- **The item registry** (shell) maps a key's prefix to a kind: its allowed sizes, its default size, the areas or entities it needs to be `known`, its name for the library and a function returning its template. A feature contributes kinds through its descriptor (a new optional `items` part beside `room`, ADR 0017's rule: the shell asks, a feature never imports the shell). `card:*` kinds are the shell's own.
- Allowed sizes: a device tile `s`, `w`, `l`; a light tile `s`, `w`; a room card `w`, `l`, and `row` for a house with one room, so that its only card leaves no hole; a scene `s`; a camera `w`, `l`; a sensor figure `s`, `w`; the weather hero `l`, `row`; Who's home `w`, `row`; the smart stack `w`, `l`; the Security card `l`, `row`; a glance tile `s`, `w`; the scenes row `row` only.
- **`<hp-page-grid>`** in the UI kit lays its slotted children, each with a `data-size` and a `data-key`, in a CSS grid of 2, 4 or 6 equal columns, with `grid-auto-flow: row` (never `dense`), each item spanning by its size and clamped to the columns there are (a `l` on a phone is 2 × 2; a `w` is the full width). Rows are sized from the column width so that an `s` is square, unless the item is marked `data-fit` (a card whose height is its content's, such as the weather hero or Security). It knows nothing of subjects, edit mode's storage or the house.
- Each item is a size container already (the device tile scales from `cqmin`, spec 30), so no item needs a second stylesheet per size; a card kind that cannot draw a size simply does not allow it.
- **Home's default layout is today's status view**, written as a list: on a tablet the weather hero (`l`), Who's home (`w`), the smart stack (`w`), the six glance tiles (`s`), the Security card (`l`), the scenes row (`row`), the room cards (`w`); on a phone the same in one flow with the phone's sizes. **Decided by the owner on 2026-12-01 (C5):** Home may shift slightly when it moves onto the grid. It keeps the same cards in the same order, but its tiles snap to the grid's equal columns and gap; there is no second, pixel-exact drawing path. The Home baselines therefore move with C5, the pull request names which screens and why, and they are re-recorded with 3.0.0, not by C5. A card whose height is its content's (the weather hero, Who's home, Security, the glance tiles) is marked `data-fit`.
- A room view's default is its tiles in the registry's order (ADR 0039), without the subject headings once a layout is saved; with none saved the headings stay as today. The Devices pane's default is by room and then by kind.

### Edit mode

- **Entering.** A hold of 800 ms without moving more than the tile's tap slop (10 px), by an admin, on an arrangeable page: on a tile, a card or the page's ground. The hold is the kit's press-and-hold controller (the one spec 36 adds for Ask about; this spec builds it if it is not there yet, with the same interface: press and hold, right click and the menu key). Where a tile already has a hold menu, the menu gains a last item, **Edit this page**. The Settings popup gains **Edit this page** for admins as the route that needs no hold. A non-admin's hold does nothing here.
- **The hold and the slide.** A device tile's sideways slide starts at 10 px of movement, which cancels the hold; a hold that completes cancels the tap and the slide. iOS's callout and text selection are turned off on tiles (`-webkit-touch-callout: none`, `user-select: none`) and the context menu is prevented on a completed hold.
- **In edit mode** the page's items take no taps of their own (a tile's action is inert, `inert` on its content), wobble by a small rotation (none under Reduce Motion: a dashed outline), and each draws three controls over itself: a remove badge at the top left, a size handle at the bottom right (a tap cycles the allowed sizes; hidden when there is one), and a menu button holding Move earlier, Move later, the sizes by name and Remove.
- **The edit bar** floats above the dock: Add (opens the library), Undo (disabled when the stack is empty), Reset this page (asks with `<hp-dialog>`) and Done. Reset decides what to write from what the page shows now (`pickSaved`), not from the class's own key: a page that already shows the panel's layout writes nothing and says nothing; a class with a layout of its own loses the key (never an empty list); a `wide` screen that shows the tablet's layout (it has none of its own) saves an empty layout of its own, which resolves to the panel's page, so the tablet's is left alone. Undo's entries name a page and a class, so that edits of another page (the dock, C11) can join the same stack, and the saves of the page go to Home Assistant one at a time, in order. On Home in edit mode the dock itself is arrangeable (below).
- **Dragging** is the kit's `DragReorderController`, which already lifts a unit, lets the others give way, scrolls near the edges and moves by arrow keys. It gains nothing but a second user; the page hands it the keys and takes `onReorder`. A drop saves.
- **Leaving.** Done, Escape, a change of section, the panel going idle, or three minutes without a touch. Leaving never discards: everything was saved as it was made.
- **Announcements** go through one polite live region owned by the edit controller: entering, each move with the item's name and position, each resize, each removal with "Undo available", leaving. While the library is open (a modal sheet, so a region outside it is not heard) an add is said by the sheet's own polite region, which is empty when the sheet opens and closes, so that closing it re-reads nothing; an add of a card that hides itself for having nothing to show (the smart stack, the scenes row) says "added, but it has nothing to show yet, so it stays hidden".
- The edit state is a pure transition table (`viewing`, `editing`, `dragging`, `library`), as the idle timer's is, in a controller the shell owns; the page element is a humble object.

### The library

- An `<hp-sheet>` asked for with a `SheetRequestEvent` (ADR 0021). Groups in order: Cards, Rooms, Devices (by room), Scenes, Cameras, Sensors. A search field filters by display name. An item already on the page is shown with a check mark and is not offered again.
- Its content is a pure function `library(kinds, known, layout, names, t, locale) → groups` (the shell's `src/shell/library.ts`: `kinds` are the registry's keys by group, `known` its rules, `layout` the items the page shows, `names` the display name of a key, `t` the words, `locale` the collation), from the item registry and the entity-kinds provider (spec 31); each entry is `{key, name, detail, onPage}`, `detail` being the size the item is added at, and a group with no entry is left out. Sensors lists every `sensor` and `binary_sensor` that is not hidden, disabled, diagnostic or configuration, with its room.
- A tap adds the item at the end of the page in its default size, announces it, and leaves the sheet open for the next; the add is a change like any other, so it is saved for the house and Undo takes it back. The edit state is `library` while the sheet is open and returns to `editing` when it closes. A `scene:<entity_id>` item is the tile of Home's scenes row for one scene, size `s` only, known while the scene is not hidden (a disabled entity has no state).
- A `sensor:` item is the figure tile of spec 31's pins. A pin written in the config (`pins:`, no room) stays where it is on Home, under the "Pinned sensors" heading drawn by the Devices part; the library shows its sensor as already on Home (the check mark) and does not offer it a second time. A sensor added here is an item of its own and lives only in the layout.

### The dock and custom pages

- The dock's order and hidden list are `dock` in the system data; `dockRows(features, pages, dock) → rows` (pure, shell) replaces the registry's order for the dock, the phone's four and its More sheet. Home is always first and cannot be hidden. On the phone the first four shown are the bar and the rest go under More, so the order also chooses the bar.
- In edit mode the dock's buttons are draggable with the same controller, each with a remove badge, and a **+** button at its end adds a page. A hidden section's tab is not reachable; if the `tab` setting names one, the shell shows Home (the `visibleTab` rule).
- Changes of the dock (a move, a hiding, a return) join the same Undo stack as the layouts' changes; Undo saves the dock as it was before the change, whole.
- **Where the dock sits** (C18, [ADR 0048](../adr/0048-the-dock-can-sit-on-the-side.md)): the `dock` setting of the browser (`home-panel-dock`, per screen, like the theme) has three layouts. **Bottom** is the pill of ADR 0043 and the default. **Side** is a vertical pill of the same round icon buttons at the left edge, centred on the height, clear of the safe area; the page keeps clear of it on the left and not at the bottom, and a column too tall for the screen scrolls with Home first. **Side with names** is a floating column of rows, each an icon and the section's name (a custom page shows its own), as wide as the longest name between two widths, a long name ending in an ellipsis with its tooltip. Names are drawn only there. On the side the tablist is `aria-orientation="vertical"`, Up and Down move focus (Left and Right still do), Home and End go to the ends, and there is one tab stop. Edit mode arranges the column along its axis, the edit bar stays at the bottom centred in the room the column leaves, and a sheet covers it as it covers the bottom dock. A phone always draws the bottom bar and Material its rail, whatever is stored; the choice is drawn in the settings (Appearance, "Navigation": "At the bottom", "On the side", "On the side, with names") only on a tablet under Liquid Glass. The wide layout takes the column's width from the panel's before it compares with 1500 px, and the hysteresis holds.
- On a phone the More sheet's tiles also carry the remove badge in edit mode (and Delete), so a section under More is hidden without first being brought into the bar. Dragging tiles within More is not part of this spec: the order is chosen by dragging the bar's buttons, or on a tablet.
- A **custom page** is `{id, name, icon}` in `pages` and a layout under `page:<id>`. The id is a short random string made once, never the name. Its dock button shows its icon, and its name is the accessible name and the pane header's title. Name: 1 to 24 characters, trimmed. Icon: one of the kit's icons, chosen from a grid. The same dialog renames it; Delete asks first and removes the page and its layouts in one save.
- A custom page's default layout is empty; an empty page shows one line and an Add button to admins, and the line alone to others.
- The `tab` setting holds `page:<id>` for a custom page, as it holds `room:<area_id>` for a room.

### The wide layout and the swipe

- `wide` is a third value of the shell's shape beside compact and not: from 1500 px of the panel's own inline size (not the window's: Home Assistant's sidebar takes room from it), measured by a `ResizeObserver` on the panel and not by a media query, and exposed on the appearance. It is left only below 1480 px, so a width at the line does not flip the layout. The layout class is fixed while a page is edited and read again when editing ends. Panes that are not arrangeable get no new layout here; their content is centred at the tablet's maximum width.
- The swipe: on a phone, a pointer that moves more than 60 px sideways and less than 30 px vertically, starting on the page's ground or on an item that takes no sideways gesture, shows the next or previous dock row with a slide (none under Reduce Motion). It does not start on a device tile that slides, a chart, a slider, a sideways scroller or inside a sheet, and not in edit mode. The rule is a pure function beside `tile-slide.ts`.

### Strings

- Keys live under `arrange.*` (the bar, the menu, the sizes, the announcements, the dialogs) and `library.*`. Every key has its French. Sizes are named Small, Wide, Large and Full row.

### The moves

The issues are #689 to #705, in the order of the table (C18, asked for on 2026-12-01, is #815). C1 to C4 can start today; C5 waits for Home in the new look (spec 30's A6 and A7).

| Ticket | What it delivers                                                                                                                                                   | Blocked by     | Visible |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------- |
| C1     | The two ADRs and the glossary words (Page, Item, Size, Layout, Library, Edit mode; Arrange redefined)                                                              | None           | No      |
| C2     | The layout model: keys, sizes, `resolveLayout` and the five edits, with table tests                                                                                | None           | No      |
| C3     | The saved shape: `layouts`, `dock` and `pages` in the system data, parsed at the edge, and the `light_order` migration                                             | C2             | No      |
| C4     | `<hp-page-grid>` in the kit, on a kit page of the harness in the three classes                                                                                     | None           | No      |
| C5     | Prefactor: Home's blocks become items of the item registry and Home is drawn by the page grid from its default layout; Home may shift slightly (owner, 2026-12-01) | C2, C4, A6, A7 | No      |
| C6     | The tracer: edit mode on Home. Hold or the Settings entry, wobble, drag to reorder, Done, saved for the house, the three-minute end                                | C1, C3, C5     | Yes     |
| C7     | Sizes: the handle, the menu's Move earlier and Move later, the announcements                                                                                       | C6             | Yes     |
| C8     | Remove, Undo and Reset this page                                                                                                                                   | C6             | Yes     |
| C9     | The library: Cards, Rooms and Scenes, and adding to Home                                                                                                           | C8             | Yes     |
| C10    | The library's Devices, Cameras and Sensors groups                                                                                                                  | C9, B4, B16    | Yes     |
| C11    | Lights joins: its Arrange button becomes edit mode, its order reads and writes the layout, linked rooms move as one                                                | C7, C3         | Yes     |
| C12    | Room views and the Devices pane join                                                                                                                               | C10            | Yes     |
| C13    | The dock: its order, hiding a section, the phone's bar from the order                                                                                              | C6, A8         | Yes     |
| C14    | Custom pages: add, name, icon, rename, delete, the empty page                                                                                                      | C10, C13       | Yes     |
| C15    | The wide layout                                                                                                                                                    | C6             | Yes     |
| C16    | The swipe between sections on a phone                                                                                                                              | A8             | Yes     |
| C17    | The README's "Arrange" section, the configuration reference and a last pass with a screen reader and a keyboard                                                    | C11 to C16     | No      |
| C18    | The dock's place: at the bottom or on the side, with or without names                                                                                              | C13, C15       | Yes     |

C7, C8, C13, C15 and C16 are independent of one another once C6 has landed.

## Testing Decisions

A good test here reads what the household sees or what the house saved, never how the editor holds its state.

- **The layout model is table tests** in Vitest, with no DOM: `resolveLayout` over a removed device, a new device, a hidden default, a size no longer allowed, a duplicate key, a bad shape, and the `wide` fallback; each edit; the `light_order` migration; `dockRows`; `library`. Prior art: `test/unit` for `order.ts` and for the idle timer's table.
- **The edit state's table** is tested as the idle timer's is: every state against every event.
- **Edit mode is tested through the `hass` seam** in Playwright: the harness already logs system-data writes, so a test drags a tile with pointer events and reads the layout the panel saved, then reloads with that value and reads the order drawn. Prior art: `test/e2e/lights-arrange.spec.ts`, which C11 keeps green.
- **The hold** is tested with the page's clock: no edit mode at 700 ms, edit mode at 800 ms, none after 11 px of movement, none for a non-admin, and a slide on a light tile still dims.
- **Without a drag**: a test per menu action and one with the arrow keys; axe on the page in edit mode and on the library.
- **Baselines**: Home in edit mode and the library, tablet and phone, light and dark, both designs; a custom page; the dock in edit mode; Home at 1600 px. C5 moves Home's (the owner accepted it on 2026-12-01) and records none: 3.0.0 does.
- **Reduce Motion**: one baseline of edit mode with the outline.
- **French**: the moved-strings test covers the new keys.
- No new seam: the two the panel has (the `hass` seam and pure functions, ADR 0005) are enough.

## Out of Scope

- A free grid, overlapping tiles, and a layout per orientation.
- Arranging inside the composed panes (Climate, Energy, Car, Air, Media, Weather, Security, Automations) beyond hiding their section from the dock.
- A person's own layout, a start page per device and a per-user dock: spec 41.
- A movable header, a second dock, a dock on the right or at the top, folders of pages.
- Lovelace cards as items (plan phase 6), a widget store, per-item settings beyond the size.
- A layout chosen by YAML. Nothing here is a config option.
- Swipe on a tablet, and swiping between rooms.

## Further Notes

- **Decided by the owner on 2026-11-30:** order and size, not a free grid; and v3 is for other houses too, so nothing here may assume the author's rooms or devices.
- The edit-mode sketch shows an eight-column grid with free cells. The sketch is redrawn in four columns, with the size handle, before C6.
- The hold is shared with spec 36's Ask about menu on Climate's room tiles and Security's sensor cards. Neither is on an arrangeable page except through a glance tile, so the two do not collide today; the menu item is the rule for when they do.
- Plan phase 5 proposed "hold a tile to open its sheet". This spec takes the hold for editing, so that proposal is dropped in spec 41.
- C5 is the risk: Home's pane is light DOM laid out by its own stylesheet (ADR 0032), and moving it onto the grid without moving a pixel is the prefactor that makes every later ticket small. It lands alone.
