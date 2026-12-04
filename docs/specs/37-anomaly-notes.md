# Spec 37: Anomaly notes. One line on a tile when yesterday stood out from the series' own thirty days, computed by the panel from the recorder

Parent: none; idea 35 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #562.
Depends on: nothing open; it reads through the statistics cache (ADR 0028), the shared power history (ADR 0025), Energy (spec 19) and Climate (spec 20), both drawn as dashboards (spec 44).
Blocks: spec 38 (Energy rings, #563), whose ring goals read the typical day.
Ships as: one pull request for the tickets #589, #592, #596, #601 and #605. Decision: [ADR 0059](../adr/0059-a-note-is-a-robust-outlier-against-the-series-own-thirty-days.md).

> Updated 2026-12-04 for v3: Energy and Climate are dashboards of glass tiles with their details in sheets (spec 44), so a note sits **on the tile** that shows the series (the kit's device tile gains a `note` line) and **at the top of that tile's sheet** (a kit `<hp-note>`), instead of under a card, under the Energy detail's title or under a room's row in a list, which are gone. Heating and the rest of the home also have their own load tiles now (Room heating, Rest of home), so their notes go on those tiles and their sheets too; the history sheet keeps the two-line cap. ADR 0059.

## Parent

Idea 35 of `docs/ideas-what-apple-would-do.md` ("Anomaly notes"), built from rules: the panel computes every figure and writes every sentence from its catalogs, and no model is called. It follows no open spec: it reads through the statistics cache (ADR 0028), the shared power history (ADR 0025), Energy (spec 19) and Climate (spec 20), all of which exist. It lands **before spec 38 (Energy rings)**: this spec defines the **typical day** once, as a pure core module, and spec 38's ring goals read it. One new ADR: "A note is a robust outlier against the series' own thirty days". To be committed as `docs/specs/37-anomaly-notes.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The panel shows what every sensor reads and draws a year of energy, but it never says "this is unusual". A water heater that used half as much again as it normally does, or a bedroom that sat two degrees colder than its own month, is visible only to someone who opens a chart, remembers what last week looked like and compares by eye. Nobody does that every day, so a slow fault (a failing element, a window left ajar, a thermostat reset by its cloud) is found weeks late, on the bill.

**The owner.** The owner will not send the house's readings to a model for this, and does not need to: "more than usual" is arithmetic. But a naive rule (above the average plus something) cries wolf on every cold day and every laundry day, and a panel that cries wolf is read by nobody. The statistic has to be one the owner can state in a sentence and check by hand.

**The maintainer.** The comparison must cost nothing while the pane is hidden, read the recorder no more than the panes already do, and be a pure function a test calls with literal numbers.

## Solution

Once a day is complete, the panel compares it with the same series' own previous thirty days. Where yesterday **stands out**, one line, an **anomaly note**, appears on the tile that already shows that series and at the top of the sheet that tile opens, and stays until midnight:

- On the Water heater tile of Energy, and at the top of its sheet: "Used 3.1 kWh more than usual yesterday."
- On the Room heating and Rest of home tiles and their sheets, and at the top of the history sheet (at most two lines there, the furthest first): "Heating used 6 kWh more than usual yesterday, for a day this cold." and "The rest of the home used 2.4 kWh less than usual yesterday."
- On a room's thermostat tile on Climate (and on a room's own page), and under the title of its sheet: "1.8° colder than usual yesterday."

A note is display only. It has no button, sends no notification, lights no attention pill and changes no Status check. When nothing stands out, which is nearly every day, nothing is drawn and no space is kept.

"Usual" is the **typical day**: the median of the series over its **reference days**, the thirty complete days before the day judged. Yesterday stands out when it is far from that median both in the series' own terms (a robust score built on the median absolute deviation) and in plain terms (at least 1 kWh and a fifth of the typical day for energy, at least 1.5° for a room). Heating is compared only with reference days about as cold as yesterday was, so a cold snap is not an anomaly. A series that is zero on most days (the car's charger) is not judged at all, and neither is a series with fewer than fourteen reference days. A day with a Hilo challenge is set aside for every series: it gets no note, and it is never a reference day, because the house was asked to behave unusually that day.

The house's admin can turn the notes off with one config option. They are on by default.

## User Stories

