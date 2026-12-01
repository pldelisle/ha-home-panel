# Design rules

The rules every pane follows, so that what can be tapped looks tappable and nothing else does. They sit under the glass look
(the recipe in `src/ui/styles/glass.css`, the wallpaper and the navigation layer in `src/shell/frame/glass.css`, the dock in `src/shell/frame/dock.css`) and hold with glass off too. The tokens are in `src/ui/styles/tokens.css`; the published design system
mirrors them.

## Two layers

The panel has two layers, and under Liquid Glass **both are glass** (ADR 0042, which supersedes the rule this section held until v3).

- The **navigation layer** is the header's round buttons and capsules (the live pill, Settings), popovers (the dock is not of it: it floats over the content and draws the content layer's recipe, see "The dock"),
  toasts, dialogs (`<hp-dialog>`, ADR 0036: a question over the page, in the top layer) and a sheet's frame and its close button. It is thin, clear
  glass over the wallpaper, with the Chromium lens. Its tokens are `--g-fill`, `--g-dense`, `--g-edge`, `--g-bd`, `--nav-sel-bg`, `--nav-sel-fg` and
  `--g-nav-rim-s`; the glass strength setting moves this layer only.
- The **content layer** is everything a pane shows: cards, tiles and the wells inside them. It is **one recipe of four parts**, written once in
  `src/ui/styles/glass.css` and valued in `tokens.css` (`--glass-*`):
  - a translucent **fill** (42 % of the card colour) over a live **blur** of the wallpaper (28 px, saturation 1.8);
  - a **rim**: a light hairline inside the top edge and a faint ring;
  - a **tone wash**: a diagonal tint in the colour of what the thing is, absent at rest, strong when it is on or needs a look;
  - a soft **lift** shadow.

  Four custom properties tune a surface: `--hp-tone` (a colour), `--hp-wash` (a percentage), `--hp-rim` and `--hp-lift` (0 to 1). They are registered
  with `@property` and `inherits: false`, so **a surface inside a surface never takes its parent's tint**; a child that needs the tone reads
  `--hp-surface-tone`, an inheriting mirror the surface sets. A surface inside a glass surface **tints and does not blur again**: one blur per stack.
  No feature writes its own glass: an element adopts the kit's `glass` sheet and puts `class="hp-glass"` (a card or a tile) or `class="hp-glass-well"` on the
  surface, as the header of `glass.css` says; a surface that keeps its own markup reads the recipe's resting values from `--g-card`, `--g-tile`, `--m-bd` and
  `--m-edge`.

What the old rule protected stays protected:

- **Text never sits on a picture without a veil.** The wallpaper's veil is a later ticket's (spec 30, A3); until it lands, the wallpapers are soft
  colour washes and the card's fill is what text sits on.
- **A control still reads as raised above a well.** Controls (`--ctl-bg`, `--ctl-edge`) stay the solid card colour; wells are a faint darkening with no rim.
- **Colour never carries a state alone**: a wash comes with the state word.
- **Contrast is measured over the wallpaper.** Text keeps 4.5:1 and large figures 3:1, on the lightest and the darkest wallpaper, in light and dark.
  Text on glass is `--fg` and `--fg2` set from `--glass-text` and `--glass-text-2` (darker than on a solid card); axe runs on every pane in both themes and
  with More Contrast (`test/e2e/a11y.spec.ts`).
- **Reduce Transparency and More Contrast give solid surfaces.** The fill is the card colour, the blur is none, and under More Contrast the ring is the
  text colour at 40 % so the edge shows. They change tokens, so the class and the surfaces that read tokens follow together
  (`prefers-reduced-transparency: reduce` also makes the navigation layer solid).

**This departs from Apple's Human Interface Guidelines on purpose.** The HIG (Materials) says "Don't use Liquid Glass in the content layer", and the panel
did not until the owner approved the v3 sketches on 2026-11-30 (ADR 0042 holds the reasons and the costs). The strength is the Blur setting's:
Live (the backdrop blur above), Light (a pre-blurred copy of the wallpaper under the fill, no backdrop filter) and Off (solid); the setting and the
wallpaper are spec 30's A3. **Material is not affected**: its surfaces stay tonal and opaque (ADR 0037), and `glass.css` draws no fill, blur, rim, lift or wash for it, and no fill, blur, rim or lift with
glass off, where a surface that carries the class is the solid card or well (with the wash over it, except under Material).

- The dock (Liquid Glass) and Material's rail and bar (see "The dock") draw as an iPadOS tab bar does: every section in grey (`--fg2`), the chosen one in the one blue
  (`--nav-sel-fg`) on a darker neutral fill (`--nav-sel-bg`). A section never colours the navigation.
- A pane's or a sheet's title icon stands bare beside the title, on no fill: it is part of the title, not a button.

## Three surfaces

| Surface | What it is                                             | Look under glass                                                                                                | Solid (glass off, Material) | Radius                   |
| ------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------ |
| Card    | holds one subject's content; a device tile             | the recipe: `--glass-fill` over `--glass-blur`, the rim, the wash and the lift (`class="hp-glass"`)             | `--card` and `--shadow`     | 26 px (24 px on a phone) |
| Well    | shows a value or a state, and does nothing when tapped | `--glass-well-fill`, no blur, no rim, no shadow (`class="hp-glass-well"`, `--g-tile`); it tints, it never blurs | `--card2`                   | 16 px                    |
| Control | anything a tap acts on inside a card                   | `--ctl-bg` and `--ctl-edge`: the solid card colour, raised above the wells, the same with glass on or off       | the same                    | 16 px, pills 999         |

The radii are tokens: a card's is `--shape-card`, which `.app.gl` sets from `--glass-radius` and `--glass-radius-phone`; the header bar's is `--glass-radius-bar` (22 px).
A card in a sheet or a compact pane takes `--shape-card-compact`.

