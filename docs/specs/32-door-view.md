# Spec 32: Door view. A paired door opens and the Home tab's Security card plays its camera live for 60 seconds: a config pairing, a pure reducer, one stream at a time

Parent: none; idea 11 of [ideas-what-apple-would-do.md](../ideas-what-apple-would-do.md). Issue: #556.
Depends on: nothing open; it reads through the providers (ADR 0025), draws in the Home tab's Security card (spec 17, ADR 0026), reuses the camera sheet's stream mount (spec 17), wakes the idle clock through the idle timer (spec 26, ADR 0051) and is switched on by the config (spec 13, ADR 0015).
Blocks: nothing.
Ships as: one pull request for the agent tickets #564 to #568; #569 is the owner's. Its decision is [ADR 0065](../adr/0065-a-doors-opening-shows-its-camera.md).

> Updated 2026-12-04 for v3: Home keeps its status view (spec 44), so the Security card is still `<hp-security-card>`, now the `card:security` item of Home's page grid (`src/shell/items.ts`), a glass card of the content layer; the live box is a well inside it, drawn with camera tokens of `tokens.css` (`--cam-stage`, `--cam-stage-ink`), never hard-coded colours, and `docs/design.md` ("Cameras, sensors and players") gains the one exception to "nothing autoplays on a Home card". The pairing is also an option of House settings (ADR 0054, ADR 0055: a field descriptor in its Devices section). The wake follows This screen's settings (ADR 0051): it shows Home even when Open on names another page, and inside the Night window a door does not wake an asleep screen (only a touch does, as for a presence sensor). The ADR is 0065. Timers come through `src/core/timing.ts` (`Timers`, `PLATFORM_TIMERS`). Baselines are recorded by CI's `visual (mac)` job.

## Parent

Idea 11 of `docs/ideas-what-apple-would-do.md` ("Door opens, camera answers"). It follows no open spec and blocks none: it reads the door sensors and the cameras through the providers (ADR 0025), draws in the Home tab's Security card (spec 17, ADR 0026), reuses the camera sheet's stream mount (spec 17), wakes the idle clock through the idle timer (spec 26) and is switched on by one new block of the config (spec 13, ADR 0015). One new ADR: "A door's opening shows its camera: paired in the config, decided by a pure reducer, one stream at a time". To be committed as `docs/specs/32-door-view.md` by a docs-only PR and sliced with `/mattpocock-skills:to-tickets`.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** When the front door opens, the Home tab's Security card glows for under three seconds and its door row turns amber. To see who came in, someone has to walk to the tablet, find the camera's thumbnail (a still that is up to ten seconds old) and tap it. By then the person has left the camera's view. A doorbell screen answers by itself; the panel does not.

**The owner.** The house rule is that the panel monitors and automates nothing, and that nothing is ever triggered by a camera's motion detection. A live stream also costs: every stream is a session on the camera's recorder and work for the tablet, so it must start only for a reason, on a screen that someone can see, and stop by itself.

**The maintainer.** "When a door opens, show a camera for 60 seconds" is a rule about time. Written inside an element it becomes timers and flags that only a browser can test. It must be a pure rule with the clock handed in, as the idle timer's is.

## Solution

The house's admin pairs a door with a camera in the panel's config. From then on, when that door opens, the Home tab's Security card shows the **door view**: the paired camera's thumbnail grows to the width of the card and plays live for 60 seconds, under a line that says why ("Front door opened · Porch live"). Then the card is as it was.

1. The door sensor changes from closed to open. Nothing else starts a door view: not a camera's motion, not a motion sensor, not a door that was already open when the panel loaded.
2. The card glows as it does today, and the camera's place in it becomes the live view, muted, with no playback controls.
3. After 60 seconds (the admin may set 10 to 120) the stream ends and the thumbnails return. The door closing does not end it sooner; the door opening again starts the 60 seconds again.
4. A tap on the live view opens the camera's sheet, as a tap on its thumbnail does, and the door view ends: the sheet has the stream now. A Hide button ends it at once.
5. A tablet showing its idle clock wakes on the Home tab, so the wall tablet answers the door by itself. A panel that someone is using on another tab is not interrupted: the door view is there when they come back to Home within the 60 seconds.

The door view controls nothing, records nothing and sends nothing. Without the config block the panel behaves exactly as before.

## User Stories

