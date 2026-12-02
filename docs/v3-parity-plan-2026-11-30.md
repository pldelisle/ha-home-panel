# Parity with the reference dashboard: where the panel stands and a plan

Date: 2026-11-30. Compares the panel at 2.24.0 with the reference dashboard and proposes the work, in release-sized phases, to match it
where matching makes sense. The feature ids (G-…) are those of
[reference-feature-list-2026-11-30.md](reference-feature-list-2026-11-30.md), which also says what could not be read (the live
demo and the widget catalog). Nothing here is scheduled: each phase needs the owner's go, then its own spec in `docs/specs/`.

## The short version

The reference dashboard and the panel look alike and are built on opposite ideas.

- **The reference dashboard is a blank canvas.** It ships no opinion about a house: the user places generic widgets on a grid, one entity at
  a time, and a store supplies more. Its strengths are everything around that canvas: the editor, the store, per-person access,
  wall-tablet settings, a two-minute install with no YAML, a demo and a polished site.
- **The panel is a finished house.** It reads the house and composes itself: ten subjects, room views, history on every figure,
  a smart stack and a live-activity pill that follow the moment. A section appears when its entities exist. Its weaknesses are
  the mirror image: nothing can be rearranged except the Lights tab, device kinds it has no subject for do not appear at all,
  and installing it means a zip, a YAML block and a restart.

So parity is not "become a widget platform". It is three things: **cover every kind of device** a house has, **let the
household arrange and style** what the panel composed, and **make it installable and presentable** to a second house. The store,
the sandbox, the accounts, the licence and the Android app are answers to problems the panel does not have, because it lives
inside Home Assistant.

## At a glance

One row per area. **Have**: the panel does it. **Ahead**: the panel does more. **Partly**: some of it. **Missing**: none of it.
**Not needed**: Home Assistant already does it for a panel that lives inside it. The tables under "Feature by feature" give
the detail and the phase that closes each gap.

| Area                                           | Reference                                           | The panel                                                                              | Status     |
| ---------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------- |
| Weather                                        | Forecast, animated widget                           | Forecast, radar, warnings                                                              | Have       |
| Lights                                         | On/off, brightness, colour disc                     | Room tiles, brightness, warmth, Adaptive Lighting, linked rooms; no free colour picker | Partly     |
| Climate                                        | Dial, modes, humidifier, water heater               | Dial, modes, heat pump, heatmaps; no humidifier or water-heater control                | Partly     |
| Energy                                         | Flow, grid, solar and battery                       | Live flow, Sankey, utility peaks and challenges; no solar or battery                   | Partly     |
| Media                                          | Player, album art, music library                    | TV remote, speakers, now playing; no library browsing                                  | Partly     |
| Cameras                                        | Live, talk button, full screen                      | Live view and thumbnails only                                                          | Partly     |
| Rooms, people, scenes                          | Area, Person and Scenes widgets                     | Room views, Who's home, scenes row                                                     | Have       |
| Sensor history                                 | One line or bar chart                               | Day, Week, Month, Year on every figure, but only for sensors the panel knows           | Partly     |
| Calendar and to-do                             | Calendar, week view, to-do list                     | Today card in the smart stack only                                                     | Partly     |
| Locks, blinds, garage, vacuum, alarm, switches | A widget for each                                   | None, apart from the car's lock                                                        | Missing    |
| Car                                            | Community widgets (PRO)                             | A full Car tab                                                                         | Ahead      |
| Automations                                    | Nothing                                             | Flow charts and a timeline                                                             | Ahead      |
| Ask a question                                 | Nothing                                             | The Ask sheet                                                                          | Ahead      |
| Notifications                                  | A notification area                                 | Live-activity pill, attention pill, status checks                                      | Have       |
| Detail sheets                                  | Yes                                                 | Yes                                                                                    | Have       |
| Arrange the screen                             | Hold, drag, resize, anywhere                        | Drag order on the Lights tab only                                                      | Partly     |
| Own dashboards                                 | Any number, with a dock                             | Fixed tabs plus room views                                                             | Partly     |
| TV or monitor layout                           | A 16-column wide layout                             | Phone and tablet only                                                                  | Missing    |
| Themes                                         | Nine themes, five materials                         | Liquid Glass with wallpapers, Material with seven seeds, light and dark                | Have       |
| Theme studio, own photo                        | Yes (PRO to save)                                   | No                                                                                     | Missing    |
| Per-person look                                | Follows the person                                  | Saved per browser                                                                      | Partly     |
| Wall-tablet sleep                              | Delay, night window, dim or black, wake on presence | Idle clock after 5 minutes with the smart stack; no settings                           | Partly     |
| Per-person access                              | Rooms, look only, per dashboard                     | Admin or not                                                                           | Missing    |
| Invites, pairing codes, own login              | Yes                                                 | Home Assistant's users                                                                 | Not needed |
| Install                                        | Two minutes, no YAML                                | Zip, YAML block, restart                                                               | Missing    |
| Settings on screen                             | Everything                                          | Appearance only; the rest is YAML                                                      | Missing    |
| Tour, what's new                               | Yes                                                 | No                                                                                     | Missing    |
| Phone app                                      | An Android app                                      | Home Assistant's iOS and Android apps                                                  | Have       |
| Remote access                                  | VPN, or PRO for a public address                    | Whatever reaches Home Assistant                                                        | Have       |
| Languages                                      | English                                             | English and French                                                                     | Ahead      |
| Offline, accessibility                         | Yes                                                 | Yes, tested in CI                                                                      | Have       |
| Widget store, SDK, sandbox                     | 299 widgets                                         | None, and no third-party code to sandbox                                               | Not needed |
| Demo and website                               | Both                                                | A README                                                                               | Missing    |
| Open source                                    | The app is closed                                   | All MIT                                                                                | Ahead      |

