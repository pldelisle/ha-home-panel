# Glossary

The words the panel and its code use. One word per concept: use it in issues, tests, code and the changelog, and not the words under Avoid. An entry with no Avoid line has no rival word in the sources. Sources: `README.md`, `CHANGELOG.md`, `docs/specs/` and `docs/adr/`.

## The house, as the panel shows it

**Tab** — A button on the tablet's dock or Material's rail, or on the phone's dock or bottom bar, that picks a subject (Home, Lights, Climate and so on). Avoid: page (a Page is something else now, below; and the document's background is "the document" in code, `claimDocument`, never "the page").

**Dock** — The navigation under Liquid Glass, on the tablet and the phone: a glass pill of round, icon-only buttons (the phone's with their names under them) floating at the bottom of the screen, one per section, the open one with the selection fill, the one blue on its icon and a glow (ADR 0043). It is the rail's `<nav>` and tablist drawn differently (`role="tab"`, one tab stop, arrow keys, `aria-controls`); a button's name is its accessible name and its tooltip, and is drawn under the icon on the phone (#1019) and, on a tablet, beside it only in the side column with names, a choice. The tablet's shows every section the house has, and a Rooms entry that opens the Rooms sheet; the phone's shows the four sections of the bar and More. Material keeps its rail and its bar. It replaced the sidebar of ADR 0038; the `home-panel-sidebar` setting is retired and neither read nor changed. Avoid: sidebar, menu, drawer, toolbar.

**Dock menu** — The small menu a hold, a right click or the menu key opens at a dock button outside edit mode, listing that page's dock actions; `<hp-dock-menu>` (spec 50). Not the page menu (Rename, Delete) of a custom page's button in edit mode. Avoid: context menu, quick menu, shortcut menu, long-press menu.

**Dock action** — One entry of a dock menu: a label, an icon and the commands a page's feature already sends (All off, a scene, Pause a speaker), declared by the feature's descriptor (`dockActions`). Avoid: shortcut, quick action (in code), widget.

**Pane** — What a tab shows: the content of one of the thirteen subjects on the tablet's dock. A pane that can be arranged is also a Page, and every pane but Home is to be a Dashboard (below), one ticket at a time (ADR 0047); until a pane's ticket lands, Climate, Energy, Car and the other composed panes are panes and not pages. Avoid: page, for a pane that cannot be arranged (Page, below).

**Page** — What a dock section shows when it can be arranged: Home, Lights, Devices, a room view or a custom page; an ordered list of Items, each with a Size, flowed into columns by the panel (ADR 0045). "Page" was once the word to avoid for a Pane; the two now differ: a pane is the subject's content, a page is a pane (or room view) seen as a list the household can arrange. The document's background is still "the document" in code, never "the page". Avoid: screen, board.

**Item** — One entry on a page: a composed card, a device tile, a room card, a scene, a camera or a sensor's figure, drawn at a Size its kind allows. Avoid: widget, block, cell.

**Size** — How much room an Item takes on a page: Small (one column, one row), Wide (two columns), Large (two columns, two rows) or Full row (every column, the height of its content); a kind of item allows only some of them. Avoid: dimension, span.

**Layout** — A page's saved list of Items and their Sizes, plus the default items the admin removed, kept for each Layout class as the house's, in Home Assistant's system data (ADR 0046); what the panel composes is the default layout, and a saved one is a list of changes against it. Avoid: arrangement, template.

**Layout class** — Which of the three layouts a screen uses: phone, tablet or wide (from 1500 px of width, with six columns); wide uses the tablet's layout until it has its own, and phone never borrows another's. Avoid: breakpoint, form factor.

**Library** — The sheet, opened from edit mode's Add, that lists everything the house has that a page can show, by group (Cards, Rooms, Devices, Scenes, Cameras, Sensors); a tap adds the item at the end of the page. An item already on the page is checked and is not offered again. Removing an item from a page deletes nothing in Home Assistant: it comes back from the library. Avoid: catalogue, store (the Sensor catalog is the Ask sheet's).

**Edit mode** — The state in which an admin arranges a page: its items wobble (a dashed outline under Reduce Motion), each shows a remove badge, a size handle and a menu, and a bar offers Add, Undo, Reset this page and Done. Entered by holding a page for a moment or from the Settings popup; left by Done, Escape, leaving the page or three minutes without a touch. Every change is saved as it is made. Avoid: arrange mode, customise.

**Custom page** — A page an admin adds from the dock in edit mode, with a name and an icon, filled from the library; a dock section like any other, for every screen of the house, up to eight (`page:<id>`). Avoid: dashboard, view.

**Room view** — What a room shows: every tile the panel has for one Home Assistant area, grouped by subject (Lights first; once an admin saves a layout for it, in that layout's order without the subject headings, spec 40), under the room's name and icon. Home's room cards show it, and so does a row of the dock's Rooms sheet on the tablet, of the More sheet on the phone and of Home's chips under Material; the `tab` setting is then `room:<area_id>` (ADR 0039, ADR 0043). A subject takes part through its descriptor's `room` part. Avoid: room page, area tab (a room's own light sheet is a Sheet, and the Lights tab's tile is a Tile).

**Pane header** — The block a pane opens with: a badge in the subject's colour, the title, a line under it; the kit's `<hp-pane-header>`, with the line as a slotted node its pane fills. The summary panes' header (Climate, Weather, Car, Energy, Air) shows on the phone only, since a tablet's pane opens on a detail with its own; Home's shows on a tablet only.

**Dashboard** — A pane or room view drawn as a page: a Header bar across the top, then a page of Items (tiles and cards) flowed by the page grid, with the details in Sheets (ADR 0047, spec 44). Every pane but Home is one, as its ticket lands; a room view is one under the key `room:<area_id>`, a subject's under the feature's own key (`climate`, `car`), and a custom page under `page:<id>`. Its default layout is declared by its descriptor's `dashboard`, and an admin arranges it in edit mode like any Page. Home is not one: it stays the status view. Both designs have it (Liquid Glass on glass, Material on its own surfaces). Avoid: board, canvas, screen; widget for an Item.

**Header bar** — The full-row glass bar a Dashboard opens with (`<hp-header-bar>`, in the kit): the page's badge and name, an optional short sub-line, and on the right a row of Chips and, where the pane has one, its range choice. It is the page's `h1`, it is drawn above the grid and is not an Item, so an admin cannot move or remove it. On a Dashboard it takes in the shell's header row: the clock and Settings stay, the weather and peak-rate chips stay Chips on the panes that do not show them already (`HeaderBarView.covers`; the shell's header row has no car capsule). It replaces the Pane header on a Dashboard. Not the shell's header row (the live pill, the gear and the clock), which Home keeps. Avoid: title bar, banner, toolbar.

