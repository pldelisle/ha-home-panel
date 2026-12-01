# Spec 43: Controls that look and feel like GlassHome. Wells and knobs, one slider, a sliding segment, glass buttons, sheets that grow out of the tile, ease-out motion and haptics

Parent: [glasshome-parity-plan-2026-11-30.md](../glasshome-parity-plan-2026-11-30.md) and [30 Design refresh](30-design-refresh.md), which gave the tiles and cards the new look and left the controls inside them as they were.
Recipe: the UI kit and tokens (`src/ui/`, `src/ui/styles/tokens.css`, `src/ui/styles/glass.css`), [design.md](../design.md), and [glasshome-what-to-borrow-2026-11-30.md](../glasshome-what-to-borrow-2026-11-30.md).
Reference: GlassHome's open `ui` package (`src/solid/slider.tsx`, `switch.tsx`, `toggle-group.tsx`, `bottom-sheet/`, `src/lib/motion-classes.ts`, `thumb-classes.ts`, `input-classes.ts`, `button-variants.ts`, `src/styles/theme.css`), its `widget-sdk` (`src/framework/gestures/haptics.ts`, `backgrounds/WidgetSliderFill.tsx`) and `widgets` (`light/`, `climate/`, `media-player/`, `cover/`, `fan/` sheets). MIT, Copyright (c) 2026 GlassHome Labs. Values and ideas are rewritten for the panel's tokens; no file is copied.
Depends on: spec 30's glass recipe (merged). Coordinates with spec 40 (arranging), which owns the Home grid, the page grid and the hold on a tile.
Issue: #767. Ships as: one pull request per ticket, minor releases of 2.x before 3.0.0.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** Since spec 30 the tiles and cards are glass, but what a person touches inside them is not. On 2026-12-01 the owner looked at renders of `main` and asked that "the controls, climate, lights, etc." look **and feel** like GlassHome. Side by side, the controls read as a different product from the surfaces they sit on:

- The **switch** is an iOS-style green track with a white circle (`--c-ev`), flat, on every glass card.
- **Sliders** are the browser's `<input type="range">` in eight places (a speaker's volume, a cover's position and tilt, a fan's speed, a valve, a water heater, a humidifier, the colour row, the settings popup), each restyled a little differently, and a thin blue line with a white dot on Media.
- **Segmented controls** (the charger's amps, the heat pump's modes, the range tabs) jump from one option to the next; the chosen option is a flat white or grey block.
- **Buttons** are opaque dark or white blocks (Vol −, Vol +, Mute; Unlock, Pause charging; the stepper's − and +), not glass.
- **Sheets** rise from the bottom of the screen or pop in the centre on a spring that overshoots, wherever the tile that opened them was.
- **Motion** overshoots in several places (`--motion-spring`, `--motion-sheet-spring`, `--motion-pop`, `--motion-overshoot`). GlassHome's rule is the opposite: exponential ease-out, never a bounce, except the switch's knob.
- Nothing answers a touch with a **haptic**, although Home Assistant's companion app on the household's iPad and iPhone plays one on request.

**The maintainer.** Each control's look lives in its own element stylesheet, and the native range is styled per owner. There is no kit slider, no shared knob and no well a control sits in.

## Solution

Under **Liquid Glass**, every control is made of three parts that GlassHome uses everywhere, and moves by one motion vocabulary. **Material** keeps its own controls (ADR 0037) and takes only the haptics.

**The well.** A control's empty part (a switch that is off, a slider's rail, a segmented control's track, a stepper's value) is a recessed field: the glass fill at low light, with the rim inverted (a dark hairline inside the top edge, a light one inside the bottom), so it reads as dug into the card. A new `sink` variant of the glass recipe draws it.

**The fill.** A control's on or filled part (a switch that is on, a slider up to its value, the chosen segment) is the glass tone wash at full strength in the control's tone: the accent by default, or the colour of what it sets (the light's own colour, heat orange, cool blue, a mode's colour).

**The knob.** One draggable object for the switch, every slider and the dial: a 28 px rounded square (radius `--shape-knob`, 12 px) in `--control-knob` (white in both themes; dimmed when the switch is off), with a lit top edge, a shaded bottom edge and a small drop shadow. It grows to 1.1 while held and to 1.25 under a mouse.

**One motion vocabulary.** Under Liquid Glass the easings become GlassHome's ease-out curves and the durations its short scale:

