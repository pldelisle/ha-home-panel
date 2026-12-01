# Lights

What the Lights tab reads and computes ([spec 23](../../../docs/specs/23-lights.md)): the house's lights grouped into one tile per area, the Adaptive Lighting switch that runs each, the linked rooms and the layout an admin saved (its order and sizes), what a tile's lights are doing, and the Adaptive Lighting strip. This folder holds the pure half of the first move (#258), the model (#259), the commands (#261), the pane with its tiles (#260), the room's sheet (#262) Arrange's move into the kit (#263) and, from #699, the page drawn by the page grid and arranged by edit mode as Home is.

## The folder

```
src/core/
  fold.ts                  fold(text): case and accents dropped, for comparing names
  color.ts                 gains kelvinRGB(kelvin): a colour temperature as the white it looks like
src/providers/
  light-areas.ts           lightAreas(states, registries, names, config): LightArea[]; lightGroups(states); shortNames(names)
  adaptive-lighting.ts     alSwitches(states) (`switch.adaptive_lighting_*` or `switch.<area>_adaptive_lighting_*`); adaptiveSwitch(area, states, registries, alAreas); alMode(area, switchId, states): AlMode;
                           sleepSwitchOf(id); alCurve(configurations, sun) (null with no switch); curveKelvin(curve, t); hasManualControlService(services)
src/features/lights/
  README.md
  ids.ts                   lightIds(store): every light, the Adaptive Lighting switches and their sleep modes, the config pairs' switches
  inputs.ts                readLights(states, registries, names, config, systemData, cls): the tiles, linked and in the page's order (what the layout hides last), each with its state,
                           mode, switches and bulbs; the page (what the layout shows), the pairs and the house's Adaptive Lighting
  layout.ts                the Lights page as a layout of the spec 40 model (#699): lightsPage(tiles, data, cls) (`resolveLayout` over today's order and the saved layout or the old `light_order`), a pair's two items
                           as one unit, pairsBeside, inLayoutOrder (the order a room view follows), LIGHT_RULES (a tile is `s` or `w`), lightsColumns
  model.ts                 lightsModel(inputs, deps): the pane's line, the card, the tiles, the blocks the page draws (`units`, each with its size), the strip;
                           sheetModel(key, inputs, deps): a room's sheet and its "Link with" picker
  order.ts                 linkPairs(systemData, configLinks, states); applyLinks(tiles, pairs)
  state.ts                 areaState(area, states): AreaState (with its colourful lights and the colour they show); tintOf(on, states)
  colour.ts                the colour row's table and arithmetic: hasColourMode, the eight SWATCHES (the warm white first), sameColour, the wheel's hsAt and pointAt
  al-strip-layout.ts       alStripLayout(curve, now, fmt): the gradient's stops, now, the sun's marks, the hours
  commands.ts              pairOf, allOff, toggleOne, toggleArea, isAdapting, setAdapt, isNight, setNight, setBrightness, setColorTemp, setColour, link:
                           each intent as the service calls to run, in order (CommandRunner.runAll runs them)
  glance.ts                glance(store): the Home pane's Lights tile (how many are on, each lit room's brightness), #267
  index.ts                 lightsFeature: the registry's descriptor (on the phone's bar, so no More word)
  lights-pane.ts           <hp-lights-pane>: the header, the strip, the tiles as the page grid's blocks (a pair one wide block); edit mode's overlay, drag and keys; runs the commands and saves the layout and the links
  light-tile.ts            <hp-light-tile>: one room as a use of the kit's <hp-device-tile> (A9, ADR 0044); the bulb over its corner asks the pane to switch it
                           (`area-toggle`), a slide or an arrow key to dim it (`area-level`), a tap on the tile opens its sheet
  sheets.ts                ROOM_SHEET ('lights.room'), the room sheet's id, and roomKeyOf(detail): the room it is asked to show
  light-sheet.ts           <hp-light-sheet>: a room's sheet: power and Done, the two pills, Auto brightness, Auto colour and Night, the bulbs, Linked with
  light-slider.ts          <hp-light-slider>: one tall pill; the finger's height is the value, sent once on release
  colour-row.ts            <hp-colour-row>: the sheet's colour row: eight swatches and a wheel with hue and saturation sliders, or the line that says Adaptive Lighting sets the colour
  link-picker.ts           <hp-link-picker>: the "Link with" list, None and every other room as radios, with Back
  sheet-rows.css           the sheet's grouped rows (an iOS inset list), which the sheet and the picker both adopt
  al-strip.ts              <hp-al-strip>: the Adaptive Lighting card and its strip
  *.element.css            each element's own rules, moved from the legacy sheets
src/ui/
  commands.ts              CommandRunner gains runAll(cmds): a list in order, stopped at a failure
  icons.ts                 gains chev, grip, link (#260) and chevl, lsun, lpow, lsnow, lflame (#262)
src/ui/controllers/
  system-data.ts           SystemDataController(host, deps, key): one key of the house's frontend system data, read and written through
  store-controller.ts      gains `held` and `release()`: a change while held waits, and the release draws it once (#262)
  drag-reorder.ts          DragReorderController(host, {enabled, keys, keyOf, onReorder}): the kit's drag and drop, edit mode's (#263, #694, #699)
```

## The tiles

Every `light.*` sits in its entity's area, else its device's. A light group (a light with an `entity_id` list) owns its members: the group gives the area (its own, else its first member's), and the members are what the tile switches; a light in two groups belongs to the first. A tile's buttons (`units`) are its groups and its loose lights, by name, and `labels` are their names without the words they all share. A diagnostic or config light is left out, and a hidden one unless a group owns it (hidden members are the usual way to tidy a group). An area listed in `split_light_areas` gives one tile per button, kept together where the area sorts; the lights with no area share the Other tile, last, which the provider leaves unnamed (`area` and `name` are `''`) for the model to word.

## Adaptive Lighting

The integration's switches are `switch.adaptive_lighting_<name>` without the `_sleep_mode`, `_adapt_color` and `_adapt_brightness` twins. The switch that runs a tile is found by four rules, each winning over the next: a switch whose lights (`configured_lights`, else its `configuration.lights`, a group with its members) include one of the area's lights (`areaLights`, so a split tile keeps its area's switch); the switch the config's `adaptive_lighting_areas` names for the area, when it exists; a switch the registry places in the area; a switch whose instance name (its name without "Adaptive Lighting:", folded) is in the name of a light group the registry places in the area. The second rule is there because the integration hides its light list unless `include_config_in_attributes` is on.

The mode is the room's: **Auto** while the switch is on and none of the tile's lights or buttons is in its `manual_control` list; **Night** while its sleep-mode twin is on as well; **Manual** for a tile with a switch otherwise; none without one. `hasManualControlService` says whether the house can take a room off Auto by `adaptive_lighting.set_manual_control` rather than by switching it off. The mode also carries the switch's `_adapt_brightness` and `_adapt_color` twins and whether each is on (a house without a twin adapts that part whenever the switch is on): the house's own automations turn them off and on (a night hold of the brightness, say), so the sheet shows each on its own.

The strip draws today's curve as Adaptive Lighting does: the warmest colour temperature (the lowest `min_color_temp` of the switches, 2000 K unset) at sunrise, sunset and all night, the coolest (the highest `max_color_temp`, 5500 K unset) at solar noon, a parabola between. `alStripLayout` turns it into 49 half-hour stops over the local day (a night stop mixed 35 percent into the card's colour), the now mark, the sun's marks and the four hours, each a percentage.

## Linked rooms and the layout

The pairs in force are the system data's `light_links` once someone has picked a partner in a sheet, else the config's `light_links`, a pair with a switch counting while it is on. A pair's key is a tile's key, else one of its buttons or lights. `applyLinks` moves the second tile of a pair beside the first and marks both; a room in two pairs keeps the first. The page is a layout (`layout.ts`, spec 40): each tile is the item `light:<key>`, `lightsPage` resolves the house's saved layout for the screen's class (`layouts.lights.<phone|tablet|wide>`, else the old `light_order` read as one: every tile `s`, nothing hidden) over today's order by area, and `pairsBeside` keeps a pair's second tile right after its first whatever the layout put between them. A pair is one unit of two items: `move` moves both, and a drag, the menu and an arrow key all name it by its first tile's key. A tile is `s` or `w`; a pair is always one wide block of two small tiles. A tile the layout hides is off the Lights page only: `readLights` still returns it (last), so a room view, the commands and the pair's partner see every light. The first change writes `layouts.lights.<class>` and leaves `light_order` as it was, for a panel of an older version on another screen.

## What a tile's lights are doing

`areaState` is the lit lights, whether any light answers, the mean brightness in percent (at least 1 while one is on), the colour-temperature range in 50 K steps (the overlap of the tunable bulbs' ranges, 2000 to 6500 K where they give none; none when they do not overlap) with the lit bulbs' mean or the range's middle, and the tint: the first lit light's `rgb_color` when it is in a colour mode, else its colour temperature through `kelvinRGB`.

## The model and the system data

`lightsModel(inputs, deps)` words what the pane shows: its line (the lit lights and how many Adaptive Lighting switches are on), the card's title and right-hand words, the phone's line when the house has no light, the All off button, one `TileView` per tile (the line over its name, short on a phone, the large state, the level, the drawing, the bulb's accessible name, its tint and its place in a pair), the blocks the page draws (`units`: a tile or a pair, with its size) and the strip (`null` without a switch: the live kelvin of the first lit switch, else the curve's at now). `sheetModel(key, inputs, deps)` words a room's sheet: the power button, the brightness and colour sliders (the colour's words are Night's, else warm to 3000 K, cool from 5000 K, neutral between), the Auto brightness, Auto colour and Night rows from the switches' readings (Auto brightness or colour is on only while the switch is on, no light is held by hand and the part's twin is on), the chips for a room of two buttons or more, the Linked with row (an admin's to change) and the picker, which says who a room is now with. Its `deps` carry the clock, the sun, the screen and whether the viewer is an admin, so the model reads none of them.

The layout, the old order and the links are one key, `home_panel`, of Home Assistant's frontend system data: one value for every screen, which only an admin may write. `SystemDataController` reads it with `stale: false` (the value does not depend on the config) when the config changes and each time the pane is shown, since another screen may have rearranged meanwhile; `set(patch)` changes the value at once, tells the host and saves it, and a refused save puts the old value back and rejects, for the caller's toast.

## The pane

`<hp-lights-pane>` reads the tiles with `readLights` over its store controller (the lights and their switches only, paused while another tab is shown) and the system data, and `lightsModel` words them; the template places each unit (a room, or a linked pair drawn as one wide block of two tiles side by side) keyed by its first tile in `<hp-page-grid>` (2, 4 or 6 columns by the screen's layout class; a tile is as high as it was, a column's width over 1.3, 1.1 on a phone). A bulb's `area-toggle` runs `toggleArea` on the room's pair, All off runs `allOff`, a slide on a tile (`area-level`) runs `setBrightness` on the room's pair, the sheet's own command, and a tap on a tile asks for the room's sheet with its key (`SheetRequestEvent('lights.room', {key})`). The page is arranged by the shell's edit mode, as Home is (a hold of 800 ms, a right click, or "Edit this page" in the Settings popup; the shell sets `editing`, a feature never imports the shell): the blocks wobble and take no taps (their content is `inert`, each is one stop of the keyboard with its name), `<hp-item-controls>` draws the size handle and the menu (Move earlier, Move later, Small and Wide for a tile, Remove, which comes with its ticket), the kit's `DragReorderController` lifts one (the unit under the pointer gives way and the page scrolls near the edges), an arrow key moves the focused one, and each change is saved as `layouts.lights.<class>` through `SystemDataController` (a refusal puts the old layout back and says so) and said through the shell's live region. The header has no Arrange or Reset order button.

## The sheet

The sheet is over the screen (`overSheets`): the descriptor binds the room the sheet host was asked for to the pane's `roomKey`, and the pane, the system data's one owner, words it with `sheetModel` and draws `<hp-light-sheet>` while it is set; Escape, the scrim, Done and the phone's swipe close it through the host (`SheetDismissEvent`), and Done takes focus as it opens. The sheet draws the kit's chrome (`sheet.css`: the scrim, the panel, the grabber, the header) itself rather than `<hp-sheet>`, because that element's badge and ✕ cannot be the power button and the Done of the sheet as it looks; a room the house no longer lists closes it. What it asks comes back to the pane as events: the power button's `area-toggle`, a pill's `slider-change`, the Auto brightness, Auto colour and Night rows' and the chips' `sheet-intent` (the pane turns each row the other way from what the pair is in, as the legacy panel did), and the picker's `link-pick`, which saves the pairs and then sends the copy calls without waiting for the save's answer.

A pill (`<hp-light-slider>`) captures the pointer: the finger's height is the value (the top is the most; brightness in whole percent, colour in 50 K steps between the room's range), painted by the pill itself while the finger moves, and sent once on release; a cancel sends nothing, and an arrow key steps ten percent or 100 K and sends at once. Meanwhile the pane's store controller is **held**: a change of the house waits, and 60 ms after the release (the legacy settle) one update draws what came, so nothing moves the pill under the finger. "Linked with" pushes `<hp-link-picker>` in the body's place: Back takes focus, and Back gives it to the Linked with row again; a pick leaves the list up with its check mark moved, as the legacy sheet did.

The colour row (spec 31, B15) sits under the pills, for a room with a light whose `supported_color_modes` holds `hs`, `xy`, `rgb`, `rgbw` or `rgbww`. `colourRowView` in the model decides which of its two forms: while Adaptive Lighting adapts the colour (the Auto colour row's own test: the switch on, no light held by hand, the colour twin on) it is `adapted`, a line that says why and the twin's switch, which `setAdapt(pair, 'colour', false)` turns off; otherwise it is `pick`, eight swatches (a radio group, with the arrow keys, Home and End of `<hp-seg>`) and a wheel whose hue and saturation sliders are its keyboard. A swatch, the wheel's release and a slider each say `colour-pick`, which the pane runs as `setColour`: the room leaves Auto, then `light.turn_on` goes to the lit lights that take a colour (else all of them, so a room lit by non-colour lights alone turns its colour lights on). The warm white swatch carries `kelvin: 2700`: it goes as `color_temp_kelvin`, clamped to each light's own range (`state.limits`), to every light with `color_temp` (a colour-temperature-only light of the room too), and as `hs_color` only to colour lights without it; it is checked while the lit lights are in the `color_temp` mode (`state.white`) within 100 K of 2700. The sliders step 15 degrees and 10 points, and a hue key over a white starts from full saturation.

## The commands

Each intent is a pure function returning the calls to run, in order, which the element hands to `CommandRunner.runAll`: it sends each after the last was accepted, stops at a failure (releasing the list's holds and saying why) and says the last `done` once. A linked pair acts as one room (`pairOf`). The rules are the legacy `lightCmd`'s: a tile's bulb switches the pair off when the tile's own lights are on; **Auto brightness on** or **Auto colour on** undoes whatever keeps that part from following the day, so one tap always makes it work: each switch on when it is off, the lights held by hand let go when the house has `adaptive_lighting.set_manual_control`, then the part's twin on; **off** turns only the part's twin off (a house without the twin turns the switch off and Night with it, as the single Auto did); **Night on** turns each sleep mode on and hands the room back to Auto, **Night off** only turns it off. **By hand**, a room under Auto or Night first leaves it (Night off, then its lights held by hand, or the switch off without the service, and the toast "Set by hand, Auto off"), then the brightness goes to the lit lights (all of them when none is lit), or all of them off under one percent, and a colour temperature only to the lights that take one. **Linking** returns the pairs to save (the two rooms' old pairs gone), the toast to say once they are saved, and the calls that make a new partner match: dark when this room is, else at this room's brightness, with its colour temperature too when it was set by hand. None of the commands holds a value: like the legacy panel, a tap waits for Home Assistant's reply.
