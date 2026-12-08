# Spec 53: A player and a remote. A tap on a speaker opens a music player, a tap on the television opens a remote; neither shows history

Parent: the owner's request of 2026-12-08 ("When I click on a device that plays music, I want a player. I don't care about the history of the player. I only want the controls. Same for TV"). Issue: see the pull request that commits this file.
Depends on: nothing open. Builds on the Media sheet (`<hp-media-pane>`, spec 44 and ADR 0021), the TV sources (ADR 0025), the kit's slider (spec 43, Controls 3) and the popover menu (`popover-menu.ts`).
Blocks: nothing.
Ships as: one pull request for the whole spec. ADR: none; the sheet keeps its id (`media.controls`), its owner and its request, and only its body changes.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** A tap on a speaker or on the television opens a sheet that leads with a chart of when the player was on, over a Day, Week or Month range, and then the small pod or box of controls under it. Nobody looks at when the kitchen speaker played last Tuesday: they open the sheet to change the song, the volume or the TV's input. The controls are small and below the fold on a phone, and the television has no way to move through its menus or to open an app.

**The owner.** Wants, for a speaker, a player: the room's name with a way to switch to another speaker, the cover large, the track, shuffle, previous, play or pause, next, the volume (the group's when speakers play together, each speaker's on demand) and Ungroup. For the television, a remote: what is on with the power button and the volume, the input, the volume steps, the apps (Netflix, YouTube, Prime Video, Disney+), the arrows with OK, Back and Home. No history on either. In the panel's own glass and tokens; reference screenshots are for layout only.

**The maintainer.** The sheet's owner (`<hp-media-pane>`) and its request (`media.controls` with `{key}`) stay. Every word goes through the catalog, every control is drawn from what the player says it supports (`supported_features`), and nothing names one integration outside a TV source.

## Solution

`<hp-media-pane>` draws, while its sheet is open, **only the controls**: `<hp-player>` for a speaker, `<hp-tv-remote>` for the television. The chart, the range tabs and the loader go.

### The player (a speaker)