## What the second pass changed

The first version of this plan was written from the site's text. A second pass the same day read the rest of the manual and
opened the live demo and the widget browser (see the feature list). Four things change.

1. **The catalog covers more than the plan assumed.** The 278 community widgets include a vacuum, a lawn mower, an alarm panel,
   a floor plan, calendars, to-do lists, timers, waste collection, a heat pump, a water heater, and network and server health.
   Phase 1's list of device kinds stands, and gains **timers** and **waste collection**; a **floor plan** stays out (see Not
   planned). Three of those the panel already has or has specified: the heat pump, the water heater and the Network tab.
2. **The gap in looks is specific, and smaller than "polish".** What makes the demo read as finished is listed under "What it
   looks like" in the feature list. Against the panel:

   | Trait of the demo                                                      | The panel today                                 | Proposal                                                          |
   | ---------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------- |
   | A rendered picture of the object on each tile (door, lamp, thermostat) | Icons only; a photo of the house and of the car | Phase 4: an illustration per device kind, drawn once as a set     |
   | A photograph of each room behind its card                              | None                                            | Phase 4: a photo per room, with a default set                     |
   | Weather over a landscape photograph, hours as one curve                | A weather card with the house picture           | Sketch it; cheap                                                  |
   | One tile anatomy everywhere: badge, label, name, huge value            | Several tile kinds, by subject                  | For the sketches to settle; touches every baseline                |
   | A tint per kind of thing, as a soft gradient                           | A colour per subject, on the badge              | Sketch it                                                         |
   | Small capsules on a room card for lights, blinds, heat                 | Room views; no summary on a room tile           | Phase 3, with the Home pane                                       |
   | A floating dock of icons                                               | Sidebar, rail or bottom bar                     | Keep: the sidebar is the Apple pattern the panel chose (ADR 0038) |

3. **Editing is more forgiving than drag and drop.** No Save button, Undo on a move, "2 not on Phone" for what a layout lacks, a
   three-minute timeout. Phase 3 should copy the first two and the timeout; with one flowing layout per device class the third
   is not needed.
4. **Their own list of weaknesses is the panel's opening.** No deep configuration, closed source, one author, a paid tier. The
   website should lead with what the panel does that a canvas cannot: it composes itself, it keeps history, it explains the
   house's automations, and it is open.

