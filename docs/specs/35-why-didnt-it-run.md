# Spec 35: Why didn't it run? Every run of an automation parsed once into an outcome, and its reason in a sentence: on the flow card, in a "Didn't run" list under Today's line, and a mark for a clock-time run that never started

Parent: none; idea 33 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #558.
Depends on: [25 Automations](25-automations.md), built: the stored runs and their traces through the API client (spec 12, ADR 0014); since [44 Every pane a dashboard](44-every-pane-a-dashboard.md) the tab is a dashboard of three cards.
Blocks: nothing.
Ships as: the tickets #588, #590, #591, #593, #594, #597 and #599 in one pull request; #602 (real traces as fixtures) is the owner's. Decision: [ADR 0061](../adr/0061-a-run-is-parsed-once-into-an-outcome.md).

Updated 2026-12-04 for v3: the Automations tab is now a dashboard (spec 44, Dashboards 12): "Today's line" is the **Today card** (`auto:today`, `<hp-run-timeline>`), so the "Didn't run" list is drawn inside that glass card under the dots' legend and above its tiles; the flow card's sentence is on the flow cards of the **Last completed** card (`auto:flow`) on a tablet and in the flow's sheet (`automations.flow`) on a phone or a page without that card. The loader belongs to the page's hub (`hub.ts`), not a pane. Rows reuse the list rows' glass recipe and tokens; the missed-run mark's tokens are in docs/design.md.

## Parent

Idea 33 of `docs/ideas-what-apple-would-do.md` ("Why didn't it fire?"), in its rules-based form: no model writes anything. It follows spec 25 (Automations), which is built: the stored runs and their traces through the API client (spec 12, ADR 0014), the pure graph of a flow, the sentences of a config's steps and the Today card. It blocks nothing. One new ADR: "A run is parsed once into an outcome, and every surface words the outcome". To be committed as `docs/specs/35-why-didnt-it-run.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The evening heating did not come on. The Automations tab shows a grey dot at 6 pm that says "checked, did nothing", and the flow card says the run "stopped at “Away mode is off”". That is the check's own wording, the condition as it was written, and the person has to turn it round in their head: the check wanted Away off, so Away must have been on. For a temperature the card says less still: "stopped at “Office is below 20°”", and not what the office was. And when an automation did not start at all (it was switched off, or Home Assistant was restarting at that minute) the tab shows nothing: no dot, no line, no trace to pick. The question the person came with, "why didn't it run?", has no sentence anywhere.

**The owner.** Home Assistant's trace has the answer: each check records what it found (the state it read against the state it wanted, the value against its limit, the time against its window). Reading it means opening Home Assistant's trace viewer, picking the run and reading raw JSON in the step's "changed variables" tab, which only the owner does and only at a desk.

**The maintainer.** How a run ended is decided in five places today, each from `script_execution` and `state` on its own: the flow's sentence, the card's status, the run picker's dots, the Today line's dot classes and the choice of the "last decision" card. They agree by copy, not by construction, and a new ending (a missed run, a run halted among its actions) would have to be added to each.

## Solution

Every run gets an **outcome**, and an outcome that is not "it ran" gets a **reason**, in one sentence, in the panel's language, computed by rules from the trace Home Assistant stored. Nothing is sent anywhere and nothing can be started, stopped or switched from it.

1. **The flow card** says why, not where: "At 6:00 pm, didn't run because Away mode was on." in place of "stopped at “Away mode is off”". A value is given with what it was: "… because Office was 21.4°, not below 20°." A time window: "… because it was 6:39 am, before 7:00 am." A run skipped by its mode: "… skipped, its earlier run from 5:58 pm was still going." An error: "… failed at “Set Living room to 21°”: " and Home Assistant's own message, quoted. A run that ran keeps the sentence it has today, word for word.
2. **Under Today's line**, a **"Didn't run" list** appears when something did not run today: one row per run with its time, the automation's name and the reason ("6:00 pm · Heating, evening setpoints · Away mode was on"). A row selects that run, as its dot does, and the flow card shows the check in red. On a day when everything ran, the list is absent and the card is as it is now.
3. **A missed run** gets a mark of its own: when an automation has a clock-time trigger that passed today and no run is stored at that minute, the line shows a hollow dot at that time and the list a row: "6:00 am · Heating, morning · didn't start: it was switched off", or "… it wasn't active until 7:12 am", or, when the panel cannot tell, "… no run is stored for that time".
4. **A screen reader** hears the reason in the dot's description and in the row; nothing depends on the red line of the flow.

