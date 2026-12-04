// idleScene: which scene the idle screen lays out at an instant, from what its elements announce and the Appearance's StandBy (spec 47, ADR 0064).
// Pattern: a Strategy chosen by a pure selector (Gamma et al., Design Patterns; Bernhardt, functional core): the precedence is written
// once, StandBy, then Now Playing, then the clock; a later scene is one more fact, one more case and one more row of its test.
// Must not: read an entity, a setting or the clock, or know how a scene is drawn (the idle screen does).

/** The clock's scene (the clock with the stack's card beside it), or the Now Playing scene (the cover, the words and the brief clock). */
export type IdleScene = 'clock' | 'now-playing';

/** `now-playing` only when a speaker plays and the house is not in Night mode: under StandBy a bright cover is what the night look prevents. */
export function idleScene(facts: {standby: boolean; playing: boolean}): IdleScene {
  return facts.playing && !facts.standby ? 'now-playing' : 'clock';
}