Also new for phase 5: three sleep choices already match the plan; add the dock's **Hidden** mode as the model for kiosk mode.
For phase 2: a **safe mode** is not needed (no third-party code), but "Copy diagnostics" should work on a phone through the
share sheet, as theirs does.

## Where the panel is already ahead

Worth keeping in view, and worth showing on the website:

| The panel has                                                                       | Reference                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| History behind every figure: Day, Week, Month, Year ranges, heatmaps, statistics    | A sensor widget with a line or bar chart                     |
| Energy as a live power flow and a Sankey, with utility peaks and demand challenges  | Energy flow, grid and balance widgets                        |
| Automations tab: each automation's own traces drawn as a flow chart and a timeline  | Nothing                                                      |
| A car subject: charge sessions, departure times, controls, tire pressure            | Community EV widgets (PRO)                                   |
| Ask: a typed question answered with a chart, through a local AI Task entity         | Nothing advertised                                           |
| Live-activity pill and status checks                                                | A notification area (not read)                               |
| Smart stack: sixteen cards chosen by the moment, on the idle clock and on Home      | A clock while asleep                                         |
| Two design languages, Liquid Glass and Material 3, each in light and dark           | Nine colour themes and five materials on one design language |
| English and French, per user, including device names                                | English; French and Spanish planned for 1.6                  |
| Lives in the Home Assistant sidebar and in the official iOS and Android apps        | A separate port; "ingress will never be supported"           |
| Remote access through whatever reaches Home Assistant, at no extra cost             | VPN or proxy; a public address needs PRO                     |
| Open source (MIT), with every figure computed in the browser from the recorder      | The dashboard app is closed                                  |
| Adaptive Lighting's Auto and Night per room, linked rooms                           | Not seen                                                     |
| Accessibility tested in CI (axe), WAI-ARIA tabs, Reduce Transparency, More Contrast | Screen-reader labels, keyboard focus, reduced motion         |

## Feature by feature

Status: **Have**, **Part** (partly), **Miss** (missing), **N/A** (does not apply to a panel inside Home Assistant).
The Phase column points at the plan below; a dash means no work is proposed.

### Dashboards, layout and editing

| Id   | Reference                  | Panel today                                                                                | Status | Phase |
| ---- | -------------------------- | ------------------------------------------------------------------------------------------ | ------ | ----- |
| G-01 | Everything is a widget     | Fixed subjects that compose themselves; configured in YAML                                 | Miss   | 3, 2  |
| G-02 | Edit mode by long press    | Arrange on the Lights tab only (a button, admins)                                          | Part   | 3     |
| G-03 | Move and resize            | Drag to reorder light tiles; no resize                                                     | Part   | 3     |
| G-04 | Four layouts per dashboard | Phone and tablet layouts, designed by hand; no wide layout for a TV or monitor             | Part   | 3     |
| G-05 | Several dashboards         | Ten tabs and a view per room, all generated; none can be made by the household             | Part   | 3     |
| G-06 | Dock                       | Sidebar (Liquid Glass), rail (Material), bottom bar and More sheet (phone); order is fixed | Part   | 3     |
| G-07 | Swipe between dashboards   | None                                                                                       | Miss   | 3     |
| G-08 | Per-widget settings        | None on screen                                                                             | Miss   | 2, 3  |
| G-09 | Header is a widget         | Fixed header                                                                               | Miss   | —     |
| G-10 | Tile gestures              | Tap, and the bulb on a light tile; sliders live in the sheets. No hold gesture             | Part   | 5     |
| G-11 | Sheets                     | Have, one sheet host, phone and tablet shapes                                              | Have   | —     |
| G-12 | Scroll wheel               | None                                                                                       | Miss   | 5     |
| G-13 | Notification area          | Live-activity pill, attention pill, status checks                                          | Have   | —     |

### Devices

