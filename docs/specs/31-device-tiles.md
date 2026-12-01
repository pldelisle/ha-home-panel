# Spec 31: Every kind of device. Locks, covers, switches, fans, vacuums, the alarm, timers, batteries, the calendar and the to-do list, each as a device tile in its room

Parent: [v3-parity-plan-2026-11-30.md](../v3-parity-plan-2026-11-30.md), phase 1. Issue: #641.
Recipe: [27 Network](27-network.md) for a provider and a model per kind, "Anatomy of a feature" in [architecture.md](../architecture.md), and [ADR 0039](../adr/0039-room-views.md) for a subject's room part.
Depends on: the device tile of [30 Design refresh](30-design-refresh.md) (its ticket A4) for the tickets that draw. The pure tickets (kinds, commands, the test house) depend on nothing.
Blocks: arranging and custom pages (plan phase 3), which arrange these tiles.
Ships as: the pull requests of "The moves", one per ticket; the visible ones are minor releases, the pure ones patch releases in which nothing visible changes.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

The panel shows what its author's house has: lights, thermostats, a heat pump, purifiers, cameras, door and motion sensors, speakers, a television, a car and a charger. A house with a smart lock, a garage door, blinds, a robot vacuum, an alarm panel or a plug on a lamp gets nothing for them: the device is in Home Assistant, its room view exists, and the tile is missing. The feature list counts this as the widest gap with the reference dashboard (rows G-30 to G-52: twenty-one official widgets, of which the panel covers nine).

The gap is also the cheapest to close. Each kind is a few entities with a small state machine and two or three services, the panel already has the pattern (a provider below the features, a model, a room part), and spec 30 gives every kind the same tile. What is missing is the list of kinds, the rule for which entities count, and the wording of each state.

## Solution

A household that adds a device to Home Assistant and gives it an area sees it in that room's view, as a tile that says what it is and what it is doing, and that does the obvious thing on a tap.

