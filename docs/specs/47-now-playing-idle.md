# Spec 47: Now Playing on the idle screen. While a speaker plays, the idle screen shows the cover, the title and the room over the blurred cover; one pure rule picks the idle screen's scene

Parent: none; idea 9 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #587.
Depends on: spec 46 (StandBy, #559), merged; it builds on the idle clock ([spec 26](26-idle-clock.md)), the smart stack ([spec 24](24-home.md)), the speakers provider (ADR 0025) and This screen's settings ([spec 41](41-yours-and-wall-tablet.md)), all of which exist.
Blocks: nothing.
Ships as: one pull request for the tickets #613, #614, #616, #618, #620 and #623; #625 is the owner's (the live house). ADR: [0064](../adr/0064-the-idle-screen-shows-one-scene.md).

## Parent

Idea 9 of `docs/ideas-what-apple-would-do.md` ("Now Playing takes over"). It builds on the idle clock (spec 26), the smart stack (spec 24), the speakers provider (ADR 0025) and the per-browser settings with their Settings popup (spec 14), all of which exist, and on spec 46 (StandBy, #559), which lands **first**: this spec reads its `standby` flag (under StandBy the clock always wins) and reuses its token scope. One new ADR: "The idle screen shows one scene, picked by a pure rule from what its elements announce". Committed as `docs/specs/47-now-playing-idle.md`, with ADR 0064, in the one pull request that builds the whole spec.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** When music plays in the house, the wall tablet says so with one small card that takes its turn beside the clock every twenty seconds, between the car's charge and tomorrow's weather. "What is this song?" is answered by waiting for the card to come round and reading a 56-pixel cover from across the kitchen. A phone on a stand shows the album's cover across the whole screen; the tablet on the wall, the biggest screen in the room, does not.

**The owner.** The idle screen is the one view the tablet shows most of the day, and it has exactly one layout. Each idea that wants the idle screen (music now, photographs or a weather scene later) would add a branch to it unless "what the idle screen shows" becomes a named decision made in one place.

**The maintainer.** The speaker that is playing is read inside the smart stack's inputs, with a private copy of the rule that finds the television. A second reader would copy both.

## Solution

While a speaker plays and the panel is idle, the idle screen shows the **Now Playing scene** in place of the clock's: the album's cover, large; the title, the artist and the room it plays in; and behind everything the same cover, blurred and darkened, edge to edge. The time and the date stay, smaller, so the tablet is still a clock. When the music stops, the clock's scene comes back by itself.

1. Somebody turns it on in the Settings popup, with a switch named "Now Playing on the idle clock". The choice belongs to that device, like the theme and the text size: the wall tablet can have it on while a phone leaves it off. It is off until somebody turns it on.
2. A speaker starts playing while the panel is idle, or the panel goes idle while one plays: the scene fades in.
3. The track changes: the cover and the words cross-fade.
4. A stack card that needs attention (a door left open, a weather warning) still shows beside the scene; the stack's other cards, and its own now-playing card, wait.
5. The music pauses: the scene holds for fifteen seconds (a gap between tracks is not the end of the music), then the clock's scene returns.
6. A tap wakes the panel as always. The scene has no control: it shows, and nothing else.

Under StandBy (spec 46) the clock's scene always wins: a bright cover at night is what StandBy exists to prevent, and the stack's now-playing card, in red, says what plays. With the switch off nothing changes on the idle screen. The Settings popup gains one row, and This screen's baselines are the only existing ones to change.

## User Stories

1. As a household member, I want the album's cover large on the wall tablet while music plays, so that I can see what is playing from across the room.
2. As a household member, I want the title and the artist in large type beside the cover, so that I can read them without walking up.
3. As a household member, I want the room the music plays in under the artist, so that I know which speaker it is.
4. As a household member, I want the cover blurred across the whole screen behind the words, so that the tablet takes the colour of the music.
5. As a household member, I want the time and the date still on screen, smaller, so that the tablet remains a clock.
6. As a household member, I want the clock's scene back by itself when the music stops, so that I never dismiss anything.
7. As a household member, I want the scene to hold through the gap between two tracks, so that the screen does not flick to the clock and back.
8. As a household member, I want the cover and the words to cross-fade when the track changes, so that the change is calm.
9. As a household member, I want a door left open or a weather warning still shown beside the music, so that the scene never hides what needs attention.
10. As a household member, I want the stack's routine cards to wait while the scene shows, so that the screen is the music and not a dashboard.
11. As a household member, I want a tap to wake the panel as it always does, so that the scene is never in my way.
12. As a household member, I want a tap on an attention card to open what it is about, as beside the clock.
13. As a household member, I want a plain speaker symbol where a source gives no cover, so that the scene is whole without one.
14. As a household member, I want "Playing" as the title when a source gives none, so that the scene never shows an empty line.
15. As a household member, I want a long title to wrap to two lines and then end in an ellipsis, so that it never overflows.
16. As a household member, I want the television left out, so that watching a film does not turn the tablet into its poster.
17. As a household member, I want the first speaker that plays, in my house's order, when several do, so that the choice is stable.
18. As a household member, I want the clock's red StandBy at night even while music plays, so that a lullaby does not light the hallway.
19. As a household member, I want the scene on a phone put to sleep with "Sleep now", laid out in one column.
20. As a household member, I want the block to keep drifting, so that a long album does not burn into the screen.
21. As a household member with Reduce Motion on, I want the scene to appear and change without fades.
22. As a French-speaking user, I want the fallback title, the time and the date in French, so that the scene is as good as the rest.
23. As a screen-reader user, I want the idle screen to stay hidden from assistive technology as today, so that the scene adds nothing to announce.
24. As a keyboard user, I want any key to wake the panel from the scene, as from the clock.
25. As the owner, I want the scene to be display only, with no play, pause or volume, so that the idle screen still controls nothing.
26. As the owner, I want the cover loaded from my Home Assistant and from nowhere else, so that the tablet makes no call to a music service.
27. As the owner, I want the scene off until I turn it on, so that a release does not change my wall.
28. As a household member, I want a switch in the Settings popup to turn the scene on or off, so that I need no config file and no restart.
29. As a household member, I want the choice kept on this device across reloads and updates, like my theme, so that I set it once on the wall tablet.
30. As a household member, I want the switch to say in one line what it does, in my language, so that I know before I flip it.
31. As a household member, I want the scene to appear or leave at the next idle moment after I flip the switch, with no reload.
32. As a keyboard and screen-reader user, I want the switch to be a named switch with its state, reachable in the popup's order, as the popup's other switches are.
33. As an adopter, I want no config key for it, so that my YAML does not grow for a preference of one screen.
34. As a maintainer, I want "which speaker plays, and what" as one provider read that the smart stack and the scene share, so that the television rule exists once.
35. As a maintainer, I want which scene the idle screen shows decided by one pure function, so that the next scene is one more case and one more test.
36. As a maintainer, I want the scene's element to announce "nothing to show" exactly as the smart stack does, so that the idle screen learns one protocol.
37. As a maintainer, I want the scene's words and its hold as a pure model at a given instant, so that the pause rule is tested without a timer.
38. As a maintainer, I want the scene's feature to import neither the clock nor the stack, and the shell to compose the three, so that ADR 0017's rule holds.
39. As a maintainer, I want the element to subscribe to the speakers only while the scene may show, so that an active panel pays nothing.
40. As a maintainer, I want every existing idle baseline unchanged, because the setting is off by default, and This screen's baselines re-recorded once for the new row.
41. As a maintainer, I want the setting parsed at the edge like the others (anything but `on` is off), so that a bad stored value is the default.
42. As a learner, I want the ADR to say why the scene is not a stack card made bigger and not a mode of the clock, so that the composition is on record.

## Implementation Decisions

### Fit to the v3 redesign (2026-12-04)

- **Numbering.** This spec is `docs/specs/47-now-playing-idle.md` (31 is the device tiles) with ADR 0064; StandBy is spec 46 (ADR 0060, PR #952), already on main.
- **Asleep.** Since spec 41 a screen is Asleep one of three ways (`clock`, `dim`, `black`), and black in its Night window. The Now Playing scene is a scene of the `clock` way only: `<hp-idle-screen>` is drawn only then, so a dimmed or black screen never shows a cover.
- **The switch.** Since spec 41 the device's own choices (Sleep now, Sleep after, While asleep, Night, Kiosk; ADR 0051) are This screen, a submenu of the popup on a tablet; a phone has no This screen and keeps Sleep now as a module of the main view. "Now Playing on the idle clock" is a choice of the device about the `clock` way of being asleep, so on a tablet it is a row of This screen right under While asleep, drawn as Night's and Kiosk's rows (`.ccm wide row`, the kit's `<hp-switch>`), and on a phone a wide row at the end of the main view, where a tablet has This screen. The baselines re-recorded for it are This screen's (`settings-screen-*`), not the main view's (`settings-tablet-*`, `material-settings-*`), which stay identical.
- **The token scope.** StandBy's scope is the block `.app.standby .idle[data-asleep='clock']` in `src/shell/frame/tabs.css`. Its token declarations move to one class, `.idle-dark`, in the kit's `common.css` (adopted by the frame and by every element); the frame puts the class on the overlay under StandBy and keeps the black background and the red layer in its own rule; the idle screen puts it on its wrapper in the Now Playing scene. `test/unit/standby-tokens.test.mjs` reads the class and also pins the scene's stylesheets.
- **Glass.** The attention card beside the scene is the content layer's glass recipe (ADR 0042), as beside the clock; under the scope its fills are transparent with the faint edge, as under StandBy without the red.
- **Tokens.** The scene's dark veil and the cover's blur are tokens of `tokens.css` (`--now-playing-veil`, `--now-playing-blur`), never colours written in a feature's stylesheet; `docs/design.md` gains a "Now Playing scene" rule in the same pull request.
- **The dock** fades with the page while idle, as today; the scene draws nothing over it.
- **One pull request** builds the whole spec (#613, #614, #616, #618, #620, #623), with one changeset (minor); #625 is the owner's.

### The decision this spec records (new ADR)

**The idle screen shows one scene, picked by a pure rule from what its elements announce.** A **scene** is what the idle screen lays out: today the clock's (the clock, with the stack's card beside it), and from this spec the Now Playing scene. The idle screen keeps one fact per element ("it has something to show"), learned from the `hp-empty` event the smart stack already sends, and one pure function turns those facts and the Appearance's `standby` into the scene's name. Pattern: Strategy chosen by a pure selector (Gamma et al.; Bernhardt's functional core), over the announce-don't-ask protocol of ADR 0031.

```ts
type IdleScene = 'clock' | 'now-playing';
function idleScene(facts: {standby: boolean; playing: boolean}): IdleScene; // 'now-playing' only when playing and not standby
```

The consequences the ADR states:

- The idle screen still reads no entity: the element that knows whether music plays says so.
- A later scene (photographs, a weather scene) is one more element that announces itself, one more case in the rule and one more row in its truth table.
- The order of precedence is written once: StandBy, then Now Playing, then the clock.
- The price: the idle screen mounts each scene's element to hear it, so each MUST be idle-cheap (no subscription and no timer while the panel is active or its scene cannot show).

The alternatives the ADR rejects: a bigger now-playing card inside the smart stack (the stack is a rotation of small cards with one size; a card that pins itself and resizes the screen is a second layout hidden in the first); a mode of the clock's element (the clock would import the speakers and stop being the clock); the idle screen reading the speakers itself (the composition root would hold a rule).

### The prefactor: the now-playing read becomes a provider

- The read "the first speaker that plays, its place, its picture, its title and its artist", and the rule that leaves the television out, move from the smart stack's inputs to a provider, with the ids the read needs. The smart stack reads the provider; its card does not change by a pixel. Pattern: a reading two features need lives in a provider (ADR 0025).
- The provider's value gains what the scene needs: the speaker's id, the album, when the state last changed, and the picture preferring Home Assistant's local proxy path (`entity_picture_local`) over `entity_picture`, as Home Assistant's own cards do.
- The hold: the provider answers for an instant. A speaker that left `playing` less than fifteen seconds before `now` still counts, and the value says until when (`until`), so that a caller can ask again then. The smart stack asks with no hold, so its card behaves as today.

### The feature

A new feature folder for the scene, with no descriptor (it is no tab), exporting two elements. It imports the core, the providers and the kit, and no other feature.

- **The model**: a pure function from the provider's value to a view model: the cover's address or none, the title (a catalog message when the source gives none), the artist or none, the place, a key that changes with the track (for the cross-fade), and `until`.
- **`<hp-now-playing>`**: the cover, the title, the artist and the place. Properties: `active` (the idle screen shows, the setting is on and StandBy is off: the shell decides, the feature reads no setting). It subscribes to the provider's ids only while `active`; it says `hp-empty` when it has nothing to show (nothing plays, or it is not active); it schedules one update at the view model's `until` (the deadline is the model's, the timer the humble object's). A cover that fails to load is treated as no cover.
- **`<hp-now-playing-backdrop>`**: the cover blurred, scaled past the edges and darkened; a plain dark scrim when there is no cover. It is a separate element because the idle screen's block drifts by a transform, and a fixed-position child of a transformed block is positioned by that block: the backdrop MUST sit outside the drifting block.
- Both are humble objects over the same model (Meszaros). Neither has a control, a link or a tap handler.

### The clock, briefly

- The clock's element gains a `brief` property: the time and the date only, a size down. The scene's layout places it; the clock imports nothing new.

### The smart stack, attention only

- The stack's element gains an `only` property (`'attention'` or unset) and its model a matching parameter: with `'attention'`, cards without a tone are left out before the rotation picks. The stack says `hp-empty` when none is left, as today. The now-playing card has no tone, so it is left out by the same rule and not by its name.

### The idle screen

- It mounts both scenes' elements, hears `hp-empty` from each, reads `standby` from the Appearance context and draws `idleScene(...)`'s answer: the clock's scene as today, or the Now Playing scene (the backdrop outside the drifting block; inside it the scene's element, the brief clock, and the stack with `only="attention"`).
- Landscape: the cover and the words on the left, the brief clock and the attention card on the right. Portrait and the phone: the brief clock, the cover and words, the card, in one column.
- The scene's change is a cross-fade of about half a second; none under `prefers-reduced-motion`.
- In the Now Playing scene the idle screen applies the same token scope StandBy applies (white text, transparent surfaces, a faint edge), because the words sit on a darkened photograph in either theme. The scope becomes one class, `.idle-dark`, in the kit's common sheet that the frame (StandBy) and the idle screen (this scene) both use, so the list of tokens exists once; spec 46's token pin test covers it.

### The setting

- The per-browser settings gain `nowPlaying`, stored as `on` or `off` under its own key beside the others; nothing stored, or anything but `on`, reads as off (parse at the edge, as every setting does). No config key exists for it: it is a preference of one screen, not a fact about the house. Pattern: the settings module's Storage parameter and Observer (its header names both).
- The Settings popup gains one row: on a tablet in This screen, under While asleep; on a phone at the end of the main view, after its Sleep now module (see "Fit to the v3 redesign"): the label "Now Playing on the idle clock", a one-line caption ("Shows the cover while music plays") and the kit's switch. It is shown on the tablet and the phone, under both designs.
- The shell, which already hears the settings, hands the idle screen one boolean; the idle screen folds it into the scene element's `active`. The feature never imports the settings.

### Strings

- One new key for the fallback title and two for the switch's label and caption, in both catalogs. The place and the artist are values, never translated.

### Performance, by construction

- While the panel is active, both elements are mounted and inert: no subscription, no timer, no image.
- With the setting off: the same as active, on the idle screen too.
- While idle with the setting on and nothing playing: one subscription to the speakers' ids, no timer.
- While the scene shows: the blurred backdrop is one static layer per track, rasterised once; the drift moves the block above it, not the blur.
- A cover is one image request to Home Assistant per track, shared by the two elements through the browser's cache.

## Testing Decisions

A good test states what a person sees (music plays, the tablet idles, the cover and the title are on screen; the music stops, the clock is back) and not which element drew it. The two seams of ADR 0005:

- **Pure functions (Vitest).** The provider over literal states: nothing plays; one speaker plays; two play (the house's order wins); the television plays (left out); paused 5 seconds ago with the hold (counts, with `until`) and without it (does not); paused 20 seconds ago (does not); the picture's preference; missing title, artist and picture. `idleScene`'s truth table, every row. The scene's model in English and French. The stack's model with `only: 'attention'` (toned cards kept, the music card and the fillers dropped, empty when none). The settings' new key (default off, `on`, a bad value, a write tells the subscribers). Prior art: the speakers provider's tests, the stack's model tests, the clock's model test, the idle timer's table test.
- **The hass boundary (Playwright over the harness).** With the setting on (stored before the page loads, as the tests set the design) and the full test house at night (its living-room speaker plays): idle shows the title, the artist and the place; the clock's time is still on screen; the stack's car card is not; a door opened ten minutes ago shows its card beside the scene; pausing the speaker keeps the scene, and sixteen seconds later the clock's scene is back with its stack; a new title replaces the old; a tap wakes the panel; Night mode on shows the clock's scene; flipping the switch in the Settings popup stores the choice and the next idle moment follows it; with the setting off the existing idle and smart-stack specs pass untouched. Prior art: the idle clock's spec and the smart stack's spec (the faked clock, `goIdle`, `setState`, `setStateSince`).
- **Baselines (the visual project).** New: the scene on the tablet and the phone, light and dark; one without a cover; one with an attention card. The cover is a `data:` image set by the test, so no file is served and the pixels are the same on every run. Re-recorded, once, for the new row: This screen's submenu (`settings-screen-*`, tablet); the main view's (`settings-tablet-*`, `material-settings-*`) stay identical. Every other existing baseline MUST stay identical.

## Out of Scope

- Any control on the idle screen: play, pause, skip, volume.
- A progress bar or elapsed time (it would redraw every second on a screen built to rest).
- The television, and video of any kind.
- Lyrics, queues, or anything fetched from a music service.
- A photo shuffle (idea 10) and the weather scene (idea 21); each is a later scene under this spec's ADR.
- Turning the scene on by default; see "Further Notes".
- A config key or a house-wide default for the setting.
- Colours extracted from the cover.

## Further Notes

- The owner confirmed opt-in, and asked for a switch in the Settings popup, per device, in place of a config key. Off by default also keeps the full test house, which plays music at night in every idle baseline and smart-stack check, as it is.
- Some sources give no picture, or one that expires; the fallback (the speaker symbol on a dark scrim) is a first-class state, with its own baseline.
- The owner's ticket checks the real speakers: whether their covers arrive, and how long their gap between tracks is against the fifteen-second hold.