**Review** — The tab that tells how the house did over a month or a year (spec 45, ADR 0049): electricity and what it cost, where it went, the weather against normal, the rooms, the heat pump, the car; also the period's document the panel computes from the long-term statistics when the tab is opened, `ReviewMonth` or `ReviewYear`. French: Bilan. Avoid: report, recap, summary (the Summary is its AI-written card).

**Comparison** — What a Review figure is set against: the same month (or year) last year when the statistics reach that far, else the mean of the twelve months before (with at least three known); "about the same" under 3 % for an amount and under 0.3° for a temperature. Every figure says which. Avoid: baseline, delta.

**Observation** — A plain sentence the panel computes from a Review's figures and their Comparisons ("Electricity used in the house: 928 kWh, 21% more than October 2025"), given to the household's AI Task to phrase the Summary; the model calculates nothing, and a text with a number not in the observations is dropped. Avoid: fact, insight.

**Degree day** — A heating degree day: how far a day's mean outside temperature is below 18 °C (65 °F), unweighted; a month's sum says how much heating its weather called for. Avoid: HDD in what a person reads.

**Gas split** — A period's gas divided into heating and hot water with cooking (Review 15): each day's gas fitted against its Degree days, the line's base being hot water and cooking; or the mean daily gas of earlier months with no heating; or no split, said as such. Avoid: baseload (that is the electricity's base load).

**Glitch** — A meter step larger than `review.max_hour_kwh` (25 kWh by default) in one hour (for water, 2000 L or 500 gal): the Review skips that hour and counts it in its About sheet. Not a reset (a sum that drops, read from its new start). Avoid: spike, outlier.

**Anomaly note** — One line the panel draws on a tile, and at the top of the sheet it opens, when yesterday stood out from the series' own Reference days ("Used 3.1 kWh more than usual yesterday."): the water heater, the heating, the rest of the home on Energy, a room's temperature on Climate (spec 37, ADR 0059). Display only: no button, notification, attention pill or Status check; it stays until midnight, and nothing is drawn when nothing stands out. Avoid: alert, warning, insight.

**Comfort range** — The temperature and humidity a room is comfortable within, the same for every room: 19 to 25 °C (66 to 77 °F) and 35 to 60 % unless the config's `comfort:` says otherwise (spec 48). A reading at an end is comfortable. Avoid: target, setpoint (a thermostat's), normal, typical (a Reference day's).

**Comfort headline** — The Climate bar's sub-line: the room furthest outside its Comfort ranges, why and its reading ("Bedroom is humid, 64%"), with how many other rooms are out, or "The house is comfortable." (spec 48, ADR 0073). Not an Anomaly note, which stays on the tile. Avoid: alert, summary, status.

**Climate mark** — A small word on a room's tile on the Climate page: Warmest, Coolest, Most humid, Driest (each on one room, when two or more rooms read and differ), and the thermostat's battery when it is low (spec 48). Avoid: badge (the tile's icon), chip (the bar's), tag.

**Typical day** — What "usual" means for a series: the median of its Reference days, with the median absolute deviation as its spread (`typicalDay`, `src/core/typical.ts`); yesterday stands out when it is far from it both by the modified z-score (3.5) and in plain units. Avoid: average day, normal day, baseline (a Baseline is a screenshot).

**Reference days** — The thirty complete days before the day judged that a Typical day is taken over, less the days with no statistics row and the Hilo challenge days; for heating, only those as cold as the day judged (within 3°). Fewer than fourteen (seven for heating) and nothing is judged. Avoid: baseline, training window.

**Energy rings** — The three concentric rings of Energy's Today tile and its sheet (spec 38, ADR 0063): heating outermost, the water heater, the car's charger innermost, each filling as the day goes against its Goal and lapping itself past 100 %; display only. Avoid: gauges, progress circles, activity rings; the kit's `<hp-ring>` is "the ring" of a pill or a bubble, one ring around an icon.

**Goal** — A ring's: the [Typical day](#typical-day) of its use over its Reference days (seven at least; the car's over its charging days, three at least), derived and never set; under 0.5 kWh there is none. Avoid: target, budget.

**Sheet** — A detail view opened from a pane by tapping a tile or card, such as a room's light sheet; it slides up on a phone and is a narrow panel on a tablet. Avoid: modal, dialog (a dialog is the next term).

**Dialog** — A modal interruption an element owns and opens over everything (ADR 0036): a confirmation before an intentional action, such as Unlock or Start, or an editor holding a draft with Cancel and Save, such as the departure editor. A confirmation is the kit's `<hp-dialog>`, which also hosts a small editor whose owner keeps the draft (`keep-draft`: the backdrop never cancels; `confirm-disabled`: Save waits for a valid draft), such as the page editor. Not a detail view: that is a Sheet. Avoid: alert, popup, modal.