- **One rule for what counts.** An entity is shown when its domain is one of the kinds below, it is not hidden or disabled in Home Assistant, it is not a configuration or diagnostic entity, and no other subject of the panel already reads it (the charger's switch, the car's lock, a purifier's fan and the Adaptive Lighting switches stay where they are). A device with several entities of one kind is one tile per entity, named by the name resolver.
- **A tile per kind**, drawn with `<hp-device-tile>`:

| Kind             | Domain                              | The tile says                                                             | A tap                                                         | In the sheet                                                               |
| ---------------- | ----------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Lock             | `lock`                              | Locked, Unlocked, Locking, Unlocking, Jammed                              | Locks at once; asks before it unlocks                         | Lock, Unlock, Open the latch when the lock has one, the battery            |
| Cover            | `cover`                             | Open, Closed, Opening, Closing, or the position (40 % open)               | Opens or closes; asks before it opens a garage door or a gate | Open, Stop, Close, a position slider, a tilt slider when the cover has one |
| Switch or outlet | `switch`, `input_boolean`           | On, Off, and the power drawn when the device has a power sensor           | Turns on or off                                               | Nothing more; no sheet                                                     |
| Fan              | `fan`                               | Off, or the speed (60 %)                                                  | Turns on or off; a slide sets the speed                       | Speed, the preset modes, oscillation, direction                            |
| Vacuum           | `vacuum`                            | Docked, Cleaning, Returning, Paused, Error, and the battery               | Opens the sheet                                               | Start, Pause, Return to the dock, Locate, the fan speed                    |
| Alarm            | `alarm_control_panel`               | Disarmed, Armed home, Armed away, Armed night, Arming, Pending, Triggered | Opens the sheet                                               | The modes the panel supports, and a keypad when it asks for a code         |
| Humidifier       | `humidifier`                        | Off, or the target (45 %) and the room's humidity                         | Turns on or off; a slide sets the target                      | The target, the modes                                                      |
| Water heater     | `water_heater`                      | The temperature and the mode                                              | Opens the sheet                                               | The target, the mode, Away                                                 |
| Valve            | `valve`                             | Open, Closed                                                              | Asks, then opens or closes                                    | Open, Close, the position                                                  |
| Timer            | `timer`                             | Idle, or the time left, counting down                                     | Starts or pauses                                              | Start, Pause, Cancel, Finish                                               |
| Battery          | `sensor` of class `battery`         | Shown only when low (20 % or less), as one tile for the house             | Opens the list                                                | Every battery, lowest first                                                |
| Leak             | `binary_sensor` of class `moisture` | Dry, or Leak with the attention glow                                      | Nothing                                                       | Nothing                                                                    |
| Calendar         | `calendar`                          | Today's next event and the count after it                                 | Opens the agenda                                              | Today and the next six days, by calendar                                   |
| To-do            | `todo`                              | The number of items left, and the first                                   | Opens the list                                                | Check an item, add one                                                     |

- **Where a tile shows.** In its room's view, under a heading of its subject. The lock, the alarm, the leak sensors and the garage door also show in Security, which is where the household looks before leaving. The calendar and the to-do list show on Home. Everything with no area, and every kind at once, shows in a new **Devices** section, grouped by room and then by kind; a house whose every device has another home never sees it.
- **A sensitive action asks.** Unlocking, opening a garage door or a gate, opening a valve and disarming draw the kit's confirmation (ADR 0036) with the device's name and the action as the button. Locking, closing and arming do not ask. The config MAY turn the question off per entity.
- **A pinned sensor.** Any sensor MAY be pinned from the config as a figure tile on Home or in a room (`pins: [{entity: sensor.x, room: office}]`): its name, its value and its unit, with a 24-hour sparkline when it is numeric.
- **Lights get colour.** The light sheet gains a colour row for lights that support it: eight swatches and a wheel. This is the one change to an existing subject, and it is here because it is the last control the reference dashboard's light widget has that the panel's does not.
- **The author's house gains** its calendars and to-do lists on Home, the charger's and the car's locks where they already are, and nothing else: it has none of the other kinds today. The test house gains one of each, so every tile has a baseline.

## User Stories

1. As a person leaving the house, I want the front door's lock on the Security pane, so that I see it is locked without opening another app.
2. As a person at the door, I want one tap to lock and a question before unlocking, so that a brushed screen never opens the house.
3. As a person in the garage, I want the garage door's tile to say Opening and then Open, so that I know the tap was heard.
4. As a person with blinds, I want to slide a blind's tile to a position, so that I do not open a sheet for the commonest change.
5. As a person with a lamp on a plug, I want it in its room beside the lights, so that the room view is the whole room.
6. As a person with a ceiling fan, I want its speed on the tile and a slide to change it.
7. As a person with a robot vacuum, I want to start it and send it home from the panel, and to see when it is stuck.
8. As a person with an alarm, I want to arm it for the night from the wall tablet, and to be asked for the code when the alarm asks for one.
9. As a person with a water sensor under the sink, I want a leak to take the attention glow on Home and on Security, so that it is never one tile among many.
10. As a person with battery sensors, I want to hear about a battery only when it is low.
11. As a person cooking, I want a timer's countdown on its tile, to the second, without the panel asking the server every second.
12. As a person planning the day, I want today's events on Home and the week one tap away.
13. As a person with a shopping list, I want to check an item and add one from the wall.
14. As a person with a sensor the panel has no place for, I want to pin it as a figure, so that I do not wait for a subject to be written.
15. As a person with colour lights, I want to choose a colour from the light's sheet.
16. As a person whose device is offline, I want its tile to say Unavailable and to refuse the tap, so that I do not think it acted.
17. As a French-speaking person, I want every state in French, in the form the device's kind calls for (Verrouillée, Ouvert).
18. As a person using a screen reader, I want each tile's name, kind and state read as one phrase, and each sheet's controls reachable by keyboard.
19. As a person who installs the panel in another house, I want my devices to appear with no configuration, and one option to hide what I do not want.
20. As the maintainer, I want one provider that decides which entities count, so that "is this switch already the charger's" has one answer.
21. As the maintainer, I want each kind's state machine as a pure function with a table test, so that a new Home Assistant state is one row.

## Implementation Decisions

### What counts: one provider

- `src/providers/entity-kinds.ts` reads the states and the registries and returns, per kind, the entities that count, each with its area, its device and its name owner. It is the only place that knows the rule in the Solution.
- **Claimed entities.** Each existing provider that reads a `switch`, `lock`, `fan`, `cover`, `sensor` or `binary_sensor` exports the ids it reads (`claimed(states, registries, config)`: the config, because several providers find their entities by its keys); `entity-kinds` subtracts their union with what the config gives another subject (the Home modes and scenes, the light links' switches, the Away switch, the heat pump). The list of claims is `CLAIMS` in `entity-kinds.ts`. A new subject that reads such an entity adds itself to the list, and a test fails when an entity is drawn by two subjects in the test house.
- **Excluded by default:** entities with an `entity_category`, entities hidden or disabled, `switch` entities whose device has a `light` or `climate` entity (a relay behind a thermostat is not a lamp), and `input_boolean` helpers with no area.
- The config MAY list `devices.hide: [entity ids or globs]` and `devices.show: [entity ids]`; `show` wins over the defaults and never over `claimed`.

### A kind is a model, a set of commands and a room part

- For each kind, `src/features/devices/<kind>.ts` holds a pure `view(inputs, t) → DeviceTileModel` (the tile's `kind`, `name`, `state`, `tone`, `active`, `attention`, `level`, `object`, `unavailable`) and, where the kind has one, a `sheet(inputs, t)` model. Wording is a catalog key; a state Home Assistant adds later falls back to the raw state, sentence-cased, and logs once.
- Commands are data in the shape the kit's runner takes (ADR 0023): `lock.lock`, `lock.unlock`, `lock.open`, `cover.open_cover`, `cover.close_cover`, `cover.stop_cover`, `cover.set_cover_position`, `cover.set_cover_tilt_position`, `homeassistant.turn_on` and `turn_off` for switches and helpers, `fan.set_percentage`, `fan.set_preset_mode`, `fan.oscillate`, `vacuum.start`, `vacuum.pause`, `vacuum.return_to_base`, `vacuum.locate`, `vacuum.set_fan_speed`, `alarm_control_panel.alarm_arm_home`, `alarm_arm_away`, `alarm_arm_night`, `alarm_disarm`, `humidifier.set_humidity`, `humidifier.set_mode`, `water_heater.set_temperature`, `water_heater.set_operation_mode`, `valve.open_valve`, `valve.close_valve`, `timer.start`, `timer.pause`, `timer.cancel`, `timer.finish`, `todo.add_item`, `todo.update_item`. Each carries its optimistic state (Locking, Opening) and the hold that ends when the entity reports or after the kind's timeout (ten seconds, thirty for a cover).
- A control is offered only when the entity's `supported_features` says the service exists. A cover with no position has no slider; an alarm with no night mode has no Night.
- **One subject, Devices**, in the feature registry (`src/shell/features.ts`), after Media. Its descriptor is `available` when at least one entity counts and is not shown elsewhere; its room part lists the areas of every counted entity and draws them grouped by kind. Security's room part and pane read the lock, alarm, leak and garage models from the same modules; Home reads the calendar and to-do models. No second provider.
- The sheets are `<hp-sheet>` detail views asked for with a `SheetRequestEvent` (ADR 0021); the confirmations and the alarm's keypad are `<hp-dialog>` (ADR 0036).

### The kinds, in detail

- **Lock.** `jammed` is an attention state. `lock.open` (the latch) is shown only in the sheet and always asks. A lock that needs a code is asked for it in the confirmation; the code is never stored.
- **Cover.** The device class picks the object and the words: a `garage` or `gate` cover asks before opening and never slides; `blind`, `shade`, `curtain`, `shutter` and `awning` slide to a position; `door` and `window` covers show state only unless they support a service. `level` is the position.
- **Switch.** The object is the outlet unless the entity's device class or icon says otherwise. The power figure comes from a `sensor` of class `power` on the same device.
- **Vacuum.** `error` is an attention state and the tile says the error text when the entity gives one. Rooms and maps are out of scope.
- **Alarm.** `triggered` is the strongest attention state in the panel: the tile, the Security entry in the dock and the live pill take it. `code_arm_required` and `code_format` decide whether the keypad shows, and for which actions. The code goes to the service call and is never kept, logged or echoed in a toast.
- **Timer.** The tile counts down in the browser from `finishes_at` with the panel's clock; nothing is asked of the server each second. Reduce Motion keeps the count.
- **Battery.** Every battery counts, phones' battery sensors (`mobile_app`) and the door and motion sensors' included. Low is 20 % or less (compared before rounding), or a `binary_sensor` of class `battery` that is on. The house tile says how many are low and names the lowest. The threshold is `devices.battery_low` in the config, and the door tiles and the Status check use the same one.
- **Leak.** A wet sensor is an attention state on Home, Security and the live pill, and stays until the sensor is dry.
- **Calendar.** The existing provider (`src/providers/calendar.ts`) keeps today's reading for the smart stack. The agenda sheet asks `calendar/event` lists over the WebSocket API for the next seven days, once on open and when a calendar entity changes. Events are read only; creating one is out of scope.
- **To-do.** Items come from the `todo/item/list` subscription. Checking is `todo.update_item`; adding is one text field and `todo.add_item`. Due dates are shown, not edited. Reordering and deleting are out of scope.

### A pinned sensor

- `pins` in the config is a list of `{entity, room?, name?, icon?}`. With no `room`, the pin shows on Home after the device tiles. A numeric sensor draws a 24-hour sparkline from the statistics cache when it has statistics and none when it does not; the spline is the monotone one named in [what to borrow](../reference-what-to-borrow-2026-11-30.md).
- A pin never claims its entity: a pinned sensor that a subject also shows is shown twice, by choice.

### Light colour

- The light sheet gains a colour row when `supported_color_modes` holds a colour mode: eight swatches (the panel's warm white first) and a wheel that sends `light.turn_on` with `hs_color`. The row is hidden while Adaptive Lighting adapts the light's colour, with a line that says why and the switch that stops it.
- The tile's bulb already draws the light's real colour; nothing changes there.

### Strings

- Keys live under `devices.*`, one group per kind. French states agree with the kind's gender (la serrure est verrouillée, le store est ouvert), so a state key is per kind, never shared across kinds.

### The test house

- `test/houses/full.mjs` gains one of each kind with made-up names: a front-door lock with a latch, a jammed back-door lock, a garage door, two blinds (one with tilt), a plug with a power sensor, a ceiling fan, a vacuum (cleaning) and a second (error), an alarm that needs a code, a humidifier, a water heater, a valve, a running timer, four batteries (one low), two leak sensors, both dry (the leak's spec and tests make one wet), two calendars with a week of events, and two to-do lists.
- `test/houses/bare.mjs` keeps none, so the empty case stays tested: no Devices entry, no empty headings.

### The moves

The issues are #656 to #671, in the order of the table. B1 to B3 are pure and can start today; every other ticket draws and waits for spec 30's device tile (A4).

| Ticket | What it delivers                                                                                                                                  | Blocked by     | Visible |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------- |
| B1     | `entity-kinds` provider, `claimed` on the existing providers, the two-subjects test                                                               | None           | No      |
| B2     | The command data for every kind and the `supported_features` reader                                                                               | None           | No      |
| B3     | The test house's new devices                                                                                                                      | None           | No      |
| B4     | The tracer: the lock, end to end. The Devices subject and its room part, the lock's model, tile, sheet and confirmation, and the lock in Security | B1, B2, B3, A4 | Yes     |
| B5     | Covers, with the garage question and the position slide                                                                                           | B4             | Yes     |
| B6     | Switches, outlets with their power, and fans                                                                                                      | B4             | Yes     |
| B7     | The vacuum                                                                                                                                        | B4             | Yes     |
| B8     | The alarm panel and its keypad, with the triggered state in the dock and the live pill                                                            | B4             | Yes     |
| B9     | Humidifier, water heater and valve                                                                                                                | B4             | Yes     |
| B10    | Timers                                                                                                                                            | B4             | Yes     |
| B11    | Batteries and leak sensors, with the attention states on Home and Security                                                                        | B4             | Yes     |
| B12    | The calendar's agenda sheet and its tile on Home                                                                                                  | B4, A6         | Yes     |
| B13    | To-do lists                                                                                                                                       | B4, A6         | Yes     |
| B14    | Pinned sensors                                                                                                                                    | B4             | Yes     |
| B15    | Light colour                                                                                                                                      | A9             | Yes     |
| B16    | The Devices pane (every kind, by room) and the `devices.hide` and `devices.show` options, with the configuration reference                        | B5 to B11      | Yes     |

B5 to B11 are independent of one another once B4 has landed, and each is one kind in one pull request.

## Testing Decisions

- **Each kind's model is a table test** in Vitest: every Home Assistant state, with and without each supported feature, in English and French. No DOM.
- **`entity-kinds` is tested on the test houses**: the full house gives the expected ids per kind; the bare house gives none; an entity read by two subjects fails the run.
- **Commands** are tested as data (the call, the optimistic state, the timeout), and one Playwright test per kind taps the tile and reads the call the mock server received.
- **Confirmations**: a test per sensitive action that the service is not called before the named button, that Escape cancels, and that focus returns to the tile.
- **The alarm's code** is tested to be absent from the store, the toasts and the console after a call.
- **Baselines**: one room view of the full house per ticket, tablet and phone, light and dark, both designs, and each sheet once.
- **Accessibility**: axe on each sheet; the tile's accessible name is asserted per kind.
- **The personal-data scan** covers the new house: names in it are made up.

## Out of Scope

- Solar panels and home batteries: the Energy pane's flow already has their place, and they get their own spec when a house with them tests it.
- Vacuum maps and rooms, mower, siren, remote, lawn irrigation schedules, and the number, select and text helpers.
- Creating or editing calendar events; reordering, deleting or dating to-do items.
- Scenes and scripts as tiles (Home's scenes row and the Automations pane hold them).
- Camera tiles and media tiles: spec 30 redraws the existing ones.
- Arranging tiles, sizes chosen by the household and custom pages (plan phase 3).
- Settings on screen: `devices.*` and `pins` are config options until plan phase 2.
- Any automation or trigger. This spec shows and commands devices; it never reacts to them.

## Further Notes

- The lock is the tracer because it has every part in small: a state machine with transient states, an attention state, a sensitive action, a sheet, and two places it shows.
- A kind that the author's house does not have cannot be checked on a real device by the author. Each of B5 to B11 SHOULD name in its pull request what was checked against Home Assistant's demo integration, which has every kind.
- One question to settle before B4: whether Devices is a section of its own in the dock, or only a heading inside room views with the every-kind list under More. The spec assumes its own section, shown only when something would otherwise have no home.