Routine checks (the time-pattern runs the tab already leaves out as noise) stay out of the list; picked by hand, they get the same sentence.

## User Stories

1. As a household member, I want the flow card to say why a run did nothing, so that I do not have to turn a condition round in my head.
2. As a household member, I want the reason to name the thing and what it was ("Away mode was on"), so that I know what to change.
3. As a household member, I want a value's reason to give the value and its limit ("Office was 21.4°, not below 20°"), so that I see how far it was from running.
4. As a household member, I want a time window's reason to give the time it was and the bound it missed, so that "too early" is said as a time.
5. As a household member, I want a weekday's reason to name the day ("it was Saturday"), so that a weekday-only automation explains itself.
6. As a household member, I want a sun condition's reason to say whether it was before or after sunrise or sunset, so that "after dark only" reads plainly.
7. As a household member, I want a presence reason to say who was or was not home, so that "nobody home" is said in the words Who's home uses.
8. As a household member, I want a run that was skipped because the automation was already running to say so and since when, so that I do not look for a failed check.
9. As a household member, I want a run that failed with an error to name the step that failed, so that I know which device did not answer.
10. As a household member, I want Home Assistant's own error message quoted after the step, so that I can repeat it to the owner.
11. As a household member, I want a run that stopped at a check among its actions (after doing two steps) to say what it did and why it went no further, so that a half-done run is not read as a full one.
12. As a household member, I want a list under Today's line of what did not run today, so that I do not have to tap each grey dot to find the one I mean.
13. As a household member, I want each row of that list to carry its time, the automation's name and the reason, so that the list alone answers the question.
14. As a household member, I want a tap on a row to select that run and show its flow, so that I can see the check in its place.
15. As a household member, I want the list to be absent on a day when everything ran, so that a quiet day looks quiet.
16. As a household member, I want the list to show the latest five and say how many more there are, so that a noisy day does not push the flows off the screen.
17. As a household member, I want an automation that should have started at a clock time and did not to be marked on the line at that time, so that "it never started" is visible and not an absence.
18. As a household member, I want the missed run's row to say that the automation was switched off, when it was, so that the cause is the first thing I read.
19. As a household member, I want the row to say from when the automation was active again, when it was not at that time, so that a restart or a late switch explains itself.
20. As a household member, I want the panel to say "no run is stored for that time" when it cannot tell why, so that it never invents a cause.
21. As a household member, I want a run that ran to read exactly as it does today, so that nothing I know has moved.
22. As a household member, I want the routine checks every few minutes kept out of the list, so that it holds decisions and not refreshes.
23. As a household member, I want the reason of a check with several parts ("any of") to say that none passed and name up to two, so that a compound check does not produce a paragraph.
24. As a household member, I want a check the owner named with an alias to be quoted by that name ("“Only on school days” was not true"), so that the owner's words are kept.
25. As a household member, I want a template check to say that its template was false, with its alias when it has one, so that I am not shown Jinja.
26. As a phone user, I want the list under Today's card and a tap on a row to open the flow's sheet, as a list row does, so that the phone answers the same question.
27. As a phone user, I want a long reason to wrap inside its row at large text, so that nothing is cut.
28. As a French-speaking user, I want every sentence, reason and row in Québec French, with the house's display names, so that "parce que Mode absent était activé" reads as naturally as the English.
29. As a French-speaking user, I want times and values in the house's French formats (18 h, 21,4°), so that the reason matches every other figure.
30. As a keyboard user, I want each row to be a button in the tab order with a visible focus ring, so that I can select a run without a pointer.
31. As a screen-reader user, I want the reason in a dot's description, so that I do not need the flow to know why.
32. As a screen-reader user, I want the list to have a heading and each row one name (time, automation, reason), so that I can move through it by item.
33. As a screen-reader user, I want a missed run announced as "did not start", so that it is not confused with a run that checked and did nothing.
34. As the owner, I want every reason computed by the panel from the stored trace, so that nothing about my house leaves it and no model can state a wrong cause.
35. As the owner, I want the tab to stay read-only, so that no row, dot or card can run, enable or disable an automation.
36. As the owner, I want Home Assistant's error text shown as text and never as markup, so that a device's message cannot draw anything.
37. As the owner, I want a missed run claimed only when the stored runs reach back past that time, so that a trace Home Assistant already dropped is not called a miss.
38. As the owner, I want the traces of today's stopped runs fetched only while the tab is on screen and each one once, so that the wall tablet asks Home Assistant for nothing while it shows another tab.
39. As the owner, I want real traces of my own automations recorded as fixtures, one per outcome, so that the parser is tested against what my Home Assistant actually stores.
40. As an adopter, I want the feature to need no configuration, so that it works for any house whose account may read traces.
41. As an adopter, I want an account that may not read traces to see the refusal line it sees today and nothing new, so that the tab degrades as before.
42. As an adopter, I want a condition kind the panel has no rule for to fall back to "“<the check>” was not true", so that an integration's own condition still gets a sentence.
43. As an adopter, I want an automation written with no `id` (which keeps no traces) left out of the missed runs, so that it is not reported every day.
44. As a maintainer, I want a run parsed once into a closed outcome type, so that the sentence, the status, the picker's dot, the line's dot and the choice of cards cannot disagree.
45. As a maintainer, I want a check's recorded result parsed once into a closed reason type, so that the wording never reads a raw trace field.
46. As a maintainer, I want the outcome and the reason as pure functions over the trace, so that every sentence is tested by calling a function with a fixture.
47. As a maintainer, I want a test that parses every trace fixture and fails on an outcome of kind "unknown", so that a new recording that the parser does not understand is caught in CI.
48. As a maintainer, I want the first step to change no pixel and no word, so that the refactor is proven by the existing baselines before anything new is drawn.
49. As a maintainer, I want the new words in the catalogs as message keys with ICU arguments, so that French is written, not assembled.
50. As a maintainer, I want the full test house to keep its three finished runs, so that every existing baseline is unchanged and the new ones come from a house made for them.