**Tile** — A compact block for one thing, a Dashboard's smallest Item (size `s`, or `w` for a wide one). Either a well that shows a value and does nothing (a weather figure, a total with no chart), or a control that acts: a room on the Lights tab (a device tile: a tap opens its sheet, a slide dims it, the bulb in its corner switches the room), a scene, or a value tile with a chevron that leads to its data. Avoid: row (the sideways dimmer row that tiles replaced).

**Device tile** — The one tile that draws a device (`<hp-device-tile>`, ADR 0044, spec 30): a badge, the kind over the name, the state in large type, a drawn object (one of twenty-one) and a wash that shows the state or the level. It is a button when a tap acts and also a slider when a sideways slide sets a level. A subject passes it a model and never styles it. Avoid: card (a card holds things; a device tile shows one device).

**Well** — The surface that shows a value or a state and does nothing when tapped: flat, no rim, shadow or pointer (`.tile` as a `<div>`). A control is its opposite, raised above the wells (`docs/design.md`, "Three surfaces").

**Control** — Anything a tap acts on inside a card, drawn raised on `--ctl-bg`; a tile that opens something is one (`.tile.tilebtn`, with a chevron). A filled capsule is always a control.

**Card** — A glass surface that groups one subject's content, such as the Home card, a smart-stack card or a live-activity card. On a Dashboard a card is an Item larger than a Tile, with a title row and a body (a curve, a picture, a list): a chart card, a hero card or a row card. A tap on a card opens its Sheet. A Tile shows one thing and a Card holds several, or a drawing. Avoid: tile, for a block that holds a chart or a list; card, for one device (Device tile).

**Room card** — A card for a room with its picture behind it, its name, its readings over the name and capsules along the bottom; a tap opens the room view; `<hp-room-card>` (spec 30, A5). The picture is the config's `rooms[].image`, else the area's picture in Home Assistant, else none, and then the card is glass with the room's icon. Avoid: room tile (a room on the Lights tab is a Tile).

**Playing mark** — The small music note (a speaker in the room is playing) or TV glyph (the room's television is on) in a room card's top-right corner, beside its ›; information only, said in the card's accessible name ("Music playing", "TV on"); Media gives it through its room part (`room.playing`, spec 52). Avoid: badge, now-playing card (that is the smart stack's), capsule, indicator light.

**Status** — A fact the panel reports, written as text with a small coloured dot before it (`.status`, `src/ui/styles/status.css`): the Car's facts, an automation's date and run, Air's ratings, who is home. The dot's tone (ok, warn, bad) adds to the word and never replaces it. Never a filled capsule, which is a button's shape. Avoid: status pill, badge (the pane header's is the icon square). Not the Status checks, the list behind the attention pill.

**Run** — One stored execution of an automation, what a dot of the Today line and a flow card show (`trace/list` row, with its trace once read). Avoid: trace when the person's view is meant, execution, firing.

**Outcome** — How a run ended, one of a closed list: ran, running, stopped (a check of the automation was false), halted (a check among its actions was false), skipped (its mode refused it), failed, ended or unknown (`runOutcome`, ADR 0061). Every surface words the outcome and none reads the trace again. Avoid: status (a fact with a dot, above), result (a step's recorded value in the trace).

**Reason** — Why a run's check was false, in one clause: "Away mode was on", "Office was 21.4°, not below 20°", "it was Saturday" (`checkReason`, ADR 0061); "“<the check>” was not true" when the trace does not say. Avoid: explanation, cause (a missed run's cause is its own word, below).

**Missed run** — A clock-time trigger of an automation that passed today with no run stored at that minute, drawn on the Today line as a hollow dashed dot and listed under "Didn't run" with its cause when the panel can tell (switched off, not active until a time). Claimed only when the stored runs reach back past that time. Avoid: skipped, which is the word for a run its mode refused.

