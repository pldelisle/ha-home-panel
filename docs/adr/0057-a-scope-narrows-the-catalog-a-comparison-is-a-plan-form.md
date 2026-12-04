# 0057: A scope narrows the catalog, and a comparison is a plan form the panel computes

Status: accepted (2026-12-04); extends [0040](0040-the-model-plans-the-panel-computes.md)

## Context

Ideas 25 ("Point and ask") and 37 ("Explain this chart") want one gesture: point at a chart or a tile and read what the panel can say about it, "is this normal?", "is that more than last week?". As first written, idea 25 sends the sensor's last 30 days to a model and shows the model's two sentences. That breaks both halves of ADR 0040: readings leave the house, and a model's words reach the screen. Spec 29's vocabulary has one sensor, one period and no comparison, so the Ask sheet cannot answer either question today.

Three alternatives were weighed and rejected:

- **Send the sensor's 30 days to the model** (idea 25 as written): readings leave the house, a small local model gets arithmetic over a month wrong with confidence, and its text reaches the screen.
- **A model-written sentence over figures the panel computed:** still model text on screen, untestable and untranslatable, and the French becomes the model's.
- **A separate "explain" sheet:** two sheets for one job, with two sets of states, live regions and baselines.

## Decision

- **Pointing gives the model less, not more.** A scope (the one sensor a press of Ask about names) reduces the catalog sent with a typed question to that one entry. The sheet's opening answer and its suggested questions are plans the panel writes itself and runs with no model call.
- **A comparison is a fourth plan form, `compare`, with a field `against: previous | usual`,** evaluated by pure functions over the recorder's statistics like the other three. The period before is the same length ending where the period starts, cut at the same elapsed hour for a period that includes now.
- **"Usual" is a written rule:** the 10th to the 90th percentile, by nearest rank, of the sensor's daily figures over the 28 days before the period (the usual band), and no band under 14 days with rows. It is one pure function in the core, `usualBand` in `src/core/usual.ts`, because the anomaly notes of a later spec read the same definition.
- **The two sentences are the panel's,** chosen from the message catalogs by the verdict, the kind and the period.

## Consequences

- ADR 0040 stands without an exception: no reading, state or entity id leaves the panel, and a scoped question sends less than an unscoped one.
- The explanation is two sentences in the panel's language, the same for the same history, and testable as a pure function.
- A model outage costs only typed questions: the opening comparison and every suggestion need no model.
- The price: no free-form "why", no comparison of two sensors, and a verdict of "usual" that is a percentile rule, not judgement; about one day in five is outside the band by construction, which the wording ("higher than usual", not "abnormal") owns.
- Raising the instructions' version for the new field makes an old recording stale until the owner records again.

## Read

[Spec 36](../specs/36-ask-about.md), "The decision this spec records", "The comparison" and "The scope"; ADR 0040; ADR 0025.