1. **Heading**: the sheet's heading is the speaker's room. Beside it a **switch** button (a chevron) opens a menu of the other speakers by room; a pick asks the sheet host for the same sheet with that speaker's key, so the sheet stays open and shows the other player. With one speaker the button is not drawn.
2. **Group chip**: while the speaker plays in a group (`group_members` lists more than itself), a chip names the other rooms ("Office", "Office + 1").
3. **Cover**: the track's picture, square, as wide as the sheet allows (at most 360 px on a tablet); without one, the speaker glyph in a glass well of the same size.
4. **Track row**: the title over the artist (`translate="no"`), and on the right a **Group** button (only when the player supports grouping, Home Assistant's `GROUPING` bit) and a **More** button. Group opens a menu of the other speakers that support grouping, each a check box: checking one joins it to this speaker (`media_player.join`), unchecking one takes it out (`media_player.unjoin`). More opens a menu of the player's sources (`source_list`, when it supports `SELECT_SOURCE`) and "Turn off" (when it supports `TURN_OFF`); with neither, More is not drawn.
5. **Transport**: shuffle, previous, play or pause (large, the Media tone), next, repeat. Each is drawn only when the player supports it (`SHUFFLE_SET`, `PREVIOUS_TRACK`, `PLAY`/`PAUSE`, `NEXT_TRACK`, `REPEAT_SET`); shuffle and repeat are toggle buttons (`aria-pressed`), and repeat goes off, all, one. The reference's "favourite" heart is not built: Home Assistant has no generic favourite service, and a button that does nothing for most players is worse than none. Repeat takes its place.
6. **Volume**: the kit's `<hp-slider>` (0 to 100, a detent every ten), labelled "23 %" alone and "Group · 23 %" in a group, where the level is the members' average and a move shifts every member by the same amount (clamped to 0 and 100). An **expand** button beside it opens one slider per member, named by its room. Sends are debounced 450 ms, as the volume control does.
7. **Ungroup**: under the volume while grouped, a text button that takes every other member out of the group (`media_player.unjoin`).

### The remote (the television)

1. **Heading**: the television's name.
2. **Now playing card**: the picture (`entity_picture`) or the TV glyph, the name over what is on (`media_title`, else the input, else the status), the power button (`<hp-tv-power>`, wake-on-LAN fallback unchanged) and, while the set is on and reports a level and supports `VOLUME_SET`, a volume slider.
3. **Input and volume row**: the inputs (the `source_list` entries that are not apps, "TV", "HDMI…", "AV"…) as the kit's segmented control, when there are two or more; the volume as `−  level  +` (`volume_down` / `volume_up`), the level its percent when the set reports one, else a Mute toggle between the two buttons.
4. **Apps**: one chip per app, in a row that scrolls sideways; the app on screen is the chosen chip. The apps are the `source_list` entries that are not inputs; a Samsung set whose list has none offers Netflix, YouTube, Prime Video and Disney+ by their Tizen app ids (`media_player.play_media`, type `app`).
5. **Navigation**: Back and Home round buttons on either side of a round pad with up, down, left, right and OK in the middle. They are drawn only when the set has a `remote.*` entity on the same device (else one whose object id is the player's) **and** its TV source knows the platform's key names: Samsung (`KEY_UP`, `KEY_DOWN`, `KEY_LEFT`, `KEY_RIGHT`, `KEY_ENTER`, `KEY_RETURN`, `KEY_HOME`), Android TV Remote (`DPAD_*`, `BACK`, `HOME`) and Apple TV (`up`, `down`, `left`, `right`, `select`, `menu`, `home`). Each press is one `remote.send_command` and a `selection` haptic.
6. While the set is off, only the card (with its power button) is enabled; the rest is drawn dimmed and disabled, so the layout does not jump when it turns on.

Both sheets use Liquid Glass tokens (`--glass-*`, `sink` wells, `.btn-tint.round`, `.btn-clear.round`, `--c-home` for Media), Material keeps its own surfaces through the same classes, and both follow the existing rules: optimistic holds (`OverlayStore`, ADR 0023), toasts on failure, 44 px hit areas, reduced motion.

## User Stories

1. As a household member, I want a tap on a speaker to open its player, not a chart.
2. As a household member, I want the cover large and the title and artist under it.
3. As a household member, I want shuffle, previous, play or pause, next and repeat in one row, with play or pause the largest.
4. As a household member, I want the volume as a wide slider with its percent.
5. As a household member whose speakers play together, I want the group's volume, with each speaker's a tap away.
6. As a household member, I want to add a speaker to what plays here, and to Ungroup, from the player.
7. As a household member, I want to switch the player to another room without closing it.
8. As a household member, I want a tap on the television to open a remote.
9. As a household member, I want the power and the volume at the top of the remote, and the input beside the volume steps.
10. As a household member, I want Netflix, YouTube, Prime Video and Disney+ one tap away.
11. As a household member, I want arrows, OK, Back and Home to move through the TV's menus.
12. As a household member, I want no button that does nothing: what my player cannot do is not drawn.
13. As a screen-reader user, I want every button named ("Shuffle", "Next track", "Up", "OK", "Netflix") and toggles to say their state.
14. As a French-speaking household member, I want every word in Québec French.
15. As a maintainer, I want the rules pure and table-tested, and the elements humble.

## Implementation Decisions

- **Model** (`src/features/media/player-model.ts`, pure): `playerView(inputs, id, deps)` and `remoteView(tv, deps)` return everything the two elements draw; `groupVolume(members)` and `shiftGroup(members, level)` are the group volume's rules. Speaker inputs gain `shuffle`, `repeat`, `groupMembers`, `source` and `sources`; TV inputs gain `volume`, `features`, `title`, `picture`, `sources`, `remote` and `keys`.
- **TV sources**: `TvSource.read` fills `keys` (the platform's key names, or null) and `apps` fallback; `readSet` finds the remote. Only `samsung-tv.ts` knows Samsung's key names and app ids; the generic source knows Android TV Remote's and Apple TV's by the remote's platform.
- **Commands** (`commands.ts`): `speakerShuffle`, `speakerRepeat`, `speakerJoin`, `speakerUnjoin`, `speakerSource`, `speakerOff`, `tvSource`, `tvApp`, `tvKey`, `tvVolumeSet`.
- **Elements**: `<hp-player>` (`player.ts`) and `<hp-tv-remote>` (`tv-remote.ts`), each with its `.element.css`. `<hp-speaker-pod>` and `<hp-tv-box>` stay for the page's cards. `history.ts`, `loader.ts`, their test and the `media.history.*` messages go; the card's tap description becomes "Opens the controls".
- **The fixture**: the full test house's speaker gains `shuffle`, `repeat`, `group_members`, `source_list` and the grouping bits, a kitchen speaker to group with, and the television a `remote.living_room_tv` and a `source_list` with two inputs and four apps.

## Testing Decisions

- Vitest: `player-model.test.ts` (every control's presence by feature bit, labels, group volume and its shift, apps and inputs split, keys by platform) and `commands.test.ts` additions.
- Playwright: `media.spec.ts` sheet tests change from "leads with history" to the player and the remote: the controls present, what each sends, the group menu, the switch menu, the d-pad's commands. Visual baselines of the Media sheets are re-recorded by CI's owner.

## Out of Scope

- A favourite (no generic service), a queue, a seek bar, a sleep timer.
- Channel numbers and a number pad.
- History of a player anywhere else (it is not moved; it is dropped).