| Role                                                          | Token                                                                         | Value                               |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------- |
| Something arriving or growing (a press, an entrance, a fill)  | `--motion-standard` (redefined)                                               | `cubic-bezier(0.16, 1, 0.3, 1)`     |
| Something leaving or shrinking                                | `--motion-exit` (new)                                                         | `cubic-bezier(0.4, 0, 1, 1)`        |
| A sheet growing out of a tile, or sliding up                  | `--motion-morph` (new)                                                        | `cubic-bezier(0.32, 0.72, 0, 1)`    |
| The switch's knob, the one overshoot                          | `--motion-spring` (redefined)                                                 | `cubic-bezier(0.34, 1.56, 0.64, 1)` |
| `--motion-sheet-spring`, `--motion-pop`, `--motion-overshoot` | redefined to `--motion-standard`                                              | no overshoot                        |
| Durations                                                     | `--motion-micro-ms`, `-state-ms`, `-expand-ms`, `-morph-ms`, `-hold-ms` (new) | 120, 160, 200, 300, 250 ms          |

`--motion-press-ms` becomes 120, `--motion-switch-ms` 300, `--motion-sheet-ms` 300 on a tablet's grow and 500 on a phone's slide (`--motion-sheet-slide-ms`). Every press dips the same amount: `--press-scale`, `--press-scale-cell` and `--press-scale-tile` become 0.97 (the icon keeps 0.86). Reduce Motion sets every new duration to 0, as GlassHome does in one place.

**One slider.** `<hp-slider>` in the kit replaces every native range: a horizontal well, a fill in the slider's tone (one colour, or two for a range), one or two knobs, markers (the room's current temperature on a setpoint), steps, the WAI-ARIA slider keys. A press on the rail jumps the knob there; a press on the knob keeps the offset under the finger; the fill follows the finger with no transition and eases (300 ms) when the value changes from outside. It says `slider-input` while it moves and `slider-change` once on release.

**A sliding segment.** `<hp-seg>` and the range tabs keep their radio-group behaviour; their track becomes a well and the chosen option a raised glass thumb that slides from the old option to the new one (200 ms, `--motion-standard`), tinted by an optional `tone`.

**Glass buttons.** Three variants in the kit, written once in `button.css`: **clear** (the control glass at 60% of the card's clarity, rim, a lighter top under the mouse), **tinted** (the tone wash at 55%, 65% under the mouse, the tone's readable text), **destructive** (tinted in `--control-destructive`, a new token beside the others). The stepper's −/+, the TV's keys, the car's actions, a sheet's Done and the pill buttons take them.

**Sheets that grow out of the tile.** On a tablet a sheet opened from a tile, a card or a row grows out of that element's box and rolls back into it (300 ms on `--motion-morph`, closing in half that on `--motion-exit`); opened from nowhere (a header button, a deep link) it rises 8 px and grows from 0.94 while it fades in (200 ms), and leaves by shrinking to 0.96 and fading (120 ms). On a phone it slides up on `--motion-morph` (500 ms) and follows a drag down: past 40% of its height, or let go faster than 0.5 px/ms, it closes; otherwise it settles back. The scrim fades.

**Haptics.** A kit module asks for a haptic at the moments GlassHome does and a few of the panel's own: a light tick when a switch flips, a segment changes, a slider crosses an end or a detent (each step of a setpoint, every 10% of a level), a tile's slide arms, and a sheet's drag passes the point where it would close; a medium bump when a confirmation's action fires. It fires Home Assistant's own `haptic` event on `window`: the companion app on iOS and Android plays it, and in a browser Home Assistant itself vibrates when the person's profile has Vibrate on. The panel calls `navigator.vibrate` only on a standalone page (the test harness), never inside Home Assistant, so it never doubles Home Assistant's pattern or buzzes against the profile setting.

## User Stories

