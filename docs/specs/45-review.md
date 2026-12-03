# Spec 45: Review. A tab that tells how the house did each month and each year: energy and what it cost, where it went, the weather against normal, the rooms, the heat pump and the car

Parent: [44 Every pane a dashboard](44-every-pane-a-dashboard.md) (the page this tab is), [40 Arrange and custom pages](40-arrange-and-pages.md) (its grid and edit mode).
Recipe: the statistics cache (ADR 0028), the power history's slices (`src/providers/power-history.ts`), the climate archive port (`src/core/archive-statistics.ts`, `src/providers/climate-archive.ts`), the AI Task port of Ask (ADR 0040, `generateData` in `src/core/api.ts`), the kit's header bar, hero card and chart card (spec 44).
Reference: an open-source monthly-report integration for Home Assistant (MIT licence; where to find it is in the project's notes, not in this public repository). It runs in Python on the server, writes one JSON report per month and draws them as full-screen slides. This spec takes **what it reports and how it computes it**, not its code, its look or its type; the look is ours.
Depends on: spec 44's dashboard pane (`dashboard` on the descriptor, Dashboards 3, merged) and the kit of Dashboards 2 (merged).
Issue: epic #856, tickets Review 1 to Review 18 = #838 to #855. Ships as: one pull request per ticket. The pure tickets (nothing visible) are patch releases and may merge at any time; the visible ones are minor releases of 3.x and land **after 3.0.0** (it waits for epic #785 and its baselines; a new tab before then would add screens to re-record).

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The panel answers "what is happening now" and "what happened today, this week, this month" one subject at a time: Energy's chart, Climate's heatmaps, the car's charging history. Nothing answers the question a household asks at the start of a month: **how did the house do last month, and is that more or less than usual?** Did we use more electricity than last October? What did it cost? Was it a cold month, or did we heat more than the weather explains? Where did the kilowatt-hours go: heating, the water heater, the car? Were the rooms comfortable? The figures are all in Home Assistant's long-term statistics, but nobody adds them up.

**The owner.** On 2026-12-02 the owner pointed at an open-source monthly report for Home Assistant and asked for "the same but integrated into our design system, in a dedicated tab".

**The maintainer.** The reference is a server-side integration: a scheduled job on the 1st reads the recorder and the energy dashboard's settings, writes a JSON document per month, and an HTTP view renders it. The panel has no server part (spec 42 keeps its settings in Home Assistant's system data, not in an integration). Everything the review needs is readable from the browser over the WebSocket API the panel already uses, and the panel already reads statistics through one cache, an outside weather archive through a port, and an AI Task through one door.

## Solution

**A new tab, Review** (French: **Bilan**), drawn as a dashboard (spec 44): a header bar, then a grid of glass cards, each a topic of the month, each opening a sheet with the full picture. Home Assistant computes nothing new: **the panel reads the long-term statistics when the tab is opened and computes the review in the browser** (ADR 0049, Review 1). There is no stored report, no job on the 1st and no server part.

**The header bar.** Badge and name ("Review"), the period as its sub-line ("October 2026"), and on the right a **period stepper** (‹ October 2026 ›: the previous and next month, the next one disabled on the current month) and a **Month / Year** segmented control. The tab opens on **the last complete month**; from the 1st to the 3rd of a month it says "new" with a dot on its dock entry until it is opened once on that device. The current month MAY be chosen and reads "so far" ("1 to 14 December").

**The cards** (items of the tab's page, keyed `review:<topic>`, arrangeable with spec 40's edit mode; a card whose source the house does not have is not drawn):

