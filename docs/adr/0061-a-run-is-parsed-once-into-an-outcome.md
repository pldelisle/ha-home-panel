# 0061: A run is parsed once into an outcome, and every surface words the outcome

Status: accepted (2026-12-04)

## Context

How an automation's run ended was decided in five places, each from the trace row's `script_execution` and `state` on its own: the flow's sentence in `src/features/automations/graph.ts`, the flow card's status and the run picker's dot in `model.ts`, the Today line's dot classes (`dotClass` in `timeline-layout.ts`) and the choice of the "last decision" card (`picks` in `traces.ts`). They agreed by copy, not by construction, and a new ending (a missed run, a run halted among its actions) would have had to be added to each. Spec 35 adds a reason to every run that did not run ("didn't run because Away mode was on"), which reads a step's recorded `result` as well: a trace is the panel's second least trusted structured input, after a model's reply, and its fields vary by condition kind and by Home Assistant version.

## Decision

- **One pure parser** (`runOutcome` in `src/features/automations/outcome.ts`) takes a run's row of `trace/list` and, when held, its trace and its config, and returns a closed discriminated union, the **outcome**: `ran`, `running`, `stopped` (a condition of the automation was false), `halted` (a condition among the actions was false), `skipped` (its mode refused it), `failed`, `ended` or `unknown`.
- **A failed check is parsed once** (`checkReason` in `reason.ts`) into a closed **reason** union: `state`, `not_for_long` (a state check with `for` whose state had not lasted yet), `value`, `time`, `weekday`, `sun`, `template`, `trigger` (a trigger-id check), `none_of` and `unstated`. Every field is optional in the parser; a result that lacks what its kind needs is `unstated`, never a thrown error or a guessed value.
- **A second pure layer words them** from the catalogs (`outcome-text.ts`, ADR 0013), so a sentence is tested on a literal outcome and a parse without a catalog.
- **Nothing downstream reads a raw trace field again**: the sentence, the status, the picker's dot, the line's dot, the cards' picks and the "Didn't run" list all take the outcome. `grep script_execution src/features/automations` finds `outcome.ts` only.

The same pattern ("parse, don't validate", King) is ADR 0015's for the config and ADR 0040's for a model's reply.

## Consequences

- A new ending is one new member of the union, and the compiler lists every place that must word it (an exhaustive `switch` with a `never` check).
- The five places that decided how a run ended become one; they cannot disagree.
- The wording is a second pure layer over the outcome (Bernhardt, functional core), as the tab's sentences already are.
- The price: a trace field the union has no member for is invisible until the union grows. The `unknown` member and a unit test that parses every trace fixture and fails on `unknown` make that loud instead of silent.

Rejected: a model that reads the trace and writes the sentence (idea 33's larger form). A trace is structured data whose every case can be enumerated, the sentence must be in two languages with the house's display names, and a wrong cause stated with confidence is worse than "no run is stored for that time".

## Read

[Spec 35](../specs/35-why-didnt-it-run.md), "The decision this spec records", "The outcome" and "The reason"; ADR 0013; ADR 0015; ADR 0040.