1. As a household member, I want the switches, sliders and buttons to look made of the same glass as the cards, so that the panel reads as one object.
2. As a household member, I want a switch that is off to look recessed and one that is on to glow in the accent, so that I read its state without its words.
3. As a household member, I want every slider to behave the same way, so that dimming a light, closing a blind and setting the volume feel alike.
4. As a household member, I want to press anywhere on a slider's rail to jump there, and to drag the knob without it jumping under my finger.
5. As a household member, I want the fill to follow my finger exactly while I drag, and to glide when someone else changes the value.
6. As a household member, I want a setpoint slider to show the room's temperature on its rail, so that I see how far I am asking the room to move.
7. As a household member, I want the chosen segment to slide to my choice, so that I see what changed.
8. As a household member, I want a sheet to grow out of the tile I tapped on the wall tablet and go back into it, so that I know where it came from and where I am.
9. As a household member on a phone, I want to pull a sheet down to close it, and to feel when it will close.
10. As a household member with the companion app, I want a small tap in my hand when a switch flips or a slider reaches its end, as the system's own controls do.
11. As a household member, I want nothing on the panel to bounce, except the switch's knob.
12. As a household member who asked for less motion, I want the controls to change at once, with no growth, slide or glide.
13. As a household member under Material, I want Material's own controls, and the haptics.
14. As a keyboard or screen-reader user, I want every control to keep its role, its keys, its focus ring and its value text.
15. As the owner, I want `design.md` and `tokens.css` changed in the same pull request as each control, and before and after screenshots at the end.

## Implementation Decisions

### Tokens and the glass recipe

