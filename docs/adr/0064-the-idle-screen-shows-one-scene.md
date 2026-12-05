# 0064: The idle screen shows one scene, picked by a pure rule from what its elements announce

Status: accepted (2026-12-04)

## Context

The idle screen is the view a wall tablet shows most of the day, and it had one layout: the clock, with the smart stack's card beside it. Music now wants it (a speaker plays: the cover, large), and later ideas want it too (photographs, a weather scene). Each would add a branch to the idle screen unless "what the idle screen shows" is a named decision made in one place.

The idle screen (`<hp-idle-screen>`) is a composition root in the shell (ADR 0017): it composes the clock feature and the smart stack and reads no entity. The smart stack already tells it whether it has something to show by the `hp-empty` event (ADR 0031), and StandBy (ADR 0060) already says, on the Appearance, when the house is in Night mode.

Three other ways were weighed: a bigger now-playing card inside the smart stack; a mode of the clock's element; the idle screen reading the speakers itself.

## Decision

A **scene** is what the idle screen lays out: the clock's scene (the clock, with the stack's card beside it) or the Now Playing scene (the cover, the title, the artist and the room over the blurred cover, with the time and the date smaller). The idle screen keeps one fact per element ("it has something to show"), learned from the `hp-empty` event each sends, and one pure function turns those facts and the Appearance's `standby` into the scene's name:

```ts
type IdleScene = 'clock' | 'now-playing';
function idleScene(facts: {standby: boolean; playing: boolean}): IdleScene; // 'now-playing' only when playing and not standby
```

The order of precedence is written once, in that function: StandBy, then Now Playing, then the clock. Pattern: a Strategy chosen by a pure selector (Gamma et al., _Design Patterns_; Bernhardt's functional core, imperative shell), over the announce-don't-ask protocol of ADR 0031.

## Consequences

- The idle screen still reads no entity: the element that knows whether music plays says so.
- A later scene (photographs, a weather scene) is one more element that announces itself, one more case in the rule and one more row in its truth table.
- The order of precedence is written once: StandBy, then Now Playing, then the clock.
- The price: the idle screen mounts each scene's element to hear it, so each MUST be idle-cheap: no subscription and no timer while the panel is active or its scene cannot show.

Rejected:

- **A bigger now-playing card inside the smart stack**: the stack is a rotation of small cards of one size; a card that pins itself and resizes the screen is a second layout hidden in the first.
- **A mode of the clock's element**: the clock would import the speakers and stop being the clock.
- **The idle screen reading the speakers itself**: the composition root would hold a rule, and the television rule would be copied a second time.

## Read

[Spec 47](../specs/47-now-playing-idle.md), "The decision this spec records"; ADR 0017 (the shell composes features); ADR 0031 (`hp-empty`, announce, don't ask); ADR 0060 (StandBy).
