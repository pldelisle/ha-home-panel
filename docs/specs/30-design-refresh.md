# Spec 30: Design refresh. One tile anatomy, glass in the content layer, a wallpaper from the house, a dock; the v3 look from the approved sketches

Parent: [v3-parity-plan-2026-11-30.md](../v3-parity-plan-2026-11-30.md), phase 4's look and the table in "What the second pass changed". Issue: #640.
Recipe: the UI kit and tokens (`src/ui/`, `src/ui/styles/tokens.css`), [design.md](../design.md), and [reference-what-to-borrow-2026-11-30.md](../reference-what-to-borrow-2026-11-30.md) items 1 to 4.
Depends on: nothing.
Blocks: the visible tickets of [31 Every kind of device](31-device-tiles.md), which draw with this spec's device tile.
Ships as: the pull requests of "The moves", one per ticket, as minor releases of 2.x; the release that completes the Home pane is 3.0.0.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The panel is correct and readable, and it does not look finished. Beside the reference dashboard it reads as a set of cards: every subject draws its tiles its own way, a tile says what it is with an icon alone, a room is a word, and the wallpaper is decoration behind opaque boxes.

**The owner.** The owner approved, on 2026-11-30, a set of fifteen sketches (the v3 sketches canvas, second pass) and asked that the design system follow each step. The sketches change four things that the current rules forbid or do not describe:

- Tiles and cards are translucent glass over the wallpaper. `design.md` ("Two layers") keeps glass out of the content layer.
- Every device tile has one anatomy, with a picture of the object.
- The wallpaper is the house's own photograph, blurred.
- On a tablet, navigation is a floating dock; ADR 0038 made it a sidebar eleven days earlier.

**The maintainer.** The look is spread over `tokens.css`, `glass.css` in the shell's frame and one stylesheet per element. There is no single tile element: Lights, Climate, Media, Security and the phone's stat tiles each have their own. About 160 screenshot baselines are the contract (ADR 0004), so a change of look that is not staged re-records all of them several times.

## Solution

A new look for the **Liquid Glass** design, delivered pane by pane behind no flag: each ticket restyles what it names, re-records the baselines it names, and updates `design.md` and the published design system in the same pull request. **Material** takes the new anatomy and none of the glass.

**The wallpaper.** The house picture the config already names (`house_image`), blurred and slightly saturated, fills the screen and stays put while content scrolls. Without one, the current wallpapers and the automatic Sky remain. Dark and light each have a veil over it so that text holds its contrast.

**One glass formula.** Cards, tiles and the dock are one recipe with four parts, each a custom property a surface can tune:

- a translucent fill (about 42% of the card colour) over a live blur of the wallpaper;
- a **rim**: a light hairline inside the top edge and a faint ring;
- a **tone wash**: a diagonal tint in the colour of what the tile is (heat, energy, security, light), strong when the thing is on or needs a look, absent at rest;
- a soft lift shadow.

Where live blur is slow or forbidden (Reduce Transparency, a "Light" blur setting, WebKit behind the Automations flow charts), a surface shows a **frosted fallback**: a pre-blurred copy of the wallpaper fixed to the viewport, which costs nothing while scrolling.

**One device tile.** `<hp-device-tile>` in the UI kit, used by every subject:

- top left, a rounded-square **badge** with the icon;
- a small **kind** line ("Door", "Heating", "Lights · 4 bulbs") over the **name** in bold;
- bottom left, the **state** or value, large ("Locked", "Off", "21.5°", "64 %");
- bottom right, an **object**: a drawing of the thing itself, from a set the panel ships (door, lamp, ceiling light, thermostat, radiator, heat pump, blind, garage door, plug, fan, purifier, speaker, television, camera, car, charger, water heater, vacuum, alarm);
- a **fill** behind the content for a level (a light's brightness, a blind's position, a battery), which a sideways slide sets;
- optional **controls** (a stepper, a play button) that drop out when the tile is small.

The tile is a size container and scales its type and spacing from its own short side, so the same element is a small square on a phone and a wide tile on a tablet.

**Room cards.** A room is a card with a photograph behind it: the area's picture from Home Assistant, or one named in the config, or a quiet gradient with the room's icon. The room's temperature and humidity sit over its name, and capsules along the bottom give its lights, blinds and heating. A tap opens the room view.

**Home.** A header bar (greeting, the house's name, who is home as avatars, capsules for lights on and the house's power), a weather hero over the sky with the hours as one curve and the days as range bars, a media card with the artwork as a disc, device tiles, a row of scenes, room cards. The smart stack and the live-activity pill keep their places and take the new surface.

