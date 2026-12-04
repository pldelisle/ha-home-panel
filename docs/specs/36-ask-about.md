# Spec 36: Ask about this. Point at a chart or a tile, and the Ask sheet opens on that sensor with a comparison the panel computes: against the period before, or against what is usual

Parent: none; ideas 25 and 37 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #560.
Depends on: spec 29 ([29-ask.md](29-ask.md), #533), merged; spec 40's press-and-hold (`PressHold`) and spec 44's sheets, which exist.
Blocks: nothing; the anomaly notes (idea 35) will read its usual band.
Ships as: one pull request for the tickets #595, #598, #600, #603, #604 and #606, which slice "The moves"; #607 (the live house) is the owner's.

## Parent

Ideas 25 ("Point and ask") and 37 ("Explain this chart") of `docs/ideas-what-apple-would-do.md`, as one spec because they are one gesture: point at a thing, read what the panel can say about it. It follows spec 29 (#533, Ask the history) and reads through everything that spec built: the Ask sheet, the sensor catalog, the plan, the evaluation and the `generateData` port. It depends on #533's merged tickets only; #544 (the owner's first recording on the live house) is not a blocker, but the recorded-model suite of this spec is recorded after it. It respects ADR 0040 ("The model plans, the panel computes") and extends its vocabulary, as that ADR says a spec may. One new ADR: "A scope narrows the catalog, and a comparison is a plan form the panel computes". To be committed as `docs/specs/36-ask-about.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The Ask sheet answers a typed question, but the question a person has in front of a chart is shorter than a sentence: "is this normal?", "is that more than last week?". Today they must open the sheet from the header, name the sensor they were already looking at, name a period, and the sheet still cannot answer, because spec 29's vocabulary has one sensor, one period and no comparison. A chart shows a shape; it does not say whether the shape is unusual.

**The owner.** Idea 25 as first written sends a sensor's last 30 days to a model and shows the model's two sentences. That breaks both halves of ADR 0040: readings leave the house, and a model's words reach the screen. The owner wants the gesture and the answer without giving up either rule.

**The maintainer.** A second way into the Ask sheet must not become a second Ask sheet. Ten features draw charts and tiles; none of them may import the Ask feature (it is a lazy chunk, and features do not import each other), and a house with no `ask` block must not gain a button, a listener or a byte.

## Solution

Wherever the panel shows a sensor the Ask sheet knows, it offers **Ask about**: a round button in the head of the sheet that shows its chart or its history, beside the range tabs, and a long press (or the context-menu key) on a tile.

1. The household member opens the office from Climate and taps **Ask about** in the head of its sheet, which shows Week.
2. The Ask sheet opens with a **scope**: its title reads "Ask about Office", a chip under the field reads "About: Office" with a button to remove it.
3. At once, with no call to the model, the sheet shows a **comparison** for the chart's own range, in two sentences and a chart:
   - "Office · last 7 days · 18.2° to 21.4°, mean 19.8°."
   - "0.6° higher than the 7 days before (19.2°)."
   - The period's line, with the period before it as a muted line behind.
4. Under the answer, three suggested questions about that one sensor, each run by the panel with no model: "Is this usual?", "Against the week before?", "How did it vary over the last 30 days?". "Is this usual?" answers from the **usual band**: "Within what is usual for the last 28 days (19.1° to 20.3°)" or "Higher than usual…".
5. A typed question is planned by the model as in spec 29, but the catalog it is sent holds the one sensor in scope, so "and last month?" needs no name. The model may now return a fourth form, `compare`, for "more than last week?" or "is this normal?"; every figure and every word is still the panel's.
6. Removing the chip returns the sheet to the whole house, as the header's button opens it.

A door's or a motion sensor's Ask about opens on its moments this week, as spec 29 draws them: a binary sensor has no comparison in this spec.

The `compare` form is also available from the header's sheet, typed or through a fourth suggested question ("Office: is today usual?").

Nothing appears in a house with no `ask` block, on a sensor listed in `ask.exclude`, or on a chart of a sensor the catalog does not hold (the weather, the air). No reading, state or entity id is sent anywhere: a scoped question sends less than an unscoped one.

## User Stories

1. As a household member, I want an Ask about button on a room's temperature chart, so that I can question what I am looking at without naming it.
2. As a household member, I want the sheet to open already about that sensor, so that I type nothing to get a first answer.
3. As a household member, I want the first answer to be about the range the chart was showing, so that the words match the picture I pointed at.
4. As a household member, I want the first answer in two short sentences, so that I can read it from across the room.
5. As a household member, I want the first sentence to give the low, the high and the mean (or the total), so that I get the figures without reading an axis.
6. As a household member, I want the second sentence to say how the period compares with the one before it, with the difference as a figure, so that "more" has a size.
7. As a household member, I want the period before drawn behind the current one, so that I see where they part.
8. As a household member, I want "Is this usual?" one tap away, so that I learn whether today stands out from the last four weeks.
9. As a household member, I want the usual answer to state the band it compared with, so that "higher than usual" is checkable.
10. As a household member, I want to be told when there is too little history to say what is usual, so that a new sensor is not called unusual.
11. As a household member, I want a comparison of a day in progress to compare it with the same hours of the day before, so that this morning is not compared with a whole yesterday.
12. As a household member, I want a meter's comparison in kilowatt-hours and as a percentage, so that "12 % more" and "37 kWh against 33" are both there.
13. As a household member, I want a temperature's comparison in degrees only, so that I am never shown a percentage of a temperature.
14. As a household member, I want "about the same" when the difference rounds to nothing, so that noise is not reported as a change.
15. As a household member, I want three suggested questions about the sensor in scope, so that I see what else can be asked of it.
16. As a household member, I want to type a follow-on question without naming the sensor, so that "and last month?" works.
17. As a household member, I want the chip that names the scope always visible while it applies, so that I know what "it" means.
18. As a household member, I want to remove the scope with one tap and keep the sheet open, so that I can ask about something else.
19. As a household member, I want a typed question about another sensor, while a scope applies, to say the sheet is about one sensor and offer to remove the scope, so that I am not left with a bare "cannot answer".
20. As a household member, I want Ask about on a door's or a motion sensor's history sheet, so that I get this week's moments with their count and total.
21. As a household member, I want Ask about on the Energy charts, the water heater's card and the car's charging history, so that the meters can be compared too.
22. As a household member, I want to long-press a room's tile or a sensor's card to ask about it, so that I need not open its detail first.
23. As a household member, I want a long press never to also do what a tap does, so that asking about a room does not select it or switch anything.
24. As a household member, I want the header's Ask sheet to understand "did the car use more than last week?", so that a comparison is not only reachable by pointing.
25. As a household member, I want the header's sheet to suggest one comparison question from my house, so that I discover it.
26. As a household member, I want a coverage note when the period before is not fully in the history, so that a comparison with half a week says so.
27. As a household member, I want the understood line under a comparison ("Office · against the period before · last 7 days"), so that a wrong plan shows as a wrong plan.
28. As a household member, I want closing and reopening the header's sheet to start with no scope and no question, so that the next person starts fresh.
29. As a French-speaking user, I want the button, the chip, the two sentences, the suggestions and the band in French, so that the feature is as good as the rest.
30. As a French-speaking user, I want to type « est-ce normal ? » or « plus que la semaine passée ? » and be understood, so that a comparison works in my language.
31. As a keyboard user, I want Ask about to be a real button in the tab order with a visible focus ring, so that I reach it without a pointer.
32. As a keyboard user, I want the context-menu key or Shift+F10 on a focused tile to ask about it, so that the long press has a keyboard twin.
33. As a touch user, I want every place that has a long press to also have a visible way to the same sheet (the button in the head of the tile's detail or history sheet), so that nothing depends on a hidden gesture.
34. As a touch user, I want the button to be at least 44 px in each direction, so that I hit it on the wall tablet.
35. As a touch user, I want the long press to trigger after about half a second without the browser's own menu or a text selection appearing, so that the gesture feels native.
36. As a screen-reader user, I want the button named "Ask about Office", so that I know what it is about before I press it.
37. As a screen-reader user, I want the two sentences announced when they arrive and the chart described by them, so that the answer does not depend on seeing the lines.
38. As a screen-reader user, I want the scope's remove button named "Ask about the whole house", so that its effect is stated.
39. As a user who prefers reduced motion, I want the long press to give no animated feedback, so that nothing pulses under my finger.
40. As the owner, I want no reading, state or entity id to leave the panel for any of this, so that ADR 0040 holds unchanged.
41. As the owner, I want the model to write no word that reaches the screen, so that an explanation can never be invented.
42. As the owner, I want the opening comparison and every suggested question to make no model call at all, so that pointing is instant and works when the model is down.
43. As the owner, I want a scoped question to send only the one sensor's name and kind, so that pointing exposes less than typing.
44. As the owner, I want a sensor I listed in `ask.exclude` to have no Ask about anywhere, so that excluding it is complete.
45. As the owner, I want what is "usual" defined by a written rule, so that I can check a verdict against the history myself.
46. As the owner, I want the recorded-model suite to score the new form in each language, so that I know whether my model understands comparisons before the household relies on it.
47. As an adopter, I want no button, no long press and no extra code when my config has no `ask` block, so that the panel fits a house with no model.
48. As an adopter, I want nothing to configure for this, so that enabling Ask is enough.
49. As an adopter, I want a house whose AI Task entity is unavailable to keep the Ask about entries, since their first answer needs no model, and to say plainly when a typed question cannot be planned.
50. As a maintainer, I want a feature to ask upward with one event that names an entity and a range, so that no feature imports the Ask feature.
51. As a maintainer, I want one kit element for the button and one controller for the long press, so that a new surface is one line.
52. As a maintainer, I want the map from an entity to a catalog handle in one pure function of the Ask feature, so that a handle never appears outside it.
53. As a maintainer, I want the comparison as a new member of the plan's union with its parser rows, evaluation and strings, so that it grows the way spec 29 said the vocabulary grows.
54. As a maintainer, I want the usual band as one pure function in the core, so that the anomaly notes of a later spec read the same definition.
55. As a maintainer, I want every existing baseline unchanged except the header sheet's idle ones, which gain the fourth suggestion, so that this spec's visual change is named.
56. As a maintainer, I want the instructions' version raised with the new field, so that an old recording is known to be old.

## Implementation Decisions

### The decision this spec records (new ADR)

**A scope narrows the catalog, and a comparison is a plan form the panel computes.** Two rules, one record:

- Pointing at a sensor does not give the model more; it gives it less. The scope reduces the catalog sent to the model to one entry. The opening answer and the suggested questions are plans the panel writes itself.
- "Is this normal?" and "more than last week?" are answered by a new plan form evaluated by pure functions, with "usual" defined by a fixed rule over the recorder's statistics.

The consequences the ADR states: ADR 0040 stands without an exception; the explanation is two sentences from the catalogs in the panel's language, the same for the same history; a model outage costs only typed questions. The price: no free-form "why", no explanation across two sensors, and a verdict of "usual" that is a percentile rule, not judgement.

The alternatives the ADR rejects: sending the sensor's 30 days to the model (idea 25 as written: readings leave the house, a small local model gets arithmetic wrong with confidence, the model's text reaches the screen); a model-written sentence over panel-computed figures (still model text on screen, and French quality becomes the model's); a separate "explain" sheet (two sheets for one job, two sets of states and baselines).

### The plan grows by one form, one field and one period

```ts
type Period = /* the nine of spec 29 */ | 'last_365_days';

type Against = 'previous' | 'usual';

type Plan =
  | /* series, moments, total, unsupported: unchanged */
  | {form: 'compare'; sensor: CatalogKey; period: Period; against: Against};
```

- `compare` is of a `measure` or a `meter`. Of a `binary` sensor it is `form_kind_mismatch`. A missing or unknown `against` is a new `PlanError`, `bad_against`.
- The wire gains a seventh flat field, `against` (`none`, `previous`, `usual`), `none` for the three old forms. The parser treats an absent field as `none`, so a reply recorded under the old instructions still parses to what it did (pattern: tolerant reader, Fowler).
- `last_365_days` is read by the day. It exists because a chart's Year range needs a period; it is valid for every form. `usual` with a period longer than 30 days is refused as `bad_against`: a band of 28 days says nothing about a year.
- The instructions gain the form's description, two examples and the field; "a comparison of two periods" leaves the list of unsupported things ("a comparison of two sensors" stays). The instructions' version is raised.

### The comparison

One pure evaluation, a sibling of the three existing ones, over rows the loader fetched:

- **The figure compared.** A measure: the mean. A meter: the total (the sum of the buckets' change, as `total` computes it).
- **`previous`.** The window of the same length that ends where the period starts. For a period that includes now (`today`, `this_week`, `this_month`), the calendar unit before it, cut at the same elapsed time, to the hour: this morning against yesterday morning. For a closed period, the unit before it on the calendar; for the last 24 hours, the 24 hours before. The last 7, 30 or 365 days, which begin at a midnight and run to now, are set against as many days before them, to the same elapsed hour, so each day meets its twin on the chart.
- **`usual`.** The 28 days before the period's start, one figure per day (the daily mean, or the daily total). The period's own figure is per day too: its mean, or its total divided by its days. For a period of a day or less that includes now, each of the 28 days is cut at the same hour, read by the hour.
- **The usual band** is the 10th and the 90th percentile of those daily figures, by the nearest-rank rule. Fewer than 14 days with rows give no band. This is one pure function in the core, `(dailyFigures) → {low, high} | null`, because the anomaly notes (idea 35, a later spec) must read the same definition; the pattern is ADR 0025's, applied to a computation: what two features need lives below both.
- **The verdict** is a closed word: `higher`, `lower`, `same` (against the previous); `usual`, `above_usual`, `below_usual`, `unknown` (against the usual). `same` is a difference that rounds to zero at the figure's displayed precision.
- **The answer** carries the period's figures (low, high, mean or total), the other side's figure, the difference, the ratio (for a meter and a power; never for a temperature), the verdict, the band, the period's points and the previous period's points moved onto the same axis, and a coverage for each side. No rows for the period is `empty`, as today. No rows for the other side is an answer with the first sentence only and a note.

### The two sentences

Written by the sheet's view function from the catalogs, never by a model:

- The first is spec 29's summary line for a series or a total.
- The second is one of about ten messages chosen by `against`, the verdict and the kind: "{delta} higher than {the period before} ({figure})", "{percent} more than {the period before} ({figure} against {figure})", "About the same as {the period before}", "Within what is usual for the last 28 days ({low} to {high})", "Higher than usual for the last 28 days ({low} to {high})", "Not enough history yet to say what is usual". "Higher" and "lower" for a measure, "more" and "less" for a meter; no word is specific to a unit.
- "The period before" is worded per period ("the day before", "the 7 days before", "last week to the same point"), ten messages.
- The understood line gains "{name} · against the period before · {period}" and "{name} · against what is usual · {period}".

### The scope

- A scope is `{entity, kind?, range?}` as an element names it, resolved inside the Ask feature to a catalog entry by one pure function over the catalog's private map: the first entry, in catalog order, whose entities include that entity and whose kind is the one asked for when one is. The car's power sensor is both a measure and a meter; `kind` picks.
- The sheet's state gains the scope beside the question's state, not inside it: `{scope: CatalogKey | null}` is set when the sheet opens with a detail and cleared by the chip's button and by closing. The reducer's question states are unchanged (pattern: orthogonal state regions, Harel statecharts).
- With a scope, the catalog handed to the instructions and to the parser is the one entry. A typed question about anything else therefore parses to `unsupported`, and the failed line offers the chip's remove button.
- The opening plan, run as a suggestion is (no model): `compare` against `previous` for a measure or a meter, `moments` with `{on: true}` for a binary sensor. Its period comes from the range: Day is `last_24h`, Week `last_7_days`, Month `last_30_days`, Year `last_365_days`; with no range, `last_7_days`. A binary sensor's period is capped at `last_7_days`, since state history is short.
- The scoped suggestions are a second pure rule set beside the house's three: for a measure and a meter, "Is this usual?" (`compare`, `usual`, `today`), "Against the week before?" (`compare`, `previous`, `last_7_days`), and the plain series or total over the last 30 days; for a binary sensor, yesterday's moments, this week's, and this week's longer than 10 minutes.
- An entity the catalog does not hold (cut by the cap, or gone) opens the sheet unscoped with one line saying so.

### How a feature asks: an event up, a context down

- **Up.** A new event of the kit, a sibling of the sheet request: `ask-about`, with `{entity, kind?, range?, name}`. The shell hears it on its root, as it hears a sheet request, and opens the Ask sheet through the sheet host with the scope as the sheet's detail (ADR 0021). The first use fetches the feature's chunk, as the header's button does (ADR 0041); the two paths share one function in the shell. Opening the Ask sheet closes a history sheet that was open, which is the host's rule.
- **Down.** A new context the shell provides, in the manner of the forecast's (ADR 0018, ADR 0030): whether the house has Ask, and the `ask.exclude` list. A pure function of the kit answers "may this entity be asked about?" from it. It cannot know the cap; the sheet handles that case.
- **The button.** One kit element, `<hp-ask-about>`: it consumes the context, draws nothing when the answer is no, and otherwise one icon button with the name "Ask about {name}" that sends the event. A feature places it and passes an entity, a name and optionally a kind and a range. It is a humble object; the rule is the pure function.
- **The long press.** The kit's `PressHold` (`src/ui/controllers/press-hold.ts`, spec 40's edit-mode hold, whose header already names this spec as its second user), given a hold length of 500 ms instead of its default 800 ms, attached by a tile element with the same four values. A pointer held 500 ms without moving more than the tap slop, a right click, the context-menu key or Shift+F10 asks; the click that follows is swallowed and the browser's own menu is kept away. It does nothing when the context says no. On a tile that can be asked about, the tile's hold answers first and goes no further (it stops its `contextmenu` and key events, and the Ask sheet it opens closes the way to edit mode, which no hold enters while a sheet is shown); a hold anywhere else on the page still enters edit mode, and Settings' "Edit this page" always does. While a page is being arranged, the tiles ask nothing. Pattern: a reactive controller as a reusable behaviour (Lit docs), the gesture as a small state machine (idle, pressed, held).
- No feature imports the Ask feature, and the Ask feature imports none: the dependency rule's linter proves it.

### The surfaces of this spec

- The button, in the head of the sheet that shows the chart or the history, right after its range tabs (the sheet's `tabs` slot, so a sheet's `has-actions` and its heading's place do not change): Climate's room sheets (`climate.detail` and `climate.history`, the selected room's temperature sensor, the page's range), the door and motion sensors' history sheet (`<hp-sensor-history>`: its sensor, Day or Week), Energy's detail sheet (`energy.detail`: the house's energy meter, the sheet's range), the water heater's sheet (`energy.water`: its energy meter, or its power as a measure) and the car's charging history sheet (`car.history`: the car's energy meter, the sheet's window).
- The long press: Climate's room tiles (`<hp-climate-tile>`, on a dashboard's Climate item and in a room view) and Security's door and motion tiles (`<hp-security-item>` and `<hp-sensor-card>`).
- A surface whose range has no period (Energy's Now, the water heater's sheet) passes none.
- The button is a 44 px round glass button, the kind the Ask sheet's own head already draws beside Close (`--hp-frost-fill`, the navigation rim; Material: the control fill, 48 px): no new token.
- Everything else is out of scope and listed there.

### The answer's drawing

- `<hp-ask-answer>` gains the comparison: the two sentences as text, then `<hp-chart>` with the period as the series and the previous period as a second, muted series (for a meter, two bars per bucket), or, against the usual, the period with the band as a shaded horizontal range. The options are pure data, as the other two charts' are.
- The header's sheet gains a fourth suggestion from the first room: "{name}: is today usual?".

### Strings

About forty-five message keys under `ask.*` in both catalogs: the button's name, the sheet's scoped title, the chip and its remove button, the scoped suggestions, the second sentences, the ten "period before" wordings, the two understood lines, the band, the tenth period, the unscoped fallback line and the scoped unsupported line.

### Performance, by construction

- A house without `ask`: the button element renders nothing and the controller adds no listener. The cost is one context read per placed button.
- The opening comparison is two statistics windows through the panel's cache (ADR 0028), and the first is usually the one the chart behind the sheet already asked. The usual band is one window of 28 daily rows, or 672 hourly rows for a day in progress.
- The scope is resolved once per opening. Nothing subscribes to an entity.

### The moves

1. **The docs.** The spec, the ADR and the glossary.
2. **The pure half.** The period, the form, the field, the parser rows, the instructions and their version, the band, the evaluation, the sentences, the chart options, the question set.
3. **The comparison in the sheet.** The loader's fetch, the answer's drawing, the fourth suggestion, the harness, the baselines.
4. **The scope's tracer.** The event, the context, the button, the shell's path, the scoped sheet, on Climate's room sheets.
5. **The other buttons.** Security's history sheet and the three Energy and Car surfaces.
6. **The long press.** `PressHold` at 500 ms, on Climate's room tiles and Security's door and motion tiles.
7. **The live house (owner).** A new recording under the new instructions, and a try on the wall tablet.

## Testing Decisions

A good test here states what a household member reads after pointing at a thing, or what a pure function returns for literal rows. No test asserts the prompt's wording, reads the sheet's private state through an element, or mocks the socket.

**The two existing seams (ADR 0005), and no new one.**

- **Pure functions, in Vitest.**
  - The parser: the new rows of its table (each `against`, a `compare` of a binary sensor, `usual` over a long period, a reply with no `against` field for each old form).
  - The period: `last_365_days`, and the previous window of each of the ten periods on fixed clocks, across a daylight-saving change and a month's end, with the same-elapsed-time cut.
  - The usual band: literal lists (28 values, 13 values, ties, one outlier), the nearest-rank percentiles stated in the test.
  - The comparison: literal rows in, the answer out, for a measure and a meter, each verdict, a difference that rounds to zero, partial coverage on each side, no rows on the other side, no rows at all.
  - The view: each second sentence in both languages; no percentage for a temperature.
  - The scope: the resolver over the full test house's catalog (a room, the car's two kinds, an excluded entity, an unknown one); the scoped suggestions per kind; the reducer's scope region.
  - The kit's "may this be asked about" rule.
  - Prior art: the Ask feature's own tests for the parser, the periods, the evaluations and the suggestions.
- **The `hass` boundary, in Playwright against the harness.**
  - With the `ask` block set through the harness: the button on Climate's room sheet opens the scoped sheet, the two sentences appear, and the harness recorded no `ai_task` call; removing the chip gives the house's suggestions; a typed question's payload names one sensor and no reading or entity id; a model's `compare` reply from the header's sheet draws a comparison.
  - The long press: a held pointer and the context-menu key open the scoped sheet and the tile's own tap action did not run; a short tap still does what it did; a hold elsewhere on a page still enters edit mode.
  - Without the block: no button exists on any pane and a long press opens nothing.
  - Axe runs on the scoped sheet; the tap targets and wrapped labels are measured in the manner of the labels-fit tests.
  - Baselines, new: the comparison against the previous and against the usual, the scoped sheet idle, and Climate's room sheet with its button, on tablet and phone, light and dark, English and French. Re-recorded: the header sheet's idle and unsupported baselines, for the fourth suggestion. Every other baseline stays unchanged, because the full test house has no `ask` block.
  - Prior art: the Ask sheet's behaviour and visual tests and their helpers.
- **The recorded-model suite.** The question set gains about ten `compare` questions in English and French (each `against`, a measure and a meter, one that must stay `unsupported` because it compares two sensors). CI parses saved replies as before; a recording under the old instructions fails with the command to record again, which is the owner's move.

## Out of Scope

- A model-written explanation, and any reading sent to a model (idea 25 as first written).
- "Why" questions, and comparisons between two sensors.
- Follow-up questions with memory (idea 24): a scope is not a memory; each question stands alone.
- The anomaly notes under tiles (idea 35, a later spec). This spec only fixes the definition of the usual band they will read.
- Ask about on Weather's and Air's charts, the people, the lights, the media, the heat pump and the Home tab's tiles: their sensors are not in the catalog, and growing the catalog is its own spec.
- A comparison for a binary sensor (more door openings than last week).
- A comparison against the same period a year ago, and weather-adjusted comparisons (idea 63).
- Voice, spoken answers, and any write.
- A setting to turn the long press off.

## Further Notes

- **This departs from the ideas' wording, on purpose.** Idea 25 says "the model gets that entity's last 30 days and answers in two sentences under the card"; idea 37 says a button "writes two sentences". Here the two sentences are computed and worded by the panel, and the model only plans typed questions. The reasons are ADR 0040's: the owner sends no reading out of the house, a small local model is unreliable at arithmetic over a month of readings, and a model's text on screen cannot be tested or translated. The gesture, the two sentences and "is this normal?" are all kept.
- **The answer is in the sheet, not under the card.** One place for answers keeps one set of states, one live region and one set of baselines. If a line under the card is wanted later, the anomaly notes are the spec for it.
- **Why percentiles.** A band from the 10th to the 90th percentile needs no assumption about the data's shape, is not moved by one outlier and can be checked by hand from 28 numbers. The price is that about one day in five is "outside the usual" by construction; the wording says "higher than usual", not "abnormal".
- **Recording order.** If #544 has put a recording in the repository before the pure half of this spec merges, raising the instructions' version makes CI fail by design until the owner records again. The pure-half ticket says what to do then.
- **What grows next.** A binary comparison is a new evaluation behind the same form. A new surface is one placed element. A new catalog kind (air quality, the weather) makes its charts askable with no change here.
