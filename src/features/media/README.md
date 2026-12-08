# Media

What the Media page computes and draws ([spec 16](../../../docs/specs/16-media.md), then [spec 44](../../../docs/specs/44-dashboards.md) for the page). This folder holds the pure half, the rules that find the television and the speakers, the model every Media element draws, the bar and the default items of the dashboard, the player and the remote of its sheet, the scenes row and the commands, pinned in Vitest against the test house, and the elements: the page is `<hp-dashboard-pane>`'s (a bar over a grid), whose items are `<hp-media-item>`s, a `<hp-media-card>` for each speaker, the television's card (`<hp-tv-box>`), and the shell's Scenes row (`card:scenes`, the Home tab's `<hp-scene-tiles>`), and `<hp-media-pane>` draws only the sheet a tap opens, the controls alone (spec 53): a speaker's player (`<hp-player>`) or the television's remote (`<hp-tv-remote>`); and the Home tab's scenes row, `<hp-scene-tiles>`, which the Home pane composes (#268). The hidden Home TV card was deleted, not moved (#219).

## The folder

```
src/providers/
  tv-source.ts             TvSource (the port), TvInputs, visibleTvs, readSet and the wake-button rule the adapters share
  tv-entity.ts             any media_player with device_class 'tv': the generic adapter
  samsung-tv.ts            the Samsung platform: preferred when both exist
  media-players.ts         speakers(states, registries, names, tvId): Speaker[] (generic rules, pure; a provider since #264)
src/features/media/
  README.md
  index.ts                 mediaFeature: the registry's descriptor (its `dashboard`, its item kinds and its sheets) and the More page's line (mediaBrief)
  dashboard.ts             mediaBar(inputs, {t}): HeaderBarView, mediaLayout(inputs, scenes): Item[], mediaRoomItems(inputs, areaId, scenes): the speakers, the television and the Scenes row of a room (`scenes.room:<area_id>`); the item keys; pure, table-tested
  kinds.ts                 mediaKinds: the speaker, the television and a room's Scenes row as item kinds of the registry (the house's Scenes row is the shell's `card:scenes`)
  media-item.ts            <hp-media-item>: one item of the page (a speaker or the television), a card or, in a small cell, a tile; media-item.element.css
  media-card.ts            <hp-media-card>: a speaker's glass card (the disc, the track, previous, play, next, the volume); media-card.element.css
  ids.ts                   mediaIds(store): the TV, its wake button, the speakers, the scenes and the modes
  inputs.ts                TV_SOURCES, findTv, readMedia(states, registries, names, sources): MediaInputs
  model.ts                 mediaModel(inputs, {t, names, overlay}): MediaViewModel (summary, tv, speakers, speakersLine, tiles, labels); mediaBrief
  scenes.ts                sceneTiles(states, registries, config, overlay, deps): SceneTileView[]; roomSceneIds, sceneAreas: the scenes of one room, for its dashboard's Scenes row
  commands.ts              tvPower, tvVolume, tvMute, tvPlayPause, speakerPlayPause, speakerSkip, speakerVolume, runScene, setMode; the player's and the remote's (spec 53): speakerShuffle, speakerRepeat, speakerJoin, speakerUnjoin, speakerSource, speakerOff, tvSource, tvApp, tvKey, tvVolumeSet; K, SCENE_RAN_MS
  player-model.ts          playerView(inputs, id, deps), remoteView(inputs, deps), groupLevel, shiftGroup, isInput: the player and the remote as what they draw, from what each player supports; pure (spec 53)
  player.ts                <hp-player>: a speaker's player, the body of its sheet (spec 53); player.element.css
  tv-remote.ts             <hp-tv-remote>: the television's remote, the body of its sheet (spec 53); tv-remote.element.css
  sheets.ts                CONTROLS_SHEET ('media.controls'), the sheet a phone's tile asks for, and controlsKeyOf, the reader of its detail
  media-pane.ts            <hp-media-pane>: the sheet of a speaker (the player) and of the television (the remote); media-pane.element.css
  media-room.ts            <hp-media-room>: a room view's part, the area's tiles; media-room.element.css
  media-tile.ts            <hp-media-tile>: a player in a room, and in a small cell of the page, as a device tile, its power or play button in the tile's controls and a speaker's volume as its level; media-tile.element.css
  tile-model.ts            mediaTileModel(tile): TileModel, the tile of the Media list as the kit's device tile model (the media tone, the word, the level a slide sets), pure
  tv-box.ts                <hp-tv-box>: the name, status and app beside the power button, and the four buttons; tv-box.element.css
  speaker-pod.ts           <hp-speaker-pod>: the cover, the track, the volume control and play, the controls of a speaker's sheet; speaker-pod.element.css
  volume-control.ts        <hp-volume-control>: a speaker's volume slider with its − and +, drawn in the card and in the pod (a tile's slide sets the same level, spec 30 A12); volume-control.element.css
  round-button.css         .media-tone: the Media wash's hue on the kit's `.btn-tint.round` (the TV's power, a speaker's play), adopted by tv-power, speaker-pod and media-tile
  scene-look.ts            sceneLook, sceneLights, usedLast: a scene's dots from its lights' recorded states at its last run, and the scene used last (spec 51); pure
  scene-look-loader.ts     SceneLooks: a controller that reads each scene's look from the recorder through the panel's cache, kept ten minutes
  scene-tiles.ts           <hp-scene-tiles>: the Home scenes row, placed by the shell's Home pane, and a room's (`area`); scene-tiles.element.css
src/core/
  registry.ts              areaOf, isHidden, nameOwner, entitiesByDevice: the registry rules the store, the providers and the features share
  timing.ts                debounce(fn, ms, timers?): the volume's 450 ms, with injected timers and a cancel
  i18n/format.ts           fmt.ago(instant, now): a scene's last run as a kind and a count (now, minutes, hours) or a date, which `media.last` words
```

