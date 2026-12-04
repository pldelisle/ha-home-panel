# Spec 38: Energy rings. Today's heating, water heater and car energy as three rings against the house's own typical day

Parent: none; idea 5 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #563.
Depends on: spec 37 (Anomaly notes, #562) for the typical day (`src/core/typical.ts`); Energy (spec 19), drawn as a dashboard (spec 44).
Blocks: nothing.
Ships as: one pull request for the tickets #608, #609, #610, #611 and #612. Decision: [ADR 0063](../adr/0063-a-rings-goal-is-the-houses-own-typical-day.md).

> Updated 2026-12-04 for v3: Energy is a dashboard of glass tiles with its details in sheets (spec 44), so the rings are a **Today** tile on the Energy dashboard (`energy:rings`, `w`, after the Right now hero and Hilo's tile), drawn with the glass recipe and the load colours `--c-heat`, `--c-wh` and `--c-ev` only (no red or green), and a tap opens the **rings' sheet** with the three rows. The phone uses the same tile and the same sheet. The tablet's side column and the phone's own tiles of the old pane are gone. ADR 0063.

## Parent

Idea 5 of `docs/ideas-what-apple-would-do.md` ("Energy rings"). It extends Energy (spec 19) and reads only what Energy's history already loads through the statistics cache (ADR 0028). It lands **after spec 37 (Anomaly notes)**, which defines the **typical day** as a pure core module; the rings' goals read that module and this spec adds nothing to it. One new ADR: "A ring's goal is the house's own typical day, and its drawing is pure geometry". To be committed as `docs/specs/38-energy-rings.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** Energy answers "how much" in kilowatt-hours, and a kilowatt-hour means little to most people in the house. "Heating: 12.4 kWh today" does not say whether today is a light day or a heavy one. The charts do say it, to someone who reads charts. Nobody can glance at the tablet from across the room and know how the day is going.

**The owner.** The owner does not want to set targets and maintain them through the seasons. A goal typed in October is wrong in January.

**The maintainer.** A new drawing on Energy must follow the pane's rule: the arithmetic is a pure function tested as data, the element only places it, and a state change that moves no figure redraws nothing.

## Solution

Energy's dashboard gains a tile, **Today**, with three concentric **energy rings** in the style of Apple's Fitness: heating outermost, the water heater in the middle, the car's charger innermost, each in the colour that use already has on every chart of the tab.

- A ring fills as the day goes: its arc is today's energy so far over the **typical day** for that use, the median of the last thirty complete days.
- Beside the rings, one row per use says it in words: "Heating · 12.4 kWh · 69 % of a typical day (18.0 kWh)".
- Past 100 % the ring laps itself: a second, darker arc starts over the first, and the row says "128 %".
- A use the house has no sensor for has no ring and no row. A house with none of the three has no card.
- Before enough history exists, a ring is its tinted track alone and its row says "12.4 kWh · typical day known after 7 days".

The tile is an item of Energy's dashboard (`energy:rings`, `w` by default, `s` allowed), placed after the Right now hero and Hilo's tile. It shows the rings and, where it is wide enough, a short line per ring ("Room heating 69 %"). A tap opens the **rings' sheet**: the rings drawn larger and the three rows. The phone uses the same tile (full width) and the same sheet.

The rings are display only. They carry no goal anyone set, no streak, no badge and no notification: a ring past 100 % is information, not a failure.

## User Stories

1. As a household member, I want three rings for heating, the water heater and the car, so that I see today's energy at a glance from across the room.
2. As a household member, I want each ring to fill as the day goes, so that the card is alive at noon and not only at midnight.
3. As a household member, I want each ring in the colour its use has on the charts, so that I learn one colour per use.
4. As a household member, I want a row per ring with the kilowatt-hours so far, so that the ring has its number.
5. As a household member, I want the row to give the percentage of a typical day, so that I do not estimate an arc.
6. As a household member, I want the typical day's own figure in the row, so that I know what 100 % is.
7. As a household member, I want a ring past 100 % to lap itself, so that a heavy day looks heavy and not merely full.
8. As a household member, I want a day twice the typical one or more to stop at two full laps, so that the drawing stays readable; the row still says the real percentage.
9. As a household member, I want a use with nothing today (the car not charged) to show its empty track and "0 kWh", so that the three rings keep their place.
10. As a household member, I want the car's ring measured against a typical charging day, so that one charge does not read 4,000 %.
11. As a household member, I want the rings as a tile of Energy's dashboard that opens a sheet with the rows, as the water heater's and Hilo's tiles do, on the tablet and on the phone.
12. As a household member, I want the tile to give the three percentages, so that I may not need to open it.
13. As a household member, I want the rings to move to a new value with a short sweep, and not at all under Reduce Motion, so that the card is calm.
14. As a household member, I want no celebration, streak or badge, so that the panel informs and does not nag.
15. As a French-speaking user, I want the card's title, rows and tile in French with the comma decimal («Chauffage · 12,4 kWh · 69 % d'une journée type (18,0 kWh)»), so that it reads like the rest of Energy.
16. As a keyboard user, I want the tile to be one button like its neighbours, and the sheet's rows to add no tab stop.
17. As a screen-reader user, I want the drawing hidden and the rows read as a list of three items, so that I get every figure a sighted person gets.
18. As a screen-reader user, I want the tile to have one name that includes the three percentages.
19. As a user of Larger text, I want the rows to wrap under the rings and never be cut.
20. As a user who cannot tell the three colours apart, I want each row to start with its use's name and each ring's order (outer to inner) to follow the rows (top to bottom), so that colour is never the only cue.
21. As the owner, I want the goal to be my house's own median day and never a number I maintain, so that it follows the season by itself.
22. As the owner, I want every figure computed by the panel from the recorder, so that nothing leaves the house.
23. As the owner, I want the card to be display only.
24. As the owner, I want the ring to say "typical day known after 7 days" before then, and never show a percentage of nothing.
25. As the owner, I want heating's ring in summer, when a typical day is zero, to say "No heating on a typical day" and draw its track alone.
26. As an adopter, I want only the rings my config has sensors for, so that a house with no charger has two rings.
27. As an adopter, I want no card when my house has none of the three, so that Energy looks as it does today.
28. As an adopter, I want no new config option to get the rings.
29. As a maintainer, I want the goals and today's figures as one pure function over the history Energy already loads, so that the card costs no recorder read.
30. As a maintainer, I want the drawing as pure geometry (radii, arc lengths, the second lap), so that every arc is a unit test and the template holds no arithmetic.
31. As a maintainer, I want the typical day taken from spec 37's core module, so that "typical" has one definition in the panel.
32. As a maintainer, I want a state change that moves no figure to mutate nothing in the card.
33. As a maintainer, I want the baselines that change named in the ticket: the Energy dashboard's baselines of the full house, re-recorded once; no other.

## Implementation Decisions

### The decision this spec records (new ADR)

**A ring's goal is the house's own typical day, and its drawing is pure geometry.** The ADR states:

- The goal is derived, never configured: the median of the use's last thirty complete days (spec 37's `typicalDay`), with a minimum of seven days. It moves with the season and needs no upkeep. The price: a ring cannot say "under budget", only "less than usual", and a house that wastes every day reads 100 %.
- Fitness's rings are a goal the wearer wants to close; here closing the ring is neither good nor bad. The tile therefore carries no reward and no warning colour (no red, no green: only the load colours), and the copy says "of a typical day".
- The drawing follows Energy's rule for the flow, the Sankey and the water heater's chart: a layout function returns numbers, an element places them.

The alternatives the ADR rejects: a goal in the config (upkeep, and wrong each season), the mean (one charging day or one cold day drags it), the same weekday's median (four samples), and the kit's small ring element stretched to three tracks (it is one ring around an icon, and stays that).

### The goals and today so far

Pattern: a pure function in the feature's functional core (Bernhardt), over the derived history and `now`.

- **Today so far** for a use is today's row of the daily energy Energy already derives (the day's mean power times the hours so far). It moves when the history reloads, at most every fifteen minutes and in practice with each new hour of statistics. That is the granularity of "as the day goes"; the spec does not add the current hour from live power.
- **The goal** for heating and the water heater is `typicalDay` over the thirty complete days before today (today and days with no row left out), minimum seven.
- **The car** is intermittent: most days are zero and their median is zero. Its goal is the median of the _charging days_ (a day of at least 0.5 kWh) among the last thirty, minimum three such days. The row says "of a typical charging day".
- A goal under 0.5 kWh is **no goal**: the ring is its track and the row says there is none on a typical day (heating in summer).
- The result is a closed type, so the element has no arithmetic and no missing-value branch:

```ts
type RingKey = 'heat' | 'wh' | 'ev';
type RingGoal =
  | {kind: 'typical'; kwh: number}          // the ring fills against it
  | {kind: 'learning'; days: number; needed: number}  // not enough reference days yet
  | {kind: 'none'};                         // a typical day is zero
interface RingReading { key: RingKey; today: number; goal: RingGoal }
```

- A use is present when the config names its sensor (for heating, at least one room's power sensor). Absent uses are not in the list; an empty list is no card.

### The geometry

Pattern: pure geometry behind a humble object (Meszaros), as the flow's layout is.

- A layout function takes the readings and returns, per ring: its radius (outermost first, a fixed gap between tracks), the track, the first lap's dash (`fraction × circumference`, with the 2 % minimum arc the kit's ring uses so a started day is visible), and, past 100 %, the second lap's dash (`fraction − 1`, clamped to one full lap). Numbers are rounded to one decimal so an unchanged value writes an unchanged attribute.
- The arcs start at twelve o'clock and run clockwise, with round caps. The second lap is the use's colour mixed toward the card's text colour, so it reads on both themes.
- The element binds those numbers as attributes of one SVG. The sweep is a CSS transition on the dash, removed under `prefers-reduced-motion`.

### The view model and the elements

- Energy's view model gains `rings`: present or not, the title, the geometry, and the rows already worded (name, kilowatt-hours, the percentage sentence or the learning or none sentence), plus the tile's line and its accessible name. Every word is a catalog key and every figure goes through the formatters.
- A new element, `<hp-energy-rings>`, draws the rings: the SVG (hidden from the accessibility tree) and the rows as a list; `short` draws the tile's short rows, `framed` the sheet's box (on an inner element, as the water heater's card does, so the lens backdrop reaches it).
- The dashboard: a new item kind `energy:rings` ("Today") in `kinds.ts`, drawn by `<hp-energy-item>` as a glass card (the flow card's recipe: a title row, the rings, the whole card one tap button), in `energyLayout` after the hero and Hilo's tile. A tap asks the sheet host for `energy.rings` (`RINGS_SHEET`), which `<hp-energy-pane>` draws with `<hp-energy-rings framed>`, only while it is open. The same on every shape.

### Performance by construction

- The readings are derived with the rest of the history, once per load. A render with the same history builds the same geometry; Lit writes no attribute.
- No new statistics window: the year of daily power Energy already asks holds the thirty days.
- The tile asks for no history and listens to no entity while the page is hidden behind another tab (the item's `active`).

## Testing Decisions

A good test states a day as numbers and reads back what a person sees: the percentage, the sentence, the arc's length. The two seams of ADR 0005:

- **Pure functions.** The readings: a normal day, a day past the goal, six reference days (learning), a summer month (none), the car with two and with three charging days, an outage day among the thirty, a house with no charger. The geometry: 0, 1 %, 50 %, 100 %, 128 %, 250 %, one to three rings. The model: every row in English and French as literals. Prior art: the unit tests of the flow's layout, the water heater's chart geometry and Energy's model.
- **The hass boundary.** End to end on both shapes: the tile with its three percentages, the sheet with three rows, the SVG staying the same node across two updates, zero mutations on an unrelated state change, no accessibility finding, Close. With the recorder empty: the learning rows. Prior art: Energy's end-to-end tests, which already do each of these for the flow and the two cards.
- **Screenshots.** The full house's Energy dashboard baselines (the four of `tabs.spec.ts` and any other that shows the page's first items) are re-recorded once, in the ticket that places the tile, and listed in its PR. The bare house's Energy baseline changes only if the bare house has one of the three sensors; the ticket says to check and to list it if so. New baselines cover the phone's sheet and the lap past 100 %.

## Out of Scope

- A pace marker ("by this hour on a typical day") on the ring: it needs thirty days of hourly rows, which no window holds.
- Adding the current hour from live power to "today so far".
- Rings on Home, the idle clock or the smart stack (the tile is an Energy item; a later spec may offer it to Home's library).
- Goals set by the household, budgets, dollars, streaks, awards and notifications.
- A ring for the rest of the home or the whole house.
- History of past days' rings.

## Further Notes

- The fake recorder's smooth daily curves give every use a goal in the full test house, so the tile appears there and the Energy dashboard's baselines move. That is the only planned change to an existing baseline in this spec.
- The rings do not set Hilo challenge days aside, as spec 37's notes do (owner's decision of 2026-11-22 for the notes): a goal is a median over thirty days of history Energy already holds, a challenge day moves it very little, and the card keeps its promise of no extra read. A challenge day's own ring fills as on any day.
- If the owner later wants the card on Home, the readings move from Energy's folder to a provider (ADR 0025); the shape above is written so that move is a file move.
