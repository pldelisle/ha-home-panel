# Spec 48: Climate at a glance. The room that needs a look in the bar, a door open while the heat runs, and live marks on the rooms

Parent: none; ideas 1, 2 and 3 of `docs/origami-ideas-2026-12-07.md` (PR #1037). Issue: #1044.
Depends on: nothing open; it builds on Climate as a dashboard (spec 20, spec 44), the anomaly notes (spec 37), the Review's Indoor card (spec 45), the door and motion provider (spec 31), the House settings editor (spec 42) and the providers (ADR 0025), all of which exist.
Blocks: nothing.
Ships as: one pull request for the tickets #1045 (Climate at a glance 1, the spec and the ADR), #1047 (2, the reads), #1054 (3, the headline), #1067 (4, an opening while the heat runs) and #1068 (5, live marks); #1069 (6) is the owner's (the live house). ADR: [0073](../adr/0073-climate-is-judged-against-comfort-ranges-in-the-bar.md).

## Parent

Ideas 1, 2 and 3 of `docs/origami-ideas-2026-12-07.md` ("Climate in one line", "A door open while heating", "Live marks on the rooms"), picked by the owner on 2026-12-07. Ideas only: nothing is taken from Origami (AGPL-3.0) but the idea; every rule, word and drawing here is the panel's own. It follows no open spec: it builds on Climate as a dashboard (spec 20, spec 44, ADR 0047), the anomaly notes (spec 37, ADR 0059), the Review's Indoor card (spec 45), the door and motion provider (spec 31, `src/providers/door-motion.ts`), the House settings editor (spec 42, ADR 0055) and the providers (ADR 0025), all of which exist. One new ADR: 0073, "Climate is judged against comfort ranges in the bar, against its own days on the tiles". Committed as `docs/specs/48-climate-at-a-glance.md` in the one pull request that builds the whole spec.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** Climate shows every room's temperature as a tile, but nothing on the page says which room needs a look. A bedroom at 64 % humidity, an office at 18 °C, a front door left open while the baseboards heat: each is there to be found by reading every tile, or not there at all. The anomaly notes (spec 37) say only that a room was warmer or colder than _its own_ last thirty days, yesterday; a room that is always too dry is never news to them.

**The owner.** The owner wants one glance at the wall tablet to answer "is the house comfortable, and is something wasting heat", without new automations, helpers or notifications, and without the red and green trend colours he dislikes on the wallpaper. The house already reports what is needed: the thermostats' temperatures and `hvac_action`, the door and window contacts the Security tab reads, the humidity of the purifiers, and some thermostats' batteries.

**The maintainer.** The warmest and coolest room are already computed twice, in two ways: Climate's house detail (`houseHead` in `src/features/climate/model.ts`, which names one room both warmest and coolest when only one reads) and the Review's Indoor card (`reviewIndoor` in `src/features/review/indoor.ts`, which does not). A third copy for the marks would be a third rule. And the bar of a dashboard is a pure function of the house (`Dashboard.header`), drawn again only when a state changes, while "open 12 min" changes with the clock.

## Solution

Climate's bar and tiles say, at a glance, what needs attention:

1. **A headline in the bar.** The Climate bar's sub-line (`HeaderBarView.sub`) names the room that needs attention most, judged against **comfort ranges**: "Bedroom is humid, 64%", "Office is cold, 17.8°", with "· 2 more rooms outside comfort" when others are out too. When every room that reads is within the ranges it says "The house is comfortable." The ranges have defaults (19 to 25 °C, or 66 to 77 °F in a house in °F; 35 to 60 % humidity) and are options under `comfort:` with fields in House settings.
2. **An opening while the heat runs.** A pill beside the bar's chips says "Front door open 12 min while the heat runs" when a door, window or opening contact has been open longer than the **open time** while the heating it belongs to runs, and "Last door closed 3 min ago" for ten minutes after the last one closed while it still runs. The open time follows the season by the outside temperature (3, 5 or 10 minutes) and is an option.
3. **Marks on the rooms.** On Climate's page, each room's tile carries small **marks**: Warmest, Coolest, Most humid, Driest (each on one room, only when at least two rooms read and they differ), and its thermostat's battery when it is at or under the house's low-battery percent (`devices.battery_low`, 20 by default), in the warning ink. The tile's small line under the figure gains the room's humidity and **dew point** ("38% · dew point 5.6°"). _Changed 2026-12-08: the dew point was taken off the tile at the owner's request; the line is the humidity alone ("38%"). `dewPoint` stays in core._

The anomaly notes stay exactly as they are, on the tiles and in the sheets: the bar's sub-line is the headline's alone, and a tile with a note keeps the note (the kit already hides a short tile's line for it). The panel switches nothing: every part of this spec is display only.

## User Stories

1. As a household member, I want the Climate bar to name the one room that needs attention most, so that I do not read every tile to find it.
2. As a household member, I want that line to say why in plain words ("is humid", "is cold") with the reading, so that I know what to do about it.
3. As a household member, I want the line to say the house is comfortable when nothing stands out, so that a quiet line is reassuring and not empty.
4. As a household member, I want to know how many other rooms are outside comfort, so that one room does not hide a whole floor.
5. As a household member, I want a door or window left open while the heat runs to show in the bar with how long it has been open, so that I close it before the heat is wasted.
6. As a household member, I want a door opened for a moment (someone coming in) not to show at all, so that the bar does not flicker every time the door opens.
7. As a household member, I want a shorter grace period in deep winter than in spring, so that the warning fits the cost of the open door.
8. As a household member, I want to see when the last door was closed while the heat still runs, so that I understand why a room is still catching up.
9. As a household member, I want the warmest, coolest, most humid and driest rooms marked on their tiles, so that I compare rooms without reading every figure.
10. As a household member, I want each room's humidity and dew point on its tile, so that I can tell when a window will fog or a wall will sweat.
11. As a household member, I want a thermostat whose battery is low marked on its tile, so that I change it before the thermostat stops.
12. As a household member, I want the anomaly notes I already have to stay where they are, so that the headline adds to them and does not replace them.
13. As a household member who uses the Material design, I want the same headline, pill and marks, so that the design does not change what I am told.
14. As a French-speaking user, I want every new line, mark and setting in Québec French, so that the page reads in my language.
15. As a screen-reader user, I want a tile's marks read with its name and state, so that what a sighted person sees at a glance is said too.
16. As a screen-reader user, I want the opening pill not to be announced every minute, so that its count does not interrupt me.
17. As the owner, I want comfort ranges I can change in House settings, so that a house that likes 18° in the bedroom is not always "cold".
18. As the owner, I want to choose the open time, or keep the seasonal default, so that the warning fits how my house is used.
19. As the owner, I want to leave out an interior door or a contact I do not care about, so that a bedroom door open at night never shows as wasted heat.
20. As the owner, I want no red or green on the wallpaper for these marks, so that the page keeps the panel's calm look.
21. As the owner, I want all of it to be display only, so that the panel still switches nothing by itself and needs no new automation or helper.
22. As an adopter in a house in °F, I want the defaults in °F, so that I do not have to write them.
23. As an adopter whose thermostats report humidity, or whose rooms have a humidity sensor, I want those read, so that the panel does not need a purifier to know a room's humidity.
24. As an adopter with door contacts in rooms without a thermostat (an entrance, a hall), I want them judged against the whole house's heating, so that the front door counts in a house whose entrance has no thermostat.
25. As an adopter, I want each option documented in the README and the example config, with its default, so that I find it.
26. As a maintainer, I want one rule for "warmest and coolest" used by Climate's detail, Climate's marks and the Review, so that the three never disagree.
27. As a maintainer, I want the comfort judgement, the dew point and the open-time rule as pure functions in core, so that they are table-tested in Node.
28. As a maintainer, I want the readings of a room (humidity, battery) and the openings with the heating they belong to as provider reads, so that the next feature that asks reads the same answer.
29. As a maintainer, I want the bar to stay a pure function of the house, and the one thing that changes with the clock in its own element, so that no timer redraws the whole page.
30. As a maintainer, I want the full test house to read comfortable with every door closed, so that the new parts are off in it by default and a spec turns each on.
31. As a learner, I want the ADR to say why comfort ranges and not the room's own days, and why the headline wins the bar, so that the trade is on record.

## Implementation Decisions

### Fit to the v3 redesign (2026-12-07)

- **The bar.** Climate is a dashboard (spec 44, ADR 0047). Its bar is `climateBar(inputs, deps)` in `src/features/climate/dashboard.ts`, returned by `climateFeature.dashboard.header` in `src/features/climate/index.ts` and drawn by `<hp-dashboard-pane>` (`src/shell/dashboard-pane.ts`) as `<hp-header-bar>` (`src/ui/header-bar.ts`). The headline is the bar's `sub` (Air, Weather, Network and the Review already fill it). The kit hides the sub-line under 420 px of bar width (`src/ui/header-bar.element.css`, "under 420 px the sub-line goes"), so a phone does not show the headline; its tiles still carry the marks. The kit is not changed for the sub-line.
- **The pill.** The bar's `pills` (`HeaderBarView.pills`, a template of the subject's own element with `slot="chips"`, like Lights' `<hp-lights-all-off>` in `src/features/lights/all-off.ts`) holds the opening pill, `<hp-climate-opening>`, which has its own store controller and a `TickController` (`src/ui/controllers/tick.ts`) of 30 seconds. The bar's `header` stays a pure function of the house: it never reads the clock.
- **The tiles.** A room's tile on the Climate page is `<hp-climate-item which="room">` (`src/features/climate/climate-item.ts`) drawing `<hp-climate-tile>` (`climate-tile.ts`) over `climateTileModel` (`tile-model.ts`) over a `ClimateItem` (`items.ts`) over `<hp-device-tile>` (`src/ui/device-tile.ts`). The marks are a new kit field, `TileModel.marks`, drawn in the tile's head beside the existing `aside` slot; the humidity and dew point are the kit's existing `line`. A room view's thermostat tile (`<hp-climate-room>`, `climate-room.ts`) is not changed: marks compare the rooms of the Climate page.
- **The anomaly notes** (spec 37) are `ClimateItem.note`, read by `ClimateNotes` (`notes-loader.ts`) over `roomNotes` (`notes.ts`), drawn as the kit's tile `note`. Unchanged.
- **Material** draws the same words: the sub-line, the pill and the marks are text; the battery mark uses `--warn` in both designs.
- **The editor.** Every new option gets a field descriptor in `src/core/config-fields.ts` (spec 42, ADR 0055) in the `house` section beside `anomaly_notes`, with `houseSettings.comfort.*.label` and `.help` in `src/core/i18n/en.ts` and `fr.ts`.
- **Docs.** `docs/design.md` gains "Climate at a glance" (the headline, the pill, the marks: their words, inks and places), its "The device tile" section the `marks` field; `README.md` and `examples/configuration.yaml` the `comfort:` block.

### The decision this spec records (ADR 0073)

**Climate is judged against comfort ranges in the bar, against its own days on the tiles.** Two judgements of a room's climate exist side by side and never merge:

- **Comfort ranges** (this spec): is the room, now, inside the ranges the household considers comfortable? Fixed numbers with defaults, the same for every room, answered at once from the states. It speaks in the bar's sub-line, one sentence for the house.
- **Anomaly notes** (spec 37, ADR 0059): did the room, yesterday, stand out from its own thirty days? Answered from the recorder. It speaks on the room's tile and in its sheet.

The headline wins the bar; a note never goes to the bar; a note keeps its tile. Consequences: a room that is always dry is "dry" every day in the bar and never a note; a room 2° colder than usual but still at 20° is a note and not in the bar. The rejected alternatives: a single "attention" line ranking both (a note is about yesterday, a headline about now: a ranked mix would say yesterday's news over today's); judging comfort against the room's typical day (a room that is always too dry would never be said, which is the problem); a headline per room on each tile (the tile already has its line, its note and now its marks).

The ADR also records two smaller rules: **one ranking rule** (`extremes` in `src/core/extremes.ts`) for the warmest and coolest everywhere, the lowest only when two or more read; and **the clock lives in the pill**, not in the bar (the bar is drawn again on each change of state, the pill every 30 seconds).

### Comfort ranges and the judgement (core)

- New `src/core/comfort.ts` (pure, no DOM, no clock, no `hass`):
  - `COMFORT_DEFAULTS`: temperature `{'°C': [19, 25], '°F': [66, 77]}`, humidity `[35, 60]`.
  - `comfortRanges(comfort, unit)`: the resolved ranges, each end the config's when written, else the unit's default; a pair whose low is not under its high falls back to the default pair.
  - `judgeRoom({temperature, humidity}, ranges, unit)`: `null` when inside every range it can judge, else `{kind: 'cold' | 'warm' | 'humid' | 'dry', value, severity}`. A reading inside its range counts as comfortable, ends included. The severity of a temperature is the degrees outside the range over one degree (`1` in °C, `1.8` in °F); of a humidity, the points outside over five. The larger wins for the room.
  - `comfortHeadline(rooms, ranges, unit)`: the room with the largest severity (ties: the first in the config's order), and how many others are out; `{room: null}` when every room that reads is comfortable; `null` when no room reads a temperature.
  - `dewPoint(temperature, humidity, unit)`: the Magnus formula with `a = 17.62`, `b = 243.12 °C` (`γ = ln(RH/100) + aT/(b+T)`, `Td = bγ/(a−γ)`), the temperature converted to °C and the result back to the house's unit; `null` for a humidity outside (0, 100] or a missing reading.
  - `openTimeMs(openMinutes, outside, unit)`: the config's minutes when written; else 3 minutes at or below 0 °C (32 °F) outside, 5 at or below 10 °C (50 °F), 10 above, and 5 when the outside does not read.
- The house's unit is Home Assistant's `hass.config.unit_system.temperature`: `PanelHass.config` (`src/core/hass.ts`) gains `unit_system?: {temperature?: string}`, and a house that says `°F` is in °F, any other in °C. The readings are compared as Home Assistant sends them (the panel converts nothing elsewhere either).

### One ranking rule (core)

- New `src/core/extremes.ts`: `extremes<T>(items, read: (item: T) => number | null): {highest: T | null; lowest: T | null}`. The highest is the first of equals in the list's order, the lowest the last of equals; `lowest` is `null` when fewer than two items read. Pattern: one rule in core, the Review and Climate call it (ADR 0025's "a reading two features need" applied to a rule).
- `reviewIndoor` (`src/features/review/indoor.ts`) and `houseHead` (`src/features/climate/model.ts`) call it, with their own reading (the month's median, the temperature now). A one-room house's Climate detail then shows a dash for Coolest, as the Review already says one room.

### A room's other readings (provider)

- New `src/providers/room-readings.ts`: `roomReadings(states, registries, rooms, batteryLow)` returns, by room key, `{humidity, humidityIds, battery, batteryId, batteryLow}`:
  - **Humidity**: the thermostat's `current_humidity` attribute; else the mean of the Mila purifiers in the thermostat's area (`milaRooms` and `humidityIn`, `src/providers/mila.ts`, as the Air tab and the Review read it); else the mean of the visible, primary `sensor.*` of `device_class: humidity` in that area (registry's `areaOf`, `isHidden`, no `entity_category`). `null` with none.
  - **Battery**: a `sensor.*` of `device_class: battery` on the thermostat's device (the sibling rule of `doorMotionSensors`), else the thermostat's `battery_level` attribute; `null` with none. Low is at or under `config.devices.batteryLow`, compared before rounding (spec 31's rule).
- `readClimate` (`src/features/climate/inputs.ts`) gains `readings` (that map) and `unit`, and `climateOf` passes the house's unit. `climateIds` (`ids.ts`) adds the readings' ids, read from the memoised inputs so the list stays cheap.

### Openings and the heating they belong to (provider)

- New `src/providers/openings.ts`: `openings(states, registries, config, climate)`: every sensor of `doorMotionSensors` whose `deviceClass` is `door`, `window` or `opening` (not `garage_door`) and that `comfort.ignore` does not name, each with `heated: boolean`:
  - Its area has a thermostat of the config's rooms or the heat pump: heated while one of those in its area heats (a room's `RoomPower.heating`, the panel's one rule: `hvac_action: heating` or more than 50 W; the heat pump's `hvac_action: heating`).
  - It has no area, or its area has none of them: heated while anything in the house heats.
- `openingFact(openings, now, openMs)` (pure, same module): the longest-open opening that is heated, open and available for `openMs` or more, with how many others are too: `{kind: 'open', sensor, since, others}`; else, when no counted opening is open and the latest one closed less than ten minutes ago while its heating runs now: `{kind: 'closed', sensor, at}`; else `null`. An unavailable contact never counts.

### The headline in the bar

- `climateBar` adds `sub: comfortLine(inputs, deps)` when the headline is not `null`. Words: `climate.headline.room` and `climate.headline.comfortable` (see Ticket 3). The value is `temperatureFigure` with `°` for a temperature and `climate.percent` for a humidity.
- The bar's existing chips, range and `covers` are unchanged.

### The opening pill

- `<hp-climate-opening slot="chips">`, `src/features/climate/opening-pill.ts`, in `climateBar`'s `pills`: a `StoreController` on the openings' ids and `climateIds`, a 30-second `TickController` while connected, `openingFact` and its words (`climate.opening.open`, `climate.opening.closed`). It draws the kit's chip (`chipsView`, `src/ui/card-parts.ts`) with the `door` icon, or nothing. While open too long the icon is in `--warn`; the text stays `--fg`. It is not a button and not a live region.

### The marks

- `src/features/climate/marks.ts`: `climateMarks(inputs, batteryLow)`: by room key, the marks `warmest`, `coolest` (by temperature), `humid`, `dry` (by humidity), each through `extremes`, given only when the highest and lowest differ; and `battery` when the room's thermostat battery is low.
- The kit's `TileModel` gains `marks?: readonly {text: string; tone?: 'warn'}[]`; `<hp-device-tile>` draws them in the head before the `aside` slot as small text pills (the kit's glass well, `--fg2` text; `--warn` for a `warn` one), wrapping, at most two lines; the tile's accessible name says them after the state. No other tile passes marks, so every other tile is unchanged.
- `ClimateItemsDeps` gains `marks?: true`; with it, a room's `ClimateItem` gains `marks` (worded) and `line` ("38% · dew point 5.6°", or "38%" when the dew point cannot be computed, or none without humidity), and `climateTileModel` passes them on. Only `<hp-climate-item>` asks for them.

### The config

```yaml
comfort:
  temperature_low: 19 # in the house's unit; default 19 (°C) or 66 (°F)
  temperature_high: 25 # default 25 (°C) or 77 (°F)
  humidity_low: 35 # percent; default 35
  humidity_high: 60 # default 60
  open_minutes: 5 # 1 to 60; default by the season: 3, 5 or 10 by the outside temperature
  ignore: [binary_sensor.bedroom_door] # contacts never counted as an opening
```

`ResolvedConfig.comfort: {temperatureLow, temperatureHigh, humidityLow, humidityHigh, openMinutes: number | null; ignore: string[]}`. The checker reports a pair written with its low not under its high, a humidity outside 0 to 100, and `open_minutes` outside 1 to 60.

### The test houses

- `test/houses/full.mjs`: `climate.bedroom` gains `current_humidity: 47`, and `climate.office` gains `battery_level: 64` (an attribute, so the batteries list and Home's battery tile do not change). The office already reads 38 % from its purifier. Every room reads between 20.0 and 21.2 °C, so the full house is comfortable; the front door is closed an hour ago, so no pill.
- The bare test house has no thermostat, so no Climate tab.

### Performance, by construction

- The readings and the openings are read once per change of `hass`, inside `climateOf`'s memo. The pill draws every 30 seconds on the Climate page only. The bar is not drawn more often than today.

## Testing Decisions

A good test states what a person reads (the bar says "Bedroom is humid, 64%", the pill says "Front door open 12 min while the heat runs", the bedroom's tile says Most humid), never how the element builds it. The seams of ADR 0005:

- **Pure functions (Vitest).** `test/unit/core/comfort.test.ts`: the ranges (defaults per unit, one end written, a bad pair), `judgeRoom` at both ends of each range, the severity order, `comfortHeadline`'s tie and count, `dewPoint` against published values (20 °C at 50 % is 9.3 °C; 68 °F at 50 % is 48.7 °F), `openTimeMs` at each boundary. `test/unit/core/extremes.test.ts`. `test/unit/providers/room-readings.test.ts` and `test/unit/providers/openings.test.ts` over literal states. `test/unit/features/climate/marks.test.ts`, and new cases in `dashboard.test.ts`, `items.test.ts`, `tile-model.test.ts`, `model.test.ts`; `test/unit/review/indoor.test.ts` unchanged and passing; `test/unit/ui/device-tile-view.test.ts` ("marks"); `test/unit/config.test.ts`, `config-fields.test.ts`. 100 percent statements on the new core and provider modules.
- **The hass boundary (Playwright over the harness).** `test/e2e/climate.spec.ts`: the full house's bar says "The house is comfortable."; `setState` of `climate.bedroom` to `current_humidity: 64` makes it "Bedroom is humid, 64%"; the front door opened 12 minutes ago (`setStateSince`) shows the pill, closing it shows "Last door closed …" and ten minutes later (`clock.fastForward`) nothing; the marks and the line on the tiles; the office battery at 15 shows its mark. French in one test.
- **Baselines (the visual project).** The Climate page's tablet and phone baselines are re-recorded once, for the sub-line and the marks; one new baseline with the pill open. Every other baseline MUST stay identical: room views, Home, the batteries, the Review.

## Out of Scope

- Any notification, Status check, smart-stack card or sound for a door open while heating.
- Turning anything off (the heating, a thermostat) when a door is open.
- Comfort ranges per room, CO₂ in the headline (the Air tab owns air quality), or the heat pump's area judged as a room.
- Humidity and dew point on a room view's thermostat tile, or in Climate's detail sheet.
- A history of openings (how long it was open before it closed).
- Converting °C to °F anywhere the panel does not already.

## Further Notes

- The ranges' defaults: 19 to 25 °C is the usual winter-to-summer comfort band for a home (around ASHRAE 55's operative ranges); 35 to 60 % keeps both dry skin and condensation away. 66 to 77 °F is the same band rounded.
- The open time by season: a door open 3 minutes at −10 °C costs more than one open 10 minutes in May.
- The owner's ticket checks the ranges and which doors pair with which heating on the real wall tablet; any change is a config line, not code.