1. As a household member, I want the entrance camera to play live on the Home tab when the front door opens, so that I see who came in without touching the tablet.
2. As a household member, I want the live view larger than a thumbnail, so that I can recognise a person from across the room.
3. As a household member, I want one line over the live view naming the door and the camera, so that I know why the card changed.
4. As a household member, I want the card back to normal after 60 seconds, so that the tablet does not stay on a camera all day.
5. As a household member, I want the 60 seconds to start again when the door opens again, so that a second arrival is shown too.
6. As a household member, I want the view to stay when the door closes behind the person, so that I still see them walk in.
7. As a household member, I want a tap on the live view to open the camera's sheet, so that I can keep watching for as long as I like.
8. As a household member, I want a Hide button, so that I can dismiss the view when I already know who it is.
9. As a household member, I want the wall tablet to wake from its idle clock and show Home when the door opens, so that the screen answers the door by itself.
10. As a household member, I want the tablet to return to its idle clock after its usual five minutes, so that waking for the door changes nothing else.
11. As a household member using another tab, I want not to be pulled away from what I am doing, so that a door does not cancel my thermostat change.
12. As a household member, I want the view to be there if I switch to Home within the 60 seconds, so that I can still catch it.
13. As a household member, I want the live view muted, so that the tablet never plays the entrance's sound into the room.
14. As a household member, I want no door view for a door that was already open when the panel loaded or reconnected, so that a refresh does not start a stream.
15. As a household member, I want the newest opening shown when two paired doors open close together, so that the card shows one camera, not two.
16. As a household member, I want the card to only glow, as today, when the paired camera is offline, so that I am not shown a black box.
17. As a household member on a phone, I want the same view in the Home tab's card while the panel is open on Home, so that the phone and the tablet agree.
18. As a household member, I want the thumbnails, the sensor rows and the header of the card to keep working during a door view, so that nothing I know has moved for good.
19. As a French-speaking user, I want the line over the view in French with the house's display names and the right elision ("Porte d'entrée ouverte · Porche en direct"), so that it reads as the rest of the card.
20. As a French-speaking user, I want the Hide button and the screen reader's announcement in French, so that no English word shows.
21. As a keyboard user, I want the live view and the Hide button reachable by Tab in the card's order, so that I can open the sheet or dismiss the view without a pointer.
22. As a keyboard user, I want focus not to move when a door view starts or ends by itself, so that what I was doing is not interrupted; and when I press Hide, I want focus on the camera's thumbnail, so that it is not lost.
23. As a screen-reader user, I want one polite announcement when the view starts ("Front door opened. Porch live."), so that I know the card changed, and none every second after.
24. As a user who asked for reduced motion, I want the view to appear and go without the growing animation, so that the card does not move under my eyes.
25. As the owner, I want a door view started only by the paired door's own sensor, so that the house rule (nothing triggered by a camera) holds by construction.
26. As the owner, I want the pairing written in the config, so that no camera ever goes live for a door I did not name.
27. As the owner, I want the stream to stop by itself after the configured time, so that a camera session never stays open on a wall tablet.
28. As the owner, I want at most one live stream per panel at a time, so that the recorder and the tablet are never asked for two.
29. As the owner, I want no stream started in a browser tab that is hidden, so that a phone with the panel in the background costs nothing.
30. As the owner, I want no stream started on a screen that shows another tab and is in use, so that only a screen showing Home pays for one.
31. As the owner, I want the door view to call no service and write nothing, so that it stays monitoring only.
32. As the owner, I want to set the duration per pairing between 10 and 120 seconds, so that a long driveway can have longer.
33. As an adopter, I want nothing to change when my config has no pairing, so that the panel fits a house with no camera at its door.
34. As an adopter, I want a config error when a pairing names something that is not a door sensor or not a camera, so that I fix the YAML and not the panel.
35. As an adopter, I want a warning, not an error, when a paired entity is not in my house, so that an integration loading late does not break the panel.
36. As an adopter, I want to pair several doors, each with its camera, so that the garage door shows the driveway.
37. As an adopter, I want the pairing documented in the README and the example configuration, so that I can copy it.
38. As a maintainer, I want the rule (which opening starts a view, when it ends) as a pure transition function with the time handed in, so that every case is a unit test with no timer.
39. As a maintainer, I want the timer behind the same seam the idle timer uses, so that the controller is tested without a fake clock.
40. As a maintainer, I want the stream made by the camera sheet's mount function and not by a second one, so that there is one place that knows Home Assistant's player.
41. As a maintainer, I want the door view's state provided once by the shell and read by the card, so that the wake and the card cannot disagree.
42. As a maintainer, I want every existing baseline unchanged, because neither test house has a pairing, so that this spec's visual change is only its own new baselines.

## Implementation Decisions

### The decision this spec records (new ADR)

**A door's opening shows its camera: paired in the config, decided by a pure reducer, one stream at a time.** The consequences the ADR states:

