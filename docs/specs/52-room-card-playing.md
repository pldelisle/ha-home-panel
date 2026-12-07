# Spec 52: What is playing on the room card. A room card shows a music note while a speaker plays in its room and a TV glyph while its TV is on

Parent: idea 7 of [origami-ideas-2026-12-07.md](../origami-ideas-2026-12-07.md). Issue: #1042.
Depends on: nothing open. Builds on the room card (spec 30 A5/A6), room parts (ADR 0039), the feature registry (ADR 0017) and the speakers and TV providers (ADR 0025), all on main.
Blocks: nothing.
Ships as: one pull request for the tickets #1061, #1062 and #1063; #1064 is the owner's live check. ADR: none (0073 stays reserved).

## Parent

Idea 7 of `docs/origami-ideas-2026-12-07.md` ("What is playing, on the room card", PR #1037). It follows no open spec: it builds on the room card (`<hp-room-card>`, spec 30 A5 and A6), the room views' parts (ADR 0039), the feature registry (ADR 0017), the speakers provider and the television sources (ADR 0025), all of which exist. **No new ADR**: the spec adds one optional member to a subject's room part, as `capsules` was added, under ADR 0017 and ADR 0039; ADR 0073 stays reserved and unused unless review finds a decision to record. Committed as `docs/specs/52-room-card-playing.md` in the one pull request that builds the whole spec.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** From Home, a person sees each room's temperature, its lights and its blinds on the room cards, but not that music is playing in the kitchen or that the TV was left on in the basement. To find out, they open Media and read the list. A speaker left playing in an empty room, or a TV on with nobody watching, is exactly what a glance at Home should catch.

**The owner.** The room card must keep its layout: a name, its readings, its capsules and the › that says a tap opens the room. A second player on the card is not wanted; the Media page owns the controls. And #1018 is moving the panel to "a filled capsule is a button": a new fact must not be one more capsule.

**The maintainer.** The card (`src/ui/room-card.ts`) is a humble object of the kit and must not import a feature; the shell's `roomCardViews` (`src/shell/room-card-view.ts`) asks each subject only through its descriptor's `room` part (`chip`, `capsules`) and must not know that Media is the subject that knows about players.

## Solution

A room card shows a small **music note** in its top-right corner while a speaker in that room is `playing`, and a small **TV** glyph while the room's television is on, both beside the card's ›. With both, the note comes first. Nothing else on the card moves: the name's right padding grows by the glyphs' width, and the capsules, readings and picture are unchanged. The card's accessible name gains "Music playing" and "TV on" after its readings. The glyphs are information only: a tap anywhere on the card still opens the room view, where the Media cards are.

Only Home's room cards draw it (the Liquid Glass tablet's cards: see "Where room cards are drawn"). Nothing is configured; there is no option.

## User Stories

