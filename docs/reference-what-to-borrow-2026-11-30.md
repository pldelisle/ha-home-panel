# What to borrow from the reference dashboard's open code

Date: 2026-11-30. Follows [v3-parity-plan-2026-11-30.md](v3-parity-plan-2026-11-30.md). The reference dashboard's app is
closed, but its UI library, widget SDK, official widgets and CLI are public. This note says what in them is worth taking into
the panel, what is not, and under what terms. Nothing has been copied into `src/` yet: each item below lands with the phase that
needs it, through that phase's sketches and baselines.

## Terms

The `ui`, `widget-sdk` and `widgets` repositories carry the standard MIT licence text and its authors' copyright line, with
no added restriction (the three LICENSE files were read and are identical). `widget-cli` and `sync-layer` are labelled MIT on
GitHub; their files were not read. The add-on repository shows no licence and is not used here.

MIT allows copying and adapting, on one condition: the copyright notice and the licence text travel with any substantial copy.
In this repository that means a line in the file's header naming the source (the convention every module already follows), and
an entry in `LICENSES.md` if a whole file is taken. A value, a formula or an idea rewritten in the panel's own code needs a
credit in the README, which is the courteous minimum, and no licence text.

Their stack is SolidJS, Tailwind 4 and Kobalte; the panel is Lit with its own UI kit. Components cannot be pasted. Plain CSS and
plain functions can.

## Worth taking

Ranked by what it buys.

### 1. The glass formula, as a model for the panel's surfaces

Source: `ui/src/styles/globals.css` (about 1,000 lines) and `ui/src/styles/theme.css`.

Their rule is "one glass pane": every surface is the same `.glass` formula, tuned by a dozen typed custom properties
(`--glass-tone`, `--glass-wash`, `--glass-light`, `--glass-rim`, `--glass-lift` and so on), never restyled per component. The
panel's "Three surfaces" (`docs/design.md`) is the same idea with fewer knobs. Four parts of their formula are better than what
the panel does and are plain CSS:

- **The rim.** A raised surface gets a hairline of white inside its top edge and a hairline of black inside its bottom edge,
  scaled by one knob, and a "sink" variant inverts them for a recessed field. This is what makes their tiles read as solid
  glass on any wallpaper. The panel draws one uniform ring.
- **The tone wash.** A tile's tint is a linear gradient at 135° from the tone at about 28% to a third of that, mixed in sRGB
  toward transparent, laid over the base fill. It gives the "green lock, red heat" look without a flat colour. The panel tints
  the badge only.
- **The sheen.** A radial highlight from the top-left corner (at 22% 8%) at 5% white, and an optional shade from the opposite
  corner. Cheap, and it removes the flatness of a uniform fill.
- **Knobs that do not leak.** The knobs are registered with `@property` and `inherits: false`, so a glass field inside a glass
  card never picks up the card's tint. The panel has had this bug class with nested tiles.

How to take it: rewrite as one `glass.css` in the UI kit with the panel's own token names and its two designs in mind
(Material ignores it), header crediting the source. About 150 lines of theirs carry the four parts above.

### 2. A frosted look without live blur

Source: the `--glass-frost` layer in the same file, and their "Performant" blur setting.

In place of `backdrop-filter`, a surface can be given a pre-blurred slice of the wallpaper as its bottom background layer,
aligned to the viewport. It looks like frosted glass and costs nothing while scrolling. Their CSS only holds the slot; the code
that cuts the slice is in the closed app. The idea is enough: the panel's wallpapers are known images, so a blurred copy of
each can ship beside it and be positioned with `background-attachment: fixed`. This is the slow-tablet fallback that phase 4 of
the plan asked for, and it would also fix the ghosting that live blur causes behind the Automations flow charts on WebKit.

### 3. Tiles that scale by their own size

Source: `widget-sdk/src/framework/theming/tokens.css` (about 1,000 lines).