## Implementation Decisions

### The decision this spec records (new ADR)

**A run is parsed once into an outcome, and every surface words the outcome.** The pattern is "parse, don't validate" (King; ADR 0015 applies it to the config, ADR 0040 to a model's reply), here applied to Home Assistant's trace: one pure function takes a run's row of the list and, when it is held, its trace and its config, and returns a closed discriminated union. Everything downstream (the flow's sentence, the card's status, the picker's dot, the line's dot, the choice of the "last decision" card, the "Didn't run" list) takes the outcome and never reads `script_execution`, `state` or a step's `result` again. The consequences the ADR states:

- A new ending is one new member of the union, and the compiler lists every place that must word it (an exhaustive `switch` with a `never` check).
- The five places that decide today how a run ended become one; they cannot disagree.
- The wording is a second pure layer over the outcome (Bernhardt, functional core; the tab's sentences already are), so a sentence is tested without a trace and a parse without a catalog.
- The price: a trace field the union has no member for is invisible until the union grows; the `unknown` member and the fixture test below make that loud instead of silent.

The alternative the ADR rejects: a model that reads the trace and writes the sentence (idea 33's larger form). A trace is structured data whose every case can be enumerated, the sentence must be in two languages with the house's display names, and a wrong cause stated with confidence is worse than "no run is stored".

### The outcome

```ts
type Outcome =
  | {kind: 'ran'; steps: number; seconds: number | null}
  | {kind: 'running'; at: string | null; since: number}                 // the path of the step it waits at
  | {kind: 'stopped'; check: string; reason: Reason}                    // a condition of the automation was false
  | {kind: 'halted'; step: string; reason: Reason; steps: number}       // a condition among the actions was false
  | {kind: 'skipped'; why: 'already_running' | 'max_runs'; since: number | null}
  | {kind: 'failed'; step: string | null; message: string | null}
  | {kind: 'ended'; how: 'aborted' | 'cancelled'; steps: number}
  | {kind: 'unknown'; execution: string};
```

- The parser takes `(summary, trace | null, config | null)`. With the row alone it returns the outcome's kind with what the row knows (a `stopped` whose reason is `{kind: 'unstated'}`); with the trace it fills the check and the reason. A caller that only needs the kind (the line's dot, the picker's dot) does not need the trace.
- The mapping from Home Assistant's `script_execution`: `finished` is `ran`; `failed_conditions` is `stopped`; `failed_single` and `failed_max_runs` are `skipped`; `error` is `failed`; `aborted` whose last step is a condition among the actions with a false result is `halted`, any other `aborted` and `cancelled` are `ended`; no `script_execution` with the state `running` is `running`; anything else is `unknown` and carries the word.
- The failing check of a `stopped` run is the rule the graph has today: among the visited condition steps whose result is false, the one with no failing step under it, the latest by timestamp and then the deepest by path.
- `skipped.since` is the start of the same automation's run that was going at that instant, found in the stored runs; null when none is stored.
- A missed run is not an `Outcome`: it has no run. It is its own small type (below), and the two meet only in the view model.

### The reason

```ts
type Reason =
  | {kind: 'state'; entity: string; was: string; wanted: string[]}
  | {kind: 'value'; entity: string; attribute: string | null; was: number; above: number | null; below: number | null}
  | {kind: 'time'; was: string; after: string | null; before: string | null}   // clock times as Home Assistant wrote them
  | {kind: 'weekday'; was: string}
  | {kind: 'sun'; wantedAfter: string | null; wantedBefore: string | null}
  | {kind: 'template'}
  | {kind: 'none_of'; parts: Reason[]}                                         // an `or` whose every part failed
  | {kind: 'unstated'};                                                        // the check's own sentence, said to be untrue
```

- The reason is parsed from the failing step's recorded result and the matching condition of the config (the entity and the alias come from the config; what was found comes from the trace). A state check's result carries the state it read and the state it wanted; a numeric one the value and its limits; a time one the time and its bounds; a sun one the wanted bounds. Every field is optional in the parser: a result that lacks what its kind needs is `unstated`, never a thrown error and never a guessed value.
- A check with an alias is always `unstated`: the owner named it, and the sentence quotes the name.
- A `not` and a kind the panel has no rule for (a zone, a device, a trigger id, an integration's own) are `unstated`.
- An `or` whose every part failed is `none_of` with each part's reason; an `and` stops at its first failing part, which is the failing check itself.

### The wording

- A second pure module turns `(outcome, context)` into the sentence and `(reason, check)` into the reason's clause, through the catalogs (ADR 0013). It reuses the tab's existing vocabulary for names, states, values and clock times, so "open", "motion" and "21.4°" are the words the flow already uses.
- The flow card's sentence keeps its shape: how it started, then what happened. Only the second half changes for a run that did not run: "didn't run because {reason}", "skipped, its earlier run from {time} was still going", "failed at “{step}”: {message}", "stopped after {n} steps because {reason}". A `ran`, a `running` and an `ended` outcome produce today's words exactly.
- The reason's clauses: a state "{name} was {state}"; a value "{name} was {value}, not below {limit}" (or "not above", or "not between"); a time "it was {time}, before {after}" (or "after {before}"); a weekday "it was {day}"; a sun "it was before sunset" and its three siblings; a template "its template was false"; `none_of` "none of its {n} checks passed" followed by up to two parts; `unstated` "“{check}” was not true".
- Home Assistant's error message is a value: quoted, cut at 60 characters as today, and placed as text.
- French is written per key, not derived: the past tense agrees through the names module where a display name needs its article, as the smart stack's sentences do.

### The "Didn't run" list

- The Today card's view model gains `didNotRun`: the rows (at most five, the latest first) and the count of the rest. A row is `{key, time, name, reason, item, run?}`; `run` is absent for a missed run. The list holds today's runs that are not noise and whose outcome is `stopped`, `halted`, `skipped` or `failed`, and the missed runs.
- The element (`<hp-run-timeline>`, inside the Today card `auto:today`) draws it under the line's legend and above the tiles, as a list of buttons in the list rows' recipe (`.aurow`'s tokens); a row raises the same selection event a dot raises, which the card hands the page's hub (`hub.ts`): the Last completed card draws the run first on a tablet, the flow's sheet opens on a phone. With no row the element draws nothing there: no heading, no empty line.
- A dot's description (the text a screen reader says) gains the reason when the outcome has one.

### The loader

- The loader fetches, beside the traces of the four picked runs, the traces of today's runs that need one for a reason (`failed_conditions`, `error`, `aborted`), the latest twelve at most, each once (a finished run's trace does not change, the rule it already applies). Until a trace has arrived the row shows the outcome's words with no reason, and gains it on the next update: no placeholder, no spinner.
- Nothing changes in when the list of runs is read (twenty seconds, forced by a change of the automations' states) or in the pause while the pane is off screen.

### The missed run

- A provider function beside the upcoming runs (ADR 0025: the Home pane's "Coming up" reads that provider) returns today's missed runs: for each automation with an item id and a known config, each enabled `time` trigger whose `at` is a literal clock time more than two minutes past, with no stored run of that automation starting within the minute after it.
- It claims nothing when it cannot know: an automation whose stored runs do not reach back to before that time while it holds as many as Home Assistant keeps (the config's `stored_traces`, five by default) is left out; so are a trigger whose `at` names an entity, a `sun` trigger (the panel knows the next sunrise, not the last) and every other trigger kind.
- The cause is one of three, from the automation's entity alone: `off` (it is off now and was at that time), `inactive_until` with the instant its state last changed (it is on, since after that time: switched on late, or Home Assistant started late; the sentence says "wasn't active until", which is true of both) and `unknown`.
- On the line a missed run is a fifth mark, a hollow dot with a broken ring, with its word in the legend only on a day that has one.

### What does not change

- The graph, its Mermaid definition and the flow's colours. The failing check is already drawn in red with the stop after it.
- The noise rule, the four cards and their order, the run picker, the tiles' figures and the list of every automation.
- The API client: `trace/list` and `trace/get` are the reads it has.

## Testing Decisions

A good test here calls the behaviour from outside: a trace in, an outcome out; an outcome in, a sentence out; a house in, what the pane shows out. No test reads a private field of the loader or the shape of an element's template. The two seams of ADR 0005 are enough, and no new seam is added.

**The pure seam (unit).**

- The outcome parser over the trace fixtures, one assertion per fixture, plus a table of rows with no trace for each `script_execution`. Prior art: the graph's tests fold the same fixtures' config with a run.
- A test that walks every trace fixture file and fails when any run parses to `unknown`: a new recording the parser does not understand breaks CI. Prior art: the recorded-model suite of spec 29 parses every saved reply.
- The reason parser as a table: for each kind, a result that has its fields, one that lacks them (`unstated`), an aliased check, a `not`, an `or` of two failing parts.
- The wording in both languages for every outcome kind and every reason kind, on literal outcomes (no trace in these tests). Prior art: the sentences' tests and the moved-strings file of the feature.
- The missed runs as a table over `(configs, automations, list, now)`: a time that passed with a run, without one, off, on since later, stored runs that do not reach back, an entity-valued `at`, an automation with no id.
- The view model: the list's rows, its cap and its count, a dot's description with a reason, and the unchanged output for the existing fixtures (the model's tests of today keep passing untouched).
- New made-up fixtures in the recorder's trace format cover what the six existing ones do not: a numeric check that failed, a time window, a weekday, an `or` of two, a skipped run with the run it overlapped, a condition among the actions. The owner's recordings replace them when they exist.

**The hass seam (end-to-end, the harness).**

- The test house's automations may each declare how their run ended (finished by default, as today). One describe block serves a house with a stopped run, a failed one and a missed one, and asserts: the flow card's sentence, the list's rows and their order, a tap on a row selecting the run, the row as a 44 px target, the dot's description, no `trace/get` while another tab is shown, and the tab's accessibility scan. Prior art: the Automations pane's block of the end-to-end suite, which already serves its own automations and counts the `trace/list` reads.
- The phone: a row opens the flow's sheet.
- Baselines: the full test house's are unchanged by every ticket (its three runs finish, and its one clock trigger is still to come at the reference instant). New baselines come from the house above: the Automations tab on a tablet in light and dark, in English and French, and on a phone in light English.

## Out of Scope

- A model that writes the explanation, or that answers a follow-up question about a run (idea 33's larger form, and "Point and ask", spec 36).
- A plain-language paragraph for each automation's whole config. The flow already words every trigger, check and action; one paragraph per automation is a later spec.
- Any control: running an automation now, enabling or disabling one, re-running a trace.
- Runs before today in the list. The run picker of a selected automation still reaches its last eight runs, each with its sentence.
- Missed runs of `sun`, `time_pattern`, state and every other trigger kind. Only a literal clock time can be known to have passed.
- Script traces, and an automation's trace of a script it called (the flow draws the call as one step).
- A "Why?" on the Home pane or in the smart stack; the plain-language status (spec 33) may later read the same outcomes through the provider.
- Changing how many traces Home Assistant keeps.

## Further Notes

- The trace fixtures in the repository are made up in Home Assistant's reply shape. The fields a check records (`state` and `wanted_state` for a state check are in the existing fixtures; the numeric, time and sun ones are from Home Assistant's condition helpers) MUST be confirmed by one real recording per outcome before the reasons that depend on them are trusted on the live house; that recording is the owner's ticket, and the parser's "every field optional, else `unstated`" rule is what makes a wrong guess harmless in the meantime.
- Home Assistant updates an automation's `last_triggered` only when its conditions pass, which is why the list of every automation can say "6:00 pm yesterday" for an automation that was triggered and stopped today. The "Didn't run" list is where today's stopped run shows; the list of every automation is left as it is.
- The tab's refusal for a non-admin account covers this spec too: with no runs there are no outcomes, and the missed runs are not computed without the list.
- The title says "run", not "fire": the tab's words are "ran" and "run" throughout, and the glossary gets one word per concept.