## The providers

Two TV sources sit behind one port, `TvSource`:

| Source       | File                          | Candidates                                                                     | Names the set                                                                           |
| ------------ | ----------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `samsung-tv` | `src/providers/samsung-tv.ts` | the visible players of the `samsungtv` platform that say they are a television | the device's own name; else null, and `defaultName` is `media.samsungTv` (`Samsung TV`) |
| `tv-entity`  | `src/providers/tv-entity.ts`  | every visible player with `device_class` `tv`                                  | the device's, else the entity's name; else null, and `defaultName` is `media.tv`        |

Both read the set's state, input, volume flag and area the same way, and the wake-on-LAN `button.*` whose name mentions a TV, whichever set was chosen. No adapter calls the catalog: a name is `tv.name ?? t(tv.defaultName)`, and the model does that.

`findTv(states, registries, names, sources = TV_SOURCES)` asks the sources in list order and reads the first candidate of the first source that has one, so **a Samsung set is preferred over a generic one** whatever order the house lists them in, and a house with none gives `null`. A hidden player is never a candidate. A house adds a source with one file and one line in `TV_SOURCES` (in `inputs.ts`, as the weather sources are in theirs); nothing else changes.

## The speakers

`speakers(states, registries, names, tvId)` is generic; it lived in this folder until #264 moved it to `src/providers/media-players.ts`, because the smart stack's now-playing card reads it too (ADR 0025): every visible `media_player.*` that is not the television, not on the `unifiprotect` or `samsungtv` platforms (a camera's speaker and a television have their own controls), and that sits in an area. Its name drops the words of its area's name, as Home Assistant gives it and as the panel shows it (`HomePod mini Kitchen` in the Kitchen is `HomePod mini`); a name that would be emptied is kept whole. **The order is the house's insertion order**: the baselines depend on it, so nothing sorts.

`readMedia` composes the two and reads each speaker's state beside it; `mediaIds` lists every id the pane and the scenes row read, so a light changing never reaches them.

## The model

`mediaModel(inputs, {t, names, overlay})` returns the strings and flags every Media element draws, and nothing else: `summary` (the pane's sub-line), `tv` (the box: its name, state, `status`, `nowOn` ("Now on Netflix"), `powerLabel`, which the phone's tile uses too, and the four controls: the play button's glyph and label say what a press will do), `speakers` (the pods), `speakersLine`, `tiles` (the phone's) and `labels` (the words around the cards). The **television's box, its sheet and the tile read one state**: a held `on` or `mute`, a speaker's held `state` or `volume`, comes in through `deps.overlay`, the narrowest type that the panel's `OverlayStore` and each element's `OptimisticController` both satisfy, so the model never knows which. Every word is a catalog key said through `deps.t`; the `supported_features` bits it reads are named constants after Home Assistant's `MediaPlayerEntityFeature`.

Two rules copy the legacy panel on purpose: the **summary** and the **speakers line** count what Home Assistant reports, not what a tap holds (the pod flips at once, the line follows the player), and a speaker count that follows a television part is its own message (`media.summaryPlaying`), because the French rewrite layer words a count alone (`2 haut-parleurs en lecture`) and a count after another part (`2 speakers : en lecture`) differently, and the catalog says what the pane showed.

## The scenes and the commands

`sceneTiles` lists the visible scenes in the config's order, then alphabetically, then the config's modes that exist. A scene says "Done" while the overlay holds `K.ran(id)` (four seconds, `SCENE_RAN_MS`), else "Last {ago}" when its state is a date, else "Never run"; a mode says On or Off.

