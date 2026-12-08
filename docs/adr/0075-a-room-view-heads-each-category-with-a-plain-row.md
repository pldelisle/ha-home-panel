# 0075: A room view heads each category with a plain row, never a card around it

Status: accepted (2026-12-08)

## Context

A room view (spec 44, Dashboards 13) was one grid of the room's items with no headings. Most subjects list their tiles as items (the lights, the speaker, the thermostat, the devices), so they stood bare on the background. The subjects with no items of their own were drawn as one block each, and Security's block drew its cameras and its door and motion sensors as glass cards with a title and a count inside. The same room therefore had two looks: tiles in a titled card, and tiles with no title at all. The owner asked for one look, as in a phone-first dashboard he likes: a category title above the category's elements, with a short summary at the end of the row, and no container.

## Decision

- **Every category of a room has a heading row, drawn by the room's page.** A category is the slot of an item (`RoomSlot`: Lights, Media, Climate with its chart, Devices, Scenes, Sensors) or a subject's block (Air). `room-sections.ts` says which category each key is in and where a heading goes: before the first item of each run of one category. An item an admin added from the library continues the run before it; a category the arrangement splits is headed again where it starts over.
- **The heading is a title, not an item.** It is a child of the grid with no `data-key` (`RegistryPane.titles`), so it is never lifted, given a control or counted, and it follows the item it stands before, as Home's Rooms title does.
- **A subject words its own summary.** `RoomPart.summary` gives the words at the end of the row ("1 of 5 on" for Lights); a subject with none falls back to its `reading` (Climate's temperature, Air's humidity).
- **A part that draws its own categories says so.** `RoomPart.headed` (Security) means the page draws no heading over its block; its rows and cards (Alarm, Locks, Cameras, Doors & motion) take the same heading look and lose their card (`plain` on `<hp-camera-card>` and `<hp-sensor-card>`, the `--hp-row-heading-*` hooks for the device rows).
- **The chart follows the thermostat.** `ROOM_SLOTS` puts `chart` right after `climate`, so Climate is one run under one heading.
- The Air block's button to the whole detail is gone: it took a row for nothing, and the Air tab and Home's Air tile open the same sheet.

Pattern: a pure function over the descriptors (functional core) decides the headings, and a template-method hook on the grid draws them; each subject words its own summary, as it words its reading (ADR 0039).

## Consequences

- The room reads as a list of categories on both the phone and the tablet. On a tablet a category whose tiles do not fill a row leaves the rest of the row empty: a heading starts a row.
- A saved room layout keeps its order; its headings follow it.
- Only room views change. Home and the dashboards (every other pane) keep their cards.

Rejected:

- **Headings as items an admin can move**: a heading moved away from its tiles would name nothing.
- **A card around every category** (the other way to make it consistent): the owner wants the background between the categories.
