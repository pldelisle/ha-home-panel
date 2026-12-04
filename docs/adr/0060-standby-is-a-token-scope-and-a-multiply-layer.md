# 0060: StandBy is a token scope and a multiply layer on the idle overlay

Status: accepted (2026-12-04)

## Context

A wall tablet rests on the idle clock all night, white on a drifting wallpaper, with a coloured weather icon and a smart stack card beside it, and it lights the room it faces. The panel cannot dim a tablet's backlight; it can only draw fewer and darker pixels, in the one colour that disturbs sleep the least: a deep red, as a phone's bedside night mode does.

The idle screen is two features (the clock and the smart stack) in their own shadow roots, in two design languages (Liquid Glass and Material) and two themes, with the stack card drawn by the glass recipe (ADR 0042) under Liquid Glass. A night look written as rules inside each element would be four stylesheets to keep in step, and the next element placed on the idle screen would be a fifth. Since spec 41 a screen is also Asleep one of three ways (`clock`, `dim`, `black`); only the clock is a look worth recolouring.

Three other ways were weighed: a `standby` attribute on each element with red rules in each stylesheet; forcing the dark theme while idle; and a CSS `filter` chain on the overlay.

## Decision

While the house's Night mode entity is on (`night_mode` under `entities:`, read by one provider) and the idle clock shows, the idle overlay, which the frame already owns, gains two things, and nothing else changes:

- **A token scope.** The overlay (`.app.standby .idle[data-asleep='clock']`) paints an opaque black background and redeclares the colour and surface tokens the idle screen's elements read: the foreground white, the secondary foreground white at 72 percent, the card fills (`--card`, `--g-card`, `--hp-frost-card`) transparent, the edges (`--g-edge`, `--m-edge`) a 1 px inset line of faint white, the blurs and the shadow none. Custom properties inherit through shadow roots, so the clock and the stack card take them with no rule of their own. Pattern: design tokens as the theming seam, the mechanism of the dark theme and the Material scheme (ADR 0037).
- **A multiply layer.** The overlay's `::after` covers it with one red (`--standby-red`) and `mix-blend-mode: multiply`, and ignores the pointer. Multiplying by a red keeps only each pixel's red channel, scaled: white becomes the red, black stays black, and every colour, icon and picture between them becomes a shade of it. The overlay is already a stacking context (fixed, with a z-index), so the blend is confined to it. Pattern: a Decorator (Gamma et al., _Design Patterns_), in CSS: the content is unchanged and one layer over it changes how it reads.

The flag is `standby` on the Appearance (ADR 0018), drawn as one class on the frame's root; its rules read it only on the overlay, and only for the `clock` way of being Asleep.

## Consequences

- No element on the idle screen knows about StandBy, and an element placed there later is red by construction.
- The look is tuned with one token: `--standby-red` carries both the hue and the depth, since a darker red dims the whole screen.
- It relies on `mix-blend-mode`, which every browser of ADR 0008's floor has.
- The token scope must list every colour and surface token the idle screen's elements read; a unit test reads their stylesheets and fails, naming the token, when one is missing. A token left out under the light theme draws dark on black, or a white card that the layer turns into a bright red slab.
- Custom properties do not transition, so the text flips to white at once while the layer fades in over it; the layer dominates, so it reads as a fade.

Rejected:

- **A `standby` attribute and red rules in each element**: four stylesheets today, forgotten in the fifth, and every feature would learn about the night.
- **Forcing the dark theme while idle**: the frame behind would flip theme on wake, and a coloured icon or picture stays coloured.
- **A CSS `filter` chain on the overlay**: it cannot reach pure red from an arbitrary colour without an SVG matrix, and a filter on the overlay makes it a containing block and breaks the stack card's own backdrop filter.

## Read

[Spec 46](../specs/46-standby.md), "The decision this spec records"; ADR 0037 (Material as tokens); ADR 0018 (the Appearance by context).
