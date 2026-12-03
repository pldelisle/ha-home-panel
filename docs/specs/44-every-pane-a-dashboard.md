# Spec 44: Every pane a dashboard. One page layout for the subjects and the rooms: a header bar, a grid of glass tiles and cards, the details in sheets

Parent: [30 Design refresh](30-design-refresh.md), [40 Arrange and custom pages](40-arrange-and-pages.md) and [43 Controls](43-controls-that-feel-like-glass.md).
Recipe: the page grid and the item registry of spec 40 (`src/ui/page-grid.ts`, `src/shell/items.ts`, `src/core/layout.ts`), the device tile (ADR 0044), the glass recipe (ADR 0042) and the sheet host (ADR 0021).
Reference: a common dashboard pattern (a header bar over a grid of tiles and cards). Screenshots of 2026-12-01 are in the project's files, not in the repository.
Depends on: spec 40's page grid (merged), its edit mode (Arrange 6, #694) and room views on the page grid (Arrange 12, #700); spec 43's controls for the tiles' feel.
Issue: epic #785, tickets #786 to #799. Ships as: one pull request per ticket, minor releases; it may land after 3.0.0.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** On 2026-12-01 the owner asked that every pane but Home take one dashboard layout, and chose on a decision card that **both the rooms and the subjects** take it.

In that layout every page is the same thing: a glass **header bar** across the top (the page's icon and name, and a few chips on the right: the room's temperature, the price of power), then a **grid of glass tiles and cards** of a few sizes, each one thing (a lamp, the thermostat, the blinds, the music, a temperature curve, the energy right now), and everything else in the **sheet** a tile opens. The panel's panes are composed pages instead: Climate is a list of rooms beside a detail column with a bar, a stepper, four figures and a chart; Car is two columns of cards; Energy is a power-flow diagram; Weather, Air and Security are stacks of sections with headings. They are glass now, but they do not read as one product with the tiles.

**The maintainer.** Spec 40 made Home a page of items on the page grid and plans the room views (#700) and custom pages; the subject panes are left out of it ("Arranging inside the composed panes" is out of its scope). Every pane draws its own header with the kit's `<hp-pane-header>`, and the shell draws a second header row above it (weather, the car's capsule, Settings, the clock).

## Solution

**Every pane but Home is a dashboard**: a page of the page grid whose first item is its header bar, followed by items of the item registry, laid out by a default layout per pane that an admin can change with spec 40's edit mode. Home keeps its status view (owner, 2026-12-01).

**The header bar** (`<hp-header-bar>`, in the kit): a full-row glass bar: the page's badge (its icon in a rounded square) and name, an optional short sub-line, and on the right a row of **chips** (small glass capsules with an icon and a figure: "19.0 °C", "296 W", "0.18 $/kWh", "2 heating") and, where the pane has one, its range choice (Day, Week, Month, Year) as the kit's segmented control. On a dashboard pane the shell's own header row (weather, car capsule, Settings, clock) folds into the bar's end: the clock and Settings stay, the weather and the car's capsule become chips only on the panes that do not already show them. On a phone the bar's chips wrap under the name.

**Tiles and cards** are the items. A tile is the kit's device tile (ADR 0044) or a figure tile; a card is a larger glass item with a title row and a body (a curve, a picture, a list). Each item has the sizes of spec 40 (`s`, `w`, `l`, `row`) and fills them: the content scales with the item (container queries), controls drop out of small sizes.

**The details live in sheets, and a tap shows the history.** Only the look changes; what the panel does stays (owner, 2026-12-01: "I still want the history per tile when possible when I click on it."). A tap on any tile or card opens its sheet, and the sheet leads with that thing's history wherever Home Assistant records one (a thermostat's temperature and setpoint, a light's on-time, a sensor's values, the car's charge, a figure's day), with the range choice (Day, Week, Month, Year where the pane has it), then its controls. A tile's quick action stays on the tile itself: its badge or power button toggles, a sideways slide sets its level, its stepper steps (the hold stays spec 40's edit mode). What a pane showed inline beyond a tile (the heatmaps, the car's charging sessions, the hourly forecast, the automation's flow) opens in the sheet of the tile or card it belongs to; nothing the household reads or does today is removed.

