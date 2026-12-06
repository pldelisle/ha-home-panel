# Automations

What the Automations tab reads and computes ([spec 25](../../../docs/specs/25-automations.md)): which automations exist and which of their stored runs to show, today's runs and the ones still to come, and the words of each trigger, condition and action of a flow. This folder holds the pure rules (#271), the flow's graph and Mermaid definition (#272), and the tab's elements, its loader and the Mermaid mount (#273), which replaced the legacy panel's `src/auto.js`. Since Dashboards 12 ([spec 44](../../../docs/specs/44-every-pane-a-dashboard.md)) the tab is a dashboard: a header bar over three cards on the page grid, which the cards and the hub below draw.

## The folder

```
src/providers/
  automations.ts           automationsOf(states, names); upcomingRuns(configs, automations, now, sun, fmt); missedRuns(configs, automations, list, now, fmt); minutesOfDay(t, fmt); asList; triggerKind
src/features/automations/
  README.md
  outcome.ts               runOutcome(summary, trace, config, list): the run's closed Outcome (ADR 0061); failingCheck, conditionNodes, actionSteps (the steps a run took, which the flow's "N steps ran" counts too), outcomeKind, didNotRun
  reason.ts                checkReason(trace, check, config): why a check was false, the closed Reason; conditionAt
  outcome-text.ts          reasonText, outcomeClause, outcomeShort, stepLabel: the outcome and the reason in words
  traces.ts                isNoise(summary, config), noiseOf(configs), picks(list, selection, noise), fingerprint(automations), todayRuns(list, midnight, noise), reasonRuns(list, midnight, noise), midnightOf(now, fmt), elapsedText(startMs, now, t)
  sentences.ts             triggerText, conditionText, actionText, nameOf, durationText, cut, shortAlias (the names, states, templates and the domain and service key maps stay inside)
  graph.ts                 automationGraph(config, trace, summary, deps): the nodes keyed by the trace's paths, the edges, the run's sentence
  mermaid-def.ts           toMermaid(graph, tokens, compact); safeText and its four escapes (#97); mixHex
  timeline-layout.ts       timelineLayout(dots, widthPx, now, deps): the groups with their place, class, label row and description; dotClass
  index.ts                 automationsFeature (its `dashboard`)
  ids.ts                   automationIds(store): every automation.* and the sun
  loader.ts                TracesLoader: the runs every 20 s at most, the configs every 10 min, the traces of the picked runs and of today's runs that did not run; pickedRuns
  hub.ts                   AutomationsHub (one per panel store, hubFor): the loader, the pick and the cards on screen that the page's cards share
  feed.ts                  AutomationsFeed: a card's hold on the hub (joins while connected, gives it the API client)
  model.ts                 automationsModel(inputs, data, selection, deps) as the three together: todayModel, flowModel, rowsModel; automationsBar (the bar's line and chips); readState; automationsBrief
  flow-mount.ts            mountFlow(box, def, deps): Mermaid loaded, initialized per theme, rendered once per definition, decorated
  events.ts                SelectRunEvent, CloseSelectionEvent
  sheets.ts                FLOW_SHEET: the id of the flow's sheet a phone's list row opens
  identity.ts              AUTOMATIONS_ICON, AUTOMATIONS_COLOR: the subject's icon and colour, for the descriptor, the header and the sheet
  bar.ts                   automationsHeader: the dashboard's header bar
  kinds.ts                 automationsKind: the `auto:today`, `auto:flow` and `auto:list` items (a phone has no flow card)
  automations-card.ts      <hp-automations-card>: one card of the page, an item of the grid (kind today, flow or list)
  automations-sheet.ts     <hp-automations-sheet>: the flow's sheet, which a phone's list row opens (or any page with no flow card)
  run-timeline.ts          <hp-run-timeline>: the Today line, its legend, the "Didn't run" list and the tiles
  flow-card.ts             <hp-flow-card>
  automation-list.ts      <hp-automation-list>: the list of every automation
  styles.css               the feature's rules, adopted by its elements
test/unit/
  providers/automations.test.ts
  features/automations/{traces,sentences,timeline-layout,graph,mermaid-def,outcome,reason,outcome-text}.test.ts
  fixtures/traces/*.json    automation traces in the recorder's --traces format
  fixtures/moved/automations.json   the French of each message against the rewrite layer
```

## The rules it keeps

- The page is the bar and three full-row cards, Today, Last completed and Every automation, in that order until an admin arranges it. On a phone the page is Today's card, then the list (it has no Last completed card); a row (or a dot) selects an automation and asks the sheet host for `automations.flow`, whose sheet draws the selected card `framed` (the sheet says the name and closes). No flow is drawn, and Mermaid is not fetched, until that sheet opens; the selection goes when the sheet closes. A tablet draws the flow cards in the Last completed card, above the list; a page whose admin took that card off draws a pick in the sheet too.
- The three cards read the runs once, through the hub: the records are asked for while some card is on screen and not while none is, and the hub tells the pane to draw the bar again when the runs its chips count (`3 runs today`, `Next 6:00 pm`) arrive.
- Today's dots have a legend of four marks (ran, checked and did nothing, running now, still to come), as the flow has its lines, and a fifth, did not start (a dashed ring), on a day with a missed run.
- Under the legend, on a day with something to list, the "Didn't run" list: a row per run that did not run or was missed, the latest first, five at most; a row selects its run as its dot does. A missed run is a clock-time trigger of today with no run within its minute, past a grace of two minutes, unless the stored runs are too few to tell (`missedRuns`); its cause is the automation's state and `last_changed`. The traces the reasons need are read only for today's runs that did not run (the latest twelve), only while a card is on screen.
- How a run ended is parsed once into an outcome (`runOutcome`, [ADR 0061](../../../docs/adr/0061-a-run-is-parsed-once-into-an-outcome.md), [spec 35](../../../docs/specs/35-why-didnt-it-run.md)): the sentence, the status, the picker's and the line's dots, the cards' picks and the "Didn't run" list read the outcome, never `script_execution`. A run that did not run says why ("didn't run because Away mode was on"), from the failing step's recorded result; a reason the trace does not state quotes the check ("“Only on school days” was not true").
- A run is noise when its automation's every trigger is a `time_pattern`, or when a time-pattern run stopped at its condition: the tab leaves it out of today's line and the cards, but draws it when it is picked.
- The sentences say what Home Assistant's config says, never more: a name is the resolver's, a state the panel has no word for is Home Assistant's own, with underscores as spaces (a door's or a motion sensor's as Home Assistant writes it).
- A config's clock time is read as hours and minutes cut from Home Assistant's text (`18:00:00` is `6:00 pm` in English, `18 h` in French), written by `fmt.clock`, so no zone moves it. Every other time the tab shows is `fmt.time` (`fmt.timeSeconds` for a flow step, `fmt.hourOfDay` for the line's marks).
- A label in the flow is drawn as typed: `safeText` escapes it (`escapeLabel`, then `protectEntities`, `protectPercent`, `splitDollars`, in that order), and every node and edge line ends in its own `;`, the one Mermaid's entity pre-pass may eat (#97).
