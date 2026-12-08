# 0072: The lights key turns lights on bare and never touches Adaptive Lighting

Status: accepted (2026-12-07)

## Context

The Lights bar's pill only turns lights off, and only while one is on. Once the house is dark, bringing the evening's lights back is a tap on each room's bulb.

Houses run Adaptive Lighting, usually one instance per room, and some rooms have none. Adaptive Lighting decides brightness and colour all day and holds the sleep look at night. A light turned on _with_ a brightness or a colour leaves adaptation: with `adapt_only_on_bare_turn_on` it is marked as manually controlled, and with `take_over_control` a later change is too. The house then sits in the wrong light until somebody notices. A "lights on" key that fights Adaptive Lighting is worse than none.

The household's rules also stand: a scene must not overlap an automation, and the panel switches only what the household taps (monitoring first); it adds no automation, scene or helper.

Spec 51 asks three things the panel could not answer: which lights to bring back, how to turn them on, and where the answer to "which" lives so that every screen gives the same one with nothing written.

## Decision

The lights key turns lights on bare and never touches Adaptive Lighting. Back on sends, in order:

1. At most one `scene.turn_on` with the time-of-day scene, only when the config names one for this hour, every `light.*` in its `entity_id` attribute is in a tile with no Adaptive Lighting switch, and at least one of them is a light to bring back. Its lights then leave the rest.
2. One bare `light.turn_on` per Adaptive Lighting switch (switches in id order), with `entity_id` the lights to bring back of the tiles that switch runs, then one for the lights of tiles with no switch. The data has the key `entity_id` and nothing else.

It never sends a brightness, a colour, a kelvin, a transition, a `switch.*` call or an `adaptive_lighting.*` call. All off is unchanged: one `light.turn_off` on every lit light.

Which lights come back, the first that gives at least one:

1. The recorder's memory (`bring_back: last`, the default): the lights whose last change from `on` to `off` came within ten minutes before the house went dark, over the last `remember_hours`.
2. The configured set, `lights_key.lights` (always first with `bring_back: set`).
3. The rooms Adaptive Lighting runs (their switch is on).
4. Nothing: the key is not drawn while the house is dark.

Pattern: Command as data (ADR 0023), so a unit test pins the shape of every call; and the recorder as the house's memory through the statistics cache (ADR 0028), so no value is stored.

## Consequences

- The key cannot take a light out of adaptation by construction: a bare `light.turn_on` is adapted under every setting of the integration, it clears an earlier manual mark on the off-to-on change, and the result honours the switch's sleep mode and its brightness and colour twins. A unit test pins that every command is `light.turn_on` with `entity_id` only, or `scene.turn_on`.
- One call per switch keeps each call one Adaptive Lighting profile; a request naming lights of different profiles makes the integration skip interception.
- The same answer on every screen with nothing written to the house or to the system data.
- The price: the memory needs the recorder (a house without it falls back to the set, then to the adaptive rooms), and the integration's `intercept` option decides whether a light shows its old look for an instant before it adapts.

## Rejected

- **`adaptive_lighting.apply` with `turn_on_lights`.** It works only where the integration's services exist, its `adapt_brightness` and `adapt_color` default to true so the panel would have to mirror each twin switch to respect a house's night hold, and it is a second path to the same result.
- **A scene for every room by time of day.** A scene sets brightness and colour, which takes an adaptive light out of adaptation; it is kept only for rooms without the integration, and only when named.
- **Remembering the set in the frontend system data.** Only an admin may write it (a wall tablet often is not), and it would miss lights turned off by a switch or an automation; the recorder already holds the answer.
- **Each light's `last_changed`.** A restart of Home Assistant sets every light's `last_changed` to the start, so every light would look like it went dark together.