**A control sheet is full screen, history below.** For a thermostat and the heat pump (and any device whose sheet has one big control: a light's two pills, a cover's position), the sheet opens full screen with the control large in its first screen (the dial, or the setpoint slider with the room's reading), its modes under it; dragging the content up (scrolling down) brings the full history (Day, Week, Month, Year, the heatmaps) into view below, and dragging the sheet down from its top closes it (owner, 2026-12-01: "I like when the thermostat control or heat pump dial becomes full screen to set it and you can drag down to get full history"). A figure, chart or sensor tile, which has nothing to set, opens with its history first.

**New kit items**, each a size container with the glass recipe:

- `<hp-chart-card>`: title row (badge, name, a figure and its unit, a sub-line), a curve drawn with the panel's spline (no chart library: an area under a line with dotted hour marks and a few labelled points), optional range chips; opens the subject's history sheet.
- `<hp-hero-card>`: a large card with a big figure, a sub-line, chips, and an object picture or a photograph (the house, the car), like an energy "Right now" card or a weather card.
- `<hp-group-tile>`: a device tile for a group (a room's lights, the blinds of a floor) with the count line ("2 of 3 on") and the group's object; its sheet lists the members.
- `<hp-row-card>`: a full-row strip with a title and a row of pills (scenes, quick actions), like a Scenes row.

## The panes, as dashboards

Default layouts are given for the tablet (4 columns); the phone (2 columns) takes the same order with `l` and `w` items full width; a wide screen (6 columns) the same order. Names in **bold** are items.

- **Climate.** Bar: Climate, chips "20.6° inside", "4.2° outside", "2 heating", the range. **Whole house** hero (`l`: the average, the 24 h curve of inside and outside, the heating power as a second curve). One **thermostat tile** per room (`s`, spec 43's Controls 13: the target on the tile, slide and step it, glow while heating) and the **heat pump** tile (`w`, with its modes). **Set every room** card (`w`: the stepper, Set all, All off, the frost-guard line). Figure tiles **Warmest**, **Coolest**, **Heating now**, **Heating 24 h** (`s`). **History** chart card (`row`) opening the history sheet (Day, Week, Month, Year, the heatmaps). The room list and the detail column go: a room's detail is its thermostat's sheet.
- **Lights.** Bar: Lights, chips "4 on", "Adaptive everywhere", an **All off** pill. One **group tile** per room (`l`, the room's lamp picture, the brightness as the fill, slide to dim), a **lamp tile** per bulb in rooms with more than one (`s`), a **Scenes** row card. (The **Adaptive Lighting** chart card (`w`) that Dashboards 5 built was removed on 2026-12-03, at the owner's request: Lights has no such card, and a saved layout that names `lights:al` still loads, the key being left out.) The Arrange button is gone (spec 40's #699 already replaces it with edit mode).
- **Energy.** Bar: Energy, chips "3.2 kW", the Hilo rate. **Right now** hero (`l`, the house picture, the home's power, chips for grid and heating), **Grid** tile (`w`, Hilo: rate now, a challenge if any), **Today** chart card (`l`, kWh with Now/Today/Week/Month chips) opening the history sheet, **Where the power goes** card (`l`, the power flow), figure tiles per load: **Water heater**, **EV charging**, **Room heating**, **Rest of home** (`s`).
- **Car.** Bar: Car, chips "Parked at home", "Locked", "checked 1:50 pm". **Car** hero (`l`, the picture, the charge and range, the limit bar), **Charger** tile (`w`, the amps choice and the lock), **Lock** tile (`s`), **Charging** tile (`s`, pause or resume), **Tires** card (`w`, the four pressures round the car from above), **Departure** tile (`s`), **Charging history** chart card (`w`) opening its sheet, **Odometer** figure tile (`s`).
- **Media.** Bar: Media, chip "1 playing". One **media card** per speaker (`w`; `l` for the one playing: artwork as a disc, title, transport, volume), the **TV** card (`w`: power, source, the remote's keys), a **Scenes** row card.
- **Air.** Bar: Air, chips "Moderate", "Outside good". One **room air card** per purifier (`l`: the verdict, the purifier picture, Automagic or Manual, the fan), figure tiles per pollutant (`s`, each opening its history), **Outside** card (`w`, AQHI and the station), **Pollen** tiles (`s`).
- **Weather.** Bar: Weather, chips "Mainly sunny", "No alerts". **Weather** hero (`row` on a tablet: the photo sky, the figure, the hourly curve and the days, as Home's card), **Sun** card (`w`), figure tiles **Wind**, **Humidity**, **Pressure**, **UV**, **Air quality**, **Feels like**, **Normal** (`s`), **Radar** card (`l`).
- **Security.** Bar: Security, chips "All closed", "Disarmed". **Alarm** tile (`s`), **Lock** tiles, **Garage** tiles, **Leak** tiles, door and motion tiles (`s`), one **camera** card per camera (`l`, live picture, talk), **Last motion** card (`w`).
- **Automations.** Bar: Automations, chips "3 runs today", "Next 6:00 pm". **Today** card (`row`, the timeline), **Last completed** card (`row`, the flow), **Every automation** card (`row`, the list). It stays mostly a page of three cards: a flow chart is not a tile.
- **Devices.** Bar: Devices. The tiles by room, as now, on the page grid (spec 40 #700).
- **A room.** Bar: the room's name, chips for its temperature and humidity. Items: the room's **lights** group tile (`l`), its **media** card (`w`), its **thermostat** tile (`w`), **blinds** and other devices (`s`), a **Scenes** row card if the room has scenes, its sensors (`s`), a **Temperature** chart card (`w`, the room's 24 h). Spec 40's #700 puts room views on the page grid; this spec gives them the header bar, these items and this default.

## User Stories

1. As a household member, I want every page to look alike, with the page's name in a glass bar and its tiles below, so that the panel reads as one product.
2. As a household member, I want each thing on a page to be its own tile I can act on, so that I do not read a column of text to find the bedroom's thermostat.
3. As a household member, I want history and settings one tap away in a sheet, so that the page stays calm.
4. As a household member, I want each room as its own page (Living room, Kitchen), so that I can stand in a room and see all of it.
5. As a household member, I want Climate, Car, Energy and the other subjects to stay, as pages of tiles, so that I keep the history I use.
6. As an admin, I want to arrange every page as I arrange Home, so that our pages are ours.
7. As a household member on a phone, I want the same tiles in two columns.
8. As a household member, I want Home to stay as it is.
9. As a French-speaking household member, I want every new word in French.
10. As a keyboard or screen-reader user, I want the bar to be the page's heading and each tile and card a named control or region.

## Implementation Decisions

- **ADR: every pane but Home is a dashboard.** Records the owner's choice (2026-12-01), that a pane's composition becomes a default layout of items, that details move to sheets, that the shell's header row folds into the bar on these panes, and what it supersedes (parts of ADR 0039, room views; the "composed panes" exclusion of spec 40).
- **The descriptor.** A feature's descriptor gains `dashboard?: {header(env): HeaderBarView; defaultLayout(cls): LayoutItem[]}`; its `items` already list its kinds. The shell draws any feature with a `dashboard` as `<hp-header-bar>` plus `<hp-page-grid>` keyed by the feature's own key (`climate`, `car`; `PageId` in `src/core/layout.ts` widens to them, as `lights` and `devices` already are; `page:` stays the custom pages' namespace), resolving the saved layout through `resolveLayout` as Home does; a feature without one is drawn as today until its ticket. Room views take `room:<area_id>` (spec 40's page id).
- **Edit mode** is spec 40's: a dashboard pane is arrangeable once drawn by the grid. The bar is not an item an admin can remove or move: it is drawn above the grid.
- **Sheets.** Every tile's and card's tap opens its sheet through the sheet host, history first (the providers' existing history readers and `<hp-chart>`; ADR 0028's one cache); spec 43's Controls 8 makes it grow out of the tile.
- **No new data.** Every figure and curve already exists in the providers and models; the tickets move them, they do not fetch more.
- **Strings.** New keys only for chip words and card titles not worded yet, with French.

### The moves

| Ticket        | What it delivers                                                                                                  | Blocked by      | Visible |
| ------------- | ----------------------------------------------------------------------------------------------------------------- | --------------- | ------- |
| Dashboards 1  | The ADR, the glossary words (Dashboard, Header bar, Card, Chip), design.md's "Dashboards" section                 | None            | No      |
| Dashboards 2  | The kit: `<hp-header-bar>`, `<hp-chart-card>`, `<hp-hero-card>`, `<hp-group-tile>`, `<hp-row-card>` on a kit page | Controls 1      | No      |
| Dashboards 3  | The descriptor's `dashboard` and the shell drawing a dashboard pane, the header row folding into the bar          | 1, 2, Arrange 6 | No      |
| Dashboards 4  | The tracer: Climate as a dashboard                                                                                | 3, Controls 13  | Yes     |
| Dashboards 5  | Lights                                                                                                            | 4, Arrange 11   | Yes     |
| Dashboards 6  | Energy                                                                                                            | 4               | Yes     |
| Dashboards 7  | Car                                                                                                               | 4               | Yes     |
| Dashboards 8  | Media                                                                                                             | 4               | Yes     |
| Dashboards 9  | Air                                                                                                               | 4               | Yes     |
| Dashboards 10 | Weather                                                                                                           | 4               | Yes     |
| Dashboards 11 | Security                                                                                                          | 4               | Yes     |
| Dashboards 12 | Automations and Devices take the bar                                                                              | 3, Arrange 12   | Yes     |
| Dashboards 13 | Rooms as dashboards                                                                                               | 4, Arrange 12   | Yes     |
| Dashboards 14 | The phone pass, the README's screenshots, before and after                                                        | 5 to 13         | No      |

Tickets 5 to 11 are independent of one another once the tracer has landed.

## Testing Decisions

- **Default layouts are table tests**: each pane's `defaultLayout` for the three classes, against a fixture house and an empty one (a house with no car has no Car items; with no Hilo, no Grid tile).
- **Through the `hass` seam** in Playwright: each pane draws its bar and its items in the default order; a card's tap opens the right sheet; an admin's edit on a subject pane is saved under the feature's key; Home is unchanged.
- **The existing pane specs** keep their assertions about what the household reads and the commands sent; selectors move with the markup.
- **Accessibility**: axe on each pane; the bar is the page's `h1`; cards are regions with names.
- **Baselines**: the owner's rule stands (visual may be red; 3.0.0 or a later release re-records).

## Out of Scope

- Home (the owner keeps the status view).
- A layout stored per breakpoint (spec 40's classes are enough).
- New data sources, a widget store, third-party cards.
- The hold opening a sheet.

## Further Notes

- **Decided by the owner on 2026-12-01**: every pane but Home takes the dashboard layout; on the card, "Both, rooms and subjects".
- The panel keeps spec 40's 2, 4 and 6 columns rather than a finer grid; the items' sizes give the same look at a coarser step.
- **As built (Dashboards 3, #788)**: the shell's header row has no car capsule (Home's lights and power capsules are Home's own bar), so "the weather and the car's capsule" above reads "the weather and peak-rate chips"; a bar says which of them it already gives with `HeaderBarView.covers`.
- **As built (Dashboards 5, #790)**: Lights adds four optional members to the shared types, each absent for a pane that does not need it: `HeaderBarView.pills` (an element of the subject's own slotted beside the chips: the All off pill), `ItemContext.systemData` (the house's system data as the page read it, for an item that acts on a saved value: a linked pair saved in a sheet), `<hp-chart-card now>` (a moment marked on the curve with a hairline and a ringed dot: first now on today's colour temperature, now Review's busiest hour) and `Dashboard.resetPlan(data, cls)` (what Reset this page writes where the defaults read an order saved before layouts: Lights' `light_order`, which is shadowed by an empty layout of the class, never removed). Lights left the shell's list of panes that arrange themselves (`ARRANGEABLE` is Home's alone), since a dashboard is arranged as a dashboard. A room's sheet is a control sheet: full screen under Liquid Glass, the controls first and the room's on-time below; a lamp opens a history sheet, the chart first (the Adaptive Lighting card, which opened one on today's curve, was removed on 2026-12-03). A linked pair is two tiles, each removed and moved alone, the bulb of either switching both rooms.
- **As built (Dashboards 6, #791)**: Energy is `energy:now` (`l`), `energy:grid` (`w`, Hilo only), `energy:today` (`l`, the chart card with the range chips), `energy:flow` (`l`) and `energy:load:wh|ev|heat|rest` (`s`); the page has no range in its bar, the chart card's chips and the sheets' tabs are one choice (`SharedRange`) that starts on Today. Hilo has no recorded history, so its tile opens its card alone. The hero's "picture of the house" is a drawing (`<hp-hero-card drawing>`, new), since the kit's object set has no house. Home's Energy tile on a tablet goes to the tab. A configured meter that reads unavailable is still a meter: the hero, chart and flow stay.
- **As built (Dashboards 12, #797)**: Automations is `auto:today`, `auto:flow` and `auto:list`, each a `row` card with the page's existing element inside, and a phone has no `auto:flow` (its flow is the sheet's); the bar's chips are "3 runs today" and "Next 6:00 pm", left out until the runs are read. Devices keeps its room sections as rows of the grid (`devices.room:<area_id>`, one `row` kind that the library does not list) in front of each room's devices, since a dashboard's grid is drawn from the start where the pane drew sections until it was arranged. A descriptor's `dashboard` also says the element sheets its items open (`sheets`, drawn after the grid whichever tab is shown), the entity ids its bar and its order depend on (`ids`), and reads the house in `defaultLayout(cls, env)`; a card tells the pane that what its bar reads has changed with `bar-change`. A page whose items are the house's own things (Devices) says `shownOnly`: its bar and grid are drawn only while its tab is on screen, as the pane drew them before, so a device's question or sheet is not in the page twice beside a room view's.
- **As built (Dashboards 13, #798)**: a room's view is the shell's own page (`room:<area_id>`), a bar over the page grid: `<hp-room-pane>` draws only the bar (with the shell's header row folded into it, as a dashboard's is) and the Back button of a phone, and `<hp-room-page>` the grid. The bar is `<hp-header-bar>` with the room's icon and name and a chip for each `room.reading` its subjects give (Climate: the temperature, Air: the humidity), each with a spoken label; a picture is the bar's `photo` behind one flat scrim (`photo-error` when it does not load). `RoomPart.items` gives `RoomItem`s, a `LayoutItem` with a `slot` of the new `RoomSlot` (`lights`, `media`, `climate`, `devices`, `scenes`, `sensors`, `chart`), and `roomItemsOf` sorts them by it, so the order is the vocabulary's and not the order the features happen to be registered in; an item with no slot is a subject's block (`card:part.<subject>`) and comes last. Climate gives the room a `thermostat:<key>` tile and a `climate:room-chart:<area_id>` card (`w`, the 24 hours of the room, a tap opens the history); Media gives the speaker, the television and a `scenes.room:<area_id>` row (`<hp-scene-tiles area>`, the scenes whose registry row names the room; none, no row); Lights and Devices keep their items and give them a slot. The shell's `page-layout` event and `hasLayout` are gone, since a room has no section form left to switch from. The television card's heading is a level 2, so that the heading order under the bar's `h1` holds. A room's tiles keep one history-first rule: Lights opens its room sheet, Climate its detail, Media its sheet with the history above the controls.