1. As a household member, I want a music note on a room's card while a speaker plays there, so that I see where music is playing from Home.
2. As a household member, I want a TV glyph on a room's card while its TV is on, so that I notice a TV left on.
3. As a household member, I want both glyphs when music plays and the TV is on in the same room.
4. As a household member, I want the glyph gone when the music is paused or the TV turned off, without reloading.
5. As a household member, I want the glyph in the card's corner beside the ›, so that the card's name, readings and capsules do not move.
6. As a household member, I want the glyph readable on a card with a picture (white on the veil) and on one without (the page's text colour).
7. As a household member who uses the dark theme, I want the glyph as legible as in the light theme.
8. As a household member, I want the glyph the same size and weight as the card's ›, so that the corner reads as one quiet line.
9. As a household member, I want a tap on the card to open the room as before, so that the glyph is not a button I can miss.
10. As a screen-reader user, I want the card's name to include "Music playing" and "TV on", so that I hear it as a sighted person sees it.
11. As a French-speaking household member, I want "Musique en cours" and "Télé allumée".
12. As a household member with Reduce Motion on, I want nothing to move: the glyph is still.
13. As a household member, I want a speaker that is paused, idle or off to show no note, so that the note means sound now.
14. As a household member, I want a camera's speaker never to count as music, as Media already leaves it out.
15. As a household member, I want the note to count a speaker in the room by its own area or its device's, as the Media room view lists it.
16. As an adopter whose TV has no area, I want no TV glyph on any card, rather than a wrong one.
17. As an adopter with the Material design or a phone, I want Home unchanged: those screens have a Rooms row of chips, not cards.
18. As the owner, I want this to be display only, so that the panel switches nothing.
19. As a maintainer, I want the card to receive two booleans and draw them, so that it stays a humble object of the kit.
20. As a maintainer, I want Media to answer "what plays in these rooms" through its descriptor's room part, so that the shell never imports Media.
21. As a maintainer, I want the answer asked once for every card of a render, as `capsules` is, so that the cost does not grow with the rooms.
22. As a maintainer, I want the rule a pure function over Media's inputs, tested with literal states.
23. As a maintainer, I want the full test house's living room (speaker playing, TV on) to show both glyphs, so that a test and a baseline see them without new fixtures.

## Implementation Decisions

### Where room cards are drawn (verified on main)

- **`<hp-room-card>` is drawn in one place: Home.** The item kind `room:` (`src/shell/items.ts`, the `prefix: 'room:'` entry) is `known` only when `env.roomCards && cls !== 'phone'`, and `roomCards` (`src/shell/home-panel.ts`) is `docked && !phone.matches`: the Liquid Glass tablet and wide screens. `src/shell/home-defaults.ts` places one `room:<area_id>` per room in the tablet's default (the 2.x layout of PR #977, after the Security card and the smart stack); the views come from `roomCardViews`, called by `HomePane.roomViews` in `src/shell/home-pane.ts` and handed to the items through `ctx.roomView`. Every other arranged pane answers `roomView: () => undefined` (`src/shell/arranged-pane.ts`), so no other page draws a filled room card.
- **Not room cards, and left as they are:** Home's Rooms row of chips on the phone and under Material (`card:rooms`, `.hroom` buttons in `items.ts`: an 18 px icon and the name, one line; a second glyph there would read as the room's icon); the tablet's Rooms sheet (`src/shell/rooms-sheet.ts`, list rows `.arow`) and the phone's More sheet (rows); the room views' parts, which are pages, not cards: `src/features/lights/lights-room.ts`, `src/features/media/media-room.ts` (which already shows each player and its state), `src/features/climate/climate-room.ts`. `docs/design.md` says "Home and the Rooms list draw one for each room"; the Rooms list has drawn rows since ADR 0043, and the spec's docs ticket corrects that sentence.
- **Material** never draws Home's room cards (`roomCards` is false); the card's Material rule for `.rc-now` is written all the same, as the card already keeps Material rules (`test/e2e/room-card.spec.ts` mounts it under both designs).

### The answer: a subject says what plays in its rooms

- `RoomPart` (`src/ui/feature.ts`) gains `playing?(env: FeatureEnv, areaIds: readonly string[]): ReadonlyMap<string, RoomPlaying>`, with `RoomPlaying = {music: boolean; tv: boolean}` exported beside `RoomCapsuleFact`: asked once for all the cards of a render, an entry only for an area where something plays.
- **Media** answers it (`mediaFeature.room.playing`, `src/features/media/index.ts`) with a new pure function `roomPlaying(inputs: MediaInputs, areaIds)` (`src/features/media/room-playing.ts`) over `mediaOf(store)`:
  - `music` is true when a speaker of `inputs.speakers` with that `areaId` has `state === 'playing'`. `speakers` (`src/providers/media-players.ts`) already leaves out the television, a camera's speaker (`NOT_SPEAKERS`), hidden players and players with no area, and resolves the area by the entity's own area, else its device's (`areaOf`, `src/core/registry.ts`), the room view's own rule.
  - `tv` is true when `inputs.tv` has that `areaId` and `state === 'on'` (`TvInputs.state`: any state but `off`; `unavailable` is not on). One television per house, as Media reads it (`findTv`).
- **The shell** (`roomCardViews`): `RoomCardView` gains `playing: {music: boolean; tv: boolean}`, merged from every subject that answers (an `or` per field, so a future subject may add to it), `{music: false, tv: false}` where none does. The function's header names the new member beside the chips and capsules.
- Pattern: the shell asks a plug-in (ADR 0017) through its room part (ADR 0039), exactly as `capsules`; a pure function over the feature's inputs (Bernhardt, functional core).

### The card