| Id   | Reference                 | Panel today                                                                                                   | Status | Phase |
| ---- | ------------------------- | ------------------------------------------------------------------------------------------------------------- | ------ | ----- |
| G-22 | Light control             | Room tiles, brightness and colour temperature, per-bulb chips, Adaptive Lighting. No free colour (RGB) picker | Part   | 1     |
| G-23 | Climate control           | Dial, modes, heat pump, heatmaps. No humidifier, valve or water-heater control                                | Part   | 1     |
| G-24 | Media                     | TV remote, speakers, now playing with its artwork. No music-library browsing                                  | Part   | 5     |
| G-25 | Cameras                   | Live view and thumbnails. No talk button, no full screen                                                      | Part   | 5     |
| G-26 | Locks, covers, garage     | Only the car's own lock                                                                                       | Miss   | 1     |
| G-27 | Sensors and history       | Have for the sensors a subject knows; an arbitrary sensor cannot be shown                                     | Part   | 1     |
| G-28 | Energy                    | Have and deeper. No solar or home-battery flow                                                                | Part   | 1     |
| G-29 | Weather                   | Have, with radar and warnings                                                                                 | Have   | —     |
| G-30 | Calendar and to-do        | Today card in the smart stack only. No calendar view, no to-do list                                           | Part   | 1     |
| G-31 | Rooms                     | Room views. No room photo                                                                                     | Have   | 4     |
| G-32 | People and scenes         | Have                                                                                                          | Have   | —     |
| G-33 | Picture frame and gallery | A house picture by path in YAML                                                                               | Miss   | 4     |
| G-20 | Other official widgets    | Switch and outlet, fan, alarm panel, vacuum, appliance, batteries, leak sensors: none has a place             | Miss   | 1     |

### Widget platform

| Id        | Reference                    | Panel today                                                                        | Status | Phase     |
| --------- | ---------------------------- | ---------------------------------------------------------------------------------- | ------ | --------- |
| G-40      | Widget store                 | None                                                                               | N/A    | —         |
| G-41–G-43 | Permissions and sandbox      | Not needed: the panel runs no third-party code, and Home Assistant holds the token | N/A    | —         |
| G-44–G-45 | SDK and CLI                  | A feature is one folder and one registry line (ADR 0017), for a contributor        | Part   | 6 (maybe) |
| G-46      | Open ecosystem               | The whole panel is MIT                                                             | Have   | —         |
| G-47      | Docs for LLMs                | `CLAUDE.md`, `CONTEXT.md`, ADRs in the repo; nothing on a site                     | Part   | website   |
| G-34–G-36 | Previews, updates, isolation | An updater script run from Home Assistant; lazy chunks per subject                 | Part   | 2         |

### Look

| Id   | Reference          | Panel today                                                                                               | Status | Phase |
| ---- | ------------------ | --------------------------------------------------------------------------------------------------------- | ------ | ----- |
| G-50 | Nine themes        | Liquid Glass with a set of wallpapers and an automatic Sky; Material with seven colour seeds              | Have   | —     |
| G-51 | Five materials     | Glass with a transparency level, solid cards, Material's flat surfaces                                    | Part   | 4     |
| G-52 | Creator studio     | Settings is a Control Center with swatches; no free accent, tint or corner choice                         | Miss   | 4     |
| G-53 | Own photo          | None as a wallpaper                                                                                       | Miss   | 4     |
| G-54 | Dark on a schedule | Auto follows the device. The sun was removed from the theme on purpose (it still picks the Sky)           | Part   | 4     |
| G-55 | Per-person look    | Kept per browser, so a person's phone and the wall tablet differ, but a person's two devices do not share | Part   | 4     |
| G-56 | Blur switch        | Glass level and Reduce Transparency                                                                       | Have   | —     |
| G-57 | Sharing            | None                                                                                                      | N/A    | —     |
| G-58 | Icon sets          | Own icon set; nine room icons to choose from in YAML                                                      | Part   | 2     |

### People, access and wall tablets

