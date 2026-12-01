# Spec 41: Make it yours and the wall tablet. A look that follows the person, your own photo and colour, a paper surface, dark by the sun, your own layout; and for a screen on the wall, sleep settings, kiosk mode and look-only

Parent: [glasshome-parity-plan-2026-11-30.md](../glasshome-parity-plan-2026-11-30.md), phases 4 and 5. Issue: #706.
Recipe: the settings module and the Settings popup (`src/core/settings.ts`, `src/shell/settings-popup.ts`), the appearance (`src/shell/appearance.ts`), the idle timer (`src/shell/idle-timer.ts`, [26 Idle clock](26-idle-clock.md)) and the wallpaper of [30 Design refresh](30-design-refresh.md).
Depends on: the wallpaper and the Blur setting of spec 30 (its A3, landed) for the look; the saved layouts of [40 Arrange and custom pages](40-arrange-and-pages.md) for a person's own layout only; the device kinds of [31](31-device-tiles.md) for the sensitive kinds only. Everything else depends on nothing.
Blocks: [42 Install and settings on screen](42-install-and-settings.md), which opens these settings from its Settings page.
Ships as: the pull requests of "The moves", one per ticket, as minor releases of 3.x.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**A person.** The look is kept in the browser. Someone who chooses dark, large text and the Dawn wallpaper on their phone opens the panel on their tablet and finds none of it. The wallpaper is one of the panel's own or the house picture an admin named in YAML; a person cannot use a photograph of their own, and the accent is the panel's blue.

**A household.** Dark and light follow the device, which on a wall tablet means whatever the tablet was set to on the day it was hung. Nobody can say "dark after sunset".

**A wall tablet.** It shows the idle clock after five minutes, and that is the only choice: not sooner, not later, not black at night in a bedroom, not awake when someone walks in. Home Assistant's sidebar stays one swipe away from a guest's finger, and a child can open the garage from the hall.

**The maintainer.** A setting is a key in `localStorage`. There is no notion of whose it is, so "the person's", "this screen's" and "the house's" cannot be told apart.

## Solution

**The look follows the person.** Theme, design, colour, wallpaper, surface, glass level and text size are saved in the person's Home Assistant profile and are the same on every device they sign in to. The Settings popup gains one switch, **Only on this screen**, for a device that should differ, which is what a wall tablet turns on. An admin MAY save their current look as **the house's look**, which is what a person who has chosen nothing gets.

**Your own photo.** In the Settings popup's wallpaper choices, **Choose a photo** uploads one to Home Assistant; it becomes the wallpaper, blurred and veiled as the house picture is. An admin can make a photo the house's.

**Your own colour.** Beside the swatches, a colour picker: any colour as the accent under Liquid Glass and as the seed under Material, with **From the photo** to take it from the wallpaper. The panel adjusts a colour that would fail contrast and says so.

**Three surfaces.** The Blur choice becomes **Surface**: Glass (live blur), Frosted (the pre-blurred copy) and Paper (opaque, warm, a soft shadow, no blur at all), so a slow tablet has a look chosen on purpose.

**Dark by the sun or by the clock.** The theme gains two choices beside Light, Dark and Auto: **Sunset to sunrise** and **Between two times**.

**Your own layout.** With spec 40's edit mode, a person can arrange a page for themselves alone: the edit bar says **For everyone** or **Just me**. Someone who is not an admin can only choose Just me. **Use the house's** returns to the house's layout.

**This screen.** A new part of the Settings popup, for the device in hand:

- **Sleep after** 1, 2, 5, 10 or 30 minutes, or never.
- **While asleep**: the clock (the idle screen as it is), the panel dimmed, or black.
- **Night**: between two times the screen is black and only a touch wakes it.
- **Wake when someone is near**: one or more presence or motion sensors of the house; never a camera.
- **Open on**: the section or page this screen shows when it wakes or loads.
- **Kiosk**: hide Home Assistant's sidebar on this screen and keep the screen awake.

**Look, don't touch.** An admin names the Home Assistant users whose screens only look: every control is drawn as a well and no command is sent. A second switch hides locks, garage doors, the alarm and cameras from people who are not admins. Both are a courtesy of the interface and the panel says so: Home Assistant gives every user every entity.

## User Stories

A person:

1. As a person, I want the look I chose on my phone on my tablet too, so that I set it once.
2. As a person, I want my choice to appear at once on my other device the next time it opens, with no flash of the old look.
3. As a person, I want "Only on this screen" for a device that should look different.
4. As a person who has chosen nothing, I want the house's look, so that the panel looks intended on day one.
5. As a person, I want "Use the house's look" to drop my choices.
6. As a person, I want my own photograph as the wallpaper, picked from my phone's library.
7. As a person, I want text to stay readable over any photo I choose.
8. As a person, I want to remove my photo and return to the panel's wallpapers.
9. As a person, I want any accent colour, and to be told when the panel adjusted it to stay readable.
10. As a person, I want the accent taken from my photo in one tap.
11. As a person under Material, I want my colour as the seed of the whole palette.
12. As a person with an older tablet, I want a Paper surface that looks designed, not like a fallback.
13. As a person, I want the panel dark from sunset to sunrise, or between the hours I name.
14. As a person who is not an admin, I want to arrange Home for myself without changing it for the family.
15. As a person, I want "Use the house's" on a page I arranged.
16. As a French-speaking person, I want every new setting in French.
17. As a person using a keyboard or a screen reader, I want the colour picker, the upload and the time fields reachable and named.

A household with a wall tablet:

18. As an admin, I want the hall tablet to sleep after one minute and the kitchen one never.
19. As an admin, I want the bedroom tablet black at night, waking only when touched.
20. As an admin, I want the hall tablet to wake when the hall's motion sensor sees someone, and never from a camera.
21. As an admin, I want a tablet to show the clock, a dimmed panel or nothing while asleep.
22. As an admin, I want a tablet to open on its own page each time it wakes.
23. As an admin, I want Home Assistant's sidebar hidden on the wall, and a way back that a guest will not find by accident.
24. As an admin, I want the screen kept awake where the browser allows it, and to be told when it does not.
25. As an admin, I want the guest's and the children's screens to look and not touch.
26. As an admin, I want locks, the garage, the alarm and cameras hidden from people who are not admins.
27. As an admin, I want the panel to tell me plainly that look-only is not security.
28. As a household member on a look-only screen, I want to open a tile's sheet and read its history, and to be told why a tap did nothing.

The owner and the maintainer:

29. As the owner, I want the look I have today kept on every device after the update, with nothing to redo.
30. As the maintainer, I want one pure function that answers "what is the look here", from the device's, the person's and the house's values.
31. As the maintainer, I want every command to pass one guard, so that look-only cannot be forgotten by a new control.
32. As the maintainer, I want the sleep rules in the idle timer's table, tested without a clock.

## Implementation Decisions

### The decisions this spec records (three ADRs)

- **ADR: a look is resolved from three owners.** A device's value, else the person's, else the house's, else the default, per key. The person's look is Home Assistant's frontend user data (`frontend/get_user_data` and `set_user_data`, key `home_panel`), the house's is the system data's `look`, the device's is the browser's storage as today. It records the migration and that the browser keeps a copy of the resolved look to paint the first frame.
- **ADR: sleep and kiosk belong to the device.** They are settings of the browser, never of a person: a person carries one sign-in to the wall tablet and to their phone, and the two must behave differently. It supersedes the fixed five minutes of spec 26.
- **ADR: look-only is a courtesy, enforced at the API client.** The one module that sends service calls refuses them for a look-only user, so no control can forget; it records that this is not access control and what the README must say.

### The look model (core, pure)

- `Look` is the closed set of keys that follow a person: `theme` (`light`, `dark`, `auto`, `sun`, `times`), `darkFrom` and `darkTo` (`HH:MM`, for `times`), `design`, `seed`, `accent` (a hex colour or none), `wallpaper` (a built-in id, `sky`, `house`, or `image:<id>`), `glass`, `glassLevel`, `cards`, `blur` (the surface) and `text`.
- `resolveLook(device: Partial<Look> | null, person: Partial<Look> | null, house: Partial<Look> | null, defaults: Look): Look`, per key, first defined wins. `device` is null unless "Only on this screen" is on.
- `parseLook(raw: unknown): Partial<Look>` is a tolerant reader in the style of the settings module: a bad value is absent, never thrown.
- **The scope** is one new browser setting, `home-panel-scope`: `person` (the default) or `device`.
  - `person`: a choice is written to the person's user data and to the browser's copy; reads resolve person, house, defaults.
  - `device`: a choice is written to the browser only, and the browser's values win.