**The dock.** Under Liquid Glass the sections are a floating glass capsule of icons, centred at the bottom on a tablet and full width with page dots on a phone, the open section in a lit circle. It replaces the sidebar (tablet) and the bottom bar (phone). Rooms are reached from Home's room cards and, on a tablet, from a Rooms entry in the dock.

**The other panes** take the tile, the surfaces and the header in turn: Lights (fill-level tiles, the two-slider sheet with a colour row), Climate (the dial on glass), Energy, Security, Car, Air, Media, Weather, Automations and the idle screen.

## User Stories

The household:

1. As a household member, I want every device to look like the same kind of tile, so that I learn once where the name, the state and the control are.
2. As a household member, I want a picture of the thing on its tile, so that I recognise the front door or the reading lamp without reading.
3. As a household member, I want the state in large type, so that I can read "Unlocked" from across the room.
4. As a household member, I want a tile to take a colour when its device is on or needs a look, and to be quiet at rest, so that the screen shows me what matters.
5. As a household member, I want to slide across a light's tile to dim it and see the tile fill, so that I do not open a sheet for the common case.
6. As a household member, I want my own house behind the panel, so that it feels like our home and not a product.
7. As a household member, I want each room shown with its photograph and its temperature, lights and blinds, so that the house reads as rooms.
8. As a household member, I want the weather as one picture with the day's curve, so that I see the afternoon at a glance.
9. As a household member, I want the sections in a dock I can reach with a thumb, so that the screen is not narrowed by a sidebar.
10. As a household member on a phone, I want the same tiles in two columns, so that the phone and the wall agree.
11. As a household member who turned on Reduce Transparency or Reduce Motion, I want solid surfaces and still tiles, so that the new look does not cost me legibility.
12. As a household member with an older or slower tablet, I want a blur setting that keeps the frosted look without stutter.
13. As a household member under Material, I want the same tile anatomy on Material's own surfaces, so that both designs carry the same information.
14. As a French-speaking household member, I want every new label in French, as now.

The owner:

15. As the owner, I want the design system's document and its published copy changed in the same pull request as the code, so that they never describe an older panel.
16. As the owner, I want each pull request to say which screens changed, so that I can review by looking.
17. As the owner, I want to name a photograph per room in the config, and to have Home Assistant's own area pictures used without any setting.
18. As the owner, I want any code copied from another project to carry that project's licence notice.

The maintainer:

19. As the maintainer, I want one tile element in the kit, so that a new device kind is a provider and a model and never a new stylesheet.
20. As the maintainer, I want the glass recipe in one stylesheet driven by custom properties that do not inherit, so that a tile inside a card never picks up the card's tint.
21. As the maintainer, I want the baselines re-recorded once per pane and not once per token, so that a review is possible.

## Implementation Decisions

### The decisions this spec records (three ADRs)

- **ADR 0042: glass in the content layer.** Supersedes the "Two layers" rule of `design.md` under Liquid Glass: cards and tiles are translucent, tinted by tone, over the wallpaper. What it keeps: text never sits on a photograph without a veil; a control still looks raised above a well; Reduce Transparency and More Contrast give solid surfaces at the contrast the tests already require (4.5:1 for text, 3:1 for large figures). What it costs: every baseline changes, and contrast must be tested on the lightest and darkest wallpaper, not on a flat ground.
- **ADR 0043: a dock replaces the sidebar and the phone's bar under Liquid Glass.** Supersedes ADR 0038. The rail's markup and its WAI-ARIA tabs behaviour stay (one tab stop, arrow keys, `aria-controls`); only the drawing changes. Material keeps its navigation bar and rail. The room list the sidebar held (ADR 0039) moves to Home's room cards and a Rooms entry.
- **ADR 0044: one device tile.** Every subject draws a device with `<hp-device-tile>`; a subject passes a view model (`kind`, `name`, `state`, `tone`, `level`, `object`, `controls`) and never styles the tile. The light tile, the phone's stat tile and the media tile become uses of it. Wells that only show a figure (`.tile` as a `<div>`) are untouched.

### The glass recipe

