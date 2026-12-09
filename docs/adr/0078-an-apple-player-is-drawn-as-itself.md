# 0078: A HomePod mini, a HomePod or an Apple TV is drawn as itself

Status: accepted (2026-12-09)

## Context

The Media page drew every speaker with the same speaker icon and the same drum, so a house of HomePods read as a row of identical cylinders. The owner asked for a HomePod mini, HomePod or Apple TV icon when that is the device.

## Decision

- **The device registry says what a player is.** `speakerDeviceOf` (`src/providers/media-players.ts`) reads the model of the player's device: "HomePod mini" (or its hardware id `AudioAccessory5,*`) is a `homePodMini`, any other "HomePod" (`AudioAccessory1,*`, `6,*`) a `homePod`, "Apple TV" (`AppleTV*`) an `appleTv`. When the device names a maker it must be Apple. No device, no model, or a model the rule does not know: a `speaker`, as before.
- **Three objects join the tile's set** (`homePodMini`, `homePod`, `appleTv`, 26 in all), each with its own line icon for the badge, the media card's disc, the player sheet and its switch menu, and its own kind word ("HomePod mini", "HomePod", "Apple TV", the same in French: product names).
- **The drawings are the panel's own, in black.** They are the plain forms (a sphere a little wider than tall with a flat touch top, a wide cylinder with rounded edges and a recessed touch top, a small square box with its silver remote) in the object set's style, not copied from any picture or artwork. The owner asked for black, the finish these almost always come in: a black finish (`--o-x-*` tokens, `.xh .x1 .x2 .x3 .xl`) that stays black on both themes, a step lifted on the dark one. The touch surface glows in the tile's tone only while the player plays.
- An Apple TV stays where any non-Samsung player is: listed with the speakers, with play and volume.

## Consequences

- A house whose players are not Apple sees no change.
- The rule is by model text, so a new Apple model name needs a line in `speakerDeviceOf`.

Rejected:

- **Matching on the entity's name** ("Kitchen HomePod"): a renamed entity would change its drawing; the registry's model does not.