- **Migration, once per browser**: when the scope has never been stored, the browser's existing values are the person's look if the person has none saved yet (they are written to the user data); if the person already has one, the browser's values are dropped in its favour. Either way the scope becomes `person`. The owner's devices therefore keep today's look: the first one to open sets the person's, and a wall tablet that should differ turns on "Only on this screen".
- **The first frame** is painted from the browser's copy of the last resolved look, then corrected when the user data arrives; a test asserts no change of theme between the two when they agree.
- The settings module keeps its interface (`get`, `set`, `subscribe`); a `LookController` in the shell sits between it and the two remote values, and the `AppearanceController` reads the resolved look as it reads the settings today.

### The API client

- Three methods join the API client (ADR 0014: nothing else calls `callWS`): `getUserData(key)`, `setUserData(key, value)` and `uploadImage(file) → {id}` (a `POST` to Home Assistant's image upload with the user's token through `hass.fetchWithAuth`). The fake `hass` and the harness answer and log all three, as they do the system data.
- The ticket that adds `uploadImage` MUST check, against Home Assistant's source at its pinned version, who may upload (any user or admins only) and the sizes the image is served at, and write both in the pull request. If only admins may upload, a non-admin's "Choose a photo" is not drawn and the house's photo is the only one.
- `PanelSystemData` gains `look?: Partial<Look>`, `look_only?: string[]` (user ids) and `hide_sensitive?: boolean`; a `PanelUserData` type holds `look?` and `layouts?`.

### Photo, colour, surface, dark

- **Photo.** The file is downscaled in the browser to at most 2560 px on its long side and re-encoded (JPEG or WebP, about 0.85) before upload, so a 12-megapixel photo is not stored whole. The wallpaper controller draws `image:<id>` exactly as it draws the house picture: blurred, veiled by the picture's own luminance, with the frosted copy made once. Removing a photo clears the choice; it does not delete the upload from Home Assistant (the panel has no list of who else uses it), and the popup says where uploads live.
- **Accent.** One token, `--accent`, and its on-colour, set on the frame from `accent`. A pure `safeAccent(hex, theme) → {color, adjusted}` moves the lightness until the accent holds 3:1 against the card and its on-colour holds 4.5:1 on it. Under Material the same hex is an eighth seed, `custom`, through the existing scheme builder. **From the photo** is a pure function over the pixels the frost canvas already reads: the most saturated of the dominant hues.
- **Surface.** The `blur` setting keeps its three stored values and gains new names and one new drawing: `live` is Glass, `light` is Frosted, `off` is **Paper**: an opaque card in the theme's warm card colour, a soft two-layer shadow, no rim light, no wash gradient (a tone is a flat tint). Reduce Transparency gives Paper. The Material design has no Surface choice.
- **Dark.** `theme: sun` is dark while Home Assistant's `sun.sun` is `below_horizon` (the store already holds it); `theme: times` is dark from `darkFrom` to `darkTo`, across midnight when `darkFrom` is later, in Home Assistant's time zone. The rule is one pure function of the look, the device's scheme, the sun's state and `now`; a tick at the next boundary redraws. Auto keeps its meaning: the device's own setting.

### A person's own layout

- `PanelUserData.layouts` has the shape of the house's (spec 40). A page's saved layout is the person's when they have one for that page and class, else the house's.
- The edit bar gains a two-way choice, **For everyone** and **Just me**; for someone who is not an admin it shows Just me alone, and a non-admin's hold now enters edit mode. Each edit saves to the owner chosen. Reset this page becomes **Use the house's** when the person's is shown.
- The dock's order and custom pages stay the house's.

### This screen: sleep, night, presence, start page, kiosk