- The trigger is a closed-to-open change of a door sensor the config names. A camera's motion entity is never read by the rule, so the house rule cannot be broken by a later edit of the rule's inputs.
- The view is state of the panel, not of the house: two tablets each decide for themselves, and nothing is written to Home Assistant.
- One stream per panel: the door view and the camera sheet never play together.
- The price: a house must write the pairing; the panel does not guess which camera faces which door from areas or names.

The alternatives the ADR rejects: pairing by area (a door and a camera in the same area are often not the pair: the hall's door, the porch's camera), a Home Assistant automation that tells the panel (an automation, against the house rule, and a second source of truth), and opening the camera sheet by itself (a modal over whatever someone is doing; ADR 0036 keeps modals for interruptions the person asked for).

### The config: one optional list

- The config gains `door_cameras`: one pairing or a list, each `{door, camera, seconds?}`. `door` MUST be a `binary_sensor.` id and `camera` a `camera.` id; `seconds` is a number from 10 to 120, 60 when absent. A wrong shape, prefix or range is a config problem at its path (ADR 0015, parse, don't validate), with a message in both catalogs.
- The resolved config carries `doorCameras: {door, camera, ms}[]`, empty without the block. Two pairings with the same door keep the first, and the config check warns about the second.
- The house check (the function that already warns about the Ask block) warns when a paired door or camera is not among the states. A warning, not an error: the pairing is inert until the entity appears.
- The pairing is not restricted to the door classes the door provider lists: the admin named the sensor, so any `binary_sensor` whose `on` means open is accepted.

### The rule: a pure reducer (State pattern, table form; Gamma et al.)

Prior art is the idle timer's transition table. The rule has no clock, no DOM and no store; every time is an argument.

```ts
type DoorView = {door: string; camera: string; until: number} | null;   // null is rest

type DoorViewEvent =
  | {type: 'opened'; door: string; camera: string; ms: number; since: number; at: number}
  | {type: 'elapsed'; at: number}
  | {type: 'dismissed'}            // Hide, or the camera's sheet opened
  | {type: 'gone'};                // the pairing left the config, or the camera is unavailable

function nextDoorView(state: DoorView, event: DoorViewEvent): DoorView;
```

- `opened` gives `{door, camera, until: at + ms}` from any state (the newest opening wins), unless `at - since >= ms`: an opening older than its own duration (a reconnection that delivers an old change) starts nothing.
- `elapsed` gives rest when `at >= until`, else the same state.
- `dismissed` and `gone` give rest.
- A second pure function finds the openings between two readings: the paired doors that are on now and were off in the previous reading. It is the Home card's existing "newly active" rule narrowed to the paired doors; a door the previous reading did not know, and the first reading, never count.
- A pairing whose camera is unavailable at the opening produces no `opened` event: the card only glows, as today.

### The controller: one per panel, in the shell (reactive controller; Lit docs)

- A Lit reactive controller owns the reducer's state, the previous reading and one timer. It subscribes to the paired doors and cameras only (ADR 0012), so no other entity runs it. Its timer comes through the idle timer's `Timers` seam.
- It lives with the Security feature (the rule is Security's) and the shell instantiates it, as the shell instantiates the Ask watch: the panel has one, whatever tab is shown, because the Home card may not be drawing when the door opens.
- It does not act while the browser tab is hidden: an opening seen then is dropped, not queued.
- On a change of state it asks its host to update and calls an `onStart` hook once per started view.

### The shell: provide the state, wake the idle clock

- The shell provides the door view by a context (ADR 0018), as it provides the daily forecast to elements outside Weather (ADR 0030). The value is the reducer's state; the Home card consumes it. No property is passed down through the Home pane.
- `onStart`: when the idle timer's state is `idle` and This screen's Night window is not on (ADR 0051: at night only a touch wakes an asleep screen), the shell calls the idle timer's `arm()` and then shows the Home tab (in that order: the wake shows This screen's Open on page, and the door's Home must win over it), which is the existing "touch that did not come from the pointer". The table of the idle timer does not change: `idle` + touch is `waking`, then `active` with the five-minute timer running. When the state is `active` the shell does nothing: no tab change, no re-arm.
- The shell tells the controller `dismissed` when the sheet host opens the camera sheet, so the two streams never overlap (the sheet host stays the only owner of which sheet is open, ADR 0021).

### The Home card: the live view in place of the thumbnail

- The card is the `card:security` item of Home's page grid (`src/shell/items.ts`), which an admin may move or remove (spec 40); without it on Home the door view is not drawn, and nothing else changes. While the context holds a view whose camera the card lists, the card draws, above its thumbnails, a live box the width of the card (16:9), the line over it and the Hide button. The camera's own thumbnail is not drawn twice: the row shows the other cameras.
- The stream is mounted by the camera sheet's mount function into a box Lit binds nothing in, and destroyed when the view ends, the card disconnects or the Home pane stops being the shown tab. The mount gains two options, `controls` and `label`, so the door view plays without playback controls; the sheet's behaviour is unchanged.
- The card mounts the stream only while it is on screen: the Home tab shown and the browser tab visible. Switching to Home during a view mounts it for the time left.
- The live box is a button named by the line ("Front door opened · Porch live"); its tap asks the sheet host for the camera sheet, as the thumbnail's does. Hide is a second button and sends `dismissed` through an event the shell hears; focus then goes to the camera's thumbnail.
- One `aria-live="polite"` line is written when a view starts. The box grows with a 200 ms transition (`--motion-expand-ms`, `--motion-standard`) that `prefers-reduced-motion` removes. Under Liquid Glass the box is a well of the glass card (`--shape-well`), black as a camera's stage (`--cam-stage`, a new token), and the Hide button is the kit's `.btn-clear` pill.
- The words are the model's: the Security model gains the door view's line and labels from the display names (ADR 0013), so the element holds no string.

### Layers

Config parsing in the core; the reducer, the openings rule, the controller, the model's words and the card's markup in the Security feature; the context's type and the dismiss event in the UI kit; the instantiation, the provision and the wake in the shell. No provider changes: the door's state and the camera's inputs are already read.

## Testing Decisions

A good test here states behaviour a person or Home Assistant could observe: a door changes state, time passes, the card shows or stops showing a live view. It does not assert a private field or a timer id. The two seams are ADR 0005's.

- **Pure functions (Vitest).** The reducer: every row of its table, the stale opening, the newest-wins case, `elapsed` before and at `until`. The openings rule: first reading, unknown door, already-open door, two doors at once, an unpaired door. The config: each wrong shape and its message, the default and the bounds of `seconds`, the duplicate door, the house check's two warnings. The model's line in English and French with elision. Prior art: the idle timer's table test, the Security `activity` test, the config and config-check tests.
- **The controller (Vitest).** With a fake host, a store handed readings and the `Timers` seam: an opening calls `onStart` once and schedules one timer; the timer's end gives rest; a hidden document drops the opening. Prior art: the idle timer's and the Ask watch's tests.
- **The hass boundary (Playwright, tablet and phone).** A house with a pairing, a door and a porch camera added as Home Assistant adds entities: the door opens and the card shows the live box with its line; 60 seconds on the page's clock later it is gone; an opening before the first draw shows nothing; the tap opens the camera sheet and the box is gone; Hide; an offline camera only glows; an idle tablet wakes on Home; an active tablet on Climate stays on Climate; French; axe finds nothing serious. Prior art: the Home card's glow test and the camera sheet's tests of the Security spec, the idle helpers.
- **Baselines.** New: the Home tab with a door view, tablet and phone, light and dark, English, plus one French tablet; the stream's box is masked, as a camera's snapshot is everywhere. No existing baseline changes, since neither test house has a pairing (the House settings Devices section gains the pairing's list: its baselines may move if the list shows in their viewport, and the PR says so). Baselines are recorded by CI's `visual (mac)` job, not locally.
- Not tested: Home Assistant's own player element and the camera proxy (the harness serves neither; the tests read the box's child and its `src`).

## Out of Scope

- Any trigger other than a paired door sensor: camera motion, person detection, a doorbell button, a motion sensor.
- A banner, pill or sheet on other tabs while someone is using the panel; the door view on the Security tab, in a room view or on the idle clock itself.
- Sound, talk-back, recording, snapshots saved, notifications to phones, and anything that calls a service.
- Guessing the pairing from areas or names.
- Idea 17 (Welcome choreography) and idea 58 (door opens with nobody home), which build on this.

## Further Notes

- The stream is the tablet's most expensive draw. The last ticket is the owner's: watch the wall tablet through a few openings and adjust `seconds`.
- If the household later wants the door on other tabs, the live-activity pill is the place (a pill is not a modal), by a spec of its own.
- The idle clock specs written beside this one (StandBy night mode, Now Playing) change what the idle clock shows; this spec only wakes it, through the idle timer's existing interface, so the three do not depend on each other.
- Confirmed by the owner (2026-11-22): a panel in use on another tab stays silent, always; an idle tablet waking on Home, with the tab kept, is accepted; the default duration is 60 seconds.
