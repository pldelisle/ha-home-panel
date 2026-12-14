# 0080: Thread signal comes from the Thread RSSI integration's sensors

Status: accepted (2026-12-14)

## Context

The owner asked for the Thread RSSI integration (github.com/thomaswitt/ha-thread-rssi, MIT) on the Network page (spec 56). It is two things: a Python integration that reads each Matter-over-Thread device's neighbour and route tables through Home Assistant's Matter client and exposes each side of each link as a sensor, and a 1,750-line Lovelace card that draws them. The panel runs in the browser with a person's `hass`: it has no Matter client, and reading Matter attributes is not something a frontend can do.

Three ways were weighed: port the Python polling into the panel's own `home_panel` integration and serve it over a websocket command; read the Thread RSSI integration's sensors; or embed its card.

## Decision

- **The panel reads the Thread RSSI integration's entities** (found by their `thread_rssi` attribute, never by id) through a provider, `src/providers/thread-rssi.ts`, an anti-corruption layer like the UniFi one. The household installs the integration; a house without it shows nothing of spec 56.
- **The card is not embedded.** Its rules (the dBm bands, the weaker direction, the parent, what counts as an issue) are re-expressed as pure functions with tests, credited in the module headers; its views are redrawn in the kit (health tile, card, sheets, the connection map).
- **The polling is not ported** into `home_panel`. The integration's sensors are recorded with statistics, which is what the 24-hour chart needs, and the integration has its own options, tests and maintainer.

## Consequences

- One more integration to install, from HACS; the panel's install guide says so.
- The connection map can draw a Thread device under its parent router, the gap spec 54 left open.
- A change to the integration's attributes is caught at one place, the provider, whose fixtures pin the version read (1.6.1).
- A border router the integration can't name (an Apple or Google hub) is named in the panel's config (`network.thread.names`).
