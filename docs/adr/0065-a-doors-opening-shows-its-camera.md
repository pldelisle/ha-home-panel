# 0065: A door's opening shows its camera: paired in the config, decided by a pure reducer, one stream at a time

Status: accepted (2026-12-04)

## Context

When the front door opens, the Home tab's Security card glows for under three seconds and its door row turns amber; the camera's thumbnail beside it is a still up to ten seconds old. To see who came in, someone has to walk to the tablet and tap the thumbnail, and by then the person has left the camera's view.

Three forces bound the answer. The house rule is that the panel monitors and automates nothing, and that nothing is ever triggered by a camera's motion detection. A live stream is the costliest thing the panel draws: a session on the camera's recorder and work for the tablet, so it must start only for a reason, on a screen someone can see, and stop by itself. And "show a camera for 60 seconds after a door opens" is a rule about time, which written inside an element becomes timers and flags only a browser can test.

The alternatives were to pair a door and a camera by their area, to have a Home Assistant automation tell the panel, and to open the camera's sheet by itself.

## Decision

- **The pairing is written in the config:** `door_cameras`, one `{door, camera, seconds?}` or a list, `door` a `binary_sensor.` id, `camera` a `camera.` id, `seconds` from 10 to 120 (60 by default). A wrong one is a config problem at its path; a paired entity missing from the house is a warning.
- **The rule is a pure reducer with the time handed in** (`nextDoorView`, State in table form): a paired door's closed-to-open change starts a view until `at + ms`, the newest opening wins, an opening older than its own duration starts nothing, and `elapsed`, `dismissed` and `gone` end it. A second pure function finds the openings between two readings of the paired doors.
- **One controller per panel, in the shell**: the Security feature's `DoorViewController` owns the reducer's state, the previous reading and one timer, subscribes to the paired doors and cameras only, and does nothing while the browser tab is hidden. The shell provides its state by a context and, when a view starts on an asleep screen, wakes it on Home through the idle timer (outside the Night window, where only a touch wakes a screen, ADR 0051).
- **The Home card draws it**: the paired camera's live view, mounted by the camera sheet's `mountCameraStream`, the width of the card, under a line that says why. Opening the camera's sheet, by any path, ends the view, so the two streams never play together.

## Consequences

- The trigger is a closed-to-open change of a door sensor the config names. A camera's motion entity is never read by the rule, so the house rule cannot be broken by a later edit of the rule's inputs.
- The view is state of the panel, not of the house: two tablets each decide for themselves, and nothing is written to Home Assistant.
- One stream per panel: the door view and the camera sheet never play together.
- The price: a house must write the pairing; the panel does not guess which camera faces which door from areas or names.
- Every case of the rule is a unit test with no timer; only the mount and the wake need the browser.
- A Home card without the Security card item (an admin removed it, spec 40) shows no door view, while an asleep screen is still woken on Home.

Rejected: pairing by area (a door and a camera in the same area are often not the pair: the hall's door, the porch's camera); a Home Assistant automation that tells the panel (an automation, against the house rule, and a second source of truth); opening the camera's sheet by itself (a modal over whatever someone is doing; ADR 0036 keeps modals for interruptions the person asked for).

## Read

[Spec 32](../specs/32-door-view.md), "The decision this spec records"; Gamma et al., _Design Patterns_, State.