1. As a household member, I want one line under the water heater's card when it used clearly more than usual yesterday, so that I notice a fault before the bill does.
2. As a household member, I want one line when it used clearly less than usual, so that a water heater that stopped heating is noticed too.
3. As a household member, I want the line to give the difference as a figure with its unit, so that "3.1 kWh more" tells me how much it matters.
4. As a household member, I want the line to say "yesterday", so that I know which day it is about.
5. As a household member, I want heating's note to say it already accounts for the cold, so that I do not dismiss it as "it was cold".
6. As a household member, I want no heating note on a day that was simply colder than the rest of the month, so that the notes are worth reading.
7. As a household member, I want a room's note under that room's row on Climate, so that I see which room it is without reading a name twice.
8. As a household member, I want a room's note to say colder or warmer and by how much, so that I can tell an open window from a heater stuck on.
9. As a household member, I want at most two notes under the Energy detail's title, the most unusual first, so that a strange day does not push the charts off the screen.
10. As a household member, I want nothing drawn and no gap left when nothing is unusual, so that the tab looks as it does today on a normal day.
11. As a household member, I want a note to stay all day and be gone the next, so that it never needs dismissing.
12. As a household member, I want the same note on the phone, in the water heater's sheet and under the detail's title, so that the phone is not a lesser panel.
13. As a household member, I want the note in the secondary text style with a small marker, not in red, so that it reads as an observation and not an alarm.
14. As a French-speaking user, I want every note in French, with the comma decimal and the catalog's words («Le chauffage a consommé 6 kWh de plus que d'habitude hier, pour une journée aussi froide.»), so that it reads like the rest of the panel.
15. As a French-speaking user, I want "colder" and "warmer" agreed with the sentence and not a translated fragment glued to a number, so that the line is a sentence.
16. As a keyboard user, I want the notes to add no tab stop, so that the tab order is the one I know.
17. As a screen-reader user, I want a note read as part of its card, after the card's own line, so that I hear it in context and not as a stray alert.
18. As a screen-reader user, I want the marker hidden from the accessibility tree and the sentence to stand alone, so that I am not read a decorative glyph.
19. As a user of Larger text, I want a note to wrap and never be cut, so that the figure is always readable.
20. As the owner, I want every figure computed by the panel from the recorder's long-term statistics, so that no reading leaves the house and no model can misstate one.
21. As the owner, I want the rule stated in one paragraph I can check with a spreadsheet, so that I trust a note when it appears.
22. As the owner, I want a floor in plain units under the statistical test, so that a series that is very steady does not produce a note for a tenth of a kilowatt-hour.
23. As the owner, I want the car's charging left out, so that every charging day is not "more than usual".
24. As the owner, I want heating judged only when the house has an outdoor temperature sensor, so that it is never judged without the weather.
25. As the owner, I want heating to say nothing when too few reference days were as cold as yesterday, so that the first cold day of the season is not an anomaly.
26. As the owner, I want a note to be display only, with no notification, no pill and no Status check, so that it cannot wake a phone.
27. As the owner, I want a day with missing statistics (a restart, a sensor offline) to be neither judged nor counted as a reference day, so that an outage is not read as a saving.
    27a. As the owner, I want a Hilo challenge day to get no note, so that pre-heating and a reduction I agreed to are not reported to me as anomalies.
    27b. As the owner, I want Hilo challenge days left out of the reference days, so that they do not shift what "usual" means.
    27c. As an adopter without Hilo, I want every day to count, with no extra read and no setting, so that the rule costs my house nothing.
28. As an adopter, I want no note at all until fourteen reference days exist, and no placeholder saying so, so that a new house is not told about its own short history.
29. As an adopter, I want notes only for the series my config names, so that a house with no water heater sensor simply has no water heater note.
30. As an adopter, I want one config option that turns every note off, so that I can decide the panel should not comment.
31. As an adopter, I want a config error when that option is not a boolean, as for every other option.
32. As a maintainer, I want the typical day as one pure core module (median, spread, the test), so that spec 38's rings and any later reader use the same definition.
33. As a maintainer, I want the judgement as a pure function from daily values to a note or nothing, so that every threshold is a unit test with literal numbers.
34. As a maintainer, I want Energy's notes computed from the daily rows its history already loads, so that they cost no extra recorder read beyond the outdoor temperature's.
35. As a maintainer, I want every new statistics window defined once, on a stable start, so that the shared cache answers a repeat.
36. As a maintainer, I want the notes computed when the history arrives and not on every state change, so that a light switching on does no statistics.
37. As a maintainer, I want the test houses to produce no note by default, so that every existing screenshot stays as it is.
38. As a maintainer, I want the test harness able to bend one day of one series, so that a note is shown in an end-to-end test without a second test house.

## Implementation Decisions

### The decision this spec records (new ADR)

**A note is a robust outlier against the series' own thirty days.** The ADR states the rule, why it is robust statistics and not a mean and a standard deviation (one earlier odd day would widen a standard deviation and hide the next one: Hampel's masking effect), and what it costs:

- The panel says "unusual for this house", never "too much". It has no notion of what a water heater should use.
- A slow drift over a month moves the median with it and is never flagged. That is a different detector and a different spec.
- A note is always a day late, because only a complete day is judged.
- A Hilo challenge day is invisible to the notes, in both directions: a real fault on that day is not reported until the next ordinary day.

The alternatives the ADR rejects: a mean and standard deviation (masking, and energy days are skewed), the same weekday only (four reference days in thirty are too few for any spread), a model reading the series (readings leave the house, and the arithmetic is simple), and a regression of heating on degree-days (a better model of heating, but one the owner cannot check by hand; the like-weather rule below is the plain version of it).

### The typical day: one pure core module

Pattern: a functional-core module of total functions over numbers (Bernhardt, _Boundaries_), named by the statistics it implements (Hampel 1974 for the median absolute deviation; Iglewicz and Hoaglin 1993 for the modified z-score and its 3.5 threshold).

- `median(values)` and `mad(values, median)`: the median, and the median of the absolute deviations from it. Both ignore nothing and sort a copy; the caller removes missing days first.
- `typicalDay(reference)`: `{median, mad, days}` for a list of reference values, or null when the list is shorter than the minimum the caller passes.
- `score(value, typical, madFloor)`: the modified z-score `0.6745 × (value − median) / max(mad, madFloor)`. The floor keeps a perfectly steady series (a spread of zero) from dividing by zero and from flagging a rounding difference.
- `standsOut(value, typical, limits)`: the whole test as one predicate, returning the signed difference `value − median` or null.

The constants live with the test and are exported with their source in a comment: reference window 30 days, minimum 14 reference days, score threshold 3.5.

### What is judged, and with which limits

A **series kind** is a small strategy record (Gamma et al., Strategy): its unit, its limits and whether it needs like-weather days. Adding a series is adding a record, not a branch.

| Series                       | Daily value                         | Plain floor                       | Other rule                       |
| ---------------------------- | ----------------------------------- | --------------------------------- | -------------------------------- |
| Water heater                 | kWh of the day                      | 1 kWh and 20 % of the typical day | none                             |
| Heating (the rooms together) | kWh of the day                      | 1 kWh and 20 %                    | like-weather reference days only |
| The rest of the home         | kWh of the day                      | 1 kWh and 20 %                    | none                             |
| A room's temperature         | the day's mean, in the house's unit | 1.5°                              | none                             |