| Item                | Size (tablet) | On the card                                                                                                                      | In its sheet                                                                                                               | Drawn when                                                  |
| ------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `review:cover`      | `row`         | The month's name large, "How the house did", up to five key figures (used, cost, outside, inside, the car's km or water)         | About this review: the sources, what was left out and why, glitches skipped, setup issues, the privacy line                | Always                                                      |
| `review:summary`    | `row`         | "In short": two short paragraphs written by the household's AI Task from the panel's figures, labelled as written by AI          | The observations the text was written from                                                                                 | An AI Task entity is set (`review.summary` or `ask.entity`) |
| `review:power`      | `l`           | The headline ("The house used 21% more electricity than October last year"), the 13-month bars, used / from the grid / base load | Use per day (stacked: grid, solar used directly, battery; returned below the axis), every figure with its comparison       | An electricity source                                       |
| `review:costs`      | `w`           | What energy cost, against last year, the average price per kWh                                                                   | Bought, sold, gas, fixed costs, cost per day                                                                               | Cost statistics, or `review.tariff`                         |
| `review:devices`    | `l`           | "Where it went": the top uses as bars, the untracked rest                                                                        | Every use ranked, kWh, share and what it cost                                                                              | Energy dashboard devices, or the panel's power roles        |
| `review:rhythm`     | `w`           | The day's rhythm: average power per hour of day, the busiest hour                                                                | The same curve with last month's, the highest hour of import (and of export)                                               | An electricity source                                       |
| `review:weather`    | `l`           | Outside: the mean against normal ("1.4° colder than normal"), heating degree days                                                | Daily mean, low and high against the normal, precipitation, sunshine where known, degree days against normal and last year | An observed source (see "Weather")                          |
| `review:indoor`     | `l`           | Inside: the house's median temperature and humidity, the warmest and coolest room                                                | Each room: median, low, high, humidity and CO₂ where measured; hours above 1000 ppm                                        | Rooms with a temperature sensor                             |
| `review:heat-pump`  | `w`           | Its electricity, kWh per degree day, COP when the heat it delivered is measured                                                  | Per day against degree days                                                                                                | `review.heat_pump` is set                                   |
| `review:car`        | `w`           | km driven, kWh charged at home, kWh per 100 km                                                                                   | Charging sessions of the month, cost at home, against last year                                                            | An odometer (the car's) or a charger's energy               |
| `review:solar`      | `w`           | Produced, share used at home, sunshine against normal, peak power                                                                | Per day                                                                                                                    | Solar in the energy dashboard                               |
| `review:battery`    | `w`           | Charged, discharged, efficiency, cycles, what it was worth                                                                       | Per battery                                                                                                                | A battery in the energy dashboard                           |
| `review:water`      | `s`           | Water used against last year                                                                                                     | Per day                                                                                                                    | Water in the energy dashboard                               |
| `review:gas`        | `w`           | Gas used, per degree day; heating against hot water and cooking                                                                  | The day-against-degree-day scatter and its line                                                                            | Gas in the energy dashboard                                 |
| `review:figure:<n>` | `s`           | One of the household's own figures                                                                                               | Its per-day bars and the comparison                                                                                        | Listed under `review.figures`                               |

Phone: two columns, same order, `l` and `w` full width; wide: six columns, same order.

**Every figure is compared**: with the same month last year when the statistics reach that far, else with the mean of the twelve months before, and says which ("against October 2025", "against the 12-month average"). A card's large figure carries a 13-month bar strip (the month marked) where the statistics reach back. **Each card leads with one sentence** built by the panel from its main comparison, in the panel's words, never by a model.

**The year review.** With **Year**, the same cards show the year: January to December, or from the month in `review.year_start` (a heating season: 9 for September). Each card's figure is the year's total or mean, its strip is twelve bars, each beside last year's, and a running year says "so far" and compares with the same months of last year.

**The look is ours.** The kit's glass cards and type (design.md "Type and words"), the panel's chart (`<hp-chart>`) and the energy colours the Energy tab already uses for the same things. No serif display type, no full-screen slides, no fonts of the reference.

## Where the numbers come from

**One figure, one source** (design.md). A month's electricity is the same number on the Review tab and on the Energy tab's Month range for that month: both read the same meter through the same slices. A test holds them together (Review 5).

- **Electricity, solar, batteries, water, gas, costs: Home Assistant's energy dashboard first.** `energy/get_prefs` lists the grid's import and export statistics (with their cost and compensation statistics), solar, each battery's in and out, water, gas and the devices. The panel reads their hourly `sum`s for the month (from three hours before its start, so the first hour has a previous sum) and takes the differences per hour.
- **When the energy dashboard is not set up, the panel's own config**: the meter (`entities.energy`) as the grid's import; the power roles the Energy tab already adds up (the rooms' heating power, the water heater, the charger) as the uses, their hourly `mean` power read as kWh per hour, the rest being the meter less the uses. This is what this panel's own house runs on today.
- **Costs**: the energy dashboard's cost statistics, so a dynamic tariff is priced per hour. With none, an optional `review.tariff`: a price per kWh, an optional first block per day at another price (`first_kwh_per_day`, `first_price`: a two-tier residential rate), and a fixed amount per day or per month. A house with neither has no Costs card and its cover says so once.
- **Glitches**: a meter's step larger than `review.max_hour_kwh` (default 25) in one hour is skipped and counted in the About sheet; a meter that resets (a sum that drops) is read from its new start.
- **Indoor**: the rooms' temperature sensors (`rooms[].temp`), the humidity and CO₂ sensors the Air tab reads per room, each room's hourly `mean`; the house's figure is the median of the rooms.
- **Heat pump**: `review.heat_pump.energy` (one or more kWh sensors: the unit, a smart plug, the backup heater) and optional `review.heat_pump.heat` (the heat it delivered, for the COP).
- **Car**: the car's odometer (the Car tab's provider), the charger's energy at home (the Wallbox's, or `review.car.charger`), the sessions the Car tab already finds.
- **Weather** (Review 6): **Environment and Climate Change Canada first, for both the observed month and the normal** (owner, 2026-12-02: "normal weather: use Environnement Canada"). The month's observed daily mean, low, high and precipitation come from the climate archive the Weather tab already uses (`climate_station`, else the nearest station); the **normals** come from ECCC's climate normals (the `climate-normals` collection of `api.weather.gc.ca`: per station, per month, mean temperature, mean low and high, precipitation, heating degree days, and sunshine where the station measures it), for the same station, else the nearest station that has normals. The card names the station and the normals' period as ECCC gives it ("Normal 1981–2010, Example Airport"). Only outside Canada, or where no ECCC station answers, does the panel fall back to Open-Meteo (its archive for the observed days, its 1991–2020 means for the normal; it receives **the house's location rounded to 0.1°, about 10 km**, and the dates), and last to the outdoor temperature sensor (`entities.outT`) with no normal. `review.open_meteo: false` turns the fallback off. Heating degree days use a base of 18 °C (65 °F), unweighted; ECCC's own normal degree days (base 18 °C) are the normal.
- **Gas split** (Review 15): daily gas ≈ base + k × degree days, fitted on the month's days when the month has enough spread in degree days; the base is hot water and cooking, the rest heating. `review.gas_use: hot_water_only` makes all gas hot water and cooking.
- **Own figures** (Review 16): `review.figures` lists any statistic with a way to sum it up: `total`, `mean`, `max`, `min`, `hours_above` or `days_above` a `threshold`, or `runs` (the number of times it went above the threshold after being below for at least `gap_minutes`).