- One stylesheet in the UI kit, `src/ui/styles/glass.css`, replaces the content-layer part of `src/shell/frame/glass.css`. The rules are written for the panel's tokens; no third-party code is copied.
- The knobs are registered with `@property` and `inherits: false`: `--hp-tone` (a colour, transparent by default), `--hp-wash` (a percentage), `--hp-rim` (0 to 1), `--hp-lift` (0 to 1). A child that needs the tone reads `--hp-surface-tone`, an ordinary inheriting mirror the surface sets.
- Values start from the sketches and are listed in "Values from the approved sketches" below. `tokens.css` holds them; no element hard-codes one.
- **Tones** are the subjects' existing colours plus `ok`, `warn` and `bad`. A tile's wash is 0 at rest and its tone's when `active` or `attention` is set; colour never carries a state alone (the state word is always there).
- **The frosted fallback**: for each wallpaper, the build writes a blurred, downscaled WebP beside it; a surface in fallback mode paints it with `background-attachment: fixed` under its fill. For a house picture from the config, the shell draws the blurred copy once to an offscreen canvas and keeps it as an object URL.
- **The Blur setting** in the Settings popup becomes Live, Light (the fallback) or Off (solid). It defaults to Live, and to Light on WebKit inside the Automations pane, where live blur ghosts over the flow charts. Reduce Transparency forces Off.

### Values from the approved sketches

Boards 1 to 4 of the sketch canvas are the reference; boards 5 to 15 are redrawn in this language before their pane's ticket starts. Each row becomes a token in `tokens.css` in the ticket named, and the published design system is synced after it.

| What                    | Light                                                                                                                                        | Dark                                | Ticket |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| Text, first and second  | `#22201e`, `#5d5852`                                                                                                                         | `#f5f2ec`, `#c2bdb5`                | A2     |
| Type                    | Manrope 600 and 800 (the body face of today, self-hosted)                                                                                    | Same                                | A2     |
| Tile fill               | `rgba(255,255,255,.42)`                                                                                                                      | `rgba(28,30,40,.42)`                | A2     |
| Tile blur               | 28 px, saturation 1.8                                                                                                                        | Same                                | A2     |
| Rim                     | `inset 0 1px 0` at .95 white, `inset 0 0 0 1px` at .55 white                                                                                 | The same two at .24 and .12         | A2     |
| Shadow                  | `0 20px 44px -24px`                                                                                                                          | Same, darker                        | A2     |
| Radius                  | 26 px for a card (24 px on a phone), 22 px for the header bar                                                                                | Same                                | A2     |
| Wallpaper               | The house picture, full bleed, blurred 34 px (30 px on a phone), saturation 1.25, scaled 1.15                                                | The night picture, same             | A3     |
| Veil over the wallpaper | `rgba(244,240,234,.55)`                                                                                                                      | `rgba(10,12,20,.55)`                | A3     |
| Badge                   | 42 px (36 px on a phone), radius 14 px                                                                                                       | Same                                | A4     |
| Kind line, name         | 11.5 px at 600 in the second text colour; 15 px at 800                                                                                       | Same                                | A4     |
| State figure            | 30 px at 800 (25 px on a phone), tracking -0.03 em                                                                                           | Same                                | A4     |
| Object                  | Bottom right, inset 12 to 14 px                                                                                                              | Same                                | A4     |
| Wash: light on          | `rgba(245,170,60,.45)`                                                                                                                       | Same                                | A4     |
| Wash: heating           | `rgba(220,100,50,.38)`                                                                                                                       | Same                                | A4     |
| Wash: closed or locked  | `rgba(60,160,100,.32)`                                                                                                                       | Same                                | A4     |
| Wash: open              | `rgba(230,120,60,.35)`                                                                                                                       | Same                                | A4     |
| Wash: car charging      | `rgba(30,150,120,.34)`                                                                                                                       | Same                                | A4     |
| Room card               | A picture slot, a dark gradient at the top and bottom, white text, capsules of `rgba(20,20,24,.45)` with a 12 px blur                        | Same                                | A5     |
| Weather hero sky        | `#7fb1e6` to `#b8d6f2` to `#e9e2d6`                                                                                                          | `#0f1730` to `#1c2547` to `#2a2433` | A6     |
| Weather hero curve      | 3.5 px in `#1aa0e6`, a 7 px dot for now with a white ring, 6 px range bars for three days                                                    | The curve in `#8fb6ff`              | A6     |
| Dock                    | A 64 px pill (62 px on a phone), 50 px icon buttons; the current one has the selection fill, a blue icon and `0 0 18px rgba(80,140,230,.45)` | Same                                | A8     |
| Sheet panel             | `rgba(255,255,255,.78)`, at least that thick whatever the transparency setting (`--g-dense-a`)                                               | `rgba(20,20,24,.68)`, same          | A15    |
| Sheet wash              | The room's light colour at 40 % over the panel (`--glass-sheet-wash`)                                                                        | 12 %                                | A15    |
| Sheet button wash       | The light sheet's Done and power button, washed in the lights' colour at 55 % (`--glass-sheet-btn-wash`, which is `--btn-tint` there)        | 30 %                                | A15    |