- A control is never drawn as a well, and a well never gets a rim, a shadow or a pointer. (The one exception is the recessed well a control sits in, its `sink`: it takes an inverted rim and still does nothing when tapped; see "Controls".)
- **A value tile with a chevron leads to its data; a tile without one is not a button.** If a tile opens something (a history, or
  the chart and range it summarises), it is a control, the kit's `.tile.tilebtn` (`src/ui/styles/tiles.css`): a `<button>` raised on
  `--ctl-bg`, its figure followed by a `›`, and a screen-reader description of where it leads (`aria-description`: "Opens the
  history"). Every tile is drawn by one template, `tile()` (`src/ui/tile.ts`), which Climate, Energy and Air share. If it opens nothing it is a well (`.tile`): a `<div>`, flat, with no pointer. One row of tiles can
  mix the two (Climate's house detail): only the tiles that lead somewhere are buttons. Why: HIG, Buttons and Lists and tables: a thing that acts looks as if it does, and the same shape works the same way
  everywhere. Used by Weather's tiles, Air's readings ("Opens its history")
  and Climate's Warmest and Coolest. Enforced by `test/e2e/climate.spec.ts` (the description)
  and `test/e2e/air.spec.ts` (the description); `test/e2e/a11y.spec.ts` fails a button that holds another (`nestedInteractive`).
- A whole card is tappable only when the whole card goes to one place (the Home tiles, which show a plain `›` in their
  top-right corner, in `--fg3`, with no box: a boxed chevron reads as a second button). A card with controls inside it is not itself tappable; if it also leads somewhere, its header row carries a plain `›`, as the tiles do (the Security card). A row that opens something ends in a plain `›` (the Car's departure and charging
  history, the Automations list); a tile that acts and opens nothing (a scene, a bulb) has none, and a light tile is a device tile, a button that opens the room,
  with the bulb that switches it in the tile's `aside` slot, a sibling of the tap and never inside it.
- Nested shapes take the smaller radius: card 26 (22 with glass off), then wells and controls 16, then icon squares 10–12.

## The wallpaper and the Blur setting

Under Liquid Glass the house's own picture is the wallpaper (spec 30, ADR 0042). The `house_image` of the config, the day's in light and the night's in dark,
fills the screen behind every pane, fixed while the content scrolls, blurred (`--wall-blur`, 34 px, 30 px on a phone), saturated (`--wall-sat`),
scaled (`--wall-scale`, so that the blur's soft edge falls off screen) and under a veil, a wash of the page's own cream in light and of a night blue in dark.
The veil is at least 55% (`--wall-veil-min`) and is as thick as the picture needs (at most 92%, `--wall-veil-max`): the shell reads the blurred copy's
darkest and lightest parts and thickens the veil until the ground behind bare text is as light (light theme) or as dark (dark theme) as `--wall-veil-lum`
says, which is what the secondary text colour needs for 4.5:1 with room for a glass fill on top (`src/shell/wallpaper.ts` writes `--wall-veil-alpha`). A picture
that suits its theme keeps to about the 55%; a dark photograph under the light theme, or a bright one under dark, is veiled until it reads, and shows less. No one
opacity could do both extremes in both themes, which is why the token is a floor and a target.
`wallpaper: none` in the config takes the picture away
(it stays on the Home card); with no picture the glass wallpapers of the Glass setting, and the Sky, show as before and are the base colour under it.
The wallpaper is Liquid Glass's: Material draws none.

- **The Blur setting** in the Glass submenu of the Settings popup, kept per device (`home-panel-blur`): **Live** (the default) blurs what is behind
  each surface; **Light** paints a pre-blurred copy of the wallpaper under the surface's fill and uses no `backdrop-filter`; **Off** is solid, the
  card colour. Reduce Transparency is Off, whatever is chosen. On WebKit, where a live blur ghosts over the Automations flow charts, Live is Light inside
  that pane. The rules are `resolveBlur` (`src/core/blur.ts`); the frame says the result in `data-blur`.
- **The frosted fallback.** The copy is the middle of the picture as the scaled wallpaper shows it, drawn once to an offscreen canvas, blurred by the
  wallpaper's and the glass's blur together (`--frost-blur`) and saturated by both (`--frost-sat`), and kept as an object URL in `--hp-frost-img`
  (`src/shell/wallpaper.ts`). A surface paints it fixed to the viewport, under its fill and the veil, so what scrolls behind it is hidden and nothing is
  blurred live. The copy is opaque and a few kilobytes. A glass wallpaper has no picture to copy: Light paints its base colour. A surface opts in by
  reading `background: var(--hp-frost-fill, var(--g-fill))` (`--hp-frost-dense` for the dense fill), which is the whole of its hook; the recipe's cards and tiles (`.card`, `.hp-glass`) read `--hp-fill: var(--hp-frost-card, var(--glass-fill))`. Under Light `--glass-blur` is `none`, and under Off the recipe's fills are the card colours, as Reduce Transparency makes them. The copy bakes in the recipe's `--glass-blur-radius` and `--glass-saturation` (`--frost-blur`, `--frost-sat` read them). The wallpaper itself is drawn from the copy under Light and Off, with no filter on the full-screen layer; a copy that cannot be made (a picture from another origin) gets the thickest veil. On iOS
  `background-attachment: fixed` is drawn as scroll, so the copy is then laid on the surface and not on the screen: a few shades off, which a blur this wide hides.
- **Contrast** is measured on the pixels: `test/e2e/wallpaper-contrast.spec.ts` draws each pane over a plain white and a plain black picture, with
  the text taken out, and holds every text to 4.5:1 and every large figure to 3:1.

## A room card and its picture

A room is a card with a photograph behind it, `<hp-room-card>` (`src/ui/room-card.ts`, spec 30, A5). Home and the Rooms list draw one for each room.

- **The picture comes from, in order:** `rooms[].image` in the config (found through the room's thermostat, which says its area), the area's own picture in Home Assistant (`areas[].picture`, no setting needed), then none (a `/local` picture is loaded at its full size, so the configuration reference asks for about 600 px wide; `roomPicture`, `src/core/room-picture.ts`). With none, or when the picture does not load, the card takes the glass surface and the room's icon, large and quiet in a corner, with the page's own text colours.
- **Text on a photograph always has a veil.** The picture is `object-fit: cover`, lazy-loaded and decoration (`alt=""`); a dark gradient (`--room-veil`) is held under the text at the top and the bottom and fades out past it, so white text (`--room-ink`) holds its contrast on a pale picture. More Contrast makes the veil stronger. This is the one place text is white in both themes, since it sits on a photograph and never on the page.
- **What it says:** the name in bold, the readings the room's subjects give over it (`room.chip`, ADR 0039: "21°", "45 %"), and capsules along the bottom (lights, blinds, heating: Lights and Climate give theirs by `room.capsules`, "2 lights on" and "Heating to 21°", asked once for every card of a render, and the blinds are read once for the house by the blinds provider (`blindsByArea`), "Blinds closed", "Blind 40 % open"; `roomCardViews` gathers them in that order and leaves out what the room has nothing to say about) of dark glass, `--room-capsule-bg` with a `--room-capsule-blur` blur; a capsule over a pale surface is a well, `--card2`. Under Reduce Transparency a capsule is solid.
- **Material draws it as a tonal container** (spec 30, A14): `--card` and no shadow, with no blur anywhere. A picture keeps its veil (white text never sits on a photograph without one) and the capsules over it are solid (`--room-capsule-solid`), where Liquid Glass blurs; with no picture the card is a neutral container with its icon and `--card2` capsules. The veil is an element of its own (`.veil`), not the button's `::before`, which Material's state layer takes for itself (a hover would have turned the veil off).
- **A tap goes to one place, the room view,** so the whole card is one `<button>` with a plain `›` at its top right (see "Three surfaces"). Its accessible name is its text, the name first, then the readings and the capsules: the picture adds nothing a person who cannot see it needs.

**A room view opens with the room's picture** (spec 30, A13). `<hp-room-pane>` asks `roomPicture` for the same picture as the room's card (the config's, else the area's in Home Assistant). With one, the header is that picture, `object-fit: cover` and decoration (`alt=""`), under a veil (`--room-veil`, stronger under More Contrast) that belongs to the name and the readings: it is solid under the whole text block, however high that is (a name that wraps, larger text), and fades out above it, so the text is never in the fade; the name and the readings are in `--room-ink`: no blur, since the picture is the surface, the card's radius and shadow (none under Material, which keeps the veil). It is at least `--room-head-height` high (a card's height and a little more; `--room-head-height-compact` on a phone, where the Back button sits above it), times the text size (`--tx`). With no picture, or when it does not load, the header is the kit's `<hp-pane-header>`, as before. Its sections draw the subjects' device tiles, as they did from A10 on. Enforced by `test/e2e/room-header.spec.ts`.

**Automations is on the glass recipe, and the idle screen is over the wallpaper** (spec 30, A13). The Today card, the flows, the list and the empty and refused cards are `.hp-glass` surfaces (one blur each, none inside): the pane's own `.app.gl .aubox` rules are gone, and Reduce Transparency, More Contrast, glass off and Material are the recipe's. A flow's card in a phone's sheet draws no glass, the sheet is the card. WebKit's stale compositing under a live blur is avoided by the Blur setting alone: `resolveBlur` draws Light in this pane (and its phone sheet) on WebKit, so nothing blurs there, and a person who chose Off keeps it. `isWebKit` now treats `HeadlessChrome` as Blink. The sheet's scrim obeys Light and Off too (`--scrim-bd`, declared in `tokens.css`, none under Light and Off in `wallpaper.css`). On the idle screen the wallpaper is the frame's layer, so it stays while the page fades, and the smart stack's card beside the clock is the recipe's surface (`--hp-frost-card` under Light, solid under Off). Enforced by `test/e2e/automations-glass.spec.ts` and `test/e2e/idle-wallpaper.spec.ts`.

## Shape and motion

Every corner and every easing is a token declared once on `.app` (`src/ui/styles/tokens.css`), named by the role it plays and not by its
value, so a second design language can redefine the set in one place. No rule writes a literal pixel `border-radius` (0, 50% and
`inherit` aside) or a `cubic-bezier(...)`: `test/unit/shape-motion-tokens.test.mjs` fails it, and fails a token a rule reads but
`tokens.css` does not declare.

| Role                | Token                                                                                                                                                                                                                                                                                                                                    | Today                                                                                            |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Big surfaces        | `--shape-feature`, `--shape-slider`, `--shape-sheet`, `--shape-dialog`, `--shape-nav-item`                                                                                                                                                                                                                                               | 34, 32, 30, 26, 24 px                                                                            |
| Card                | `--shape-card`; inside a sheet or a compact pane `--shape-card-compact`                                                                                                                                                                                                                                                                  | 22, 18 px                                                                                        |
| Stat tile           | `--shape-stat-tile`                                                                                                                                                                                                                                                                                                                      | 20 px                                                                                            |
| Well and control    | `--shape-well`, `--shape-control`, then `--shape-control-sm`, `--shape-switch`                                                                                                                                                                                                                                                           | 16, 16, 14, 15 px                                                                                |
| List group          | `--shape-list-item` (a row), `--shape-list-group` (the group's outer ends)                                                                                                                                                                                                                                                               | 16, 16 px                                                                                        |
| Segment, focus ring | `--shape-segment` (a segmented control's option, a nested row), `--shape-focus`                                                                                                                                                                                                                                                          | 12, 8 px                                                                                         |
| Icon square         | `--shape-icon-xl`, `-lg`, `-md`, then `--shape-icon`, `--shape-icon-sm`                                                                                                                                                                                                                                                                  | 13, 12, 11, 10, 9 px                                                                             |
| Bar and track ends  | `--shape-track-lg`, `-md`, `--shape-track`, `--shape-bar`, `-sm`, `-xs`                                                                                                                                                                                                                                                                  | 6, 5, 4, 3, 2, 1 px                                                                              |
| Inline code         | `--shape-code`                                                                                                                                                                                                                                                                                                                           | 6 px                                                                                             |
| Status list, chip   | `--shape-list-item` (a row), `--shape-list-group` (the group's first and last row), `--shape-chip`                                                                                                                                                                                                                                       | 16, 16, 999 px                                                                                   |
| Pill, capsule       | `--shape-pill` (a button); `--shape-capsule` (a capsule drawn inside a button, which keeps its ends while the button is pressed)                                                                                                                                                                                                         | 999 px                                                                                           |
| Easing              | `--motion-standard` (something arriving or growing: a press, an entrance, a fill), `--motion-exit` (leaving or shrinking), `--motion-morph` (a sheet growing out of a tile, or sliding up), `--motion-spring` (the switch knob, the one overshoot); `--motion-sheet-spring`, `--motion-pop`, `--motion-overshoot` are the standard curve | `cubic-bezier(0.16, 1, 0.3, 1)`, `(0.4, 0, 1, 1)`, `(0.32, 0.72, 0, 1)`, `(0.34, 1.56, 0.64, 1)` |
| Duration            | `--motion-micro-ms`, `-state-ms`, `-expand-ms`, `-morph-ms`, `-hold-ms`, `--motion-sheet-slide-ms` (the short scale), then `--motion-press-ms`, `--motion-pane-ms`, `--motion-sheet-ms`, `--motion-sheet-spring-ms`, `--motion-pop-ms`, `--motion-switch-ms`, `--motion-swipe-ms`                                                        | 120, 160, 200, 300, 250, 500; 120, 280, 300, 460, 300, 300, 200 ms                               |

- The swipe between sections on a phone (spec 40) brings the new pane in from the side: it starts `--swipe-shift` (56 px) over and faded, and takes `--motion-swipe-ms` on `--motion-standard`,
  from the right for the next section and from the left for the previous; under Reduce Motion the pane just swaps. A swipe never starts on a sliding tile, a chart, a range or text field, a
  sideways scroller or inside a sheet or dialog (an element opts out with `data-no-swipe`), nor within 20 px of the left screen edge (Safari's back gesture). The panes keep `touch-action: pan-y pinch-zoom` on the phone so a finger's sideways move reaches the swipe.
- Durations that had no easing of their own are tokens too: `--motion-fade` and `--motion-fade-ms` (ease, 200 ms) are the cross-fade of a colour, a shadow and a
  state. A press is `--press-scale` (0.97, and so is a key or cell's `--press-scale-cell` and a tile's `--press-scale-tile`: every press dips the same 3 %; an icon's `--press-scale-icon` 0.86), what floats is `--elevation-1` (the switch's knob), `-2` (a menu) and
  `-3` (the toast), and the keyboard focus ring is `--focus-color`, `--focus-width`, `--focus-offset`.
- **Nothing bounces but the switch's knob** (spec 43): an easing is an exponential ease-out, a duration is on a short scale, and `--motion-sheet-spring`,
  `--motion-pop` and `--motion-overshoot` are kept as roles that read `--motion-standard`, so a rule that names one no longer overshoots. Under Reduce Motion the six short durations
  (`--motion-micro-ms`, `-state-ms`, `-expand-ms`, `-morph-ms`, `-hold-ms`, `--motion-sheet-slide-ms`) are `0ms`, set in one block of `tokens.css`; the rest of the motion keeps being
  handled where it is drawn. Material maps each new role to its own scale (`--motion-exit` is the effects fade, `--motion-morph` the spatial-default spring, the short durations the
  effects' and the spatial ones') so no rule reads an undefined token.
- The Material design (ADR 0037, #463) redefines these same tokens in `tokens.css` under `.app[data-design='material']`, on its own scale (`--shape-extra-small`
  4 ... `--shape-extra-large` 28, `--shape-full`, which only that block declares: a rule reads the role, never the scale). A card is 28 and flat, a stat tile 16,
  a well 12 and a control 16, a chip, a segment and the focus ring 8, a switch, a nav item and a pill full, a list row 4 (`--shape-list-item`) and the ends of its group 16 (`--shape-list-group`). `--shape-pill-pressed` is what a pill becomes under a
  finger (16), and the springs are `linear()` easings sampled from Material's motion scheme, with their settle time as the duration (spatial 347 / 411 / 567 ms,
  effects 137 / 211 / 299 ms). A press scales nothing (`--press-scale: 1`): `common.css` lays a state layer on every button (the content colour at 8% under a
  mouse, 10% under the keyboard or a finger, `border-radius: inherit`), morphs a pressed pill's corners, and under Reduce Motion turns every transition into the
  effects-fast fade. Cards and stat tiles lose their edge (`--shadow`, `--ctl-edge`, `--m-edge` are `none`); only the knob, the toast, All off and a dialog float.
- Under Material the segmented control (`hp-seg`, 48 px) and the range tabs (`hp-range-tabs`, 40 px) are the connected button group (#465): no container, buttons joined by
  2 px, the outer ends `--shape-pill`, the inner corners `--shape-group-inner` (8; 12 in Apple, where the rule is unused), the chosen one `primary` and a full pill
  (`--shape-segment-selected`), its corners on the spatial-fast spring. The rules sit in `seg.css` and `range.css` under `.app[data-design='material']`.
- A Material `hp-seg` of more than five options draws the first four and a More button (the `more` icon, or the chosen mode's word on `primary` when the choice is in its menu); the
  menu is a popover on `surface-container`, `--elevation-2` and `--shape-menu` (extra-small), 48 px items, the chosen one on `secondary-container` (#481, ADR 0037).
- The Material components (#468) draw under `.app[data-design='material']` in the kit's sheets and `:host([design='material'])` in an element's own. A list of
  status rows is a group (`--shape-list-group` 16, `--shape-list-item` 4, 2 px apart); a chip is `--shape-chip` (8) with a 1 px `--line` edge. A tile is a well, or a
  `--control` when it opens a history; a stat tile is the card with a `--control` icon square, and `primary-container` over `primary` while its subject is on. A
  button is tonal, 40 px in a 48 px target, and a pill that tightens under a finger; All off is the one
  56 px `primary-container` button on `--elevation-3`, and the stepper's and a sheet's close buttons 48 px tonal circles. A tappable card draws no chevron: the state layer says it.
- The Material sheet and dialog (#469) float over a flat `scrim` at 32% (no blur, no glass). A sheet is `--sheet-bg` (`surface-container-low`) on `--elevation-1` with the
  `--shape-sheet` corner: full width on the phone with a 32x4 handle in a 48 px grab area (the drag target), at most 90% of the height; on the tablet at most 640 px wide,
  floating 24 px above the bottom, round on all four corners and with no handle. It rises on the spatial-default spring and leaves with an effects fade and a 40 px slide
  (`<hp-sheet>` keeps itself drawn until it ends); a drag settles or closes on the spatial-fast spring. A dialog is `--dialog-bg` (`surface-container-high`) on
  `--elevation-3`, 24 px of padding, 280 to 560 px wide, its title 16 px above its line and its actions 24 px below, right-aligned: text buttons in `primary`, Cancel first
  (inside a dialog this replaces #468's filled confirm and outlined dismiss). It grows from 90% on the spatial-fast spring (`--dialog-grow-from`) and leaves on the
  effects-fast fade; under Reduce Motion both only fade. Liquid Glass keeps its own look and its blurred scrim, unchanged.
- The ApexCharts bars' radii (`src/features/car/history.ts`) are JavaScript, not CSS, and are the same in both designs.
- A radius that is the shape of the element's box (a circle is `50%`, a square corner `0`, a child that follows its parent
  `inherit`) stays as it is: it is geometry, not design.
- A new rule picks the token for what the element is, never one that merely has the right number; a role with no token yet gets a
  new one in `tokens.css`, with the test as the guard.

## Controls

What a person touches inside a card (a switch, a slider, a segmented control, a button) is made of the same glass as the card and moves by one vocabulary. This is the foundation
(spec 43, Controls 1, #768): the tokens, the well, the motion and the haptics; the controls that draw with them follow, one ticket each. The values are written for this panel's tokens, and no file is copied. **Liquid Glass only:**
Material (ADR 0037) keeps its own controls and takes the haptics.

- **The well** is a control's empty part: a switch that is off, a slider's rail, a segmented control's track, a stepper's value. It is `class="sink"` (`src/ui/styles/glass.css`, under
  `.app.gl`, and `:host([glass])` inside an element): the fill at `--control-well` (a veil of black at 6% in the light theme and of white at 6% in the dark one), with the rim inverted
  (`--glass-sink-rim-top`, a dark hairline inside the top edge, and `--glass-sink-rim-bottom`, a light one inside the bottom, each scaled by `--hp-rim`), so it reads as dug into the
  card. It has no lift, no blur and no tone wash at rest. Under Reduce Transparency and More Contrast the well is opaque (`--card2`, a visible edge under More Contrast). With glass off
  and under Material it is the solid `--card2`.
- **The fill** is a control's on or filled part: the sink with `--hp-tone` set and `--hp-wash: 90%`, and no lift (a halo out of the groove would read as a leak). The tone is
  `--control-on` (`var(--accent, var(--c-ev))`: the switch green until spec 41's accent lands) or the colour of what the control sets (the light's own, heat's `--tile-wash-heat`, cool's
  `--tile-wash-cool`, a mode's).
- **The knob** is the one draggable object, for the switch, every slider and the dial: a square of `--control-h` (28 px) with the corner `--shape-knob` (12 px; Material's is full, a
  circle), in `--control-knob` (white in both themes; `--control-knob-off`, the same at 72%, on a switch that is off), with `--control-knob-edge` (a lit top edge, a shaded bottom edge and a small
  drop shadow). It grows to 1.1 while held and to 1.25 under a mouse, on `--motion-expand-ms`.
- **Other tokens:** `--control-destructive` is the red of a destructive button, readable on glass in both themes (`#b42318`, and `#ff8f85` in the dark theme).
- **The motion** is the "Shape and motion" table above: `--motion-standard` for anything arriving or growing and for every press (`--press-scale`, 0.97, for a button, a key, a tile and a
  row; an icon 0.86), `--motion-exit` for anything leaving or shrinking, `--motion-morph` for a sheet growing out of the tile that opened it (300 ms on a tablet) or sliding up (500 ms on a
  phone, `--motion-sheet-slide-ms`), and the switch's knob on `--motion-spring` over `--motion-switch-ms` (300 ms), the one overshoot. A fill that follows a finger has no transition; one
  that changes from outside eases for `--motion-morph-ms` (300 ms). A hold's fill takes `--motion-hold-ms` (250 ms).
- **Haptics** (`src/ui/haptics.ts`): `haptic(kind)` with `selection`, `light`, `medium`, `heavy`, `success`, `warning` and `failure`. It fires Home Assistant's own `haptic` event on
  `window` (the frontend's `forwardHaptic` contract, which the companion apps on iOS and Android play, and which Home Assistant's own frontend handles by calling `navigator.vibrate` when the
  person's profile has Vibrate on). Only on a standalone page (the kit's test page: no `window.externalApp`, no `window.webkit.messageHandlers.externalBus` and no `home-assistant` element) does it call
  `navigator.vibrate` itself, with 8 ms for `selection` and `light` and 20 ms for the rest; inside the panel that would cancel the frontend's pattern and buzz for a person who turned Vibrate off. It never throws, and Reduce Motion does not silence it: a haptic is not motion. A control asks for one at these moments only (a switch flips, a segment changes, a
  slider crosses an end or a step, a tile's slide arms, a sheet's drag passes the point where it would close, and a confirmation's action fires), and never once per pointer event:
  `detent(from, to, {min, max, step})` (`src/ui/detent.ts`) says whether a move crossed a step boundary or reached an end, and the control asks only then (`hapticOnDetent` does both for a slider).
- The control tokens are declared once on `.app` in `tokens.css` (the dark theme's `--control-well` and `--control-destructive` beside the glass values); a Material render of an element that
  reads none of them is unchanged. `test/unit/glass-tokens.test.mjs` covers the sink and `test/unit/shape-motion-tokens.test.mjs` the motion, the press and the Reduce Motion block.

## The device tile

**A device is drawn by `<hp-device-tile>` and by nothing else** ([ADR 0044](adr/0044-one-device-tile.md), spec 30 ticket A4). A subject passes a view model (`kind`, `name`, `state`, `tone`, `active`, `attention`, `level`, `object`, `unavailable`, and `icon`, `acts`, `slide`, `washed` for a calm state that keeps its colour without being on, and `counting` for a count that changes by itself), may fill the slots `controls` and `aside`, and never styles the tile: a feature's stylesheet does not select into it. A well that only shows a figure (`.tile` as a `<div>`) is not a device and is not changed.

- **One anatomy.** A rounded-square badge with the icon at the top left, the aside (small capsules) at the top right, the kind line over the name in bold, the state large at the bottom left, a drawn object at the bottom right, and a wash behind it all. The state is always a word on the tile: colour never carries it alone, and the accessible name holds the name and the state ("Front door, Locked").
- **It sizes itself.** The tile is `container-type: size`; its type, padding and badge are numbers of `cqmin` with pixel floors (`--tile-*` in `tokens.css`), so one element is a phone's small square and a tablet's wide tile. It gives up its controls under 230 px of height, its object under 180 px of width and its kind line under 130 px of height, never its name or its state.
- **The wash shows the state or the level.** At rest there is none. When `active` or `attention` is set, a tile with a `level` takes a fill from the left sized to it, and any other takes a 135 degree gradient; both are the tone's colour (`--tile-wash-<tone>`; the tones are the subjects' own and `ok`, `warn` and `bad`). The element reflects its tone and wash as `data-hp-tone` and `data-hp-wash`, from which its own stylesheet sets `--hp-tone` and `--hp-wash` for the glass recipe (ADR 0042) and `--hp-surface-tone` for what draws inside it, so an owner's `style` on the tag cannot wipe them. An unreachable device is neutral, says "Unavailable" and refuses the tap and the slide.
- **Lights are its first subject** (spec 30 ticket A9). A room's `<hp-light-tile>` passes `tone: light`, `level` (its mean brightness), `object` (a ceiling light for a room of several bulbs, else a lamp), `acts` and, outside Arrange, `slide`; the kind line is "Lights", how many bulbs (or how many are on), the mode or the colour temperature (a phone's leaves the temperature out, and says who the room is linked with in place of the bulbs and the mode) and the partner; the state is Off, the brightness or Unavailable. The wash is the colour the lights show: the tile's cell gives its own tree the `--tile-wash-light` and `--tile-glow-light` of that colour, so no feature selects into the tile. A tap opens the room's sheet; a slide, or an arrow key on the slider, dims the room and its partner by the sheet's own command (`setBrightness`: the room leaves Auto, then the level, or off under one percent); the bulb, a round switch in the `aside` slot, switches the room. The tile keeps the level a slide ended on until the house reaches it (2.5 s at most). An unreachable room still opens its sheet: the tile says "Unavailable" and only the slide and the bulb are off. A room's sheet panel is a glass surface of the recipe (`class="hp-glass"`), with `--hp-tone` and `--hp-wash` set on it to the colour of its lights while the room is on.
- **It acts as what it is.** A `<button>` when a tap acts (`acts`): an overlay that holds no content, so the owner's controls are not inside a button, and a tap says `tile-tap`. A press that moves 10 px is no tap; a vertical move is the page's. When `slide` is set a sideways slide sets the level (`level-input` while it moves, `level-change` when the hand ends) and the tile is also a focusable `slider` with the arrow keys, the page keys, Home and End. The owner holds the level and gives it back.
- **The light sheet has a colour row** (spec 31 ticket B15). A room whose lights include one that shows any colour (`supported_color_modes` holds `hs`, `xy`, `rgb`, `rgbw` or `rgbww`; a colour temperature, a brightness or an on/off light alone does not) gets `<hp-colour-row>` under the two pills, a grouped row in the sheet's inset list (`--shape-card-compact`, the tint over the glass, no second blur). It has two forms. **Hidden:** while Adaptive Lighting adapts the colour (the Auto colour row's own test: the main switch on, no light held by hand, the `_adapt_color` twin on) there are no swatches, only a line, "Adaptive Lighting sets the colour. Turn off Auto colour to pick your own.", and the twin's switch, which turns it off; the swatches appear when the house reports it off. **Shown:** eight round 44 px swatches, the warm white first (the panel's 2700 K white, `kelvinRGB`, sent as `color_temp_kelvin: 2700`, clamped to each light's own range, to every light that takes a colour temperature, a colour light with one too and a colour-temperature-only light of the room, and as its hue and saturation only to the colour lights without one; it is the chosen swatch while the lights are in the colour temperature mode at about 2700 K) then red, yellow, green, cyan, blue, purple and pink at full saturation, in one row on a tablet and two rows of four on a phone; the swatch the lights show is drawn with a ring and a check mark, so the choice is not the colour alone. The swatches are a `radiogroup` with one tab stop and `<hp-seg>`'s keys (an arrow moves the choice and the focus, Home and End go to the ends, the group wraps). Beside them a 148 px wheel (hue round it from the top, saturation from the centre out) is for a finger and says its colour when the pointer lifts; it is hidden from assistive technology, and its keyboard and screen-reader alternative is a labelled **Hue** and **Saturation** slider pair under it, each arrow key a step of 15 degrees or 10 points, so a key is a visible change and one command; a hue key in a room that shows a white starts from full saturation. A pick takes the room off Auto, as the colour-temperature pill does, and sends `light.turn_on` to the lit lights that take a colour (else all of them; with only non-colour lights lit, the colour lights turn on). Enforced by `test/e2e/light-colour.spec.ts` (a swatch, the keys, the sliders, the wheel, the hidden state and its switch, French), the colour-row scan in `test/e2e/a11y.spec.ts` and `test/unit/features/lights/{colour,model,commands,state}.test.ts`.
- **The objects are the panel's own drawings.** Nineteen, in one style (three-quarter view, soft shading, no outlines), as inline SVG in one lazy chunk (`src/ui/objects/`), each part in one of five steps of a light or a dark surface and the part that lights (a lamp's bulb, a screen) in the tone's glow. No third-party pictures are used.
- **Each design draws it its own way.** Liquid Glass draws the tile on the glass of the content layer with the wash above; Material draws a tonal container (neutral at rest, primary container when active, error container when it needs a look, the tone's own colour dropped for the scheme's), the object, a thin track in place of the fill, and no wash, rim or blur; its press is the state layer of every Material button, and a change of tone fades on the effects curve.
- **A summary tile is the same tile with a line.** Home's six summaries (`line` and `chevron` in the model, A6) put the name beside the badge, a `›` at the top right (not drawn on a phone or under Material, as before) and a grey status line under a bigger figure (the A4 state figure at 1.5 times its size, `--tile-state` 15 cqmin, with a floor of 1.2 times `--tile-state-min`, and never more than 14 % of the tile's width, so a long word clears the object: 28 px at a tablet's tile and 24 px at a phone's; the spec's 30 and 25 are a device tile's); the wash is a corner's, gone by two thirds. It is the one extension of the anatomy, for a tile that summarises a subject and leads to its tab; a tile that is a device keeps the kind line over the name.
- **A pinned sensor is a device tile too** (spec 31, B14; `<hp-pin-tiles>`): the sensor's value and unit as the state (a word for a sensor that says words), the name, "Sensor" on the kind line and the badge the sensor's class suggests, neutral and no button. A numeric sensor the recorder has statistics for draws a 24-hour sparkline in the tile's `aside` slot, which stays when the tile is short (the `controls` slot would go): the hourly means through a monotone cubic spline (`src/core/spline.ts`), 64 by 26 units, with a soft fill, `--fg2`. The line is a shape, not a scale: the recorder gives power, energy and temperature in kW, kWh and °C whatever the sensor says, so no figure is read off it. On Home the section is a level 2 heading, the last of the device tiles in `<hp-devices-home>` (after the calendar and the to-do lists, in the right column under the Security card, paused with the pane's `active` while Home is hidden); in a room it is the Devices part's last row.
- **A state change crossfades**; under Reduce Motion it swaps. A count that changes by itself (`counting`, a timer's) swaps with no fade, so its digits do not flicker every second. Under Material the tone is a colour that fades, and with Reduce Motion `common.css` makes it the shortest effects duration (`--motion-effects-fast-ms`) rather than a swap.
- **Climate and Air are its first uses (A10).** Climate's phone grid and a room view's thermostat are device tiles in the heating tone (`climateTileModel`): the room's name, its reading as the state, its status line ("Heating · 1.2 kW", "Holding 21°", "Off") as the kind line, the thermostat drawn (the heat pump, for the heat pump) wherever the tile is 180 px wide or more (so not on a phone's two-across room tiles, which the kit leaves without it), lit only while the thing heats, and a tap that opens the detail; the house's is a wide one across the top. A thermostat that cannot be reached is `attention`, not `unavailable`, so its tile still opens the detail that says what is wrong. Air's purifier card is headed by a device tile in the air tone (`purifierTileModel`): the room, its level as the state, what is high as the kind line, the purifier drawn, lit while the fan runs, moderate air takes the warning's tone and poor air the alarm's, and only poor air is `attention` (the wash whatever the fan does, Material's error container). It is no button: the tiles below it open the histories. The tablet's list of rooms, the gauge and the dial, the readings' wells, the charts and the heat map are not devices and are not changed.

Why: one anatomy is learned once (HIG, Consistency); the state in words and a name that holds it is HIG, Accessibility; a tile that is a button, or a slider, says what it is. Enforced by `test/unit/ui/device-tile-view.test.ts` and `tile-slide.test.ts` (the rules), `test/e2e/device-tile.spec.ts` on the harness's kit page (`harness.html?kit=1`: every size, tone, state and object) and its baselines in `test/e2e/visual/device-tile.spec.ts`.

## The page grid

**From the Home move (#693) onwards, a page's items are laid out by `<hp-page-grid>` and by nothing else** (spec 40 ticket C4; no pane draws it before then). It has `columns` (2, 4 or 6; anything else draws 4) and a default slot; each child carries `data-size` (`s`, `w`, `l`, `row`) and `data-key`, and stays in the owner's light DOM, so the owner's styles and `repeat` keys keep working and the DOM order is the visual order.

- **Spans.** `s` is 1 × 1, `w` 2 × 1, `l` 2 × 2 and `row` every column at the height of its content. The grid is `grid-auto-flow: row`, never `dense`, so nothing jumps back into a hole. A span never passes the columns there are: the widest is 2 and a grid has two columns at least, so on a phone a `w` and an `l` are the full width.
- **Square from the width.** The grid is a size container (`container-type: inline-size`) and a child's height is a number of its width: a column is `(100cqw - gaps) / columns`, an `s` and a `w` are one column high, an `l` is two and the gap between. A child's content never sets the height of an `s`, `w` or `l`, and a child's own `aspect-ratio` (the device tile's) is set aside; a `row` has none of its own. A child marked `data-fit` keeps its span and takes the height of its content (a card such as the weather hero, Who's home or Security, or Home's glance tiles, whose own box is 164 px), at the start of its area; the owner may stretch it to the rows it spans (the weather hero does). A picture card (a room's) is not `data-fit`: it has no content height, so a `w` is one unit high and an `l` two.
- **The gap is a token.** `--page-gap` (12px, `tokens.css`) between columns and rows; Home sets it to 16px on its grid (`#hhome`, home-pane.css).
- **Home is on it** (#693): `<hp-home-pane>` draws `resolveLayout(homeDefaults(env, cls), null, itemKnown(env, cls))` through the grid, 4 columns on a tablet and 2 on a phone, the config card above it. Each card is an item of the registry (`src/shell/items.ts`); the Rooms row's chips, the device tiles and the Rooms title are not items yet and sit where they did.
- **Roles.** `role="list"` on the grid and `role="listitem"` on each child that has no role of its own. The grid sets no role on itself when it has one already or when a child has a role other than listitem; `plain` says the owner brings its own, and the grid sets none and takes back only the roles it set.
- **It knows nothing** of layouts, edit mode, the store or the house: it imports Lit and the kit's styles. Enforced by `test/e2e/page-grid.spec.ts` on the harness's kit page (`harness.html?kit=grid`: twelve boxes at 2, 4 and 6 columns) and the baselines in `test/e2e/visual/page-grid.spec.ts`.

## Edit mode on Home

**From #694, an admin can arrange Home** (spec 40 ticket C6): a hold of 800 ms on the page (a right click or the menu key at once), or "Edit this page" in the Settings popup, and the page is edited until Done, Escape, another section, the panel going idle or three minutes without a touch. Nothing is discarded by leaving: every drop was saved as it was made.

- **The items wobble**, in two alternating phases (`hp-wobble-a` and `hp-wobble-b`, `src/ui/styles/motion.css`, the odd and the even child), by a half degree on the `rotate` property, so the drag's own `transform` is left alone. Under Reduce Motion nothing moves: each item takes a 2 px dashed outline in `--fg2`, and the focused one its focus ring.
- **The one in the hand** (`[data-lifted]`) stops wobbling, rises above the others (`--elevation-lifted`), and lets the pointer through, so that the item under the finger is the one the kit's drag moves out of the way. The Rooms title is a child of the grid but no item: it neither wobbles nor lifts, and it follows the first room card wherever the drag puts it.
- **An item's content is `inert`** while the page is edited (a tap, a key and a slide do nothing), and the item itself is one stop of the keyboard with its name; the arrow keys move it one place and the page tells a screen reader ("Weather, position 2 of 9") through one polite live region the shell owns. `-webkit-touch-callout: none` and `user-select: none` are on the items always, since a hold would otherwise open iOS's callout first, and `touch-action: none` in edit mode, so the finger drags and does not scroll. On a phone, where the items run the screen's width, the grid is pulled 12px in from each side in edit mode: that gutter and the gaps between items are not items, so a finger there scrolls the page.
- **One saved layout, three designs.** The tablet's layout is shared by every design, but the Glass tablet has room cards (`room:*`, no `card:rooms`) and Material's has the Rooms row (`card:rooms`, no room cards); each kind is `known` only where it is drawn. A drop keeps the saved items this screen does not know (`keepingSaved`), in their places, so a save on one design does not take the other's items out of the order. A save reads Home Assistant's value first and merges into that (`SystemDataController.set`), so another screen's keys and newer data are not overwritten.
- **The edit bar** (`.editbar`, a toolbar named "Edit this page") floats above the dock by the dock's own tokens (`--dock-bottom`, `--dock-h`), above Material's bar on a phone and at the foot of its screen on a tablet; the pane leaves room under its last row, and a toast (a refused save) rises above it by `--toast-lift` (set on `.app.editing`) so that it never covers Done. It holds Done; Add, Undo and Reset come with their tickets. Home is held unseen (`visibility: hidden`, at most 500 ms) until the house's layout has been read, so the default order does not flash before the saved one.

## Dashboards

**Every pane but Home is a dashboard, as its ticket lands** ([ADR 0047](adr/0047-every-pane-but-home-is-a-dashboard.md), spec 44; the owner decided on 2026-12-01, for the rooms and the subjects both). A dashboard is the page grid (above) under a header bar. Until a pane's own ticket has landed it is drawn as it was; this section is what each of them moves to, and nothing in it changes Home.

- **The bar** is `<hp-header-bar>`, a full-row glass bar (the card surface of "Three surfaces", `--glass-radius-bar`) drawn above the grid. From the left: the page's badge (its icon in a rounded square, the subject's colour), the name as the page's `h1` and an optional short sub-line; on the right, a row of **chips** and, where the pane has one, its range (Day, Week, Month, Year) as the kit's segmented control. A chip is a small glass capsule with an icon and a figure ("19.0 °C", "296 W", "2 heating"); like the status text of "Status is text with a dot" it says its figure in words and never by colour alone. On a phone the chips wrap under the name. The bar is not an item: an admin cannot move it or remove it, and it takes no part in edit mode.
- **The shell's header row folds into the bar.** On a dashboard pane the clock and Settings stay at the end of the bar, and the weather and the car's capsule are chips on the panes that do not already show them. This is the one exception to "The header never moves between tabs" below: Home keeps its header, and every dashboard pane has the same bar, so the controls still keep their place from one dashboard to the next.
- **The items** are tiles and cards of the item registry, in the sizes of the page grid (`s`, `w`, `l`, `row`). A **tile** is the device tile ([ADR 0044](adr/0044-one-device-tile.md)) or a figure tile; a **card** is a larger glass item with a title row and a body. The kit's four new cards are `<hp-chart-card>` (a title row, a figure and its unit, a curve through the panel's spline with the area under it, no chart library), `<hp-hero-card>` (a big figure, a sub-line, chips and a picture of an object or a photograph), `<hp-group-tile>` (a device tile for a group, with its count line, "2 of 3 on") and `<hp-row-card>` (a full-row strip with a title and a row of pills, such as scenes). Each is a size container that scales its content with its own size and gives up its controls first, as the device tile does.
- **Only the look changes.** Nothing the household reads or does today is removed (owner, 2026-12-01: "I still want the history per tile when possible when I click on it"). A tap on any tile or card opens its sheet, which leads with that thing's history wherever Home Assistant records one (with the pane's range choice), then its controls; the tile's quick action (badge or power button, slide, stepper) stays on the tile.
- **The details live in sheets.** What a pane showed inline beyond a tile (a room's history, the heatmaps, the car's charging sessions, the hourly forecast) opens in the sheet of the tile or card it belongs to. The hold stays edit mode's.
- **A control sheet is full screen, with the history below.** A thermostat, the heat pump and any device with one big control (a light's two pills, a cover's position) open a full-screen sheet: the control (the dial) and its modes in the first screen, the full history (Day, Week, Month, Year, the heatmaps) below by scrolling, and a drag down from the top closes it (owner, 2026-12-01).
- **Default layouts** are declared by each feature's descriptor (`dashboard.defaultLayout(cls)`) and saved under the feature's own key (`climate`, `car`; a room is `room:<area_id>`, a custom page `page:<id>`). Phone, tablet and wide take the same order, with `l` and `w` items at the full width on a phone.
- **Both designs get the layout.** Liquid Glass draws the bar and the items on the glass of the content layer. Material gets the same bar, the same items and the same defaults, on its own surfaces: tonal containers, no blur, no rim, no wash, and its own radii and ripple. The layout is shared and the look is not, so a ticket that changes a dashboard checks its Material render as well as its glass one.
- **Own work.** No outside files or pictures are copied; the objects are the panel's own.
- **The kit's five, as built** (Dashboards 2; no pane draws them yet, the harness's `?kit=dash` page does). Each is a size container with the glass recipe, the press dip of spec 43 (a card's `:active` scales by `--press-scale-tile`, only under `prefers-reduced-motion: no-preference`; Material's token is 1) and a Material render of its own. A card's tap is a button laid over it (a role of button with a name made of its words) so that range chips and pills can be real buttons above it, and it says `card-open`. A strip (`<hp-header-bar>`, `<hp-row-card>`) is as tall as its content and is an inline-size container, so it is scaled by `--tx` and gives way by its width; a tile or card (`<hp-chart-card>`, `<hp-hero-card>`, `<hp-group-tile>`) is a size container scaled by `cqmin` with a pixel floor, and a `row` one takes a height from the grid's width because a size container has none of its own.
- **What drops out, and when** (the parts go in this order as the box shrinks; every number is a container query in the element's own CSS):

| Element           | Goes first to last                                                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<hp-header-bar>` | under 560 px wide the chips wrap under the name on a row of their own; under 420 px the sub-line goes                                                                              |
| `<hp-chart-card>` | the range chips under 200 px high or 230 px wide; the labelled points and hour marks under 150 px high or 250 px wide; the sub-line under 200 px wide; the badge under 140 px wide |
| `<hp-hero-card>`  | the chips under 230 px high; the picture under 180 px wide; the name under 150 px high; the sub-line under 130 px high                                                             |
| `<hp-group-tile>` | the device tile's: the controls under 230 px high, the object under 180 px wide, the kind line under 130 px high                                                                   |
| `<hp-row-card>`   | the title moves over the pills under 480 px wide; the pills lose their icons under 360 px wide                                                                                     |

- **The curve** is the panel's monotone spline (`src/core/spline.ts`) laid out by the pure `curveLayout` (`src/ui/curve-layout.ts`): an area under a line in the card's tone, an optional second series as a dashed line on the same scale, dotted marks on the zone's whole hours (the step grows through 1, 2, 3, 6, 12 and 24 hours so no more than twelve show) and up to five labelled points (the latest, the highest, the lowest, then evenly spread, none crowded). The owner words the values.
- **A photograph never carries text.** A hero card's `photo` is a backdrop under a scrim of the page's background colour (94 % at the left to 30 % at the right) and the text keeps to the left 62 % of the card; a `picture` (an object of the device tile's set) sits at the bottom right and takes up to 45 %.
- **The group tile** is a device tile in its own root with its count on the tile's line. Its badge is a button laid exactly over the tile's badge (the tile's own padding and badge size, in `cqmin`) that says `badge-tap`; a tap on the tile and a slide are the tile's, and say `tile-tap`, `level-input` and `level-change`.

The panes, as each ticket fills them in (the default layouts are in spec 44, "The panes, as dashboards"):

| Pane        | Dashboard | Ticket        |
| ----------- | --------- | ------------- |
| Climate     | not yet   | Dashboards 4  |
| Lights      | not yet   | Dashboards 5  |
| Energy      | not yet   | Dashboards 6  |
| Car         | not yet   | Dashboards 7  |
| Media       | not yet   | Dashboards 8  |
| Air         | not yet   | Dashboards 9  |
| Weather     | not yet   | Dashboards 10 |
| Security    | not yet   | Dashboards 11 |
| Automations | not yet   | Dashboards 12 |
| Devices     | not yet   | Dashboards 12 |
| A room      | not yet   | Dashboards 13 |

Why: one layout is learned once, and a page of named things is quicker to scan than a column of text (HIG, Consistency; WCAG 2.2, 1.3.2 Meaningful Sequence, which the page grid already keeps). Enforced, once the tickets land, by a default-layout table test per pane, `test/e2e` specs per pane through the `hass` seam and axe on each pane.

## A card that wears a state: the Car's charging wash

A card that is not a device tile can still show that its subject is on or needs a look, with the tile's **wash** (spec 30, ticket A11; ADR 0042). The Car's summary card is the first: while the car charges it takes `--tile-wash-car` as a 135 degree gradient over its own fill.

- **The model decides, the stylesheet paints.** `SummaryBlock.charging` (`src/features/car/model.ts`) is true only while the charging sensor says so: plugged in and waiting is not charging. The element adds a class and sets the recipe's knobs on the card (`--hp-tone`, `--hp-wash`) and their inheriting mirror (`--hp-surface-tone`); until the glass recipe (`src/ui/styles/glass.css`) paints from the knobs, the card's own rule draws the gradient from them over the card colour, the glass fill or, under Reduce Transparency, the card colour again.
- **The state is a word first.** "Charging" is the summary's first fact; the wash adds to it and never replaces it. Inside the card the secondary text steps a quarter of the way toward the first text colour, and a warning word halfway from its own warning colour toward it (`--charging-ink2` and `--charging-warn`), so both hold 4.5:1 on the strongest end of the wash, where the plain colours reach 3.4:1 and 3.7:1 (in the dark theme the step is toward lighter).
- **Material draws none** (a tonal container, no wash).
- The rest of Energy, Car and Weather take only the surface: their charts, the energy flow, the Car's controls and dialogs and the radar are drawn as before, and a surface they own (a weather alert, the battery bar's track) is glass like the cards beside it, solid under Reduce Transparency.

Enforced by `test/unit/features/car/model.test.ts` (`charging`) and `test/e2e/car.spec.ts` (the wash and its absence when the car is only plugged in or under Material, the solid card under Reduce Transparency through Chromium's own emulation, and the contrast of every text on the wash, computed from the colours drawn, light and dark, glass over the theme's extreme wallpaper and solid).

## Telling the person what a tap does

- Say it with the surface and the `›`, not with words. No "Tap to …" lines: a scene that has never run says "Never run", not
  "Tap to run"; the Now playing card has no footer.
- A toggle shows its state on the control (tint and its On/Off line), never only in the label.
- A value the person cannot change right now (a read-only segmented control, an unavailable device) mutes its unchosen options.

## Status is text with a dot

A filled capsule means "tap me" in this panel (the live pill), so a fact never wears one. **A status is text with
a small coloured dot, never a filled capsule.** The kit's `.status` (`src/ui/styles/status.css`) is plain text with an `<i
aria-hidden>` dot before it; the dot's tone is `.ok`, `.warn` (its word in the warning text colour) or `.bad`, and the word always
stays, so the tone is never carried by colour alone. **`.ok` is good news only** (charging, locked, a good rating): what is merely happening, such as "Motion now" on the Home card (`src/features/security/sensor-status.ts`; on the Security tab it is the sensor tile's large word), takes no tone and keeps the neutral dot, since green would say it is fine and blue (the tint) would say it can be tapped. It has no fill, so the card's glass shows through. The Car's facts, the
Automations' dates and runs, Air's outside rating (a room's is its purifier tile's large word), Home's people, Climate's and Energy's states and the header's peak chip use it. Why: HIG, Buttons (a button's style says it can be tapped) and
Color (never colour alone). Nothing forbids a capsule mechanically yet: the e2e specs find the `.status` text (`air.spec.ts`,
`automations.spec.ts`), and `test/e2e/a11y.spec.ts` holds its 4.5:1 contrast with no rule switched off (`DISABLED_RULES` is empty).

## One range per tab

A pane with a history has **one range control, at the top** (`<hp-range-tabs>`, `src/ui/range-tabs.ts`; the ranges are `RANGES` in
`src/ui/ranges.ts`, with Energy's own Now and Today). Every card below it follows it, or names its own fixed period in its title
or its line ("Today, hour by hour", "Today so far", "30 days"); a card never carries a second range control, and a tile that
sets the range does it by setting the tab's. A sheet that opens over a pane for one reading's history (Weather's
and Air's tiles, a sensor) is its own place and has its own one control, at its top. Why: HIG, Segmented controls: one control
chooses one thing, so the page cannot say Week while a card says Today. Enforced by `test/e2e/energy.spec.ts` (one
`hp-range-tabs` under the header) and the unit tests of the ranges (`test/unit/ui/ranges.test.ts`).

## One formatter per kind of quantity

**Every quantity of a kind is written by one rule, so the same value never reads two ways.** A battery charge is a whole percent
(`percent`), a measured temperature is to a tenth (`temperatureFigure`, `temperature`) and a forecast's is whole (`forecastFigure`,
`forecastTemperature`), a power is two significant figures with one unit per magnitude (`powerParts`, `power`: `850 W`, `3.2 kW`,
`12 kW`), and money is whole dollars in a headline and cents in a table (`money`). They are in `src/core/i18n/format.ts` and each has two forms: the
**figure** alone, for a catalog message that carries its own sign (French spaces `%` and puts `$` after the number), and the **joined**
form with its unit, which the formatter writes once. A feature never writes `toFixed`, `Math.round` or a `°` of its own for these.

**A missing value is "No reading", without its unit.** The figure forms give `null` for `null`, and `reading()` (`src/ui/reading.ts`)
turns it into the kit's word (`common.noReading`) flagged `missing`, so no tile shows "–%" or "– kWh"; `bareReading()` is the same for a
figure that carries its unit in its text. Why: HIG, Typography and Writing: one number is formatted one way, and a missing one is said in
plain language, not with a placeholder. Enforced by `test/unit/format.test.ts` and `test/unit/ui/figure-cell.test.ts`.

## One control per device

**A device gets the same control on every screen size**; the layout changes, not the control. The TV is its power button
(`<hp-tv-power>`, `src/features/media/tv-power.ts`) in the iPad's box and in the phone's tile, and a speaker's volume is one level with one
overlay key and one command: the slider with its − and + (`<hp-volume-control>`, `src/features/media/volume-control.ts`) in the pod, and the
slide of the finger or the arrow keys on the tile (`<hp-device-tile>` with `slide`, spec 30 A12), which draw the same level and send the same
`volume_set` once the hand rests. Each is its own element that both layouts compose, so the two can never drift; a feature that needs a device on a second screen reuses the
element and does not draw a second one (a switch on the phone and a button on the iPad). A play-or-pause button shows the one it does, and a toast names what the
card names (the room). Why: HIG, Toggles and Sliders: one thing is one control, wherever it is drawn. Enforced by
`test/e2e/media.spec.ts` on the tablet and phone projects.

## Cameras, sensors and players

**Security's doors and motion sensors and Media's television and speakers are device tiles** (spec 30 A12, [ADR 0044](adr/0044-one-device-tile.md)), passed to `<hp-device-tile>` by `sensorTile` and `mediaTileModel`, which are pure functions of the model's rows and tested without a DOM (`test/unit/features/security/sensor-tile.test.ts`, `test/unit/features/media/tile-model.test.ts`). A feature's stylesheet only places the tile in its grid.

- **A door says its state and wears its wash.** An open door takes the open wash (`warn`, `--tile-wash-warn`, 230/120/60 at .35) and needs a look; a closed one takes the closed wash (`ok`, `--tile-wash-ok`, 60/160/100 at .32); only the open door is `active`, so Material draws a closed one neutral (not in the container a lit lamp has) while glass still gives it its green, by the model's `washed`; both say **Open** or **Closed** in the large type, so colour never carries it alone. A motion sensor that sees someone takes the security wash and says "Motion now"; one that sees nobody has none. A sensor off the air is neutral and says "Offline", and its tap still opens its history. The kind line after "Door" or "Motion" carries what the old row's second line did: since when, the light, a low battery.
- **A camera is a picture, and its Live mark is a status.** A camera tile is the camera's snapshot, asked for again every ten seconds, with its name and its motion line on a veil; it is not a device tile, which draws no picture. When Home Assistant says the camera is `streaming` or `recording` the tile shows **Live**: white text on the same veil as a room card's (`--room-veil`, `--room-ink`), with a dot (`--cam-dot`), at the picture's top left, and no capsule, since a fact never wears one. A camera or an NVR that reports `recording` all the time (a recorder that never stops) therefore shows Live all the time; narrow `LIVE_STATES` in `src/features/security/model.ts` to `streaming` if a house wants it to mean a stream only. The mark never starts anything: a stream plays only in the camera's sheet, as before, and nothing autoplays on a tab, a Home card or a room view.
- **An alarm going off is the strongest attention** (spec 31, B8). Its tile takes the alarm's red (`tone: 'bad'`, `attention`). The navigation entry of the section that says so (a descriptor's `alert`: Security's) takes a red ring and glow (`--tile-glow-bad`, `.rtab[data-alert]` in tabs.css and dock.css), over the selection's, and its name says it ("Security, Alarm triggered"); More takes it on a phone when the section is under it. The live pill's first Status item is the alarm's, in red. The label of any such alert (an alarm's, a leak's) is `--crit` text, since the glow's red does not read at 4.5:1 on Material's surface.
- **A leak says Leak until it is dry** (spec 31, B11). A wet leak sensor's tile takes the alarm's red and the attention glow (`tone: 'bad'`, `attention`) and says **Leak**; a dry one is neutral and says **Dry**; neither is a button. A wet sensor makes the Security entry's `alert` say "Water leak" (an alarm going off comes first), gives Home's Security card a still red ring (`.seccard.wet`, not the 2.8-second amber pulse) with the sensor's name in its header line, and is the live pill's second Status item.
- **One battery tile, only when one is low.** Home shows the house's battery tile, one of its device tiles (`<hp-devices-home>`, after the calendar and the to-do lists), while a battery is at or under `devices.battery_low` (20 % by default, compared before rounding) or a battery binary sensor is on. Every battery counts: the locks', the leak sensors', the door and motion sensors' and the phones' (the `mobile_app` battery sensors). The one threshold is also the door tiles' low-battery word and the Status check's (a door or motion sensor at or under it): the kind line says how many are low, the name is the lowest battery's, the state is its figure, in the warning's tone with the attention wash. A tap opens a list of every battery, lowest first, the low ones in the warning's text. With none low there is no tile and no gap.
- **The Devices tab lists everything, by room and then by kind** (spec 31, B16). `<hp-devices-pane>` is a pane header (the gear on `--m-blue`, the count of devices as its sub-line) and one section for each room, sorted by the room's name with the locale's collation: an h2 (19 px, 700) over the same device rows the room views draw, one row and one h3 for each kind, in the order of spec 31's table (locks, covers, plugs and switches, fans, vacuums, alarms, humidifiers, water heaters, valves, timers, batteries, leaks, calendars, to-do lists). The devices with no area are the last section, named "No room". Every counted entity is listed, whichever subject also shows it (a lock, an alarm, a leak sensor, a calendar, a list, a battery), and each tile opens the sheet it opens elsewhere; a calendar, a list and a battery are one tile each here (`<hp-listed-tiles>`), where Home draws one tile for the house. The tab is one of the dock's icon-only buttons (the gear), shown only while some device has no other home: a switch, a cover, a fan, a vacuum, a humidifier, a water heater, a valve or a timer with no area. A house whose every device has an area, and the bare house, never see it. No token is new: the rows are `tiles.css`'s.
- **A code is typed on a keypad.** A device whose code is a number (an alarm's `code_format`) shows three keys across under the code's field in its question, each 56 px tall, with Clear and a key that takes the last digit back (`.keypad` in src/devices/ask.css). The keys write into the field only; it is emptied when the question closes.
- **The attention glow lies over the surface.** The Home card's glow (a door opens or motion starts: two amber pulses, 2.8 seconds) is drawn on an overlay (`.seccard::after`), not on the card's own shadow, so it works over any surface the card has: the glass recipe's rim and lift (ADR 0042) or Material's flat one. Under Reduce Motion it is a still amber ring.
- **A player's control rides on its tile.** The television's power button and a speaker's play button sit in the tile's `aside` slot, at its top right, which shows at every size (the Media grid is two columns on a phone and as many as fit at 184 px on a tablet); the tile's own tap opens the controls' sheet. A speaker's volume is the tile's level: a slide or the arrow keys set it, and the fill shows it, a paused, idle or off speaker's included (its level is `washed`, so the fill is drawn though the tile is not lit; Material draws the thin track instead). The slider is named for the volume ("Living room volume"), and the tap says after the kind line that it opens the controls. The kind line's track and artist are not marked `translate="no"` any more: the kit's kind line is one string, and a browser's translator may translate a title. The tablet's television box and speaker pods are cards of controls (cover, track, volume with its − and +, four keys), not tiles, and stay as they are.

Why: one anatomy is learned once (HIG, Consistency); the state in words and a name that holds it is HIG, Accessibility; a fact over a picture needs a veil (HIG, Color and Materials). Enforced by `test/e2e/security.spec.ts` (the washes and their words, the Live mark, the glow's overlay) and `test/e2e/media.spec.ts` (the tiles, the slide and the keys).

## A sheet drawn in a tab is a region

**Only a sheet over the page is a dialog.** `<hp-sheet>` (`src/ui/sheet.ts`) takes `inline` when a tablet draws it as a tab's own panel:
then it has no backdrop, no `aria-modal` and no swipe, and its role is `region` with the same label, so VoiceOver says "Car, region" and
not "Car, dialog" on a tab. The phone's sheet and a sheet that opens over a pane stay dialogs. The detail elements that a tablet shows
inline in its pane (`<hp-car-detail>`, `<hp-energy-detail>`, `<hp-air-detail>`, `<hp-weather-detail>`) give their panel the same
`region` role when they draw it themselves, and `dialog` only when a sheet over the page does. A new tab's panel is one or the other,
never a dialog on a tab. Why: HIG, Accessibility: a role says what an element is. Enforced by `test/e2e/sheets.spec.ts` and `test/e2e/car.spec.ts` (the region by
name) and the axe scan in `test/e2e/a11y.spec.ts`.

## One figure, one source

**A figure carries the value of the source its label names, and a disagreement between sources is said once.** Energy's "Today so far" is
the Hilo meter's reading; the uses under it (the donut, the bars, the busiest hour) are the devices' own, and when the devices add up to
more than the meter, the card says so once ("Devices report more than the meter today", `energy.donut.overMeter`) rather than showing two
totals that contradict each other. The sun is one reading for every tab (`sunToday`, `sunNext` in `src/providers/sun.ts`), so Home,
Lights and Weather give the same sunrise and sunset.

## Home, the status view

**Home is a status view: the house at a glance, in the glass of the content layer** (spec 30 ticket A6; the owner decided on 2026-11-30 to keep the status view of the panel and restyle it, in place of the sketch's first board). On a tablet it is a left column of about 400 px (the weather hero, who is home, the smart stack), six summary tiles and the Security card on the right, a row of scenes and, under it, the Rooms. Nothing Home computes or says changes: the readers, the models and the words are the ones of before; only what draws them did.

- **The weather hero** is the weather card on a sky: an opaque gradient (`--hero-sky`, dark at night, with its own ink `--hero-ink` and `--hero-ink-2`, chosen for the sky and not the wallpaper) behind the sun line, the 92 px temperature, the condition with the high and low, and the house picture at the foot of the card, which stays on Home (the wallpaper is blurred past recognition, and the large picture is what the household recognises; spec 30 left the question open until the pane was built). The curve of the hours and the range bars of the days are the Weather tab's. The card keeps the recipe's rim and lift and draws no blur of its own. On a phone it is the same hero in a phone's size (a 68 px figure, the sun line above it, the house at the foot) and the whole card still opens the Weather tab; under Material it is the card it was.
- **The six summary tiles are `<hp-device-tile>`** with a summary anatomy (ADR 0044, an extension of the one tile and not a second one): the badge and the name on one row, a plain `›` at the top right, the figure beneath at 800 (28 px on a tablet, 24 px on a phone: the A4 state figure at 1.5 times its size, capped at 14 % of the tile's width), a grey status line under the figure (two lines at most, the reader's own words), the drawn object at the bottom right and a corner wash in the subject's colour that is always on (lights amber, heating, the car teal, energy blue, air green, the water heater orange), a 135 degree gradient gone by two thirds of the way across, never the whole tile. The word and the line are always there; the wash only says them again. The Car's badge lights while it charges. `glanceTileModel` (`src/shell/glance-tile-model.ts`) gives each subject its tone and object, and `<hp-glance-tile>` keeps the tap (the tab on a tablet, the sheet on a phone). A tile's accessible name is its name, its figure and its line, as its words were before.
- **Who's home** is the stack's card of rows: a 52 px avatar, the name at 17 px and 800, "Arrived" or "Left" and the time under it, and the Home or Away capsule at the end. A person who is home has a green ring on the avatar and a green tint on the row (the colour of a closed door); the word says it first.
- **The Security card** is wide: the summary and a `›`, up to four camera thumbnails and a row for each door and motion sensor. A row wears the tile's tint from the corner (closed green, open orange, motion the security colour) and a sensor at rest is a plain well; `sensorTile` decides, so the card and the Security tab say the same.
- **The scenes row** is five tiles of a small badge, the name and when it last ran; a scene just run and a mode that is on take a corner tint.
- **The device tiles** (spec 31) are one part, `<hp-devices-home>`, in the right column under the Security card: the house's calendar tile (today's next event; a tap opens the agenda), then the to-do lists (B13): a "To-do lists" heading (an h2, as Rooms is) over one tile per list, which says the items left and the first one; a tap opens the list's sheet; then, last, the pinned sensors (B14, `<hp-pin-tiles>`, below). They no longer come after the scenes row.
- **The Rooms** are a section of room cards under the scenes row on a screen that is not a phone, under Liquid Glass, where the dock lists no rooms (its Rooms entry opens a sheet of them, and the phone's More sheet lists them too). The phone and Material keep the chips row, as ADR 0039 has it. Each card's picture, readings and capsules come from `roomCardView`: the config's `rooms[].image` and `rooms[].icon` (found through the room's thermostat) or the area's picture in Home Assistant's registry, the readings the subjects give (`room.chip`) and the capsules (`room.capsule`: the lights on, the blinds, the heating).

**On a phone** (spec 30 ticket A7) Home is the same status view in a phone's sizes, not a second layout: the scenes row first (it scrolls sideways), the weather hero, Who's home, the six summary tiles two across (a box of 132 px, 156 px under 360 px of width, times the text size, so the Lights tile's three-line status line is whole at 320 px and at Large text; Material keeps its 116 px), the room chips and the Security card, each card at the phone's 24 px radius. The tiles keep the summary anatomy (the badge and the name on one row, the 24 px figure, the grey line, the corner wash) and, as every device tile under 180 px of width, draw no object and no chevron; the whole tile is the target. The scenes row and the chips row run to the screen's edges but begin at the pane's 16 px gutter (`scroll-padding-inline`, under Material too; a row that snaps its first item to its edge would hide the gutter). The card is clipped by its corners, so the button over it draws its focus ring inside the card. The dock (ADR 0043) is ticket A8's. Enforced by `test/e2e/home-phone.spec.ts` (393 and 320 px, both themes and both languages: nothing cut, no sideways scroll, two tiles across, axe).

Why: one tile anatomy is learned once (HIG, Consistency); a tint says again what a word has said (HIG, Color: never the only way to tell). Enforced by `test/unit/shell/glance-tile-model.test.ts`, `test/unit/ui/device-tile-view.test.ts` (the summary), `test/unit/shell/room-card-view.test.ts` and `test/e2e/home.spec.ts`.

## The header

- **On a tablet under Liquid Glass the header on Home is a glass bar** (spec 30 ticket A6): 22 px radius (`--glass-radius-bar`), the recipe's fill, blur, rim and lift, and 20 px of room on every tab so the controls keep their place when the tab changes. The glass is the header's `::before`, not its box: a backdrop filter on the box would make the popups that hang from it blur nothing. In the bar, from the left: the greeting with its line, the house's name (Home Assistant's `location_name`, when it has one) over **who is home as round avatars** (a letter each; a green ring around those at home, grey for those away, each named "Alex, home" for a screen reader), **two capsules** (how many lights are on, the house's power; each is a button that shows its tab; the capsules go below 1280 px, which the tiles below say as well), then the weather, the live pill, the gear and the clock. The phone, Material and every other tab keep the plain header.
- **The bar blurs once.** Its `::before` is the one blur; the live pill and its bubbles, the weather chip and the round buttons inside the bar draw no blur of their own (`--m-bd: none` on the chips, no backdrop filter on the buttons), since a blur of a blur is a second pass over a surface already soft. What hangs below the bar (the Status popup, the settings) keeps its own. A phone has no bar, and its pill blurs as before. `test/e2e/home-status-view.spec.ts` ("blurs once").
- The header's controls are the live pill and the round gear (Settings). A reading (the weather) is plain text beside them, so it
  never looks like one of them, and the people under the greeting are status text (see "Status is text"), not buttons; so is the peak chip ("Critical peak now"), text with a warning dot.
- The date is written once, under the greeting; a pane's sub-line does not repeat it.
- **The header never moves between tabs.** On a tablet the clock stays top right and the controls keep their place on every tab, whatever the title beside them; Home's greeting is its one title, so Home draws no pane header under it. Enforced by `test/e2e/header.spec.ts` ("the header's place", at the tablet's two widths and in both languages). On a dashboard pane (see "Dashboards") the header row folds into the pane's header bar, and the rule holds from one dashboard to the next.

## The dock

**Under Liquid Glass, navigation is a dock** (spec 30 ticket A8, ADR 0043, which supersedes the sidebar of ADR 0038): a glass pill of round, icon-only buttons that floats at the bottom of the screen, centred on a tablet and across it on a phone. Material keeps its navigation rail and bar.

- **It is the rail's `<nav>` and tablist drawn differently.** `role="tab"`, one tab stop (the open tab's), the arrow keys (Left and Right: the dock lies sideways, on the phone too), Home and End, Enter or Space, `aria-controls` and `aria-selected` are the shell's and do not change; `aria-orientation` is `horizontal`. Why: WAI-ARIA Authoring Practices, Tabs. Enforced by `test/e2e/a11y.spec.ts` ("the section tabs keyboard pattern") and `test/e2e/dock.spec.ts`.
- **Icons only.** A button's name is its text, which the dock clips to nothing so a screen reader reads it and nothing is drawn, and its tooltip (`title`). The pane's own title says where you are. Why: the owner's decision of 2026-11-30; HIG, Tab bars (a label may go when the icon is clear, so the name stays for assistive technology).
- **Sizes** (tokens `--dock-*`, `tokens.css`): a pill 64 px high on a tablet and 62 px on a phone, buttons 50 px round with a 24 px icon, 20 px (12 px on a phone) above the bottom edge and the safe area. They follow the text size (`--tx`) up to one and a half times, so they are touch targets that grow with Larger Text.
- **The open one** has the selection fill (`--nav-sel-bg`), the one blue on its icon (`--nav-sel-fg`, 4.5:1 on the fill) and the glow `--dock-glow` (`0 0 18px rgba(80,140,230,.45)`), whichever section it is. The pill clips the glow, so it reads as light inside the glass.
- **What it holds.** The tablet's dock shows every section the house has, in the registry's order with Home first, then a Rooms entry when the house has a room. It is as wide as its buttons, up to the screen less `--dock-side` on each side, so a tablet shows every entry at once; only a screen too narrow for all of them scrolls it sideways, and the open button is scrolled into view. Why: the owner's review of 2026-12-01, where the eight-and-a-half cap cut the Security shield in half on an iPad that had room for every button. The phone's shows the four sections of the bar and More.
- **The Rooms entry** (the tablet's alone) opens the Rooms sheet, a row for each room, as More opens the More sheet; it is selected while a room view shows. A room is also reached from Home's room cards, and `room:<area_id>` still works as the `tab` setting. The phone reaches rooms from More and from Home's chips.
- **One blur.** The pill is the one blurred surface of its stack: the recipe's fill over `--glass-blur`, the rim and the lift (the same tokens as a card), and the buttons inside it blur nothing. Light paints the pre-blurred copy of the wallpaper under the fill, Off and Reduce Transparency the card colour, More Contrast a visible ring; with glass off it is the solid card. Enforced by `test/e2e/dock.spec.ts` ("blurs once") and `test/e2e/wallpaper.spec.ts`.
- **The page keeps clear of it.** Every pane ends `--dock-clear` above the bottom (the dock, the space under it, a little air and the safe area), and a toast rises above it. While the page scrolls, what passes behind the dock fades out first: a scroll edge (`.wrap::after`, `--dock-edge` high: the pill, twice the space under it, a little air and the safe area) of the wallpaper's base colour, 90% at the bottom fading to nothing above the pill, with the recipe's blur where glass blurs live (none under Light, Off, Reduce Transparency or glass off). It catches no touch and sits under the pill. Why: text running into the pill's edge read as an overlap (owner's review, 2026-12-01); iOS 26 draws the same scroll edge under its tab bar. A sheet, a dialog and the idle clock cover it (the dock is under their z-index).
- **The `home-panel-sidebar` setting is retired**: both of its values mean the dock, and the key is neither read nor changed.

Why: the sidebar took a column of the screen at every moment; a floating pill gives it back to the content and puts navigation where a thumb is.

## Type and words

- **Labels and group headers are in sentence case**, as iOS 26 writes them: the catalog's words are drawn as written, with no
  `text-transform: uppercase` and no letter spacing (13 pt semibold in the secondary text colour). Why: HIG, Typography and
  Writing: capitals read worse at small sizes and with Larger Text. Enforced by `test/unit/styles-split.test.mjs` ("no stylesheet
  writes text-transform: uppercase"), which scans every stylesheet.
- **Every time and date the household reads goes through `fmt`** (`src/core/i18n/format.ts`, built from Home Assistant's locale,
  time zone and 12 or 24-hour choice): 12-hour with am and pm in English, 24-hour in French, and the month-first or day-first date
  of the language. A chart's axis and tooltip are no exception: the library's own English tick formats are never used; `houseAxis`,
  `axisLabel` and `tooltipDate` (`src/ui/chart-options.ts`) write them from `fmt`, with ticks on whole hours or midnights, and a
  chart within one day writes midnight as "12 am" or "0 h". Why: HIG, Writing and Layout: the format people expect, the same
  everywhere. Enforced by `test/unit/ui/chart-options.test.ts` ("the time axis in the house's formats", `tooltipDate`, `timeAxis`)
  and `test/unit/format.test.ts`.

- Manrope for every word and figure (400–700), JetBrains Mono for code (the config card's paths). Both ship in `dist/fonts/`
  (`src/fonts.js`); nothing is fetched from Google.
- Under the Material design (ADR 0037) the panel is set in Roboto Flex, one variable file per subset in `dist/fonts/` too, with
  Material 3's type roles: `tokens.css` holds them as `--type-<role>` and `--track-<role>` on `.app[data-design='material']`, and an
  element draws a role in its Material rule (`font: var(--type-title-small)`). Sentence case, and every size times `--tx`, as in Apple.
- The design system copies no platform vendor's assets: the icons are the panel's own, and no font, control or setting name is
  taken from Apple.