| Id        | Reference                  | Panel today                                                                                        | Status | Phase |
| --------- | -------------------------- | -------------------------------------------------------------------------------------------------- | ------ | ----- |
| G-60      | Roles                      | Home Assistant's admin and user; Arrange and the config card are admin only                        | Part   | 5     |
| G-61      | Access per person          | None of its own. Home Assistant has no per-entity permissions for users                            | Miss   | 5     |
| G-62–G-64 | Invites, pairing, sign-in  | Home Assistant's own users and login                                                               | N/A    | —     |
| G-65–G-66 | Wall tablet sleep and wake | Idle clock after 5 minutes with a drift against burn-in, "Sleep now". No choice of delay, no night | Part   | 5     |
|           |                            | window, no black or dimmed mode, no wake on presence, no kiosk mode hiding Home Assistant's chrome |        |       |
| G-67      | Audit line                 | Home Assistant's logbook names each user, since each signs in as themselves                        | Have   | —     |

### Apps, install, first run

| Id        | Reference                               | Panel today                                                                                           | Status | Phase      |
| --------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------ | ---------- |
| G-70      | Two-minute install                      | Zip into `www/`, a `panel_custom:` block, restart; `?v=` bumped at each update (ADR 0007 defers HACS) | Miss   | 2          |
| G-71      | Android app                             | Home Assistant's own apps on iOS and Android                                                          | Have   | —          |
| G-72      | Remote access                           | Home Assistant's                                                                                      | Have   | —          |
| G-73      | Works offline                           | Have: fonts and libraries ship with the panel, no third-party call                                    | Have   | —          |
| G-74      | Beta channel                            | None                                                                                                  | Miss   | 2          |
| G-75      | Tested devices                          | Safari 26 and current Chrome, Edge, Firefox (ADR 0008). Older iPads and wall displays are excluded    | Part   | —          |
| G-80–G-83 | Welcome, tour, what's new, empty state  | Finds what it can by itself; a config card names mistakes to admins. No tour, no what's new           | Miss   | 2          |
| G-84–G-86 | Accessibility, performance, diagnostics | Have, and tested; the version sits in Settings. No "copy diagnostics"                                 | Have   | 2          |
| G-87      | Languages                               | English and French                                                                                    | Have   | —          |
| G-90–G-94 | Site, manual, demo, community           | A README. The test harness already runs the panel against a made-up house                             | Miss   | 0, website |

## The plan

Seven phases, each a handful of pull requests that ships on its own, in the order proposed. Sizes are in pull requests of the
kind the migration used (one spec or one element each): S is 1 to 3, M is 4 to 8, L is 9 or more. Every phase starts with a spec
and, where it changes a decision on record, an ADR.

Specs written since: phase 1 is [31](specs/31-device-tiles.md), phase 3 is [40](specs/40-arrange-and-pages.md), phases 4 and 5 are [30](specs/30-design-refresh.md) for the look and [41](specs/41-yours-and-wall-tablet.md) for the rest, and phase 2 is [42](specs/42-install-and-settings.md). The owner decided on 2026-11-30 that arranging is order and size, that v3 is for other houses too, and that phase 0 (the public demo) is dropped.

### Phase 0: a public demo (S)

The reference dashboard's best sales tool is "Try the live demo". The panel already has the means: the Playwright harness draws the real
bundle against the full test house with a fake `hass`.

- Build the harness and the made-up house as a static site (GitHub Pages), with a house that changes by itself: the sun moves,
  a car charges, a door opens, so that the pill and the smart stack have something to show.
- A switch for phone and tablet frames, light and dark, Liquid Glass and Material, English and French.
- Services are logged, not sent; a banner says it is a demo.

Why first: it is small, it needs no decision, and the website plan and the sketches both need it.

### Phase 1: every kind of device (L)

The largest real gap for any house but this one. Today a lock, a blind or a robot vacuum has no place in the panel.

- **A generic tile for each missing domain**, drawn by the UI kit and fed by a provider per domain, as the architecture already
  prescribes: `lock`, `cover` (blinds, garage door), `fan`, `switch` and outlets, `vacuum`, `alarm_control_panel`, `humidifier`,
  `water_heater`, `valve`, `timer`, plus read-only tiles for batteries, leak and other binary sensors, and a waste-collection
  card from a calendar. Each with a sheet and history.