- `tokens.css` gains, under `.app:not([data-design='material'])` (the Liquid Glass block that already holds the motion tokens): the easings and durations of the table above; `--shape-knob` (12 px); `--control-knob` (`#fff`), `--control-knob-off` (the knob at 72% over the well), `--control-knob-edge` (`0 2px 5px rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.35), inset 0 -2px 3px rgb(0 0 0 / 0.2)`), `--control-h` (28 px, the well's height), `--control-on` (`var(--accent, var(--c-ev))`: today's switch green until spec 41's `--accent` lands), `--control-destructive`, and a `--control-well` fill per theme (dark: `rgb(255 255 255 / 0.06)`; light: `rgb(0 0 0 / 0.06)`). Material's block redefines none of them except to keep its own values for the roles it already has; its controls do not read the new ones.
- `glass.css` gains `.sink`: the same four parts with the rim inverted (`--hp-rim` drawn as a dark hairline inside the top edge and a light one inside the bottom) and no lift. A well is `class="sink"` plus `--hp-tone: transparent`. The fill of a control is the existing recipe with `--hp-tone` set and `--hp-wash: 90%` and no lift (a halo out of the groove would read as a leak, as GlassHome notes).
- `test/unit/shape-motion-tokens.test.mjs` keeps every easing a token: the new curves are declared in `tokens.css` only. `test/unit/glass-tokens.test.mjs` covers `.sink`.

### Haptics (`src/ui/haptics.ts`)

- `haptic(kind: 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'failure')` fires `new CustomEvent('haptic', {detail: kind, bubbles: true, composed: true})` on `window` (Home Assistant's frontend `forwardHaptic` contract, which the companion apps handle), and calls `navigator.vibrate` (8 ms for selection and light, 20 ms otherwise) only on a standalone page: not inside the companion app and not under Home Assistant's frontend (`home-assistant` element present), whose own haptic handler honours the profile's Vibrate setting. It never throws, and does nothing while `prefers-reduced-motion` is not the reason: haptics are not motion and stay on.
- A pure `detent(from, to, step)` says whether a move crossed a step boundary or an end, so a slider calls `haptic('selection')` at most once per boundary, never per pointer event.

### The kit's controls

- `<hp-switch>`: 56 × 28 well (`sink`) when off with the dimmed knob 2 px in; on, the fill in `--control-on` (or the owner's `tone`) and the white knob. The knob travels on `--motion-spring` over `--motion-switch-ms`; the fill cross-fades over `--motion-state-ms`. It calls `haptic('selection')` on a change it makes. The 44 px hit area, the keys, `aria-checked` and Material's switch stay as they are.
- `<hp-slider>` (new, `src/ui/slider.ts`): properties `value` (number, or `[low, high]`), `min`, `max`, `step`, `tone` (a colour or two), `markers` (numbers), `label`, `valueText` (the owner's words for `aria-valuetext`), `disabled`, `orientation` (`horizontal` only now). Events `slider-input` (`detail.value`) while dragging or per key, `slider-change` once on release or per key. The thumb has `role="slider"`, takes focus, and the arrow keys, Page Up/Down (10 steps), Home and End move it (pure `slider-keys.ts`, as `seg-keys.ts` is). Drag by pointer capture with the grab offset; a press on the rail moves the nearest knob there; `touch-action: pan-y` and `data-no-swipe` so the page still scrolls and the section swipe never starts on it. Two knobs never cross (one step apart). The knob grows to 1.1 while captured and 1.25 under a hovering mouse, on `--motion-expand-ms`. The fill has no transition while captured, and 300 ms on `--motion-standard` otherwise. Haptic ticks through `detent` at each `step` when the owner sets `detents` (a setpoint: each step; a level: every 10%), and at both ends. The pure parts (value from a position, nearest knob, clamping, keys) are table-tested. Material draws it as Material's slider (a 16 px track, a 4 × 44 handle) from the same element.
- `<hp-seg>` and the range tabs: the track becomes a well; one absolutely placed thumb element moves (`translate` and `width`, measured from the chosen option) on `--motion-expand-ms`; the chosen option's text is semibold; a `tone` property tints the thumb with the recipe's wash. A change calls `haptic('selection')`. Under Reduce Motion the thumb jumps. Material's connected group is unchanged.
- `button.css`: `.btn-clear`, `.btn-tint` and `.btn-destructive` on the glass recipe, all `min-height: 44px`, `--shape-pill` (or `--shape-control` for a key), press `scale(var(--press-scale))` on `--motion-press-ms`. `.abtn` becomes `.btn-clear` (and `.abtn.primary` `.btn-tint`). `<hp-stepper>`'s buttons are `.btn-clear` circles and its value sits in a well.

### The panes

- **Lights.** The two tall pills of `<hp-light-slider>` become wells; the brightness fill is the light's own colour (`colorOf` from the light's model) through the recipe at 90%; the colour-temperature pill keeps its gradient inside the well and its bar knob takes the knob recipe. While a pill is held it grows to 1.02 and its figure follows the finger; detents every 10% and at the ends. The colour row's hue range and the settings popup's two ranges become `<hp-slider>`.
- **Climate.** The dial's knob takes the knob recipe and grows while held; its arc is the fill in the mode's tone (heat from the tile wash's hue, `--tile-wash-heat`; cool from a new `--tile-wash-cool`; off none); a drag ticks each 0.5° step. The heat pump's mode, fan and preset choices are `<hp-seg tone>` in the mode's colour. "Set every room" is a well with `.btn-clear` −/+ and `.btn-tint` Set all; All off is `.btn-clear`.
- **Car.** The amps are `<hp-seg tone>` in `--c-ev`; the lock is the new switch; Unlock and Pause charging are `.btn-clear` with their icon and line; the departure dialog's switches are the new switch.
- **Media.** `<hp-volume-control>` draws `<hp-slider>` between `.btn-clear` − and +; the TV's keys are `.btn-clear` keys; the power and play buttons are `.btn-tint` circles in the subject's tone.
- **Device sheets** (`src/devices/`): every native range becomes `<hp-slider>` (a cover's position and tilt, a fan's speed with its presets as detents, a valve, a water heater's and a humidifier's target with the reading as a marker); the action rows (`.dacts`) are `.btn-clear`.
- **Tiles.** A device tile's slide (`tile-slide.ts`) arms with `haptic('selection')`, ticks at 0 and 100%, and its fill eases 300 ms when not under a finger. Pressing a tile, a room card or a stat tile dips to 0.97. The hold stays spec 40's (edit mode); this spec adds no hold to a tile.

### Sheets

- The sheet host already keeps the element that had focus when a sheet opened, to return focus to it. It also keeps that element's bounding box (`getBoundingClientRect()` at open, through shadow roots as it does for focus) and hands it to `<hp-sheet>` as `origin`.
- `<hp-sheet>` on a tablet, with an `origin`: it animates from a transform that maps its own box onto the origin's (FLIP: translate and scale, `transform-origin: top left`, and a `border-radius` from the origin's to `--shape-sheet`), with the content fading in over the last two thirds; it closes the same way in reverse at half the duration on `--motion-exit`, and keeps itself drawn until the animation ends (as Material's exit already does). If the origin is gone or off screen when it closes, it shrinks to 0.96 and fades. Without an origin: the modal rise. The Web Animations API drives both, so no keyframe carries a pixel value.
- On a phone: the slide up on `--motion-morph` over `--motion-sheet-slide-ms`; `swipe-to-close.ts` takes GlassHome's thresholds (6 px dead zone, close past 40% of the height or above 0.5 px/ms over the last 100 ms, a 200 ms velocity projection) and fires `haptic('light')` once when the drag crosses the close threshold, and again in reverse if it comes back.
- `<hp-dialog>` (Liquid Glass) rises from 0.94 and 8 px and leaves to 0.96, as above.
- Reduce Motion: every sheet and dialog only fades, as today.

### Strings

None new: the controls keep their labels. A slider's `valueText` is its owner's existing words.

### The moves

The epic is #767; the issues are #768 to #779 and #782, in the order of the table. Controls 1 blocks the rest; 2, 3, 4, 5 and 8 can then run in parallel; the pane tickets follow the controls they use.

| Ticket      | What it delivers                                                                                                                                           | Blocked by             | Visible |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------- |
| Controls 1  | Tokens, the `sink` well, the ease-out motion vocabulary, the press at 0.97, `haptics.ts` with `detent`; design.md "Controls"                               | None                   | Motion  |
| Controls 2  | `<hp-switch>` as a well and a fill with the knob; haptic                                                                                                   | 1                      | Yes     |
| Controls 3  | `<hp-seg>` and the range tabs: the well, the sliding thumb, `tone`; haptic                                                                                 | 1                      | Yes     |
| Controls 4  | `<hp-slider>` in the kit, with the tracer: a speaker's volume (`<hp-volume-control>`)                                                                      | 1                      | Yes     |
| Controls 5  | Glass buttons (`.btn-clear`, `.btn-tint`, `.btn-destructive`) and `<hp-stepper>`                                                                           | 1                      | Yes     |
| Controls 6  | The device sheets and the settings popup take `<hp-slider>` and the buttons                                                                                | 4, 5                   | Yes     |
| Controls 7  | Lights: the tall pills, the colour row                                                                                                                     | 2, 4                   | Yes     |
| Controls 8  | Sheets grow out of the tile on a tablet; the phone's slide and drag; the dialog's rise                                                                     | 1                      | Motion  |
| Controls 9  | Climate: the dial's knob and arc, the toned modes, Set every room                                                                                          | 3, 5                   | Yes     |
| Controls 10 | Car and Media: amps, lock, actions, TV keys, the speaker pod                                                                                               | 2, 3, 5                | Yes     |
| Controls 11 | Tiles: the slide's haptics and ease, the 0.97 press on tiles, room cards and stat tiles                                                                    | 1, spec 40's C6 (#694) | Yes     |
| Controls 13 | Thermostats like GlassHome's: the target on the tile, slide and step it, the glow while heating, the setpoint slider in the sheet (#782, added 2026-12-01) | 1, 4, 9, 11            | Yes     |
| Controls 12 | The before and after set, the README's credit line, a last pass with a keyboard, a screen reader and Reduce Motion                                         | 2 to 11                | No      |

## Testing Decisions

- **Pure parts are table tests** in Vitest with no DOM: `detent`, the slider's value from a position, nearest knob, keys and clamping, the FLIP transform from two boxes, the swipe's close decision from distance and velocity.
- **Elements through Playwright** on the harness (the `hass` seam): drag a slider by pointer events and read the one command sent on release; press the rail and read the jump; the keys; two knobs never cross; a segment change sends once; a sheet opened from a tile starts at the tile's box (read the panel's first animation keyframe through `getAnimations()`); the phone's drag closes past 40% and settles back under it.
- **Haptics** are tested by listening for the `haptic` event on `window`: one per switch flip, one per detent crossed, none per pointer move.
- **Reduce Motion**: a test with `reducedMotion: 'reduce'` reads no running animation on a sheet, a segment's thumb or a slider's fill.
- **Accessibility**: axe on each pane touched; every `<hp-slider>` has a name and a value text.
- **Baselines** (ADR 0004): the owner's rule since 2026-11-17 stands: the visual job may be red and does not block a merge; 3.0.0 re-records them once. Each pull request lists the screens it changed.

## Out of Scope

- A hold on a tile to open its sheet (GlassHome's G-10): spec 40 took the hold for editing.
- The scroll wheel changing a tile's value (G-12).
- GlassHome's colour wheel and its picture assets.
- Material's controls beyond the haptics and `<hp-slider>`'s Material drawing.
- A vertical `<hp-slider>`: the light sheet's tall pills stay their own element and share the tokens.

## Further Notes

- **Asked by the owner on 2026-12-01**: "Make sure the controls, climate, lights, etc, look and feel like GlassHome." Feel was read as slider drag behaviour, press and hold feedback, sheet open and close motion, the scale of a press, transitions and haptics.
- GlassHome's switch knob overshoot (`cubic-bezier(0.34, 1.56, 0.64, 1)`) is the one bounce its design document allows; this spec keeps it for the same reason.
- Home Assistant's companion apps play a haptic for a `haptic` event on the frontend's `window`; this is the documented contract the frontend's own controls use, so the panel gets real haptics on the household's iPad and iPhone with no permission.