Every tile is a size container, and one unit, 1% of the tile's short side (`1cqmin`), drives type, padding, icon box and control
height through `clamp()` with a pixel floor. Parts drop out by container query as the tile shrinks: the controls row under
230 px tall, the picture under 180 px wide, down to an icon alone. One tile component then serves every size from a small
square to a large card, which is exactly what phase 3 (small, wide and large tiles) needs. The panel already uses
`container-type: size` for the smart stack. Take the approach and the breakpoint list; retune the numbers on the panel's type
scale.

### 4. The written tile anatomy and art rules

Source: `widgets/DESIGN.md` and `ui/DESIGN.md`.

Not code, and the most useful pages they publish. The rules worth adopting as written:

- Two kinds of picture: a **backdrop** (a photograph under a scrim, for rooms and weather) or an **object** (a cut-out at the
  bottom right, for a device). Never both.
- Small text never sits directly on a photograph: a scrim in the card's colour goes behind it.
- Photographs are 10 to 40 KB WebP. Object pictures are rendered in one calm style, with a day and a night version that
  crossfade with the sun.
- For a group, the value shown is the state that needs attention if any member has it ("Unlocked", "Open", "On"), with a small
  line "1 of 2 unlocked"; one tap moves the group toward rest.
- Motion eases out, never bounces; ambient motion runs for 30 seconds after a touch and stops when off screen.
- Colours are written in OKLCH with neutrals on one hue.

These go into `docs/design.md` with the sketches, in the panel's own words.

### 5. Small plain functions and tables

Source: `widget-sdk`, for use in phase 1.

| What                                                                                                                                            | Where                                 | Use in the panel                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------- |
| Monotone cubic spline to an SVG path, about 40 lines, no overshoot between points                                                               | `src/shared/spline.ts`                | The weather card's hourly curve and tile sparklines, which need no chart library |
| Energy colours for solar, grid, battery, EV and home, in OKLCH, each with a 20% fill                                                            | `src/framework/theming/svg-colors.ts` | Check against the power flow's palette when solar and battery are added          |
| Camera stream cascade: WebRTC, HLS, MJPEG, snapshot, only ever stepping down                                                                    | `widgets/src/camera/sources.ts`       | The camera tile's fallback                                                       |
| Cover gestures: a position slider with a 300 ms debounce; covers without position use a directional slide; the scroll wheel never moves a cover | `widgets/src/cover/index.tsx`         | The cover tile                                                                   |
| Lock group: one tap locks whatever is open; if all are locked and there are several, a dialog asks which to unlock                              | `widgets/src/lock/index.tsx`          | The lock tile, with the panel's own confirm dialog on every unlock               |
| Gesture thresholds: 10 px of movement cancels a tap; a slide along the cross axis is left to the page scroll                                    | `src/framework/gestures/`             | Hold and slide on tiles in phase 5                                               |

Each is small enough to rewrite in TypeScript for Lit with a credit line; the spline is the only one close to a straight port.

## Not worth taking

- **Their components and widgets as code.** SolidJS and Tailwind; a port is a rewrite, and the panel's elements are already
  tested and accessible.
- **Their pictures.** The doors, lamps, thermostats and room photographs are in the open repository and so fall under the same
  licence, but they are the face of their product. Using them would make the panel a look-alike, and they are drawn for dark
  navy tiles. The plan keeps its own illustration set.
- **Their colour themes and fonts** (Geist). The panel has two designs with their own type and palettes.
- **The material studio's parameters** (grain, neon glow, chalk relief). About a third of their CSS serves five materials; the
  plan proposes two extra surfaces, not five.
- **Tailwind.** It does not suit shadow roots, and they needed a special build to make it work inside theirs.

## Where the reference copies are

The three CSS files and the licence were saved outside the repository, in the project's shared files, for whoever writes the
sketches and the specs. They are not committed here: nothing in `src/` uses them yet.

## Order

Items 1, 2 and 4 belong with the design refresh the sketches will settle (plan phase 4). Item 3 belongs with tile sizes (phase
3). Item 5 belongs with the device tiles (phase 1). Whatever is copied or adapted carries the MIT notice in the file's header; ideas rewritten in the panel's own code need none.