- **Where they show**: in the room view of their area (ADR 0039 already has the slot: a subject's `room` part), and in a new
  Devices subject for what has no room. Locks, the garage and the alarm join Security.
- **Sensitive actions confirm**, as Unlock already does for the car (ADR 0036).
- **Lights**: a free colour picker for bulbs that have one.
- **Calendar and to-do**: a Calendar subject (agenda and week) and a to-do sheet on a `todo` entity; the smart stack's Today card
  opens it.
- **Energy**: solar and home battery in the power flow and the Sankey, when their sensors exist.
- **Pin a sensor**: any sensor can be given a tile with its history, by naming it (in YAML now, on screen after phase 2).

The rule that a section shows only when its entities exist keeps this house unchanged.

### Phase 2: install in two minutes, configure on screen (L)

- **A HACS integration** (revisits ADR 0007, whose own condition was "if another house adopts the panel"): a small custom
  integration that registers the panel and serves the bundle with its version, so no `www/` copy, no YAML block and no `?v=`.
  Updates arrive through HACS; pre-releases give a beta channel (G-74). The zip install stays for those who want it.
- **Settings on screen, saved in Home Assistant**: the `config:` block becomes an editor for admins (people, rooms and their
  icons, entities per subject, scenes, the smart stack's reminders, names per language), stored in the integration's storage.
  The parsed config type is already one closed shape (ADR 0015), so the editor is a form over it. YAML keeps working and wins
  nothing: one source at a time, with an import button.
- **First run**: a welcome sheet that says what the panel found and what it could not, in place of the admin-only config card.
- **Tour and What's new**: a short replayable tour of the gestures, and a sheet after an update drawn from the changelog's
  household sentences (the changelog is already written in that voice).
- **Copy diagnostics**: version, browser, design, the subjects shown and the config problems, as text for an issue.

### Phase 3: put everything where you want it (L)

Builds on the estimate of 2026-11-20 for long-press arranging.

- **Edit mode by long press** on any pane (about a second), tiles wobble, Done ends it; Reduce Motion gets a still outline.
  Lights' Arrange button becomes this.
- **Order and size, not free placement**: each tile takes a size (small, wide, large) and tiles flow in order, one layout for
  phones and one for tablets. This keeps the composed look, needs no per-breakpoint bookkeeping by the user, and reuses the
  existing drag controller. A free grid like the reference dashboard's is deliberately not proposed.
- **Hide and show**: any tile, card or whole tab can be hidden per house, and the tab order changed (the sidebar, the rail, the
  phone's bar and what sits under More).
- **Home is yours**: the Home pane's tiles and cards are chosen from everything the panel can draw (any room, any device tile,
  any pinned sensor, a scene row, a camera), which is the panel's version of "build it from widgets".
- **Custom pages**: an admin adds a page to the sidebar, names it, picks an icon and fills it the same way. This covers
  "several dashboards" (G-05) and a page per wall tablet.
- **A wide layout** for a monitor or TV: three or four columns from about 1500 px.
- **Swipe** between neighbouring tabs on a phone.

Layouts are saved in Home Assistant for the house, with a per-user override in phase 4.

### Phase 4: make it yours (M)

- **Your own photo as the wallpaper**, uploaded from Settings through Home Assistant's image upload, dimmed and blurred for
  legibility, with the glass tint sampled from it. A photo per room for the room views and room tiles.
- **A free accent and tint** under Liquid Glass (Material already recolours from a seed): pick any colour, not one of seven.
- **Two more surfaces** beside glass and solid: a frosted (heavier blur, cheaper to draw) and a paper (no blur, soft shadow)
  option, which also gives slow tablets a good-looking fallback. Neon and chalk are not proposed.
- **Appearance that follows the person**: theme, design, wallpaper, text size, start tab and their own tab order are saved in
  the user's Home Assistant profile data, so a person's phone and tablet agree, with "Use the house's" to fall back and a
  per-device override for the wall tablet.
- **Dark on a schedule** as a third choice beside the device's setting: at sunset, or between two times. (The sun was taken out
  of Auto on purpose; this adds it back as an explicit choice, not as the default.)

### Phase 5: the wall tablet and the family (M)

- **Screen settings per device**: sleep after 1, 2, 5, 10 or 30 minutes or never; while asleep the idle clock, a dimmed panel or
  black; a night window where only a touch wakes; wake when a named presence sensor sees someone (never a camera).
- **Kiosk mode**: hide Home Assistant's sidebar and header on a named device or user, and keep the screen awake (Wake Lock).
- **Look, don't touch**: a per-user or per-device setting that draws every control as a well, and a list of sensitive kinds
  (locks, garage, alarm, cameras) hidden from non-admins by default. This is a courtesy in the interface, not security: Home
  Assistant gives every user every entity, and the docs must say so.
- **Gestures**: hold a tile to open its sheet, slide across a light or cover tile to set its level, the scroll wheel on a
  computer.
- **Cameras and media**: full screen, a talk button where the camera has a speaker, browsing a music library.

### Phase 6: other people's tiles (decide later)

A store with a sandbox is the centre of the reference dashboard and would be the wrong centre here. If other houses adopt the panel and ask,
the cheap answer is to **host a Lovelace card in a tile**: Home Assistant already has thousands of custom cards and a way to load
them, and the panel already embeds one (the weather radar). A page from phase 3 could then hold any card. Decide after phase 3,
on evidence.

### Not planned

- A widget store, publisher accounts, a hub, a licence or paid tier (G-40, G-57, G-94).
- A sealed widget runtime (G-43): the panel runs no third-party code.
- Its own server, users, invites, pairing codes and audit log (G-60 to G-64, G-67): Home Assistant's are used.
- Its own Android or iOS app and its own remote access (G-71, G-72): Home Assistant's are used.
- True per-person access control (G-61): it cannot be enforced from a frontend panel. It would need a server-side component and
  would still leave Home Assistant's own app as a side door, as the reference dashboard itself admits.
- A movable header (G-09), Neon and Chalk materials, sharing themes with other homes.
- A floor plan: it needs a drawing of each house and a way to place devices on it, which is a product of its own.
- Support for old tablets (iPadOS 16 and 17): ADR 0008 sets the browser floor; changing it is its own decision.

## Order and dependencies

| Order | Phase                            | Size | Needs                                          | What the household sees                                |
| ----- | -------------------------------- | ---- | ---------------------------------------------- | ------------------------------------------------------ |
| 1     | 0 Public demo                    | S    | nothing                                        | A link to show the panel to anyone                     |
| 2     | 1 Every kind of device           | L    | nothing                                        | Locks, blinds, vacuum, calendar, to-do, solar          |
| 3     | 3 Arrange and custom pages       | L    | phase 1 for a full choice                      | Hold, drag, resize, hide; a page of your own           |
| 4     | 4 Make it yours                  | M    | phase 3 for per-user layout                    | Your photo, your colour, the same look on every device |
| 5     | 5 Wall tablet and family         | M    | nothing                                        | Sleep settings, kiosk mode, look-only screens          |
| 6     | 2 Install and settings on screen | L    | best after 1 and 3, whose options it must edit | No YAML, HACS updates, a tour                          |
| 7     | 6 Other people's tiles           | ?    | phase 3                                        | Any Lovelace card on a page                            |

Phase 2 is numbered second because it is what a second house needs first, and placed late because every earlier phase adds
options its editor must cover; building the editor last builds it once. If the website launches before then, the install
section should say plainly that the panel is configured in YAML today.

## Decisions for the owner

1. **Who is the panel for?** If only this house, phases 0, 3 and 5 are the ones with a daily effect and phases 1 and 2 are mostly
   for others. If it is to be presented to other houses (the website suggests so), phase 1 and phase 2 are what they will ask
   for first.
2. **Arranging: order and size, or a free grid?** The plan proposes order and size. A free grid is closer to the reference dashboard and
   roughly doubles phase 3.
3. **HACS integration**: reopen ADR 0007?
4. **Other people's tiles**: agree to leave a store out, and revisit Lovelace cards after phase 3?
5. **The browser floor**: keep Safari 26 only, knowing that most wall tablets in other houses are older?

## Sources

The feature list and its sources; this repository at 2.24.0 (`README.md`, `CONTEXT.md`, `CHANGELOG.md`, `docs/adr/`,
`docs/specs/`, `src/shell/features.ts`).
