# Spec 46: StandBy. When the house's Night mode is on, the idle clock is deep red on black: a token scope and one multiply layer on the idle overlay

Parent: none; idea 1 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #559.
Depends on: nothing open; it builds on the idle clock ([spec 26](26-idle-clock.md)), This screen's While asleep ([spec 41](41-yours-and-wall-tablet.md)), the appearance controller (spec 14), the config schema (spec 13), the House settings editor (spec 42) and the providers (ADR 0025), all of which exist.
Blocks: spec 47 (Now Playing on the idle screen, #587), which reads this spec's `standby` flag.
Ships as: one pull request for the tickets #570 to #573; #574 is the owner's (the live house). ADR: [0060](../adr/0060-standby-is-a-token-scope-and-a-multiply-layer.md).

## Parent

Idea 1 of `docs/ideas-what-apple-would-do.md` ("StandBy night mode"). It follows no open spec: it builds on the idle clock (spec 26), the appearance controller (spec 14), the config schema (spec 13) and the providers (ADR 0025), all of which exist. It lands **before** spec 47 (Now Playing on the idle screen, #587), which reads this spec's `standby` flag: under StandBy the clock always wins. One new ADR: "StandBy is a token scope and a multiply layer on the idle overlay". Committed as `docs/specs/46-standby.md` (30 is the design refresh), with ADR 0060, in the one pull request that builds the whole spec.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** The wall tablet rests on the idle clock all night. Its clock is white on a drifting wallpaper, with a coloured weather icon and a stack card beside it, and it lights the hallway and whatever room it faces. A house knows when it is night (a "Good night" scene, a bedtime automation), but nothing the panel can read says "it is night now": a scene is an action and has no on or off state.

**The owner.** The panel cannot dim a tablet's backlight, and the owner will not add an automation or a kiosk app for it. What the panel can do is draw fewer and darker pixels, and draw them in the one colour that disturbs sleep the least.

**The maintainer.** The idle screen is composed of two features (the clock and the smart stack) in their own shadow roots, in two design languages and two themes. A night look written as rules inside each element would be four places to forget; the next element placed on the idle screen would be a fifth.

## Solution

When the house's **Night mode** entity is on and the idle clock shows, the idle clock is in **StandBy**: everything on the idle screen (the time, the date, the temperatures, the condition's icon, the next sunrise, the stack card and its pictures) is drawn in one deep red on black, like an iPhone on a bedside stand at night. The wallpaper is covered and stops moving. The block keeps drifting, the clock keeps ticking, the stack keeps taking turns, and a tap wakes the panel exactly as before.

1. The house's admin names the Night mode entity once, as `night_mode` under `entities:` in the panel's config: any entity whose state is `on` or `off` (an `input_boolean`, a `switch` or a `binary_sensor`). A house that has none makes a Toggle helper named Night mode in Home Assistant (Settings, Devices & services, Helpers) and lets its own "Good night" and morning automations turn it on and off. A Scene alone cannot serve: Home Assistant keeps no on or off state for a scene, only when it was last activated.
2. While that entity is `on`, an idle panel whose This screen's While asleep is `clock` (the default) shows StandBy. `dim` and `black` are unchanged, and the Night window (spec 41) already makes an asleep screen black, which is darker still. When it turns on or off while the clock shows, the screen fades from one look to the other.
3. A tap wakes the panel into its usual look. StandBy changes nothing on the panel while somebody uses it.

Without `night_mode` in the config nothing changes: no class, no rule in force, every existing baseline identical. The panel controls nothing: it reads one entity.

## User Stories

1. As a household member, I want the idle clock to turn deep red on black when the house is in Night mode, so that the wall tablet stops lighting the room.
2. As a household member, I want to still read the time from across the room in StandBy, so that the tablet stays a clock at night.
3. As a household member, I want the date, the temperatures and the next sunrise in the same red, so that nothing white is left on the screen.
4. As a household member, I want the condition's icon in red too, so that a yellow sun or a blue cloud does not glow at 3 am.
5. As a household member, I want a stack card beside the clock (a door left open, the car charging) to stay visible in red, so that the night does not hide what needs attention.
6. As a household member, I want a picture inside a stack card (album art, a person's avatar) drawn in red as well, so that no picture is a bright rectangle.
7. As a household member, I want the wallpaper gone behind the clock in StandBy, so that the background is black and not a dark blur.
8. As a household member, I want the clock block to keep drifting in StandBy, so that the screen does not burn in overnight.
9. As a household member, I want a tap to wake the panel as it always does, in its usual colours, so that StandBy never gets in my way.
10. As a household member, I want the screen to fade into StandBy when Night mode starts while the clock shows, so that the change is not a flash.
11. As a household member, I want the screen to fade back when Night mode ends in the morning, so that the clock is its daytime self without a touch.
12. As a household member, I want StandBy on a phone put to sleep with "Sleep now", so that a phone on a bedside stand behaves like the tablet.
13. As a household member who uses the Material design, I want StandBy to look the same, so that the night look does not depend on a setting.
14. As a household member who uses the light theme, I want StandBy as dark as under the dark theme, so that the theme never leaves a bright card on screen.
15. As a household member with Reduce Motion on, I want StandBy to appear without a fade, so that the setting is respected.
16. As a French-speaking user, I want the StandBy clock in my language's time and date format, so that only the colour changes.
17. As a screen-reader user, I want the idle screen to stay hidden from assistive technology as today, so that StandBy adds nothing to announce.
18. As a keyboard user, I want any key to wake the panel from StandBy, as from the idle clock.
19. As the owner, I want StandBy to be display only, so that the panel still switches nothing by itself.
20. As the owner, I want StandBy decided by one entity my automations already keep, so that the panel needs no schedule of its own.
21. As the owner, I want an unavailable or unknown Night mode entity read as "not night", so that a restart of Home Assistant at noon does not darken the clock.
22. As the owner, I want the red and its depth to be two tokens, so that I can tune them on the real tablet in one place.
23. As an adopter, I want nothing to change when my config has no `night_mode`, so that the panel fits a house without one.
24. As an adopter whose house has only a "Good night" scene, I want the docs and the example config to show the Toggle helper and the two automations that drive it, so that I know why the scene is not enough and what to add.
25. As an adopter, I want a config warning when `night_mode` names an entity my house does not have, as for every other entity key, so that a typo is not a silent no-op.
26. As an adopter, I want `night_mode` documented beside `away_mode` in the README and the example config, so that I find it.
27. As a maintainer, I want "is the house in Night mode" as one provider read, so that the next feature that asks (a simpler Home at night) reads the same answer.
28. As a maintainer, I want StandBy as one flag of the Appearance, so that every element learns it the way it learns the theme.
29. As a maintainer, I want the red applied by one layer over the idle overlay, so that an element placed on the idle screen later is red without a line of its own.
30. As a maintainer, I want no rule about StandBy inside the clock's or the stack's stylesheets, so that the features stay ignorant of the night.
31. As a maintainer, I want the full test house to hold a Night mode entity that is off, so that every existing baseline stays identical and a spec turns it on.
32. As a maintainer, I want StandBy's baselines in both themes and on both viewports, so that the light theme's bright-card bug can never ship.
33. As a learner, I want the ADR to say why a blend layer was chosen over per-element colours and over a forced dark theme, so that the trade is on record.

## Implementation Decisions

### Fit to the v3 redesign (2026-12-04)

- **Asleep.** Since spec 41 a screen is Asleep one of three ways (`clock`, `dim`, `black`), and black in its Night window. StandBy is a look of the `clock` way only: the overlay's rules are scoped to `.idle[data-asleep='clock']`, so a dimmed panel stays live under its veil and a black screen stays black. The idle timer's table and the Night window are untouched; Night mode (the house's entity) and the Night window (this screen's two times) are different words.
- **Glass.** The stack card beside the clock is the content layer's glass recipe (ADR 0042): it reads `--hp-frost-card` (the Light blur's copy of the wallpaper), `--m-bd`, `--m-edge` and, for Who's home, `--g-tile`. The token scope redeclares those as well (the copy would otherwise be a picture drawn red). The edges are box shadows: the scope sets them to a 1 px inset line of white at 28 percent.
- **The dock.** The frame's `nav#rail` is the dock; it fades with the page while idle, as today.
- **Material** is a Look's Design (Settings, Appearance, Design; the device's default on Android; ADR 0037, ADR 0050), drawn as `.app[data-design='material']`, its scheme written as custom properties on `.app`. The overlay's scope is closer than `.app`, so it wins by inheritance; nothing is Material-specific.
- **The editor.** Options are edited in the panel's House settings, one field descriptor per option (spec 42, ADR 0055): `night_mode` gets a field in the House group beside `away_mode` (an `input_boolean`, `switch` or `binary_sensor`), with its English and French words.
- **The Devices pane.** The Night mode entity is read by another subject, so it joins the config's claimed ids (beside the Away switch) and is never drawn as a device tile.
- **Docs.** `docs/design.md` gains a "StandBy" rule and `tokens.css` the `--standby-red` token, in the same pull request.