On Home the weather hero is kept as the status view has it, by the owner's decision of 2026-11-30 (see the build of ticket A6): the sky, the sun times, the figure and the house picture, without the hours' curve and the days' range bars; the curve row above is drawn on the Weather tab, where the forecast is, and not in the hero.

A wash is a fill from the left sized to `level` when the tile has one, and a 135° gradient when the state is one of two. The figures are starting points: a value that fails the contrast check on the lightest or darkest wallpaper is changed in `tokens.css`, and the sketch is corrected after.

### The device tile

- `<hp-device-tile>` is a Lit element in its own shadow root (ADR 0019). Properties: `kind`, `name`, `state`, `tone`, `active`, `attention`, `level` (0 to 1 or undefined), `object` (a key of the object set), `unavailable`. Slots: `controls`, `aside` (small capsules at the top right).
- It is a `<button>` when a tap acts, with the state in its accessible name ("Front door, locked"); the slide is offered to assistive technology as a `slider` role on a focusable part with the arrow keys, not by gesture alone.
- It is `container-type: size`. Type, padding and badge scale from `1cqmin` with pixel floors; the controls slot hides under 230 px of height, the object under 180 px of width, the kind line under 130 px of height.
- Gestures: a tap acts or opens the sheet (as the subject decides); a horizontal slide sets `level` when the subject passes `slide`; 10 px of movement cancels the tap; a vertical move is left to the page. A hold is not used in this spec.
- A change of `state` crossfades; Reduce Motion swaps it.

### The object set

- Drawings ship as inline SVG symbols in one lazy chunk, each in two tints (light and dark surface), drawn in one style: three-quarter view, soft shading, no outlines, no brand shapes. The first set is the nineteen kinds listed in the Solution.
- A subject maps a device to an object by domain and device class; the config MAY override it per entity (`objects: {cover.garage: garage}`).
- The drawings are the panel's own. No third-party pictures are used.

### Rooms and pictures

- A room's picture is, in order: `rooms[].image` in the config, the area's `picture` from Home Assistant's area registry, none.
- Pictures are drawn with `object-fit: cover` under a veil in the card colour; the name and figures sit on the veil.
- The `house_image` option keeps its meaning (the picture on the Home card) and gains the wallpaper role; `wallpaper: none` in the config turns that off.

### The dock

- The descriptor registry (`src/shell/features.ts`) is unchanged; the dock is a third drawing of the same rows.
- On a tablet it shows every section the house has; past eight it scrolls sideways. On a phone it shows the four `phoneBar` sections and More. It shows icons only; a button's name is its accessible name and its tooltip.
- The `home-panel-sidebar` setting is retired: `open` and `collapsed` both mean the dock, so the panel neither reads nor writes it, and a value left in the browser's storage is left as it was.

### Material

- Material draws `<hp-device-tile>` as a tonal container: neutral at rest, primary-container when active, error-container on attention; the object is shown; there is no wash, rim or blur.
- Material keeps its rail and bar. The wallpaper is not drawn.

### The design system

- `docs/design.md` is rewritten section by section by the ticket that changes the rule: "Two layers" and "Three surfaces" by the glass ticket, a new "The device tile" and "Pictures" by theirs, "The header" by Home's.
- `src/ui/styles/tokens.css` stays the source of every value. The published design system (the "HA Home Panel Design System" artifact) is synced from it at the end of each ticket that adds or changes a token, and its component pages gain the device tile, the room card and the dock.
- The README's three screenshots are re-taken when Home lands.

### Strings

- New message keys live under `ui.tile.*` (kinds: Door, Heating, Lights and so on) and `home.*`. Every key has its French.

### Performance, by construction

- One blur per surface and none nested: a tile inside a card does not blur again, it tints.
- The object chunk loads with the first pane that shows a tile and is cached.
- Room pictures are requested at the card's size (`?width=` on Home Assistant's image proxy where it applies) and lazy-loaded.

### The moves

The issues are #642 to #655, in the order of the table (A1 is this spec and its ADRs, and has no issue). "Baselines" names what is re-recorded.

