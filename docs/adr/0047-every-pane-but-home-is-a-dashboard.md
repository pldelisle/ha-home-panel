# 0047: Every pane but Home is a dashboard: a header bar over a page of items, the details in sheets

Status: accepted (2026-12-01); takes effect pane by pane with the tickets of [spec 44](../specs/44-every-pane-a-dashboard.md); supersedes in part [0039](0039-room-views.md) (the room pane's layout)

## Context

On 2026-12-01 the owner asked that every pane but Home take one dashboard layout, and on a decision card chose that both the rooms and the subjects take it. In that layout every page is the same thing: a glass bar across the top with the page's icon and name and a few small chips, then a grid of tiles and cards, each one thing, and everything else in the sheet a tile opens.

The panel's subject panes are not like that. Climate is a list of rooms beside a detail column; Car is two columns of cards; Energy is a power-flow diagram; Weather, Air and Security are stacks of sections with headings. Each draws its own header with `<hp-pane-header>`, and the shell draws a second header row above it. [Spec 40](../specs/40-arrange-and-pages.md) made Home a page of items on the page grid ([ADR 0045](0045-a-page-is-an-ordered-list-of-sized-items-flowed-by-the-panel.md)) and planned room views and custom pages the same way, but left the composed subject panes out: "Arranging inside the composed panes" is in its Out of Scope. [ADR 0039](0039-room-views.md) gave a room view one section per subject, each under a small heading.

The alternatives were to restyle each pane and keep its composition, or to leave the panes as they are and give only the rooms the new layout. The owner asked for both rooms and subjects, and a restyle alone would leave a pane that an admin cannot arrange. Home is the exception on purpose: the owner keeps its status view ([spec 30](../specs/30-design-refresh.md) ticket A6).

## Decision

- **Every pane but Home is a dashboard**: a page of the page grid whose first thing is its header bar, followed by items of the item registry, laid out by a default layout that the pane declares. The subject panes are Climate, Lights, Energy, Car, Media, Air, Weather, Security, Automations and Devices; a room view is one too.
- **The header bar is `<hp-header-bar>`, in the kit.** A full-row glass bar with the page's badge and name, an optional short sub-line, and on the right a row of chips and, where the pane has one, its range choice. It is drawn above the grid, so it is not an item: an admin cannot move it or remove it. It is the page's `h1`.
- **The shell's own header row folds into the bar on a dashboard pane.** The clock and Settings stay; the weather and the car's capsule become chips only on the panes that do not already show them. Home keeps the header it has.
- **A dashboard pane's key is the feature's own.** A feature's descriptor gains `dashboard?: {header(env): HeaderBarView; defaultLayout(cls): LayoutItem[]}`; its `items` already list its kinds. `PageId` in `src/core/layout.ts` widens to the feature keys (`climate`, `car` and so on), as `lights` and `devices` already are, and the shell resolves the saved layout through `resolveLayout` as Home does. A room is `room:<area_id>`; `page:<id>` stays the namespace of custom pages. A feature without a `dashboard` is drawn as today until its ticket.
- **Items are tiles and cards.** A tile is the device tile ([ADR 0044](0044-one-device-tile.md)) or a figure tile; a card is a larger glass item with a title row and a body. The kit gains four, each a size container with the glass recipe ([ADR 0042](0042-glass-in-the-content-layer.md)): `<hp-chart-card>`, `<hp-hero-card>`, `<hp-group-tile>` and `<hp-row-card>`. They have the sizes of ADR 0045 (`s`, `w`, `l`, `row`) and scale their content with their container.
- **Only the look changes; nothing the household reads or does today is removed.** The owner, 2026-12-01: "I still want the history per tile when possible when I click on it." So a tap on any tile or card opens its sheet, and the sheet leads with that thing's history wherever Home Assistant records one, with the pane's range choice (Day, Week, Month, Year), then its controls. A tile's quick action stays on the tile (its badge or power button, a slide, a stepper), and the hold stays spec 40's edit mode.
- **The details live in sheets.** What a pane showed inline beyond a tile (a room's history, the heatmaps, the car's charging sessions, the hourly forecast) opens in the sheet of the tile or card it belongs to, through the sheet host ([ADR 0021](0021-one-sheet-host.md)).
- **A control sheet is full screen, with the history below.** The owner, 2026-12-01: "I like when the thermostat control or heat pump dial becomes full screen to set it and you can drag down to get full history." For a thermostat, the heat pump and any other device with one big control (a light's two pills, a cover's position), the sheet opens full screen with the control (the dial) and its modes in the first screen and the full history (Day, Week, Month, Year, the heatmaps) below, reached by scrolling. Dragging the sheet down from its top closes it. A figure, chart or sensor tile has nothing to set, so its sheet opens with the history first.
- **Both designs get the layout.** Liquid Glass draws the bar, the tiles and the cards on the glass of the content layer. Material ([ADR 0037](0037-two-design-languages-material-colour-from-a-seed.md)) gets the same bar, items and default layouts, drawn on its own surfaces: tonal containers, no blur, no rim, no wash. The layout is the same; the look is each design's.
- **Home does not change.** It stays the status view. Nothing in this decision touches its readers, its models or its words.
- **No new data.** Every figure and curve is already in the providers and models. A ticket moves it into an item; it does not fetch more.

## Consequences

- A household reads every pane the same way, and an admin arranges any of them with spec 40's edit mode, saved under the feature's key ([ADR 0046](0046-layouts-and-pages-are-the-houses-in-home-assistants-system-data.md)). A new pane is a default layout and nothing else.
- Spec 40's exclusion of the composed panes no longer holds: its "What can be arranged" list gains the subject panes as their tickets land. [ADR 0039](0039-room-views.md) keeps the route, the `room` part and the Rooms entries; a room view's one section per subject under a small heading gives way to the room's own default layout, which ADR 0045 already narrowed once an admin saved one.
- Some of what a pane showed at a glance is one tap further away: Climate's room list and detail column, the heatmaps, the car's charging sessions and the hourly forecast move into sheets. The tap that opens a sheet opens the history first, so the household keeps the history it uses; what goes is the density of the page, which is the cost the owner accepted for the calmer look.
- The shell's header row and the pane's header are two things today and become one on these panes. The rule "the header never moves between tabs" in `docs/design.md` has to be rewritten for them: the clock and Settings keep their place, the rest sits in the bar.
- A pane's existing Playwright specs keep their assertions about what the household reads and the commands sent, but their selectors move with the markup, and each pane's visual baselines change.
- The panes arrive one ticket at a time, so for a while some panes are dashboards and others are not. The two look different, and the descriptor's optional `dashboard` is what lets them live side by side.
- A flow chart or a list of many rows is not a tile. Automations stays a page of three full-row cards, and the first screen of Climate gives up its detail column.
- An item of one of four sizes cannot hold everything its old pane showed. What goes into the item and what goes into its sheet is judged pane by pane, by the ticket that moves it.
- The panel keeps spec 40's two, four and six columns rather than a finer grid, so the look comes at a coarser step.

## Read

[Spec 44](../specs/44-every-pane-a-dashboard.md); [spec 40](../specs/40-arrange-and-pages.md) (the page grid and the item registry); [ADR 0045](0045-a-page-is-an-ordered-list-of-sized-items-flowed-by-the-panel.md).