### The decision this spec records (new ADR)

**StandBy is a token scope and a multiply layer on the idle overlay.** The idle overlay, which the frame already owns, gains two things while StandBy is in force:

- **A token scope.** The overlay redeclares the handful of colour tokens the idle screen's elements read (the foreground and secondary foreground as white, the card surfaces as transparent, the card edge as a faint white line, the shadow as none) and paints an opaque black background. Custom properties inherit through shadow roots, so the clock and the stack card pick them up with no rule of their own. Pattern: design tokens as the theming seam (the same mechanism as the dark theme and the Material scheme, ADR 0037).
- **A multiply layer.** A pseudo-element covers the overlay with one red and `mix-blend-mode: multiply`. Multiplying by a red keeps only each pixel's red channel, scaled: white becomes the red, black stays black, and every colour, icon and photograph between them becomes a shade of it. The overlay is already a stacking context, so the blend is confined to it. Pattern: a Decorator in CSS (Gamma et al.): the content is unchanged and one layer over it changes how it reads.

The consequences the ADR states:

- No element on the idle screen knows about StandBy, and a future one is red by construction.
- The look is two tokens: the red (`--standby-red`) carries both the hue and the depth, since a darker red dims the whole screen.
- The price: it relies on `mix-blend-mode`, which every browser of ADR 0008's floor has; and the token scope must list every surface token the idle screen's elements use, which a test pins.

