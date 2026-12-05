# Brief

The Morning brief ([spec 34](../../../docs/specs/34-morning-brief.md), [ADR 0062](../../../docs/adr/0062-the-morning-brief-is-a-sheet-opened-on-the-first-wake.md)): on a tablet, the first touch that wakes the screen between 5:00 and noon opens a sheet of what the day holds (Today) and what happened in the sleep window (While you slept). Like the live feature and the smart stack it has no tab and no `FeatureDescriptor`: the shell decides when it is due (`src/shell/brief-due.ts`, in the entry bundle), opens its sheet through the sheet host and imports this folder's `index.ts` the first time, so the folder is a lazy chunk. It reads the providers and the kit, never another feature, and it controls nothing.

## The folder

```
src/shell/
  brief-due.ts             briefDue(inputs) and briefSubjects(reads): whether the brief is due at a touch wake, before the chunk is there
src/providers/
  state-spans.ts           stateSpans(points, window): a binary sensor's state history as its spans, shared with Ask's evaluation
  power.ts                 gains WATER_ON_KW, the water heater's heating threshold, shared with the live activities
src/core/
  timing.ts                gains decimalHour("22:30"): 22.5, shared with the smart stack's reminders
  config.ts                morning_brief: {enabled, sleep_from}, resolved as brief: {on, sleepFrom}
  settings.ts              briefDay, the day this screen last showed the brief (`home-panel-brief-day`)
src/features/brief/
  README.md
  sheets.ts                BRIEF_SHEET, the sheet's id: the shell imports this file alone
  inputs.ts                readBrief(states, registries, config, names, reading): BriefInputs, the providers composed
  ids.ts                   briefIds(store): every id readBrief reads
  today.ts                 BriefLine, the six Today rules, TODAY_RULES and todayLines(inputs, deps)
  window.ts                sleepWindow(now, sleepFrom, fmt): the sleep window and the hour its request starts on
  slept.ts                 SleptHistory, the five While you slept rules, SLEPT_RULES and sleptLines(inputs, slept, window, deps)
  loader.ts                BriefHistory: the door sensors' and the people's state history and three statistics windows, through the cache
  model.ts                 briefModel(inputs, slept, deps): the two parts, loading, unavailable or quiet
  brief-sheet.ts           <hp-brief-sheet>: the kit's <hp-sheet> with the two parts, closing itself after thirty seconds untouched
  index.ts                 the chunk's entry: defines <hp-brief-sheet>
```

## The rules

| Today          | Applies when                                 | Line                                              |
| -------------- | -------------------------------------------- | ------------------------------------------------- |
| `weather`      | the forecast has today                       | condition · high / low                            |
| `temperatures` | an inside or an outside reading              | inside · outside                                  |
| `car`          | a car whose charge reports                   | charge · range, and plugged in or not             |
| `challenge`    | a Hilo challenge today, else a critical peak | its reduction's hours, or now / today             |
| `events`       | a calendar has an event today                | the first one's time and title, and how many more |
| `sunset`       | the sun sets at the house                    | the time                                          |

| While you slept | Reads                                          | Lines                                                                         |
| --------------- | ---------------------------------------------- | ----------------------------------------------------------------------------- |
| `doors`         | each door sensor's state history               | one per opening, at most five, then "And n more"; "Open since" one still open |
| `people`        | each person entity's state history             | one per arrival or departure                                                  |
| `car`           | the charger's hourly statistics, as sessions   | the session that ended in the window: its end and its energy                  |
| `water`         | the water heater's five-minute power           | its heating time, from ten minutes                                            |
| `low`           | the outside temperature's five-minute minimums | the lowest and when                                                           |
