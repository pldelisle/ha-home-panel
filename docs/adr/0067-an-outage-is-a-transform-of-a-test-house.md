# 0067: An outage is a transform of a test house, and one sweep reads every tab

Status: accepted (2026-12-06)

## Context

The evenings that go wrong are the ones where something is down: a group of bulbs unreachable, the energy provider's cloud offline, the heat pump's cloud not answering, Home Assistant still starting. On those evenings a tile has shown "NaN°", a card has drawn as an empty box, and a French screen has shown an English word.

The behaviour suites know one healthy house and one nearly empty one. "Unavailable" is tested where somebody thought of it, tile by tile, and no test says "whatever is down, no pane shows garbage", so each new feature has to remember to write its own. The two seams of ADR 0005 (the `hass` boundary and pure functions) must both be able to see the same broken house.

Two other ways were weighed: one screenshot per outage per tab, and a crawler that also clicks everything.

## Decision

An **outage** is `{name, house, config, recorder}`: a pure function from a test house to a test house, a patch of the panel's config (an outage of a thing the full house does not configure by default, such as the heat pump, turns it on), and whether the recorder answers. It lives in a registry. The harness applies an outage named in the URL before it hands over the first `hass`, and the fake `hass` takes the same name when it reads a house; neither grows other behaviour. An outage never deletes an entity: "unavailable" is Home Assistant's own state word with the attributes an unavailable entity keeps, and a missing entity is the bare test house's subject. The first five: the kitchen's light groups and their members unavailable, the energy challenge provider's entities unavailable, the heat pump configured and unavailable, the recorder answering every statistics request with an error, and every entity unavailable but the sun, as while Home Assistant starts.

One generic **sweep** opens every tab of the healthy full house and of each outage, in English and in French, on both screens and in both engines. A collector run in the page returns the visible texts and the visible card boxes and judges nothing (a Humble Object). Rules are pure functions over what it collected, run in order, one per kind of garbage: `not-a-value` (`NaN`, `undefined`, `null`, `Infinity` or `[object Object]` as a word), `raw-key` (a message key of the catalog), `empty-card` (a visible card of at least 40 px each way with no text and no drawing) and, in French only, `english-in-french` (a text equal to an English catalog entry without parameters whose French entry differs). A finding is `{scenario, tab, language, rule, text, element}`. The sweep collects every finding of a run, subtracts the known findings and fails with the remainder as a table.

The known findings are a list in which each entry names its issue. A known finding that did not occur fails the run, so the list cannot rot. An allow-list for a text a rule reports wrongly starts empty and carries a reason per entry.

Pattern: Test Data Builder with a named variation (Freeman and Pryce, _Growing Object-Oriented Software_; Fowler, ObjectMother) in a Registry (Fowler, _Registry_), and a Specification per rule (Evans and Fowler).

## Consequences

- An outage is data plus a pure function, so both seams of ADR 0005 use it, two compose, and an outage is tested without a browser. The harness gains no behaviour beyond applying it.
- One generic test replaces a per-feature duty to remember the bad evening. Its rules are negative (what must never show), so a new tab or feature is swept with no entry anywhere, and a new integration's outage is one registry entry.
- The French rule takes its English words from the catalogs, so there is no word list to keep.
- The price: a negative rule cannot say what should show. A feature that draws a wrong but well-formed value passes the sweep, and its own tests are still owed.
- The price: the sweep reads the tabs only; sheets, popups and the idle clock are outside it until a later rule set widens it.

Rejected:

- **One screenshot per outage per tab**: ten tabs, five outages, two themes and two screens make 200 more baselines for states whose fault is a word, not a pixel.
- **A crawler that also clicks everything**: it is unbounded, and the sheets' states belong to their features' tests.

## Read

[Spec 39](../specs/39-webkit-and-outages.md), "The decisions this spec records", "The outages" and "The sweep"; ADR 0005 (two seams for tests, amended by ADR 0056).
