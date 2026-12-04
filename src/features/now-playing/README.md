# Now Playing on the idle screen

While a speaker plays and the panel is idle, the idle screen can show the **Now Playing scene** in place of the clock's ([spec 47](../../../docs/specs/47-now-playing-idle.md)): the album's cover, large; the title, the artist and the room it plays in; the time and the date smaller beside them. It is off until This screen's "Now Playing on the idle clock" switch is turned on, on that device. The scene is no tab, so the folder has no descriptor: the shell's `<hp-idle-screen>` composes its elements and picks the scene with `idleScene` (ADR 0064).

## The folder

```
src/features/now-playing/
  README.md
  index.ts                   the feature's export: HpNowPlaying and HpNowPlayingBackdrop (importing it defines the elements)
  ids.ts                     sceneIds(store): every media player
  model.ts                   nowPlayingModel(playing, {t}): the cover, the title (or "Playing"), the artist, the room, the track's key, until
  reading.ts                 readScene(store, now): the provider's read with the hold, then the model: the one path both elements take
  scene-controller.ts        SceneController: the store on the media players while active, readScene at each update, the hold's redraw
  now-playing.ts             <hp-now-playing active>: the cover and the words, keyed by the track (the cross-fade)
  now-playing.element.css    its own rules (ADR 0019)
  backdrop.ts                <hp-now-playing-backdrop active>: the cover blurred behind the scene, edge to edge, outside the drifting block
  backdrop.element.css       its own rules
```

## The read

"Which speaker plays, and what" is the `now-playing` provider's (`readNowPlaying`), which the smart stack's now-playing card reads too: the first speaker that plays in the house's order, never the television, its cover preferring Home Assistant's local proxy path.

## The element

`<hp-now-playing>` subscribes to the media players only while `active` (the idle screen shows, the switch is on and StandBy is off: the shell decides, the feature reads no setting). It says `hp-empty` when it has nothing to show, exactly as the smart stack does, and the idle screen picks its scene from that. A speaker that pauses or goes idle keeps the scene for fifteen seconds (`NOW_PLAYING_HOLD_MS`, the provider's), so the gap between two tracks never shows the clock: the view model says until when (`until`), and the `SceneController` (through the kit's `DeadlineController`) redraws the element once at that instant, when the read finds it gone and the element says `hp-empty`. It has no control, no link and no tap handler: a tap wakes the panel as always. A cover that fails to load is drawn as the speaker symbol. The colours are the tokens of the idle screen's `.idle-dark` scope.

This folder imports the core, the providers and the kit, and no other feature.
