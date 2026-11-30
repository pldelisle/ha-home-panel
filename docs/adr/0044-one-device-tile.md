# 0044: One device tile in the kit; a subject passes a model and never styles it

Status: accepted (2026-11-30); takes effect with the device tile ticket of [spec 30](../specs/30-design-refresh.md)

## Context

A device is drawn today by whichever subject owns it: the light tile, the phone's stat tile, Climate's room tile, the media tile, Security's sensor rows. Each has its own stylesheet and its own idea of where the name and the state go. [Spec 31](../specs/31-device-tiles.md) adds fourteen kinds of device; with the present pattern that is fourteen more stylesheets, and the approved sketches show one anatomy for all of them.

## Decision

- **`<hp-device-tile>` is the only way to draw a device.** It lives in the UI kit, in its own shadow root (ADR 0019).
- **A subject passes a view model**: `kind`, `name`, `state`, `tone`, `active`, `attention`, `level`, `object`, `unavailable`, and may fill the `controls` and `aside` slots. It does not style the tile, and no feature stylesheet selects into it.
- **The anatomy is fixed**: a badge, the kind over the name, the state as the large figure, a drawn object at the bottom right, and a wash that shows the state or the level.
- **The model is computed by a pure function** per kind, tested without a DOM; the element is a humble object.
- **The tile sizes itself by its container** (`container-type: size`, type scaled from `1cqmin` with pixel floors), and drops its controls, object and kind line in that order as it shrinks. A later layout that lets the household resize tiles needs no second element.
- **It acts as what it is**: a `<button>` when a tap acts, with the state in its accessible name; a slide that sets a level is also a focusable slider with the arrow keys.
- **The existing device tiles become uses of it**, one subject per ticket. A well that only shows a figure (the kit's `.tile`) is not a device and is not changed.
- **Each design draws it its own way.** Liquid Glass uses the glass recipe of ADR 0042; Material draws a tonal container with no wash, rim or blur.

## Consequences

- A new kind of device is a provider, a model and a set of strings. It adds no stylesheet.
- A subject that wants something the tile cannot show must change the kit for everyone, or use a slot. That friction is intended.
- The light tile's own gestures and its linked-pair layout have to fit the tile's `level` and slots; the Lights ticket of spec 30 is where that is proven.
- The object drawings are the panel's own, one lazy chunk, in one style. GlassHome's pictures are not used.

## Read

[Spec 30](../specs/30-design-refresh.md) and [spec 31](../specs/31-device-tiles.md); ADR 0019 (own shadow roots); ADR 0042 (glass in the content layer); Michael Feathers, _The Humble Dialog Box_.