A scene's look (spec 51): `SceneLooks` reads the recorder, through the panel's cache, for each scene that names lights and has a time (one `history` call of its lights from that time to fifteen seconds later, with attributes), and `sceneLook` turns each light's last point into a dot (its `rgb_color`, else its colour temperature's white, else the warm white; its brightness as the level; an off light hollow; five at most). A scene with no reply, no point or no lights draws exactly as before. `usedLast` marks the scene with the latest time when two or more have one, and its line reads "Used last {ago}". Nothing here sends a command.

Each command is a pure function returning the kit's `Command`: the service, the optimistic keys it holds (`K`, one typed function per key) and the toast it says on success. The element holds the value the key names and runs the command; nothing here sends. `tvPower(tv, true)` carries the wake-on-LAN button as `fallback` when the house has one, whichever set was chosen, as the legacy `tv()` does.

`sceneIcon` and the scenes' order are the legacy panel's rules, which #220 deleted; they live in `src/providers/scenes.ts` since spec 50, which Lights' dock actions read too. The legacy panel's `speakers()` and `tv()` went with the legacy stack (#266).

## The elements

`<hp-media-pane>` runs `mediaModel` in `willUpdate` with its `OptimisticController`'s `read` as the overlay, so a value a child holds draws the pane again at once, and hands each child its view: `tv` to the box, `speaker` to each pod, keyed by id. Its store controller listens to `mediaIds` alone and is paused while the tab is hidden; a thermostat change draws nothing in the pane, the box or a pod (`media.spec.ts` proves it with a tripwire a redraw would show). On a phone it draws a `<hp-media-tile>` per player, keyed by `key`, or the hint when the house has none, and the sheet a tile opens: the tile dispatches `SheetRequestEvent('media.controls', {key})`, the descriptor binds the open tile's key to the pane's `controlsKey`, and the pane draws the television's card or the speakers' card in `<hp-sheet>` while it is open, so the sheet host's Escape and focus return apply. The sheet also opens over a room view (#509, ADR 0039): the descriptor lists `overSheets: [CONTROLS_SHEET]`, and while the pane is behind (not the tab, `controlsKey` set) it listens and draws the sheet alone, as Weather's detail does. `<hp-media-room>` is the part a room view draws: `mediaRoomAreas` lists the areas of the speakers and the television, and `mediaRoomTiles` gives one area's tiles, the same `<hp-media-tile>`s with a speaker named by its short name, since the room's heading says the room.

`<hp-tv-box>`, `<hp-speaker-pod>` and `<hp-media-tile>` act: a tap holds the value it asks for in the panel's `OverlayStore` (`K.on`, `K.mute`, `K.state`, `K.volume`) and runs the command through their own `CommandRunner`, which releases only that hold and says why in a sticky toast when Home Assistant refuses, after the wake-on-LAN button's try when the house has one. The television's box draws its power as a toggle button (`aria-pressed`, named "Turn the TV off" or "Turn the TV on", #388), not a switch, since the guidelines the panel follows keep switches for list rows; it asks for the opposite of what shows. The television's tile on a phone has the same button (#424), and a speaker's tile has the pod's volume control; the toast of a play or a pause names the room the card shows (`SpeakerView.room`). The volume control (`<hp-volume-control>`, one element for the pod and the tile) is the kit's `<hp-slider>` from 0 to 100 (#771, a detent every ten percent) with a − and a + at its ends (#388): `slider-input` holds the level, a release (`slider-change`) or a tap on − or + (five percent, `stepBy`) holds it too, and the pod sends one `volume_set` when the finger or the taps stop for 450 ms (`debounce`); a send still waiting when the control leaves the document is cancelled in `disconnectedCallback` and its level released. Each control waits on its own, where the legacy `volT` was one timer for the panel, so a tap on one speaker no longer drops another's pending level. The television's holds last the legacy `tvCmd`'s fifteen seconds (`TV_HOLD_MS`). A tile's power or play button keeps its tap to itself, so the tile does not open its sheet as well.

`<hp-scene-tiles>` is the Home tab's scenes row, the Home-card bridge's one use (ADR 0024): `build()` writes its tag into `#hscenes` once per draw, and nothing else. It runs `sceneTiles` in `willUpdate` with its `OptimisticController`'s `read` and a clock it reads there; a scene's tap holds `K.ran` for `SCENE_RAN_MS` and runs `runScene`, a mode's holds `K.on` and runs `setMode`, and a failure releases that hold alone. Its host is `display: contents`, so each tile is an item of the guest's `.hscenes` grid; it says `hp-empty` when it has nothing, and the guest hides the row as the legacy `renderScenes` did. It listens to `mediaIds` and draws again each minute while connected, so a "Last 5 min ago" line keeps time where the legacy panel redrew the row at every change of the house.

Each element's rules are its own `<element>.element.css`, under selectors of their own (`.mcard`, `.tvhead`, `.power`, `.tvkeys`, `.player`, `.play`, `.scenetile`; the volume slider's are the volume control's own, `.vol`), because one selector is written in one file. The legacy `.mtvhead`, `.mtvscreen`, `.mtvctl`, `.pods`, `.pod` and `.mtiles` rules they came from were deleted with the phone's card sheet (#218); `.card` and `.hint` stay in the legacy sheet for the other panes (the card sheet's `#cardhost > .card` went with the water and Hilo tiles' move, #239), and `.stepper` for the climate and Air controls; the last `.pp` rules went with #218 too. The scenes row's `.ptile`, `.ptile.scene` and `.hscenes .ptile` rules went with #220 and the hidden card's `.tvbox` and `.tvctl` with #219; `.hscenes` stays as the Home-card bridge's host until the Home move. The tile draws the kit's `.stile` rules (`src/ui/styles/stat-tile.css`), its play button's press included.

## The page (spec 44, Dashboards 8)

`mediaBar` and `mediaLayout` are pure and say the whole page: the bar's chips ("TV on", "1 playing"; "No TV or speakers found." for a house with neither) and, in the house's order, a `speaker:<id>` item for each speaker (`l` while it plays, `w` otherwise), `media:tv` (`w`) and the shell's `card:scenes` (`row`, the Home tab's row, so the library has one Scenes card), each only when the house has it. The descriptor's `dashboard.ids` is `mediaIds`, so the page and each item listen to the Media entities alone (a thermostat change draws nothing in an item, `media.spec.ts`).

`<hp-media-item>` runs `mediaModel` in `willUpdate` and draws the part it is told: a speaker is a `<hp-media-card>`, or the device tile when its cell is `s`; the television is the box in a glass card, or its device tile when `s`. Every card's tap is a button laid over it that asks the sheet host for `media.controls` with the player's key, and the controls above it (play, skip, power, the keys, the volume) are siblings of that button, so a quick action never opens the sheet.

`<hp-media-pane>` is now only the sheet: it draws `<hp-sheet>` while `controlsKey` is set, with the controls alone (spec 53): `playerView` in `<hp-player>` for a speaker, `remoteView` in `<hp-tv-remote>` for the television. The history it led with until spec 53 is gone, with its range tabs, `history.ts` and `loader.ts`. A player that Home Assistant no longer lists closes its sheet.

## The player and the remote (spec 53)

`playerView` and `remoteView` (player-model.ts) say everything the two elements draw, and draw a control only when the player says it supports it (Home Assistant's `MediaPlayerEntityFeature` bits): shuffle, repeat, grouping, the sources and Turn off for a speaker; selecting a source and stepping or setting the volume for the television. A group's slider is the members' average (`groupLevel`) and a move shifts each by the same amount (`shiftGroup`). The switch in the player asks the sheet host for the same sheet with another speaker's key. The television's apps are the `source_list` entries that are not inputs (`isInput`); a Samsung set whose list has none offers four apps by their Tizen ids (`SAMSUNG_APPS`). The remote's arrows, OK, Back and Home are `remote.send_command` on the `remote.*` of the same device (`remoteOf` in tv-source.ts), in the platform's key names the TV source gives (`SAMSUNG_KEYS`, `REMOTE_KEYS` for Android TV Remote and Apple TV); without both, no pad. The descriptor's `overSheets` is unchanged, so a room view opens the same sheet.

## The new surfaces (spec 30, A12)

The phone's tiles and a room view's are `<hp-device-tile>`s (ADR 0044): `mediaTileModel` turns each `MediaTileView` into the kit's `TileModel` (the television is `On`, `Off` or `Not responding`; a speaker is `Playing`, `Paused`, `Idle`, `Off` or `Unavailable`, from `SpeakerView.stateLabel`; both take the media tone while on and show the kind word with the input or the track after it). The power button (`<hp-tv-power>`) and a speaker's play button sit in the tile's `aside` slot, at its top right, which shows at every size, and a speaker's volume is the tile's level: a slide or the arrow keys hold `K.volume` and send one `volume_set` when the hand rests, the pod's rule. A tap on the tile opens the same controls sheet. The tablet's television box and speaker pods are cards of controls, not tiles, and are unchanged; `<hp-volume-control>` is the pod's alone now. Rules and reasons: `docs/design.md`, "Cameras, sensors and players".