- New browser settings, never a person's: `sleepAfter` (minutes, or `never`; default 5), `asleep` (`clock`, `dim`, `black`; default `clock`), `nightFrom` and `nightTo` (or none), `wakeOn` (a list of entity ids), `openOn` (`last` or a dock key such as `home`, `room:<area_id>`, `page:<id>`), `kiosk` (yes or no).
- **The idle timer's table** takes its delay from the environment instead of a constant, and gains `night` in the environment and a `presence` event: `presence` in `idle` wakes like a touch unless it is night; in `active` it restarts the timer, so a room with people in it does not fall asleep. A phone still never goes idle by itself.
- **While asleep**: `clock` is the idle screen and whatever scene it picks (StandBy and Now Playing, where those specs have landed, are scenes of it); `dim` leaves the panel live under a veil at 70% black with pointer events off until the wake; `black` is a black overlay with nothing on it. During the night window the screen is `black` whatever is chosen.
- **Presence** is a `binary_sensor` of class `motion`, `occupancy` or `presence`. The picker lists the house's, by room, and MUST leave out any that belongs to a device that also has a `camera` entity; the rule is a pure function tested on the full test house. The shell subscribes to the chosen ids only.
- **Open on**: when the panel loads or wakes from idle, the shell shows `openOn` unless it is `last`. A key that no longer exists is `home`.
- **Kiosk** does two things, each reported in the popup with its real state:
  - it asks Home Assistant to hide its sidebar on this browser by dispatching Home Assistant's own `hass-dock-sidebar` event with `always_hidden`, and restores the previous value when turned off. The ticket MUST verify the event's name and values against the frontend's source and MUST NOT reach into Home Assistant's shadow DOM;
  - it holds a screen wake lock (`navigator.wakeLock`), taken again when the page becomes visible. Where the API is missing, which includes every plain `http://` address, the popup says "This browser cannot keep the screen awake here" and points to the Home Assistant app's own keep-awake setting.
- The Settings popup stays reachable in kiosk mode: the gear is the way back.

### Look, don't touch

- `lookOnly(user, data) → boolean` is true when the signed-in user's id is in `look_only`. An admin is never look-only.
- **The guard** is in the API client: `runService` rejects with a `LookOnly` error (a sibling of `StaleReply`) and sends nothing. The command runner turns it into one toast, "This screen only looks", at most once every ten seconds.
- The appearance gains `lookOnly`; the kit's controls that act (the device tile's tap-to-act and slide, the switch, the stepper, the dimmer and the segmented control when it commands) read it through the `AppearanceConsumer` and draw themselves as wells (`aria-disabled`, no raised surface). A tile that opens a sheet still opens it. Edit mode is not offered.
- **Sensitive kinds**: with `hide_sensitive` on, for a user who is not an admin, the entity-kinds provider's lock, garage and gate covers, and alarm entities and the camera tiles are not drawn anywhere and are absent from the library. The attention states of a jammed lock or a triggered alarm still reach the live pill, by name only.
- **Where an admin sets it**: a "People" part of the Settings popup, admins only, lists Home Assistant's users (`config/auth/list`, through the API client; system and inactive users left out) with a Look-only switch each, the Hide sensitive switch, and a sentence: "This changes what the panel shows. It is not a lock: anyone signed in can still reach these devices through Home Assistant."

### Strings

- Keys live under `settings.*` (the look, This screen, People) and `arrange.owner.*`. Every key has its French.

### The moves

The issues are #707 to #723, in the order of the table. D1, D2, D3 and D11 can start today.

| Ticket | What it delivers                                                                                                            | Blocked by | Visible |
| ------ | --------------------------------------------------------------------------------------------------------------------------- | ---------- | ------- |
| D1     | The three ADRs and the glossary words (Look, Scope, This screen, Surface, Paper, Kiosk, Look-only)                          | None       | No      |
| D2     | The look model: `Look`, `parseLook`, `resolveLook` and the migration rule, with table tests                                 | None       | No      |
| D3     | The API client's user data, with the fake `hass`, the harness's log and a `UserDataController`                              | None       | No      |
| D4     | The tracer: the theme and the rest of today's look follow the person; "Only on this screen"; the migration; the first frame | D1, D2, D3 | Yes     |
| D5     | The house's look: an admin saves it, a person returns to it                                                                 | D4         | Yes     |
| D6     | Surface: Glass, Frosted and Paper                                                                                           | D4         | Yes     |
| D7     | Dark from sunset to sunrise, or between two times                                                                           | D4         | Yes     |
| D8     | Your own colour: the picker, the contrast guard, From the photo, the custom seed under Material                             | D4         | Yes     |
| D9     | Your own photo: `uploadImage`, the downscale, the wallpaper choice, the house's photo                                       | D4         | Yes     |
| D10    | A person's own layout: For everyone or Just me, Use the house's                                                             | D3, C8     | Yes     |
| D11    | The idle timer's table with a delay, a night window and presence (pure), and the device settings' keys                      | None       | No      |
| D12    | This screen: Sleep after and While asleep (clock, dim, black)                                                               | D1, D11    | Yes     |
| D13    | Night, and Wake when someone is near, with the picker that leaves cameras out                                               | D12        | Yes     |
| D14    | Open on, and Kiosk: Home Assistant's sidebar hidden and the screen kept awake                                               | D12        | Yes     |
| D15    | Look-only: the guard in the API client, the toast, the kit's controls as wells, and People in the popup                     | D1         | Yes     |
| D16    | Hide sensitive kinds from people who are not admins                                                                         | D15, B4    | Yes     |
| D17    | The README's "Make it yours" and "On a wall" sections, with the courtesy note, and a last accessibility pass of the popup   | D5 to D16  | No      |