### What the configuration gains

```yaml
review:
  year_start: 1            # the month a year review starts (1 to 12)
  max_hour_kwh: 25         # a meter step above this in one hour is a glitch
  open_meteo: true         # the fallback outside Canada; false: none
  tariff:                  # only when the energy dashboard has no cost statistics
    price: 0.10            # per kWh, in the house's currency
    first_kwh_per_day: 40  # optional first block
    first_price: 0.08
    fixed_per_day: 0.50
  heat_pump:
    energy: [sensor.heat_pump_energy]
    heat: [sensor.heat_pump_heat_delivered]
  car:
    charger: sensor.charger_energy   # when the Car tab's charger is not the one
  gas_use: hot_water_only  # gas heats water and cooks only: no split
  summary:
    entity: ai_task.household        # default: ask.entity
    instructions: Keep it to two sentences.
  figures:
    - name: Dryer runs
      statistic: sensor.dryer_power
      how: runs
      threshold: 100
      icon: tumble-dryer
```

Every key is optional, checked by the config's checker with French messages, and edited on screen once spec 42's settings editor lists it.

## The summary written by AI (Review 17)

The panel computes **observations**: plain sentences with the figures and their comparisons ("Electricity used in the house: 928 kWh, 21% more than October 2025 (769 kWh)."). The household's AI Task (`ai_task.generate_data`, the port Ask uses) is asked to phrase two short paragraphs from them in the panel's language (Québec French for French), at most 100 words, picking the three or four most notable, **calculating nothing and adding no causes, advice or judgement**. Before the text is shown, the panel checks that **every number in it is one of the observations' numbers** (rounded either way); a text that fails is dropped and the card offers Try again. No entity id, no room name and no raw reading leaves the panel; the energy dashboard's device names do (they are the uses' names), and the About sheet says so.

A written summary is kept in Home Assistant's system data under `home_panel_review` (`{"2026-10": {"hash": …, "text": …, "lang": "fr", "at": …}}`) when the person is an admin, so the house's other screens show it without asking the model again; it is written again only when the observations' hash or the language changes. A person who is not an admin may ask for one; it is shown and not kept.

## User Stories

1. As a household member, I want a Review tab that opens on last month, so that I see how the house did without adding anything up.
2. As a household member, I want each figure compared with the same month last year, so that I know whether it is more or less than usual.
3. As a household member, I want one sentence at the top of each card ("The house used 21% more electricity than October last year"), so that I get the point without reading the chart.
4. As a household member, I want to know what the month's energy cost, even though the energy dashboard has no prices, so that the review talks money.
5. As a household member, I want to see where the kilowatt-hours went (heating, water heater, car, the rest), so that I know what to change.
6. As a household member, I want the month's weather against normal and the heating degree days, so that I can tell whether we heated more because it was colder.
7. As a household member, I want each room's temperature, humidity and CO₂ over the month, so that I know which rooms were uncomfortable.
8. As a household member, I want the heat pump's kWh per degree day and the car's kWh per 100 km, so that I see whether they are doing well.
9. As a household member, I want a year review with each month beside last year's, also for a heating season, so that I see the trend.
10. As a household member, I want to step back through earlier months, so that I can compare.
11. As a household member, I want a short written summary at the top, clearly labelled as written by AI and never with a number the panel did not compute.
12. As an admin in another house, I want the review to work from my energy dashboard with nothing to configure, including solar, batteries, water and gas.
13. As an admin, I want to add figures of my own (dryer runs, days the stove burned).
14. As an admin, I want to arrange the review's cards like any other page.
15. As a privacy-minded admin, I want to know what leaves the house (the rounded location to the weather archive, the figures to my AI Task) and to turn the weather archive off.
16. As a French-speaking household member, I want every word in French; as a keyboard or screen-reader user, each card is a named region and each chart has its figures in text.

## Implementation Decisions

- **ADR 0049: the review is computed in the browser, when the tab is opened, from the long-term statistics.** No integration, no stored reports, no job on the 1st; what the reference keeps per month as JSON the panel computes from the statistics each time (a month is one `recorder/statistics_during_period` read of its hourly sums plus one `month`-period read for the 13-month strips). Consequences: the review follows a change of the energy dashboard or the config at once; months older than the recorder's long-term statistics cannot be reviewed (the stepper stops at the first month with a meter row); there is no notification on the 1st (a household may write its own automation; the tab's "new" dot is the panel's part). It supersedes nothing.
- **The folder** `src/features/review/` is a feature like the others (ADR 0017): it imports the core, the providers and the kit, never the shell or another feature. Pure modules for the window, the meter, the comparisons, the topics' models and the observations; one loader (a reactive controller) per open period; humble elements.
- **The model is a document**: `ReviewMonth` (and `ReviewYear`), plain data like the reference's JSON (period, units, sources, notes, and one block per topic), built by `reviewMonth(reads, config, deps)` from the replies of the reads, so a fixture test can build a month without a browser. The cards and sheets word it; nothing else computes.
- **New API client methods**: `energyPrefs()` (`energy/get_prefs`, read into the panel's own `EnergySources` type at the edge) and `StatisticsPeriod` gains `week` and `month`. `systemData` gains the `home_panel_review` key (Review 17).
- **New provider reads**: `src/providers/climate-normals.ts` (ECCC's `climate-normals` collection, over the same injected `fetch` and station lookup as `climate-archive.ts`, kept on the device per station and version) for the normals; `src/providers/open-meteo.ts` as the fallback outside Canada (observed days and normals, location rounded to 0.1°, normals kept on the device). Both are wrapped `localStorage` reads that work without it.
- **The descriptor**: `reviewFeature` with `key: 'review'` (`FeatureKey` and `SubjectPageId` gain it), `phoneBar: false` (under More by default), `available` when an electricity source exists, a `dashboard` with the bar and `defaultLayout`, and `items` for the kinds above. The header bar's period stepper is a new optional part of `HeaderBarView` (`period?: {label, previous?, next?}`), so the kit draws it; the Month / Year control is its `ranges`.
- **Comparisons** are one pure function: `compare(value, history, kind)` gives `{against: 'last-year' | 'twelve-months', ref, delta, pct}` with "about the same" under 3 % (or 0.3° for a temperature), so a card and the observations say the same thing.
- **Strings**: every headline is an ICU message with `select` on the direction (more, less, same) and the reference ("than October last year", "than the 12-month average"); French with each. The month's name comes from the formatter, never a list.
- **Cost of the reads**: a month is at most a few dozen statistic ids by 747 hourly rows; the year review reads `month` rows only. The reads go through the statistics cache (a past month's start and end are stable, so a repeat is a hit).

### The moves

| Ticket           | What it delivers                                                                                                                                 | Blocked by   | Visible |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | ------- |
| Review 1 (#838)  | ADR 0049, the glossary (Review, Observation, Comparison, Degree day), design.md's "Review" section                                               | None         | No      |
| Review 2 (#839)  | The API client: `energyPrefs()`, `week` and `month` periods, the `EnergySources` type, fixtures                                                  | None         | No      |
| Review 3 (#840)  | The pure core: the period (month, year, so far, in the house's zone), the meter's hourly deltas with glitches and resets, `compare`, degree days | None         | No      |
| Review 4 (#841)  | The sources: `reviewSources(prefs, config, states)` from the energy dashboard, else the panel's config; the setup issues                         | 2            | No      |
| Review 5 (#842)  | The electricity, the uses and the costs of a month (`review.tariff` in the config), the rhythm; the one-source test against Energy               | 3, 4         | No      |
| Review 6 (#843)  | The weather: ECCC's normals and the archive's days, Open-Meteo as the fallback outside Canada, the sensor last                                   | 3            | No      |
| Review 7 (#844)  | The tracer: the tab, the bar with its period stepper and Month / Year, the cover and the electricity card and sheet, the loader                  | 5            | Yes     |
| Review 8 (#845)  | Costs and Where it went cards and sheets                                                                                                         | 7            | Yes     |
| Review 9 (#846)  | The day's rhythm card and sheet                                                                                                                  | 7            | Yes     |
| Review 10 (#847) | Weather card and sheet                                                                                                                           | 6, 7         | Yes     |
| Review 11 (#848) | Indoor card and sheet                                                                                                                            | 7            | Yes     |
| Review 12 (#849) | The year review: the `month` reads, twelve bars beside last year's, "so far", `review.year_start`                                                | 8, 9, 10, 11 | Yes     |
| Review 13 (#850) | Heat pump and car cards (`review.heat_pump`, `review.car`)                                                                                       | 10           | Yes     |
| Review 14 (#851) | Solar and battery cards (energy dashboard only)                                                                                                  | 8            | Yes     |
| Review 15 (#852) | Water and gas cards, the gas split                                                                                                               | 10           | Yes     |
| Review 16 (#853) | The household's own figures (`review.figures`)                                                                                                   | 7            | Yes     |
| Review 17 (#854) | In short: the observations, the AI Task, the number check, `home_panel_review`                                                                   | 12, 13       | Yes     |
| Review 18 (#855) | The About sheet, the "new" dot, the README's section and screenshots, the settings editor's fields (if spec 42 has landed)                       | 12 to 17     | Yes     |

Tickets 8 to 11 are independent of one another once the tracer has landed; so are 13 to 16.

## Testing Decisions

- **The pure core is table tests** (Vitest): month and year windows across a DST change and in a zone west and east of UTC; hourly deltas with a gap, a reset and a glitch; `compare` at the 3 % edge and for a temperature; degree days in °C and °F; the gas fit on a month with and without spread.
- **A fixture house's month**: recorded statistics replies (the record-fixture pattern) for a house on its own config (no energy dashboard: meter, rooms' power, water heater, charger, a tariff) and one on the energy dashboard (grid with cost, solar, a battery, water, gas, two devices). `reviewMonth` on each gives a document checked field by field; the empty house gives no tab.
- **One figure, one source**: the fixture month's used electricity equals the Energy tab's Month total for the same month.
- **Through the `hass` seam** in Playwright: the tab draws the bar and the cards in the default order on tablet and phone; the stepper moves the month and stops at the first and the current; Year changes every card; each card's tap opens its sheet with a chart first; axe passes; the bar is the page's heading.
- **The AI summary** with a stubbed `generateData`: a text with a number not in the observations is dropped; a kept text is written to system data by an admin and not by a member.
- **Nothing in `test/` names a real person, place or device**; no real coordinates.
- **Baselines**: the owner's rule stands (visual may be red until the next re-record).

## Out of Scope

- A server part: reports made on the 1st, stored JSON, notifications, an HTTP view, an admin-only option (the panel's own visibility rules apply).
- evcc and TeslaMate as car sources: they need a token or a URL the browser would hold and their servers' CORS; the car's odometer and the charger's energy cover the panel's houses. A later spec MAY add them.
- The gas split measured from a boiler's own status sensors (the reference adds helper sensors on the server for it).
- Weighted degree days and a configurable degree-day base (18 °C / 65 °F only).
- Printing, PDF or sharing a review.
- The reference's look: serif display type, full-screen slides, its colours and fonts.

## Further Notes

- **Licence.** The reference is MIT. Nothing is copied: the panel's modules are written in TypeScript from this spec. If a module ever ports a function's logic closely (the hourly deltas, the gas fit, the normals), its header MUST carry the reference's MIT notice (the copyright line and the permission notice), as `docs/reference-what-to-borrow-2026-11-30.md` says for the other reference.
- **Why ECCC first.** The owner asked for Environment Canada's normals (2026-12-02); its stations are the ones the Weather tab already reads, so the month's observed values and its normal come from the same place. Open-Meteo stays only for houses outside Canada (v3 targets other houses). ECCC's normals period is whatever its API serves (1981–2010 at the time of writing; the provider reads `FIRST_YEAR` and `LAST_YEAR` and never hard-codes it).
- **Asked on 2026-12-02**: "the same but integrated into our design system, in a dedicated tab". The topics are all the reference's except the ones under Out of Scope; solar, batteries, water and gas serve other houses (v3 targets them) and are drawn only where the energy dashboard has them.