| Ticket | What it delivers                                                                                                                                                               | Blocked by | Baselines                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ----------------------------------------------------------------------- |
| A1     | This spec, spec 31, ADRs 0042 to 0044 and the README credit                                                                                                                    | None       | None                                                                    |
| A2     | The glass recipe in the kit: knobs, rim, wash, lift; cards and wells take it under Liquid Glass; `design.md` "Two layers" and "Three surfaces" rewritten; design system synced | A1         | Every Liquid Glass baseline, once                                       |
| A3     | The wallpaper from the house picture, the veil, the frosted fallback and the Blur setting (Live, Light, Off)                                                                   | A2         | Every Liquid Glass baseline, once more (land with A2 if both are ready) |
| A4     | `<hp-device-tile>` and the object set, shown on a kit page of the harness in every size, tone and state, light and dark, both designs                                          | A2         | New ones only                                                           |
| A5     | The room card with pictures, and the config's `rooms[].image`                                                                                                                  | A2         | New ones only                                                           |
| A6     | Home on a tablet: header bar, weather hero, media card, device tiles, scenes row, room cards, smart stack on the new surface                                                   | A3, A4, A5 | Home, tablet                                                            |
| A7     | Home on a phone                                                                                                                                                                | A6         | Home, phone                                                             |
| A8     | The dock, tablet and phone, with ADR 0043's migration of the sidebar setting                                                                                                   | A6         | Every baseline that shows navigation                                    |
| A9     | Lights: fill-level tiles with the slide, the sheet on the new surface with a colour row                                                                                        | A4         | Lights                                                                  |
| A10    | Climate and Air on the new surfaces; their tiles become device tiles                                                                                                           | A4         | Climate, Air                                                            |
| A11    | Energy, Car and Weather on the new surfaces                                                                                                                                    | A4         | Energy, Car, Weather                                                    |
| A12    | Security and Media: camera tiles with a Live mark, sensor and speaker tiles as device tiles                                                                                    | A4         | Security, Media                                                         |
| A13    | Room views, Automations and the idle screen on the new surfaces                                                                                                                | A5, A8     | Rooms, Automations, Idle                                                |
| A14    | Material: the tonal mapping of the device tile and the room card, checked pane by pane                                                                                         | A4, A5     | Every Material baseline that shows a tile                               |
| A15    | 3.0.0: the README's screenshots, the design system's component pages, a last pass on contrast over the lightest and darkest wallpaper                                          | A6 to A14  | None                                                                    |

A2 and A3 are the only tickets that touch every baseline; A8 touches the navigation in each. Everything else is one pane.

## Testing Decisions

- **The tile's logic is a pure function** (`tileView(model) → {label, tone, wash, showControls…}`), tested in Vitest without a DOM; the element is a humble object.
- **Baselines** stay the contract (ADR 0004). Each ticket's changeset lists the screens it re-recorded. A2 and A3 are reviewed by a contact sheet of before and after, attached to the pull request.
- **Contrast** is tested by axe as now, plus one new check per pane on a synthetic lightest and darkest wallpaper, since a translucent surface's contrast depends on what is behind it.
- **Reduce Transparency, Reduce Motion, More Contrast**: one baseline of Home for each.
- **The slide** is tested in Playwright with pointer events on tablet and phone projects, and with the keyboard on the slider part.
- **French**: the moved-strings test covers the new keys.
- **The personal-data scan** covers the new test pictures: room and house photographs in `test/` are made up or generated, never the owner's.

## Out of Scope

- New device kinds and their providers: spec 31.
- Arranging, tile sizes chosen by the household, custom pages, hold to edit (plan phase 3). The tile scales by its container from the start so that phase 3 needs no second tile.
- A theme studio, a free accent, more than one extra surface (plan phase 4's remainder).
- Uploading a wallpaper from the panel. The picture is named in the config until settings move on screen (plan phase 2).
- Per-person access, invites, pairing (the sketches' "Family and tablets" board).
- Rendered or photographic object pictures. The first set is drawn SVG.
- Any change to what a pane computes or says.

## Further Notes

- The sketches are the reference for layout and proportion, not for values: where a sketch and `tokens.css` differ after A2, the token wins and the sketch is corrected.
- Decided by the owner on 2026-11-30: the dock shows icons only, with no labels (each button keeps its accessible name and a tooltip); glass in the content layer and the dock in place of the sidebar are accepted with their costs, the first to be judged on the wall tablet after A2 and A3.
- Left open until A6: whether Home keeps the large house picture now that the house is also the wallpaper. The wallpaper is blurred past recognition, so A6 builds Home with the picture and the question is settled on the built pane.
- The order A2, A3, A4 then Home is chosen so that the owner sees the new look on the pane he opens most within four pull requests.