- `<hp-room-card>` gains a property `playing: {music: boolean; tv: boolean}` (attribute false, default both false) and draws, inside the button, after `.rc-head`: `<span class="rc-now" aria-hidden="true">` with `ico('note', 16)` when `music` and `ico('tv', 16)` when `tv`, nothing when neither. The visible glyphs are hidden from assistive technology; the words are in the button's text: `<span class="sr">` with `t('home.room.musicPlaying')` and/or `t('home.room.tvOn')`, placed after the figures and before the capsules so the name reads "Living room, 21°, Music playing, TV on, 2 lights on". The card is a kit element with no store: the shell passes the two words down as a property `playingWords: readonly string[]` worded by `roomCardViews` (the view model words, the card draws), so the card holds no catalog key.
- `.rc-now` (`src/ui/room-card.element.css`): absolute, top 13 px, right 30 px (left of the `.rc-go` ›, which stays at top 12 px, right 10 px), a row of the glyphs with a 4 px gap, each 16 px (the › is 18 px, fixed), stroke-width 2; colour: inherits the card's ink (`--room-ink` on a picture, under the veil's top band) at the ›'s opacity (0.85); `.plain .rc-now` takes `--fg2` (a step stronger than the ›'s `--fg3`, since it carries meaning). `.rc-head`'s `padding-right` grows from 22 px to `calc(22px + var(--rc-now-w, 0px))`, `--rc-now-w` set on the button by a class (`now1`, `now2`: one or two glyphs). Under More Contrast the glyph is full opacity. Nothing animates.
- **A new icon** in `src/ui/icons.ts`: `note`, a quaver drawn for the panel on the 24 px grid in the kit's stroke style (a stem, a flag and a filled head); added to `IconName`'s users and to `test/unit/icons.test.ts`. The `tv` icon exists.
- `src/shell/items.ts`'s `room:` template passes `.playing=${view?.playing ?? NOT_PLAYING}` and `.playingWords=${view?.playingWords ?? []}`.

### Words (`src/core/i18n/en.ts`, `fr.ts`)

- `home.room.musicPlaying`: "Music playing" / "Musique en cours"
- `home.room.tvOn`: "TV on" / "Télé allumée"

### What does not change

- The card's layout, its capsules (lights, blinds, heating) and their order, its picture rule, its tap. The Rooms row of chips, the Rooms and More sheets, the room views. No token is new (the glyph reads the card's own); no config option.

### The test houses

- The full test house's living room has `media_player.living_room_speaker` `playing` and `media_player.living_room_tv` `on` (`test/houses/full.mjs`): its card shows both glyphs. The office, kitchen and bedroom show none. The bare house has no player. A test that needs only the note turns the TV off with `setState`.

### Baselines

- A baseline in which a Liquid Glass Home room card for the living room is in view changes (the two glyphs appear). On the 1180 × 820 tablet the room cards sit below the fold since PR #977, so the tablet matrix (`test/e2e/visual/tabs.spec.ts`) is expected unchanged; `home-wide-*` (`test/e2e/visual/home-wide.spec.ts`) may change. The ticket names every baseline that changed in its PR, and re-records only those.

## Testing Decisions

A good test says what a person sees (a note on the living room's card while its speaker plays, none once it pauses; the card's name says it), never which class the card toggles.

- **Pure functions (Vitest).** `roomPlaying` over literal inputs: a speaker playing, paused, idle, off and unavailable; the TV on, off and unavailable; a TV with no area; two speakers in one room, one playing; an area not asked for. `roomCardViews` (`test/unit/shell/room-card-view.test.ts`): a subject answering `playing` sets the view's `playing` and `playingWords`; no subject leaves both false; two subjects are or-ed.
- **The card (Playwright, `test/e2e/room-card.spec.ts`, which mounts a bare card).** With `playing: {music: true, tv: true}` and both words: two glyphs in `.rc-now`, the button's accessible name contains "Music playing" and "TV on", the glyphs are left of the › and do not overlap the name (boxes), axe finds nothing serious; with neither, no `.rc-now`; with a picture and without (both themes) the glyph's computed colour is the card's ink.
- **Home (Playwright, `test/e2e/rooms.spec.ts` or `test/e2e/home.spec.ts`, tablet).** The living room card's name contains both words; `setState('media_player.living_room_speaker', {state: 'paused'})` removes "Music playing" and the note; `setState('media_player.living_room_tv', {state: 'off'})` removes "TV on"; the office card has neither; a tap on the card still opens the living room view.
- **Baselines.** New: the bare card with both glyphs, with and without a picture, light and dark (in the room card's visual spec, or a new `test/e2e/visual/room-card.spec.ts`). Changed: only those named above.

## Out of Scope

- A control on the card (play, pause, volume): the Media page and the room view own the player.
- The chips row (phone, Material), the Rooms and More sheets, the room views' headers.
- Other activity glyphs (a washer running, a vacuum); a config option to hide the glyphs.
- An animated note.

## Further Notes

- #1018 ("A filled capsule always means a button") may turn the room card's capsules into plain text with a dot; the glyphs are not capsules, so they are unaffected.
- Spec 50's Media dock menu pauses the same speakers this note marks.