- **Not judged**: the whole-house total (it is the sum of the others, and would repeat heating's note), the car's charger, and any series whose typical day is under 0.5 kWh (an intermittent series: its median is zero and every use would be an outlier).
- **Like-weather days**: for heating, the reference days are those of the thirty whose outdoor daily mean is within 3° of yesterday's. Fewer than seven such days: no judgement. No outdoor temperature sensor in the config: heating is not a judged series.
- **A valid day** has a statistics row. A day with none is neither judged nor a reference day; the window is still the thirty calendar days before yesterday, so an outage shrinks the sample and never shifts it.
- **A Hilo challenge day is set aside, for every series.** It is not judged (no note, in either direction) and it is not a reference day. Like an outage day it shrinks the sample and never shifts the window, so the fourteen-day and seven-day minimums apply to what is left. The reason is the same for the four series: pre-heat raises the rooms and the heating, the reduction lowers them and holds the water heater back, and the recovery makes up for it.
- **How a challenge day is known.** The provider that already reads Hilo gains one pure slice, the challenge days of a window, from two sources it merges:
  1. The long-term statistics of Hilo's current-rate sensor, by day, for the same 33 days: a day whose `max` reaches the reward rate is a challenge day. This is the provider's existing tier rule (the current rate against the reward rate) applied to a day's maximum, and it reaches the whole window.
  2. The state history of the challenge sensor, for as many days as the recorder keeps (about ten by default): a day on which it left `off` is a challenge day. This covers a house whose rate sensor records no statistics, for the recent days, which include the day judged.
     A day neither source can speak for is an ordinary day. The price is stated in the ADR: where only the second source exists, challenge days older than the recorder's state history stay among the reference days, and the median's robustness is what absorbs them.
- **A house without Hilo** (no challenge sensor and no rate sensor in the config) asks neither read and sets no day aside.
- **Today is never judged.** A partial day against complete days is the false alarm this spec exists to avoid.

### Where the values come from

- Energy's daily kWh by use are the daily rows Energy's history already derives from the year of daily power. No new read.
- The challenge days need two reads, asked only by a house with Hilo: the current-rate sensor's daily `max` for 33 days through the cache's statistics, and the challenge sensor's state history from the same stable start through the cache's history. Energy and Climate ask the same two windows, defined once in the Hilo provider, so the second pane to open is answered from the cache.
- Heating's weather needs the outdoor sensor's daily mean for 33 days, and Climate's notes need each room's temperature sensor's daily mean for 33 days. Both windows are defined once in a provider beside the shared power history (ADR 0025), with the stable top-of-the-hour start the other windows use, so the cache answers a repeat (ADR 0028). The provider also holds the pure slice that turns a reply into `[day key, mean]` pairs.
- Energy asks the outdoor window with its other windows. Climate asks the rooms' window through the kit's windowed-history controller, only while its pane is shown.

### The note as data

A feature's pure function returns notes as a closed type; the model words them; an element places the sentence.

```ts
type NoteSeries = 'water' | 'heating' | 'rest' | {room: string};
interface AnomalyNote {
  series: NoteSeries;
  /** value − typical, signed, in the series' unit. */
  difference: number;
  /** The modified z-score, signed: the order of two notes is by its size. */
  score: number;
}
```

- The sentence is a catalog message per series and direction, with the formatted difference as its parameter: no word is glued in code, and French has its own sentences. The difference is written with one decimal under 10 and none from 10 up.
- Energy's view model gains the water heater's note (a sentence or null) and the detail's notes (at most two sentences, ordered by the score's size). Climate's item gains an optional note.
- A note is drawn in the secondary text style after a small marker glyph (the kit's `info` icon) that is hidden from the accessibility tree: on a tile as the device tile's `note` line, under its own line and said after it in the tile's accessible name; in a sheet as the kit's `<hp-note>`. It is not a live region: it is there when the tile or the sheet is drawn.

### The option

The config schema gains `anomaly_notes`, an optional boolean, true when absent (ADR 0015: parsed once into the resolved config). False: no window is added, nothing is computed, nothing is drawn.

### Performance by construction

- The judgement runs where the history is derived, once per load of the history (at most every fifteen minutes, the cache's time to live), never in a render and never on a state change.
- It is a few medians over thirty numbers per series. No memo is needed beyond the derived history the controllers already keep.
- Nothing is asked while the pane is hidden.

## Testing Decisions

A good test here states a rule as numbers in, note out. It never reads a private helper's intermediate value and never asserts on markup beyond the sentence a person reads. The two seams of ADR 0005:

- **Pure functions.** The core module: the median and the spread on odd, even, constant and single-value lists; the score with and without the floor; each limit one step either side of its edge; too few days. The features' note functions over literal daily rows: more, less, like-weather filtering, an outage day, a challenge day judged and a challenge day among the reference days, a house without Hilo, an intermittent series, the option off, the two-note cap and its order. The models: the sentences in English and French as literals. Prior art: the unit tests of the shared power history and of Energy's history and model.
- **The hass boundary.** The harness gains one hook that multiplies one day of one entity's daily statistics; with it, end-to-end tests show the water heater's note on a tablet and in the phone's sheet, a room's note on Climate, no note with the option off, and that opening Energy asks the recorder for exactly one more window than before. Prior art: the harness's charging-runs hook and the Energy end-to-end tests that count recorder requests.
- **Screenshots.** New baselines only, for the Energy pane and the Climate pane with notes shown. Every existing baseline is unchanged, because the test houses' smooth curves produce no note; a unit test over the full test house's curves pins that.
- The core module and the provider are under the 100 % statement gate, as their folders are.

## Out of Scope

- Notifications, the attention pill, Status checks and the smart stack: a note is a line under a tile.
- Home's Energy and Water heater tiles, whose one line is already full.
- A model writing or explaining the note (idea 37, "Explain this chart", is spec 36).
- Judging today so far, hours, weeks or months.
- Drift, trend and seasonality detection; a degree-day regression.
- Air quality, the weather's own series, the network and the car.
- A history of past notes.

## Further Notes

- The fake recorder answers 61 daily rows on a smooth curve, so both test houses have reference days and no outlier. That is what keeps the existing baselines still, and why the harness needs the bending hook.
- Decided by the owner on 2026-11-22: the thresholds stand as written; Hilo challenge days are set aside (not judged, not reference days); notes stay off Home's tiles and the car's charging is not judged.
- Whether Hilo's current-rate sensor records long-term statistics depends on the integration's version. The two-source rule makes the answer a matter of reach (thirty days or about ten), not of correctness; the ticket that builds it says how to check on the live house.
- Spec 38's rings do not set challenge days aside: a ring's goal is a median over thirty days read from history Energy already has, and the spec promises no extra read. A challenge day moves a median very little.
- Spec 38 imports the core module for its ring goals and adds nothing to it but a caller.