D5 to D9 are independent of one another once D4 has landed; D11 to D14 and D15 to D16 are two chains that depend on none of the look tickets.

## Testing Decisions

A good test here reads the look on the screen, the value the panel saved or the call it did not send; it never reads a controller's fields.

- **`resolveLook`, `parseLook`, the migration, the dark rule, `safeAccent`, the photo's accent, the presence filter and `lookOnly` are table tests** in Vitest. Prior art: the tests of `settings.ts`, `appearance-rules.ts` and `frost.ts`.
- **The idle timer's table** gains its rows (every state against `presence`, with and without night; each delay); the existing rows must pass unchanged with the default of five minutes. Prior art: its own test and `test/e2e/idle.spec.ts`.
- **Two screens, through the `hass` seam**: a Playwright test changes the theme in one context, reads the user-data write from the harness's log, opens a second context seeded with that value and sees the theme; a third with "Only on this screen" keeps its own. Prior art: `test/e2e/two-panels.spec.ts` and `settings.spec.ts`.
- **The upload** is tested against the harness's fake endpoint: the file sent is at most 2560 px, the wallpaper becomes `image:<id>`, and `test/e2e/wallpaper-contrast.spec.ts` gains the lightest and darkest made-up photo.
- **Sleep** is tested with the page's clock: asleep at the chosen delay, each of the three asleep modes, black in the night window, a presence state change wakes, the same change at night does not.
- **Kiosk**: the test reads the `hass-dock-sidebar` event the panel dispatched and its restore; the wake lock is a parameter the shell passes, faked in the test, including its absence.
- **Look-only**: a test per kind of control that no service call reaches the mock server, that the toast shows once, and that a sheet still opens; one that an admin in the list is not look-only.
- **Baselines**: the Settings popup's new parts (look, This screen, People), tablet and phone, light and dark, both designs; Home on Paper; Home with a custom accent; Home look-only; the dim and black asleep modes.
- **Accessibility**: axe on each new part of the popup; the colour picker has a text field for the hex value; the time fields are native.
- **One addition to a seam, no new seam**: the `hass` adapter of the harness and the fake `hass` answer user data and the image upload. The wake lock and the sidebar event are browser globals the shell takes as parameters.

## Out of Scope

- True access control per person: it cannot be enforced from a frontend panel (the plan's "Not planned").
- Invites, pairing codes and a login of the panel's own.
- A theme studio beyond accent, wallpaper and surface: corner radius, fonts, sharing a theme.
- A photo per room uploaded from the panel: a room's picture stays Home Assistant's own area picture or the config's (spec 30); spec 42's editor may set it.
- Deleting uploaded images from Home Assistant.
- Hold a tile to open its sheet (the hold is edit mode's, spec 40), the scroll wheel on a computer, cameras in full screen, a talk button and browsing a music library: the plan's remaining phase 5 items, left for their own spec.
- Hiding the header or the dock in kiosk mode; a PIN to leave it.
- A sleep schedule per weekday; dimming the device's backlight (a browser cannot).
- A per-person dock order and per-person custom pages.

## Further Notes

- Decided by the owner on 2026-11-30: v3 is for other houses too. Nothing here may assume a tablet on a wall exists: every "This screen" default is today's behaviour.
- The owner's standing rule that nothing in the house reacts to camera motion is why the presence picker leaves cameras out by construction, not by a default.
- The owner's Home Assistant is opened over plain `http://` on the local network, where browsers offer no wake lock. Kiosk still hides the sidebar there; the keep-awake line will say it cannot, which is the honest state.
- Text size follows the person with the rest. A wall tablet that needs larger text turns on "Only on this screen", which it wants anyway.
- D4 is the tracer because it crosses every part once: the model, the user data, the popup, the appearance and a second screen.