**Range** — How far back a history reaches: Day, Week, Month or Year (`RANGES`, `src/ui/ranges.ts`), or a feature's own such as Energy's Today (since midnight; its last 24 hours is the kit's Day, one word for one period everywhere), chosen with the pane's `<hp-range-tabs>`. A pane has one, at the top, and every card follows it or names its own fixed period; a tile that sets it sets that one. Avoid: period (the recorder's statistics period, one of `5minute`, `hour` and `day`, which a range asks for), span, timeframe.

**Chip** — A small rounded label, in the header (weather, the critical peak, the people), in a Header bar (an icon and a figure: "19.0 °C", "2 heating") or in a sheet (a single bulb, with a check mark when on). A chip is a reading or a choice and never a Tile. Avoid: badge (the rounded square that holds a tile's icon), tag. Not the Pill (the live-activity pill, below).

**Pill** — The glass capsule in the header that stands for something happening or needing a look; under Reduce Transparency it is solid.

**Mercury drop** — The glass material since v1.19.0: almost no tint, a soft inner glow, a 15 px blur and, in Chromium, the `#glass-distortion` filter the shell draws (`lens`). It belongs to the Apple design. Avoid: Liquid Glass.

**Design** — The panel's design language, chosen under Settings and kept per browser; until it is chosen, Material on Android and Liquid Glass elsewhere: **Liquid Glass** (labelled so in the popup and stored as `apple`: glass, the Mercury drop, a wallpaper) or **Material** (Material 3 Expressive: a tonal palette built from a seed, no glass); `design` in the settings, as a `design` attribute on every element and `data-design` on the frame (ADR 0037). Content, words, data and chart colours are the same in both. Avoid: theme (that is Light, Dark or Auto), style, skin.

**Live-activity pill** — The pill shown while something runs: the car charging, the water heater heating or a Hilo challenge. A further activity sits beside it as a small ring, and tapping it opens one card per activity above the Status checks. Avoid: status chip (the "All clear" chip it replaced).

**Attention pill** — The amber pill (red when critical) that appears when a status check has a problem, and opens the Status checks.

**Status checks** — The list of things that need attention, opened from the attention pill or from the live-activity pill's popup. Avoid: status block (removed from the Home card).

**Upkeep** — Home Assistant's own health as the panel shows it to an admin: repairs waiting, updates to install and a backup overdue, three links of the Status checks and one quiet smart-stack card (spec 49). About Home Assistant itself only: never another server, a NAS, the network or a device's firmware. Avoid: home health (the network's health rules, spec 28), system health, maintenance.

**Repair** — An issue Home Assistant raises in Settings, Repairs (`repairs/list_issues`); one the admin ignored does not count. Avoid: issue (the health rules' word, see **Health scope**), alert, problem.

**Update to install** — An `update` entity of Home Assistant's own software (the Supervisor's Core, Operating System, Supervisor and apps; the Marketplace's projects) that is on and not skipped. Avoid: firmware (a device's, spec 28), upgrade.

**Backup overdue** — The backup integration's last successful automatic backup is older than `upkeep.backup_overdue_days` (7 by default) or its next scheduled one is more than three hours late; **Last backup failed** when the last attempt came after the last success. Avoid: backup missing, backup stale.

**Home sentence** — One or two short sentences under the greeting, on Home only, that say how the house is the way a person would: a Lead, then up to three Clauses ("All good. Car reaches 80% by 6:00 am, doors closed, 2 lights on."). Text, not a control; written by rules, never a model; `home_sentence: false` turns it off and gives the greeting's line its attention count back (spec 33, ADR 0058). Avoid: status line, summary, headline.

**Lead** — The Home sentence's first part, from the Status checks: "All good." when nothing needs attention, else the first (critical first) item's own title, and how many others there are. Avoid: headline, verdict.

**Clause** — One rule's phrase about one subject of the house in the Home sentence (a Hilo challenge, the car, the doors, the lights), said only when the house has that subject; the clauses are joined by the locale's list format. Avoid: fragment, segment.

**Morning brief** — The sheet a tablet opens on the first touch that wakes it between 5:00 and noon, once a morning per device: what the day holds (Today: the weather, the temperatures, the car, a Hilo challenge or critical peak, the first events, the sunset) and While you slept; it closes by itself after thirty seconds and controls nothing. Every line is a named rule, never a model; until noon a Morning brief card in the smart stack opens it again; `morning_brief: {enabled: false}` turns it off (spec 34, ADR 0062). Avoid: digest, summary, briefing, good-morning screen.

**While you slept** — The Morning brief's second part: what happened in the Sleep window, each door's openings, who came home or left, the car's finished charge, the water heater's heating and the lowest outside temperature, or "A quiet night. Nothing to report." Avoid: night report, overnight log.

**Sleep window** — The span While you slept covers: from `morning_brief.sleep_from` (22:00 by default) the evening before to the wake, in the house's time zone; `slept` in code. Avoid: night (the lights' mode, and This screen's Night window), overnight.

**Settings popup** — The popup behind the gear in the header: the theme (Dark or Light, and Auto), the design (Liquid Glass or Material), Sleep now, the text size, the glass and its transparency (Apple's only), and the version; for an admin it also opens House settings. Each choice is written to the browser's settings, and the shell applies it; with spec 41 a choice of the Look goes to its Scope's owner instead, the popup gains This screen and, for an admin, People, and it stays reachable in Kiosk mode. Avoid: settings sheet (a sheet is a detail view of a tile), settings dialog.

**House settings** — The full-height sheet, opened from the Settings popup by an admin, where every option of the config is edited on screen in sections (People, The house, Rooms, Sensors and devices by subject, Scenes and modes, Lights, Devices, The smart stack, Names, and one per optional block); a change is saved as it is made and applies at once, every control says what is in force, and its Advanced entry names the Source (spec 42, ADR 0079). Avoid: config editor, options page.

**Source** — Where the options in force come from: saved (the Saved options), YAML (the `panel_custom:` block's `config:`) or none; one at a time, never a mix (ADR 0054). Import, Copy as YAML and Return to YAML move between them.

**Saved options** — The config an admin saved in House settings, kept in Home Assistant's frontend system data under `home_panel_config` as `{version, config}` (ADR 0054). Avoid: stored config, settings (the browser's own choices are the Settings popup's).

**Field descriptor** — One row of the table in `src/core/config-fields.ts` that says how one option is edited: its path, section, kind, label and help (ADR 0055). A test fails when an option of the schema has none.

**Welcome sheet** — The sheet the first admin of a fresh install sees once per house: what the panel found by itself and what it has no source for, each missing line opening House settings at its field.

**Tour** — A short sequence of coach marks over the real panel that shows the gestures, once per person, skippable and replayable from Settings.

**What's new** — The sheet shown once per person after an update, with the changelog's own sentences for the releases since the version that person last saw.

**Diagnostics** — The text Copy diagnostics gives for a bug report: versions, install kind, browser, screen, look, the subjects shown and the config's problems, with no name, entity id, address or option value in it.

**Smart stack** — The cards that follow the moment (a door left open, the car charging overnight, tomorrow's weather), taking turns every 20 seconds with dots for how many there are; it sits beside the idle clock and fills the Home card on a tablet. Red cards stay alone and amber cards come first.

**Idle clock** — The big clock shown after a time without a touch on a tablet (This screen's Sleep after, 5 minutes by default, ADR 0051), or by "Sleep now" in the settings; the smart stack sits beside it, or under it on a portrait screen. It is the `clock` way of being Asleep.

**StandBy** — The idle clock's look while the house is in Night mode: everything on the idle screen in one deep red on black (spec 46, ADR 0060). Only the `clock` way of being Asleep has it. Avoid: night clock, red mode, dark mode, dim mode.

**Idle scene** — What the idle screen lays out at an instant: the clock's scene (the clock, with the stack's card beside it) or the Now Playing scene; `idleScene` picks, StandBy first (spec 47, ADR 0064). Avoid: mode, layout, screensaver, view.

**Now Playing scene** — The idle scene while a speaker plays and This screen's "Now Playing on the idle clock" is on: the cover, the title, the artist and the room over the blurred cover, with the brief clock and only the stack's attention cards (spec 47). Avoid: takeover, music screen, now-playing card (that is the smart stack's card).

**Look** — The closed set of settings that follow a person (spec 41, ADR 0050): the Theme and its dark times, the Design, the seed, the accent, the wallpaper, the glass and its level, the cards, the Surface and the text size. Resolved per key: this screen's (only with "Only on this screen"), else the person's, else the House's look, else the default. Sleep, night, presence, the start page and Kiosk are never part of it. Avoid: theme (one key of it), profile, preferences.

**Scope** — Whose a choice of the Look is: the person's (the default, saved in their Home Assistant profile and the same on every device they sign in to) or the device's, switched by "Only on this screen" in the Settings popup (`home-panel-scope`: `person` or `device`). Avoid: sync, local.

**House's look** — The Look an admin saves for the whole house, in the panel's system data (`look`), which a person who has chosen nothing gets; "Use the house's look" drops a person's choices. Avoid: default look (the default is the panel's own, under the house's).

**Surface** — How cards and tiles are drawn under Liquid Glass, the Blur choice renamed: Glass (live blur), Frosted (a pre-blurred copy of the wallpaper) or Paper (below); stored as `live`, `light` and `off`. Material has no Surface choice. Avoid: blur, for the choice (it is one of three drawings), material.

**Paper** — The Surface with no blur at all: an opaque card in the theme's warm card colour, a soft two-layer shadow, no rim light and no wash gradient; what Reduce Transparency gives, and a look chosen on purpose for a slow tablet. Avoid: fallback, flat mode.

**This screen** — The part of the Settings popup for the device in hand, whose settings are the browser's and never a person's (ADR 0051): Sleep after (1, 2, 5, 10 or 30 minutes, or never), While asleep, the Night window, Wake when someone is near, Open on and Kiosk. Not "Only on this screen", which is the Look's Scope. Avoid: device settings, tablet mode.

**Asleep** — The state of a screen after Sleep after without a touch, drawn one of three ways (`asleep`): `clock` (the Idle clock), `dim` (the panel live under a 70% black veil, not touchable until it wakes) or `black` (nothing). A touch wakes it, and so does a chosen presence sensor outside the Night window. Avoid: screensaver, idle (the idle timer's state name in code).

**Night window** — Two times (`nightFrom`, `nightTo`, across midnight when the first is later) between which an Asleep screen is black whatever was chosen and only a touch wakes it. Not the Night switch of a room's sheet (Adaptive Lighting's sleep mode). Avoid: quiet hours, do not disturb.

**Kiosk** — A This screen setting for a screen on the wall: it asks Home Assistant to hide its sidebar on this browser and holds a screen wake lock where the browser allows one; the gear stays the way back. Avoid: wall mode, lock mode.

**Look-only** — A Home Assistant user an admin names under People, whose screens draw every control as a Well and send no command; enforced by the API client's `runService`, which refuses with `LookOnly` (ADR 0052). An admin is never look-only. A courtesy of the interface, not access control: Home Assistant gives every user every entity. Avoid: read-only, guest mode, locked.

**Sensitive kinds** — Locks, garage and gate covers, the alarm and cameras, which "Hide sensitive" keeps off every page and out of the Library for people who are not admins; their attention states still reach the live pill by name. A courtesy like Look-only. Avoid: private devices, secure devices.

**Arrange** — The act of editing a page in edit mode: ordering its items, sizing them, removing them and adding them from the library, as an admin, for every screen of the house. The Lights tab is arranged this way too: it has no Arrange button, a hold or "Edit this page" enters edit mode, its order is saved as a layout (the old `light_order` is read as one until then), and Reset this page returns to the order by area.

**Linked rooms** — Two rooms whose switch, brightness and colour move together, still drawn as two ordinary tiles that sit side by side and move as one in edit mode; an admin picks the partner under "Linked with" in the room's sheet. Avoid: linked cards.

**Split light areas** — The areas listed under `split_light_areas`, which show one card per light group instead of one card for the whole area.

**Pin** — A sensor named under `pins` in the config and shown as a figure tile, with its name, value and unit, on Home or in the room its `room` names; a numeric sensor with statistics adds a 24-hour sparkline. A pin does not claim its sensor: a subject that shows it as well shows it twice, by choice.

**Auto** — The switch in a room's sheet that hands the room to Adaptive Lighting's schedule; moving a slider by hand takes the room off Auto until it is turned on again.

**Night** — The switch in a room's sheet for Adaptive Lighting's sleep mode; turning Night on turns Auto on, turning Auto off ends Night, and moving a slider by hand ends Night.

**Night mode** — The house-wide entity that is on from bedtime to morning, named `night_mode` under `entities:` (an `input_boolean`, a `switch` or a `binary_sensor`; never a scene, which has no on or off state). While it is on, the idle clock shows as StandBy. Avoid: Night (that word is a room's Adaptive Lighting switch, see **Night**), Night window (this screen's two times, spec 41), sleep mode, bedtime.

**Lights key** — The one key in the Lights bar: All off while any light is on, Back on while every light is off (spec 51). Avoid: all-off button, master switch, toggle all.

**Lights brought back** — The lights Back on turns on: those that turned off within ten minutes of the house going dark (from the recorder), else the config's `lights_key.lights`, else the rooms Adaptive Lighting runs. Avoid: last state, snapshot, restore (a scene's word).

**Used last** — The scene of the Scenes row activated most recently, marked when two or more have run. Avoid: active scene, current scene (Home Assistant keeps no "on" for a scene).

**Who's home** — The people the panel knows (the `people` option), shown as chips in the header and as the Who's home card on the Home tab; it is also a smart-stack card for 30 minutes after someone arrives or leaves.

**Door view** — The live view the Home tab's Security card shows for 60 seconds (a pairing's `seconds`) after a paired door opens: the door's camera, the width of the card, muted and without controls, under one line that says why ("Front door opened · Porch live"); a tap opens the camera's sheet and Hide ends it. Only the paired door's own sensor starts it, never a camera's motion; an asleep screen wakes on Home for it, outside the Night window (spec 32, ADR 0065). Avoid: doorbell, popup, alert, live activity.

**Door pairing** — One `{door, camera, seconds}` row of the config's `door_cameras`: a door sensor and the camera that shows who came through it, for 10 to 120 seconds. The panel never guesses a pairing from areas or names. Avoid: trigger, automation, link (Lights' word).

**Opening** — A `binary_sensor` of class `door`, `window` or `opening` (not `garage_door`) that `comfort.ignore` does not name, judged against the heating of its area (a room's thermostat or the heat pump), or of the whole house when its area has none; Climate's bar says when one stays open longer than the Open time while that heating runs (spec 48). Avoid: door view (spec 32), Door pairing (a door and a camera), leak.

**Open time** — How long an Opening may stay open while its heating runs before the bar says so: `comfort.open_minutes`, else 3, 5 or 10 minutes as the outside is at or under 0 °C, at or under 10 °C, or above (5 when the outside does not read). Avoid: timeout, delay, grace.

**Ask sheet** — The sheet the header's button opens when the config has an `ask` block: a text field, up to three suggested questions and, after a question, one answer; it controls nothing, stores nothing and opens empty every time (spec 29, ADR 0040). Avoid: chat, assistant.

**Sensor catalog** — The list of sensors the panel offers the model with a question: for each a short stable key, a display name, a kind (`binary`, `measure` or `meter`) and a unit, built from the providers' reads and never holding an entity id or a reading. Not the message Catalog. Avoid: entity list, exposure list.

**Plan** — What the model returns for a question, parsed once into a closed type: a form (series, moments, total or unsupported), a sensor key from the sensor catalog, a period and, for moments, a test. The model writes no sentence and computes nothing. Avoid: query, intent.

**Answer** — What the Ask sheet draws for a plan: a chart with its low, high and mean, a list of moments with their count and total, or a single figure with a bar per day, computed by the panel from the recorder, with a line saying what it understood. Avoid: response, result.

**Ask about** — The round button in the head of a sheet that shows a sensor's chart or history, or a long press on a room's or a door's tile, that opens the Ask sheet on that sensor, with a comparison already answered (spec 36, ADR 0057). Avoid: point and ask, explain button, context menu.

**Ask scope** — The one sensor an opening of the Ask sheet is about, named by its chip: a typed question is planned with that sensor alone, and removing the chip returns the sheet to the whole house. Not the Look's Scope. Avoid: context, filter, focus.

**Ask comparison** — The answer of the Ask sheet's `compare` plan: a period's mean or total against the same length before it (to the same hour for a period in progress), or against the usual band, in two sentences the panel words. Not Review's Comparison. Avoid: explanation, insight, anomaly.

**Usual band** — The 10th to the 90th percentile, by nearest rank, of a sensor's daily figures (its daily means, or a meter's daily totals) over the 28 days before a period; none under 14 days with rows (`src/core/usual.ts`). Avoid: normal range, baseline, threshold.

**Full test house** — The made-up house in `test/houses/full.mjs` (plain data, read by the harness and by `fakeHass.fromHouse`) with thermostats, a car and a water heater (the Hilo card stays hidden); it is the default house for tests and baselines. Avoid: fixture (recorded, anonymised data that feeds model tests).

**Bare test house** — `test/houses/bare.mjs`, the same kind of data with almost nothing configured; it proves that a section whose entities are missing is hidden (no Climate or Car tab, no water heater or Hilo card). Avoid: fixture.

**Fixture** — A house in the recorder's format under `test/unit/fixtures/houses/` (states, the three registries and, when asked, statistics), normally recorded from the real Home Assistant and anonymised with the owner's mapping; a model test starts from one with `fakeHass.fromFixture(name)`. The made-up houses of `test/houses/` are not fixtures; `sample.json`, a slice of the full test house written by the recorder from a fake connection so that the loader can be tested, is the one exception. Automation traces in the recorder's `--traces` format (`test/unit/fixtures/traces/`: one automation's config, its `trace/list` rows and a `trace/get` reply per run) are fixtures too; four are recorded from the owner's house and the rest made up in Home Assistant's reply shape for the cases no stored run covers yet, and a made-up one's `source` says so. Avoid: snapshot (the screenshot baselines).

**Household changelog voice** — The way a changelog line is written: plain sentences about what the household sees, as one paragraph.

**Hilo challenge** — A Hilo event that the live-activity pill follows with its phase and a countdown, from pre-heat until recovery ends; the smart stack's Critical peak card also appears for one.

**Pre-heat** — The first phase of a Hilo challenge, before the reduction; the countdown in the pill starts here.

**Recovery** — The last phase of a Hilo challenge, after the reduction; the pill's countdown ends when recovery ends, then shows a check for 10 minutes.

**Heater picture** — The drawing a room's heating tile wears, chosen house-wide by an admin in the Picture row of the room's detail (Baseboard, Convector, Radiator or Thermostat) and saved as `pictures` in the panel's system data; with no choice an electric room is a baseboard, and a room on central heating (its thermostat offers `cool` or `heat_cool`), the whole house and the heat pump are drawn as a thermostat or the heat pump's indoor unit whatever was chosen. Avoid: icon (the badge's glyph), theme.

**Heat pump** — The climate entity named by `entities.heat_pump`, left out of the Climate tab's rooms by default and hidden in a house that has none.

**Departure schedule** — The car's departure times, which the Car pane lists with its controls (see the move order in the programme spec); its times go through the formatters.

**Health rules** — The owner's Prometheus recording rules (`home:scope_state`, `home:attention_age_seconds`) that decide when an area of the house's network or home server is Healthy, Checking, Warning, Unknown, a Problem, Recovering or in Maintenance; the panel shows what they decide, through the bridge package, and never sets a threshold of its own (specs 27 and 28). Avoid: alerts.

**Health scope** — One area the health rules judge (Internet, DNS, Pi-hole, UniFi, Synology, Containers), shown on the Network tab as one of five chips, Synology and Containers together as Home server; an issue is one condition within a scope, named by its stable `issue` id and translated from it. Avoid: category, alert.

**Bridge package** — The example Home Assistant package of `rest` sensors (`examples/packages/home-health.yaml`) that queries Prometheus for the health rules and the network's series, so that the panel reads them as sensors and never calls Prometheus. Avoid: integration (the panel's adapters are providers).

**Integration** — The `home_panel` custom integration in `custom_components/home_panel/`, installed from HACS, which registers the panel in the sidebar and serves its bundle and does nothing else (ADR 0053). It is the only thing the panel calls an integration; the Bridge package and the panel's adapters of other integrations' entities are not (those are Providers). Avoid: add-on, plugin.

**Watched devices** — The devices named under `network.watch` in the panel's config, which the Network tab lists with whether each is online and its link speed. Avoid: favourites.

## The code, as the programme names it

**Shell** — The layer in `src/shell/` and `src/main.js` that is the composition root: it receives `hass` from Home Assistant, feeds the store, and owns the dock, rail, tab bar, sheet host, theme, idle-clock arming, settings popup and header. Also called the imperative shell.

**Feature** — One folder in `src/features/<name>/` for one subject (Weather, Lights, Car and so on), holding a pure model, its Lit elements and its styles; it never imports another feature.

**Model** — A pure, synchronous function `model(states, registries, config, now) → view model` with no DOM and no `hass` methods; `now` is passed in.

**Provider** — An adapter in `src/providers/`, its `read` a pure function, that turns an integration's entities (Environment Canada, Hilo, Hydro-Québec, FordPass, Wallbox, Mila, UniFi Protect, Adaptive Lighting) into the generic inputs a model expects, so a model never matches on an integration's naming. A feature can have several, applied in a declared order (the weather entity, then Environment Canada over it). A reading that two features need is a provider too, named after what it reads (ADR 0025).

**UI kit** — The layer in `src/ui/` of small shared Lit elements and styles: card, tile, pane header, sheet, dial, ring, pill, chip, dimmer slider, chart wrapper and the design tokens.

**Core** — The layer in `src/core/`, the functional core: it imports only itself and npm packages, has no DOM, and is where the only code that touches `hass` lives; whatever it needs from the browser (time zone, locale, storage) it takes as a parameter.

**Store** — The per-element object that holds the current `hass`, the resolved config, the locale and the formatters, and notifies a subscriber only when one of its entity ids has a new state object (reference equality). It is never a singleton. Avoid: state manager.

**API client** — The one core module that sends every WebSocket message and service call the panel makes, with a typed request and reply for each; nothing else in `src/` calls `callWS`, `callService` or `connection.subscribeMessage`; its own method for a service call is `runService`. A read rejects with `StaleReply` if the config changed before the reply came back. `generateData` asks the AI Task entity for data of a given structure and returns the reply's data unparsed; it rejects with `Cancelled`, a sibling of `StaleReply`, when the caller's signal aborts, which only means the panel stopped waiting (Home Assistant cannot cancel the call).

**Catalog** — The set of messages for one language, keyed by message key; the English catalog is the source of keys and the French catalog must have every one, with ICU MessageFormat plurals and placeholders. Avoid: the French map (the rewrite layer's).

**Message key** — The typed, feature-namespaced name of one string, such as `lights.auto`, passed to `t(key, values)`; a missing key is a compile error and a missing French translation is a test failure.

**Formatter** — A date, time or number function built on `Intl` from the user's Home Assistant locale, time zone and 12 or 24-hour and number-format choices.

**House rule** — One of the three deliberate overrides of `Intl` in the formatters: English `am` and `pm`, French time on the hour as `16 h`, and a narrow no-break space as the French thousands separator.

**Display name** — A name given to an entity, area or device after it passes through the display-name resolver: the config's `names:` block first, then the built-in dictionary of room words, then the name as Home Assistant gives it. Names are data, never message keys. Avoid: friendly name (the raw name Home Assistant gives, the last fallback).

**Legacy class** — The `LegacyPanel` class that was `src/home-panel.js`, and the files around it, which the strangler fig replaced; deleted with the guest in #277 (ADR 0035); the lint's footprint line, which counted it, went at the phase 3 gate (#188). Historical.

**Guest** — Historical: the word for the legacy class while the shell hosted it, until #277 (ADR 0035). It was not an element but a renderer that implemented `GuestRenderer` (`src/shell/guest.ts`), which `src/main.js` registered, the shell constructed and drove, and which drew only into its own containers inside the shell's one shadow root. Interface and renderer are gone. Avoid: guest renderer, legacy renderer, the old class.

**Home-card bridge** — The rule (ADR 0024) by which the guest wrote a feature element's tag, and nothing else, into a Home container it still drew, once per draw, and heard only `hp-empty` back. The idle screen's `<hp-smart-stack mode="idle">` was the last use, until spec 26 (#276); gone with the guest (#277). Avoid: the bridge, alone (the bridge package is the Home Assistant YAML package).

**Sheet host** — The shell's one mediator (`SheetHost`, `src/shell/sheet-host.ts`) for which sheet is open, Escape, focus return and where the five detail panels sit. The guest's sheets once registered with it as legacy sheets; now every sheet is opened by its owner's template. Elements ask for a sheet with a `SheetRequestEvent` rather than importing the shell.

**Descriptor** — The data for one of the thirteen subjects in the shell's registry (`src/shell/features.ts`): key, title, icon, colour, whether it sits on the phone's bar, whether this house shows it, and its pane. The rail, the dock, the phone's bar and the panes are drawn from the list.

**Controller** — A Lit reactive controller: an object an element owns that hooks into its lifecycle, such as `StoreController` (subscribes the element to the entity ids it reads), `MediaQueryController`, `IdleTimer` (a state machine: active, idle, waking), the shell's `AppearanceController` and its counterpart in an element, `AppearanceConsumer`, which reflects the appearance on the element as attributes (`compact`, `glass`) its styles can test. Avoid: mixin.

**Theme** — Light or dark, one key of the Look. Set to Dark or Light it holds; on Auto ("Theme Auto") it is exactly the device's own light or dark setting, as it changes; on Sunset to sunrise (`sun`) it is dark while Home Assistant's sun is below the horizon; on Between two times (`times`) it is dark from `darkFrom` to `darkTo`, across midnight, in Home Assistant's time zone (spec 41). Under Auto the sun has no part in it, though it still picks the Sky wallpaper. Not the Auto of a room's lights, which is Adaptive Lighting's. Avoid: mode, skin.

**Appearance** — How the panel looks right now, computed from the resolved Look (spec 41) and the device, as one frozen value the shell's `AppearanceController` replaces whenever anything in it changes and provides by context: dark or light, the glass wallpaper and its density, the text scale and whether it is large text, compact, wide (the panel is 1500 px or more, by its own width and not the window's), narrow, reduced transparency and `live` (a touch in the last minute). A consumer compares it by reference.

**Strangler fig** — The migration shape: rewrite in place, one feature per release, the live panel never going dark, until the legacy class is deleted. After Fowler's Strangler Fig Application.

**Baseline** — A committed reference screenshot in `test/e2e/__screenshots__/`, recorded and compared only inside the pinned Linux arm64 Playwright image, with an exact match. It is the contract of the rewrite: a restructuring pull request must not change one.

**Harness** — `test/e2e/harness.html`, the test's side of the seam: it reads the test house (`test/houses/`) into a `hass`, hands it to `<home-panel>` as Home Assistant does, offers `window.house` helpers (set a state, advance time) and logs service calls and system-data writes to the console. The panel exposes no test-only methods.

**Engine** — The browser engine a test project runs the panel in: Chromium or WebKit (the iPad's and the iPhones'), as Playwright's projects name it (spec 39, ADR 0066). Playwright's Linux WebKit shares Safari's layout, style and script engines and not Apple's compositor, fonts stack or GPU. Avoid: browser, when the engine is meant (the browser floor, ADR 0008, is a list of browsers).

**Quarantine** — The one list of the WebKit tests that fail or flake, each entry naming its engine, spec file, test title, kind and issue (spec 39, ADR 0066). `fails` runs the test and fails the build when it passes again, so the entry is deleted; `flaky` does not run it. The work is done when the list is empty. Avoid: skip list, known failures, ignore list.

**Outage** — A named transform of the full test house, `{name, house, config, recorder}`: what is unavailable, what config it turns on and whether the recorder answers ("the kitchen's lights are unavailable", "the heat pump's cloud is down", "Home Assistant is starting"); the harness and the fake `hass` apply the same one by its name (spec 39, ADR 0067). Not a Fixture: a Fixture is a house recorded from a real Home Assistant, and an outage is made up and never deletes an entity. Avoid: broken house, failure fixture, failure scenario.

**Sweep** — The one generic test that opens every tab of the healthy full house and of each Outage, in English and French, on both screens and in both engines, reads every visible text and fails on Garbage (spec 39, ADR 0067). It asserts what must never be on screen and cannot say what should. Avoid: smoke test, crawl, scan.

**Garbage** — What the Sweep's rules report: `NaN`, `undefined`, `null`, `Infinity` or `[object Object]` shown as a value, a message key shown raw, a visible card with nothing in it and, in French, a text that is an English catalog entry whose French differs. Avoid: junk, glitch (a Glitch is a Review's meter step).

**Seam** — A place where behaviour can be changed without editing the code (Feathers). The panel has two for tests: the `hass` seam and pure functions; a third, a real Home Assistant, is crossed only nightly (ADR 0056). Avoid: boundary.

**Adapter** — What stands behind a port: at the API client, `hass` is the production adapter and the fake `hass` of the unit tests and the harness is the second.

**Humble object** — The Lit element that only forwards what Home Assistant gives it, leaving the logic in the store and the models where Node can test it (Meszaros, Fowler).

**Deep module** — A module with a small interface that hides a lot, such as the store and the API client (Ousterhout); it hides complexity callers need and takes on no policy they would have to configure.
