# Spec 34: The Morning brief. On a tablet, the first touch of the morning opens a sheet of what the day holds and what happened while the house slept, written by rules

Parent: none; ideas 13 and 28 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #586.
Depends on: spec 33 (#561, the Home sentence), for ordering only; it reads the idle timer, the sheet host, the providers, the forecast context, the statistics cache and the smart stack, all of which exist. Decision: [ADR 0062](../adr/0062-the-morning-brief-is-a-sheet-opened-on-the-first-wake.md).
Blocks: nothing.
Ships as: one pull request holding the tickets #615, #617, #619, #621, #622 and #624 (the spec and the ADR, the pure half of Today, the tracer, While you slept from the state history and from the statistics, the stack's card). Updated 2026-12-04 for v3: the sleep window's start is `morning_brief.sleep_from` (`nightFrom` is This screen's Night window, ADR 0051), only a touch wakes the brief (never This screen's presence wake), the sheet is the kit's `<hp-sheet>` with its lines as wells, the two options have House settings fields, and the code says `slept` for the sleep window.

## Parent

Ideas 13 ("Good morning brief") and 28 ("While you slept") of `docs/ideas-what-apple-would-do.md`, built from rules: the model-written brief (idea 27) is not this spec. It lands after spec 33 (the Home sentence, #561), which touches the same catalogs, glossary and Home baselines; the two share no code. It reads through the idle timer and the sheet host (spec 14, ADR 0021), the providers (ADR 0025), the forecast context (ADR 0030), the statistics cache (ADR 0028) and the smart stack's rules (spec 24), all of which exist. One new ADR: "The Morning brief is a sheet the shell opens on the first wake of the morning; its lines are two chains of rules". To be committed as `docs/specs/34-morning-brief.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The first person down in the morning touches the wall tablet and lands on the dashboard they left the evening before. What they want at that moment is not a dashboard: it is what the day holds (the weather, whether the car is charged, a Hilo challenge, the first appointment, when the sun sets) and whether anything happened in the night (a door opened at 2:10, the car finished charging). Each of those is on a different tab, and the night's events are in no tab at all: a door that opened and closed while everyone slept leaves no trace on the panel by morning.

**The owner.** The answers are all in Home Assistant already: the forecast, the car, the calendars, the recorder's history. Nothing here needs a language model, and nothing may act: the panel monitors. The brief must also not nag. Once a morning, on the screen on the wall, and gone by itself.

**The maintainer.** "The first wake of the morning" is a rule about time, a device and a remembered day: the kind of logic that hides in an element's lifecycle and is never tested. And a list of "what happened" grows by one special case per sensor unless it has a shape.

## Solution

On a tablet, the first touch that wakes the idle clock in the morning (5:00 to noon) opens the **Morning brief**: a sheet over the dashboard, in the panel's language, with two parts.

**Today**

- The weather: today's condition, high and low.
- Inside and outside temperatures now.
- The car: its charge and range, and whether it is plugged in.
- A Hilo challenge or a critical peak today, with its hours.
- Today's first events from the calendars.
- When the sun sets.

**While you slept**, over the **sleep window** (from 22:00 the evening before until the wake):

- Each time a door opened, with its start and end ("Patio door opened 2:10 to 2:12").
- Who came home or left, and when.
- The car's charging that ended ("Car finished charging at 3:40 · 12.4 kWh").
- The water heater's heating time.
- The lowest outside temperature and when.
- Or, when none of these has anything to say: "A quiet night. Nothing to report."

The sheet closes by itself after thirty seconds without a touch; a touch inside it keeps it open; Escape, its close button or a tap outside closes it at once. It opens once per morning per device. Until noon a **Morning brief** card takes its turn in the smart stack, on the idle clock and in the Home card, and a tap on it opens the sheet again. Each line shows only for a house that has what it reads; a house's admin can turn the brief off or move the sleep window's start. The brief controls nothing.

## User Stories

1. As a household member, I want the first touch of the morning on the wall tablet to show what the day holds, so that I do not visit four tabs before coffee.
2. As a household member, I want today's weather with its high and low first, so that I dress for the day.
3. As a household member, I want the inside and outside temperatures now, so that I know how cold the house and the street are.
4. As a household member, I want the car's charge, range and plug state, so that I know it is ready.
5. As a household member, I want a Hilo challenge or a critical peak today said with its hours, so that the cooler evening is no surprise.
6. As a household member, I want today's first events, so that I see the day's first commitment.
7. As a household member, I want today's sunset time, so that I know when it gets dark.
8. As a household member, I want each door that opened in the night listed with its times, so that I know what happened while I slept.
9. As a household member, I want who came home or left in the night with the time, so that a late return is visible.
10. As a household member, I want to know the car finished charging and how much it took, so that I know the night's charge worked.
11. As a household member, I want the water heater's heating time, so that an unusually long night stands out.
12. As a household member, I want the night's lowest outside temperature and its time, so that I know how cold it got.
13. As a household member, I want "A quiet night. Nothing to report." when nothing happened, so that an empty list is an answer.
14. As a household member, I want the brief to close by itself after thirty seconds, so that the dashboard returns without a tap.
15. As a household member, I want a touch inside the brief to keep it open, so that I can read it all.
16. As a household member, I want to close it at once with its button, Escape or a tap outside, so that it never stands in my way.
17. As a household member, I want it once per morning on each device, so that the second wake goes straight to the dashboard.
18. As a household member, I want a Morning brief card in the smart stack until noon, so that I can open the brief again or see it if someone else dismissed it.
19. As a household member, I want no brief after noon, so that an afternoon wake is not greeted with the night.
20. As a household member, I want a door that is still open at the wake listed as "open since", so that the list tells the truth.
21. As a household member, I want a long night's door list capped with "and 3 more", so that the sheet fits the screen.
22. As a household member, I want the night's part to say plainly when its history could not be read, with Today still shown, so that a recorder hiccup does not blank the sheet.
23. As a French-speaking user, I want every line in French with the house's display names, so that the brief is as good as the rest.
24. As a French-speaking user, I want the times in my profile's 24-hour form, so that "2 h 10" reads naturally.
25. As a keyboard user, I want focus on the sheet's close button when it opens and back where it was when it closes, so that I never lose my place.
26. As a screen-reader user, I want the sheet named "Morning brief" with a heading per part and each line as text, so that I can read it line by line.
27. As a screen-reader user, I want the automatic close cancelled once focus is inside the sheet, so that it does not vanish mid-sentence.
28. As a user who prefers reduced motion, I want the sheet to appear and go without animation, as every other sheet does.
29. As a phone user, I want no brief opened for me, since the phone has no idle clock and is opened many times a morning.
30. As the owner, I want every line computed from Home Assistant's states and recorder by a rule I can read, so that the brief never says what did not happen.
31. As the owner, I want no model, no key and no outside call behind it, so that it costs nothing and nothing leaves the house.
32. As the owner, I want the brief to switch, set and schedule nothing, so that the monitoring-only rule holds.
33. As the owner, I want nothing in it triggered by a camera or by motion, so that the house rules hold: the trigger is a touch on the tablet.
34. As the owner, I want "shown today" remembered on the device and not in Home Assistant, so that the wall tablet and a desk tablet each get their own first wake.
35. As an adopter, I want each line only for what my house has, so that a house without a car, calendars or Hilo gets a shorter brief.
36. As an adopter, I want no brief at all when my house gives it fewer than two Today lines, so that a bare house is not interrupted for nothing.
37. As an adopter, I want `morning_brief: {enabled: false}` to turn it off, card included, so that I keep the plain wake.
38. As an adopter, I want to set when the sleep window starts, so that a household that goes to bed at 23:30 is not told about its own evening.
39. As an adopter, I want a config error for a start that is not a time of day, so that a typo is said.
40. As a maintainer, I want "is the brief due?" as one pure function of the instant, the device's shape, the config and the remembered day, so that every edge (4:59, noon, a second wake, a new day) is a unit test.
41. As a maintainer, I want each line as a named rule in one of two ordered chains, so that a new line is one function, one row and one test.
42. As a maintainer, I want the brief's code in its own lazy chunk, so that a phone and a house with the brief off pay nothing.
43. As a maintainer, I want the night's history read through the statistics cache over a window that starts on a stable hour, so that the stack card and the sheet share one request.
44. As a maintainer, I want the spans of a binary sensor's history computed by one shared reading, so that the Ask sheet's moments and the brief's doors cannot disagree.
45. As a maintainer, I want every existing baseline unchanged, because the visual suite's clock is in the afternoon, so that this spec's visual change is only its own new baselines.

## Implementation Decisions

### The decision this spec records (new ADR)

**The Morning brief is a sheet the shell opens on the first wake of the morning; its lines are two chains of rules.** The consequences the ADR states:

- The trigger is a person's touch on a tablet, never a sensor: nothing in the house can make the brief appear, which keeps the house rule about cameras and motion true by construction.
- The brief is derived on demand and stored nowhere: the only thing kept is the day it was last shown, on the device.
- A line exists only where a rule was written, so the brief cannot speculate; the price is that it cannot summarise or prioritise beyond the chain's order.
- It is a navigation sheet of the sheet host, not a native dialog (ADR 0036 keeps dialogs for interruptions that need an answer): it asks nothing and leaves by itself.

The alternatives the ADR rejects: a model-written brief (idea 27: a key, a cost and an exposure for text the rules can write), an automation that pushes the brief (Home Assistant would then own a display concern, and a sensor could trigger it), a permanent Home card (the dashboard already says "now"; the brief is about a moment), and remembering "shown" in Home Assistant (one first wake for the whole house instead of one per device).

### When it is due

A pure function, in the shell's entry bundle (the decision must not need the lazy chunk):

```ts
interface BriefDueInputs {
  enabled: boolean;        // the config's switch
  compact: boolean;        // a phone
  hour: number;            // the house's decimal hour at the wake
  today: string;           // the house's ISO day at the wake
  shownDay: string | null; // the device's remembered day
}
briefDue(inputs): boolean  // enabled, not compact, 5 <= hour < 12, shownDay !== today
```

- The shell asks it on the idle timer's transition from `idle` to `waking` and on no other event. The idle timer's transition table does not change: the shell observes the state it already receives. Pattern: State (Gamma et al.) stays in the timer; the brief is an observer of one edge.
- When due, the shell writes today's day to the device's settings (a new key beside the others, read and written through the settings module), opens the brief's sheet through the sheet host and imports the feature's chunk, as it does for the Ask sheet. A chunk that cannot be fetched closes the sheet silently: a missing brief is not an error worth a toast.
- The morning is 5:00 to noon in the house's time zone, the hours the greeting already calls morning. The idea said "after sunrise"; in winter the first wake is before sunrise, so the window is the clock's (stated in Further Notes).
- The sheet closes itself thirty seconds after it opens. A pointer or key event inside it, or focus entering it, cancels that timer for good. The timer is the element's, behind the same timer seam the idle timer uses, so a test needs no real wait.

### The feature

A new feature folder with no tab and no descriptor, as the live feature and the smart stack are: the shell places its sheet. It imports the providers and the kit only.

- **Inputs.** One composition of readers (ADR 0025) gives the rules what they read: the forecast's today (from the shell's context, ADR 0030), the home temperatures, the car, the Hilo challenge and the critical peak, today's events, today's sun, the door sensors and the people; and the night's history.
- **Today's chain and the night's chain.** Chain of Responsibility in its collecting form (Gamma et al.), as the Status checks and the stack's rules:

```ts
interface BriefLine { key: string; icon: IconName; label: string; value: string; note: string | null }
interface TodayRule { key: string; run(inputs: BriefInputs, deps: BriefDeps): BriefLine | null }
interface NightRule { key: string; run(inputs: BriefInputs, night: NightHistory, deps: BriefDeps): BriefLine[] }
```

| Today rule     | Applies when                                       | Line                               |
| -------------- | -------------------------------------------------- | ---------------------------------- |
| `weather`      | the forecast has today                             | condition · high / low             |
| `temperatures` | an inside or an outside reading                    | inside · outside                   |
| `car`          | a car whose charge reports                         | charge · range · plugged in or not |
| `challenge`    | a Hilo challenge today, else a critical peak today | its phases' hours                  |
| `events`       | a calendar has an event today                      | the first three, with their times  |
| `sunset`       | always (the house has a place)                     | the time                           |

| Night rule | Reads                                        | Lines                                                                                   |
| ---------- | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| `doors`    | each door sensor's state history             | one per open span, at most five, then "and n more"; "open since" for a span still going |
| `people`   | each person's state history                  | one per arrival or departure                                                            |
| `car`      | the charger's hourly statistics, as sessions | the session that ended in the window: end time and energy                               |
| `water`    | the water heater's five-minute power         | total heating time, when above ten minutes                                              |
| `low`      | the outside temperature's statistics         | the minimum and its time                                                                |

- **The model.** `briefModel(inputs, night, deps)` returns `{today: BriefLine[], night: {lines: BriefLine[]} | {unavailable: true} | {loading: true}, quiet: boolean}`. Pattern: Presentation Model (Fowler). Fewer than two Today lines: the model says the brief is not worth showing, and the shell does not open it (the due check asks a small synchronous predicate over the same inputs, exported from the entry bundle's side).
- **The sleep window.** From the config's start (22:00 by default) on the previous day to the wake, both in the house's time zone; the request's start is rounded down to the hour so the cache's key is stable for the morning (ADR 0028). The model cuts spans to the true window.
- **The history.** A loader over the statistics cache: state history for the doors and the people (one request), statistics for the charger, the water heater and the outside temperature, reusing the windows the Energy and live features already ask where they cover the night, so the cache answers from theirs.
- **Spans.** The function that turns a binary sensor's state history into spans moves from the Ask feature's evaluation into a provider both read (ADR 0025: a reading two features need lives in a provider). Ask's answers do not change; its tests are the proof.
- **The sheet.** An element in its own shadow root (ADR 0019) drawn by the sheet host: a title, the two parts as headed lists, the close button. It covers the screen on a phone-sized layout only in tests; on a tablet it is a centred sheet as the Ask sheet is.

### The stack's card

- The smart stack gains one rule, `brief`, placed before the agenda: between 5:00 and noon, with the brief enabled, it makes one card, not a filler, with no tone: the label "Morning brief", the weather line's value as its body and, as its foot, the count of the night's lines or "A quiet night". Its tap asks for the brief's sheet by id, as the car's card asks for the car's.
- The stack reads the brief's enabled switch from the config and nothing from the brief's feature (a feature never imports another): the card's body is built from the stack's own inputs (it already reads the forecast). The night's count is left out of the card if the stack would need the night's history for it: see Out of Scope.
- The agenda card stays; the two take turns.

### The config and the settings

- `morning_brief: {enabled?: boolean, sleep_from?: 'HH:MM'}`, parsed by the one schema (ADR 0015); `sleep_from` uses the reminder's time-of-day pattern. Resolved to `brief: {on: boolean; sleepFrom: number}` (a decimal hour).
- The device's settings gain the remembered day. It is not an appearance setting and has no control in the settings popup.

### What does not change

- The idle timer's table, the idle clock and the wake's 400 ms.
- The Status checks, the pill and the Home sentence.
- Every existing baseline: the visual suite's house is read in the afternoon, when no brief is due and the card's window is closed.

## Testing Decisions

A good test here calls a rule with a house and reads its line, or wakes the tablet as a person does and reads the sheet. It never reaches into the element's timers or the shell's fields.

- **Pure seam (ADR 0005).** `briefDue` at every edge (4:59, 5:00, 11:59, 12:00, a phone, disabled, the same day, the next day). Each Today rule and each night rule with literal inputs in both languages: applies, does not apply, the caps, a span still open, a span cut by the window's start. `briefModel`: quiet night, unavailable history, fewer than two Today lines. The stack's `brief` rule inside and outside its hours. Prior art: the idle timer's table test, the Status checks' and the stack's rule tests, the Ask evaluation's span tests (which move with the function).
- **The config and the settings.** The block's cases and the wrong time; the remembered day's read and write. Prior art: the config and settings tests.
- **The hass seam.** End-to-end on the full test house with the page's clock at a morning: go idle, touch, the sheet is open with its Today lines and the test house's door spans; thirty seconds pass on the page's clock and it is gone; a touch inside keeps it; a second idle and wake the same morning opens nothing; at 14:00 nothing; on the phone project nothing; `enabled: false` nothing; the stack card's tap opens it; the recorder's history failing gives "unavailable" with Today shown. Prior art: the idle spec and its helpers, the smart-stack spec, the Ask spec's lazy-chunk and failure cases, the chunks spec.
- **Accessibility.** The sheet's name, headings, focus on open and on close, Escape; `axe` on the open sheet. Prior art: the a11y spec and its sheet coverage test.
- **Baselines.** New only: the brief's sheet on a tablet, light and dark, English and French, and the stack's card at a morning. No existing baseline changes.

## Out of Scope

- A brief written by a language model (idea 27), the "don't forget" line (idea 57) and speaking the brief on a speaker.
- Opening the brief on a phone, or from a notification.
- The heat pump's run time: no provider reads a run from its history yet; it joins the night's chain when one does.
- The night's count on the stack's card when it would make the stack load the night's history; the card then shows the weather line only.
- An evening or weekly brief, a journal of past briefs, and any stored history of what was shown.
- Motion sensors in the night's list (a motion sensor fires all night in a lived-in house) and anything from a camera.
- Changing the idle timer, the agenda card or the Home sentence.

## Further Notes

- The idea said "the first wake after sunrise" and "for 10 s". The window is 5:00 to noon because the first wake in winter is before sunrise, and the close is thirty seconds because the night's list takes longer than ten to read; both are named constants.
- The idea's example mentions the heat pump's hours; see Out of Scope.
- "Night" in the glossary is the lights' mode. The brief's span of time is the **sleep window**, never "the night" in code or in an issue.
- The remembered day is per device by design: the wall tablet's first wake and a second tablet's are different moments for different people.
- Spec 33's sentence says how the house is now; the brief says what the day holds and what the night held. They are separate surfaces and may both be on screen.