The alternatives the ADR rejects: a `standby` attribute and red rules in each element (four stylesheets today, forgotten in the fifth); forcing the dark theme while idle (the frame behind would flip theme on wake, and a coloured icon stays coloured); a CSS `filter` chain on the overlay (it cannot reach pure red from an arbitrary colour without an SVG matrix, and a filter on the overlay breaks the stack card's own backdrop filter).

### Night mode: one entity, one provider read

- The entity map gains the key `night` with the config alias `night_mode`, default not set, beside `away`/`away_mode`. It follows the entity map's existing rules (both spellings accepted, the unknown-entity config warning).
- A new provider holds the read: whether the house is in Night mode (`true` only when the entity exists, is available and its state is `on`) and the ids it reads. Pattern: a reading two features will need lives in a provider (ADR 0025); the second reader is named in "Further Notes".
- The entity is any on/off entity. A `scene.*` is refused in words by the docs, not by the schema: its state is a timestamp, so the read (`on` only) is false for it by construction. The example config carries the Toggle helper (`input_boolean`) and two short automations, one that turns it on when the house's "Good night" scene is activated and one that turns it off in the morning; the panel itself never writes it.
- Night mode is not **Night**, the glossary's word for a room's Adaptive Lighting switch. The glossary gains **Night mode** with that warning in its Avoid line.

### StandBy on the Appearance

- The Appearance (the frozen value the appearance controller provides by context, ADR 0018) gains `standby: boolean`: Night mode is on. The controller's store subscription adds the Night mode entity's id to the sun's and the weather's; its equality check adds the field.
- The rule is the provider's pure function; the controller only calls it, so it is tested by calling it.
- The shell draws the flag as one class on the frame's root. The class has an effect only on the idle overlay: StandBy is "Night mode is on **and** the idle clock shows", and the second half is the frame's existing `idle` class, so no new state machine and no change to the idle timer's table.

### The frame's rules

- With both classes: the overlay's opaque black background, the token scope, the multiply layer, and the wallpaper's animation paused (it is covered; a covered animation still costs a GPU all night).
- The transition: the overlay's background and the layer's opacity fade over about a second when the class comes or goes while idle; none under `prefers-reduced-motion`.
- The layer ignores the pointer, so the tap that wakes the panel and a tap on a stack card behave as today.
- The rules live with the overlay's existing rules in the frame's stylesheet, not in a feature's.
- Two new tokens in the kit's token sheet: `--standby-red` and the token scope's values. Starting values: the red `rgb(214 40 28)`; secondary text at 72 percent white before the blend.

### What does not change

- The idle timer, the drift, the clock's tick, the stack's rotation and rules, every element's markup. The clock's and the stack's stylesheets get no StandBy rule.
- The panel while active: the class is on the root in Night mode, with no rule that reads it outside the overlay.

### The test houses

- The full test house gains a Night mode entity that is `off`, named in the full config. The bare test house has none.

### Performance, by construction

- One more entity id in a subscription that already exists; one class toggle per change of Night mode; one composited layer over a screen that redraws every twenty seconds.
- The wallpaper's animation is paused under StandBy, so a tablet at night animates nothing but the drift.

## Testing Decisions

A good test here states what a person sees (the clock is red on black when Night mode is on and the panel is idle; it is its usual self otherwise) and never how the frame achieves it. The two seams of ADR 0005:

- **Pure functions (Vitest).** The provider's read over literal states (on, off, unavailable, unknown, missing, not configured); the appearance rule; the config's new key and alias (the entity map's tests are the prior art, with `away_mode`); the fake hass over the full test house says "not night". 100 percent statements on the provider, as the other providers have.
- **The hass boundary (Playwright over the harness).** A spec turns the Night mode entity on with the harness's `setState`, lets five minutes pass on the faked clock and asserts: the overlay's computed background is black, the time's computed colour is white under a layer whose computed blend mode is `multiply`, the wallpaper's animation is paused; turning the entity off restores each; a tap wakes the panel and the frame is not red; a house without the key never gets the class. Prior art: the idle clock's spec (its fake clock, its `goIdle` helper) and the smart stack's.
- **Baselines (the visual project).** New: StandBy on the tablet and the phone, light and dark, with the stack card beside the clock, and one under Material. Pinned the way the idle clock's baseline is (the clock paused, the drift's seed fixed). Every existing baseline MUST stay identical.
- **A token pin.** One unit test reads the clock's and the stack's stylesheets, collects the colour and surface tokens they use and fails when one is missing from the StandBy scope, so a new token on the idle screen cannot be forgotten. Prior art: the stylesheet tests that already read the CSS files as text.

## Out of Scope

- Dimming the tablet's backlight, or anything a kiosk app does.
- Going idle sooner at night, or any change to the idle timer.
- A simpler Home pane at night (idea 15); it will read the same provider.
- Waking on approach (idea 6).
- A schedule or a sun rule inside the panel: Night mode is the house's entity and nothing else.
- Any control: the panel does not turn Night mode on or off (a house that lists the entity under `modes:` already has its tile).

## Further Notes

- The second reader of the Night mode provider is idea 15 (Sleep Focus at night) and spec 47, which shows the clock instead of album art under StandBy.
- The owner's house has no Night mode entity yet: the owner's ticket starts by creating the Toggle helper and wiring it to the "Good night" scene and a morning trigger.
- On an LCD tablet black still leaks backlight; the deep red is what keeps the room dark. The owner tunes `--standby-red` on the real tablet in the last ticket.
- The red was chosen over an amber because long-wavelength light disturbs night vision the least, which is why Apple's StandBy night mode uses it.
