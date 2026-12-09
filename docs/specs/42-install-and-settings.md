# Spec 42: Install and settings on screen. A HACS integration that registers the panel, every option edited on screen and saved in Home Assistant, a welcome, a tour, what's new and diagnostics

Parent: [v3-parity-plan-2026-11-30.md](../v3-parity-plan-2026-11-30.md), phase 2. Issue: #725.
Recipe: [13 Config schema](13-config-schema.md) and [ADR 0015](../adr/0015-parse-dont-validate-config.md) for the config as one closed shape with problems as values; [ADR 0007](../adr/0007-hacs-integration-deferred.md), which this spec reopens; the release workflow and the updater script the README describes.
Depends on: nothing for the integration and the editor. The tour and What's new use the person's user data of [41 Make it yours and the wall tablet](41-yours-and-wall-tablet.md) (its D3). The editor edits whatever options exist when its tickets run, so it is best built after [31](31-device-tiles.md), [40](40-arrange-and-pages.md) and 41 have added theirs.
Blocks: nothing.
Ships as: the pull requests of "The moves", one per ticket, as minor releases of 3.x. The zip install keeps working throughout.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**Someone in another house.** To try the panel they download a zip, unzip it into the right folder over a file share or SSH, paste a block into `configuration.yaml`, restart Home Assistant, and at each update repeat the copy and edit a `?v=` number. To name a sensor or reorder the rooms they write YAML against a reference file and restart again. The reference dashboard installs in two minutes and has no YAML. The owner decided on 2026-11-30 that v3 is for other houses too, which is the condition ADR 0007 set for reopening this.

**An admin of any house.** A misspelled key is reported on a card, which is good, and fixed in a text editor on another machine, which is not. Nothing tells a new household what the panel found by itself, what it could not find, or what changed in an update.

**The maintainer.** A bug report arrives as "it doesn't work on my tablet", with no version, browser or list of what was shown. And nothing tests the panel against a real Home Assistant: a change in Home Assistant's frontend reaches the house before any test sees it (ADR 0007's own third consequence).

## Solution

**Install from HACS.** The repository becomes a HACS integration, `home_panel`. Adding it in Home Assistant (Settings, Devices and services, Add integration, "Home panel") puts the panel in the sidebar: no file copied, no YAML, no `?v=`. HACS announces each release; an update is one tap and a restart. Pre-releases are a beta channel for those who turn it on in HACS. The zip and the `panel_custom:` block stay for those who prefer them.

> **Since ADR 0079 (2026-12-09)** House settings saves a change as it is made: Save, Cancel, the question on leaving a section, the source banner and Import and edit here are gone, a YAML block is edited directly (its first change saves all of it), every control shows the value in force, and the source lives under Advanced. Where this spec says otherwise below, the ADR wins.

**Settings on screen.** An admin opens **House settings** from the gear. Every option the YAML reference lists is there as a field, in sections: People, The house, Rooms, Sensors and devices by subject, Scenes and modes, Lights, Devices, The smart stack, Names, and one section per optional block. An entity is picked from a searchable list, not typed. A mistake is shown at its field as the admin types. **Save** applies at once on every screen, with no restart.

**One source at a time.** The options are either the YAML block or what was saved on screen, never a mix. A house with a YAML block sees its options read-only with one button, **Import and edit here**; after that the saved options are in force and the YAML block may be deleted. **Copy as YAML** gives the saved options back as text, and **Return to YAML** drops them. A house installed from HACS has no YAML and starts on screen.

**Welcome.** The first admin to open a fresh install sees a sheet that says what the panel found (twelve lights in five rooms, three thermostats, a car) and what it has no source for, each with a button that opens the field to fill.

**A tour and What's new.** A short tour of the gestures, shown once per person and replayable from Settings. After an update, once per person, a sheet with the release's own sentences from the changelog.

**Copy diagnostics.** One button in Settings gives the version, the browser, the look, the sections shown and the config's problems as text, with no name, address or entity id in it; on a phone it opens the share sheet.

## User Stories

Installing:

1. As someone in another house, I want to install the panel from HACS and see it in the sidebar, so that I never open a file share.
2. As a HACS user, I want updates announced and installed like any other integration's.
3. As a HACS user, I want the new version to load after the restart without clearing a cache or editing a number.
4. As a cautious user, I want a beta channel I can opt in to.
5. As a user of the zip install, I want it to keep working, and to move to the integration without losing my options.
6. As a user with both the YAML block and the integration, I want to be told plainly which to remove, not a broken sidebar.
7. As an admin, I want to rename the sidebar entry and change its icon from the integration's options.
8. As an admin, I want removing the integration to remove the panel cleanly.

Settings:

9. As an admin, I want every option on screen, so that the YAML reference is not required reading.
10. As an admin, I want to pick an entity from a list filtered to the right kind, with its name and room, so that I do not copy entity ids.
11. As an admin, I want a mistake shown at its field while I type, in my language.
12. As an admin, I want Save to apply on every screen without a restart, and Cancel to discard.
13. As an admin with a YAML block, I want to import it in one tap and keep going on screen.
14. As an admin, I want to copy my options as YAML, as a backup or to return to files.
15. As an admin, I want to reorder rooms by dragging and choose each room's icon and picture.
16. As an admin, I want to add, edit and remove the smart stack's reminders with a time field.
17. As an admin, I want to rename a room or a device per language.
18. As an admin, I want the card that names a config problem to take me to its field.
19. As a household member who is not an admin, I want none of this in my way.
20. As a French-speaking admin, I want every field's label and help in French.
21. As an admin using a keyboard or a screen reader, I want every field labelled, every list reorderable without a drag, and the entity picker to be a proper combobox.

First run and after:

22. As a new household, I want to be told what the panel found by itself, so that I trust it before configuring anything.
23. As a new household, I want what is missing named, with the way to add it one tap away.
24. As a person new to the panel, I want a short tour of the gestures, and to replay it later.
25. As a person, I want to see what an update changed, once, in sentences about what I will see.
26. As a person, I want to dismiss either and never see it again on any of my devices.

The maintainer:

27. As the maintainer, I want a bug report to start from text the panel wrote: version, browser, what was shown.
28. As the maintainer, I want a test to fail when an option has no field in the editor, so that the editor never falls behind the schema.
29. As the maintainer, I want the integration to be as small as it can be, with no option of the panel's in Python.
30. As the maintainer, I want a nightly run against a real Home Assistant, stable and beta, so that a breaking change is seen before a household sees it.
31. As the maintainer, I want one release to publish both the zip and the HACS asset, with one version number everywhere.

## Implementation Decisions

### The decisions this spec records (four ADRs, 0053 to 0056)

- **ADR: the panel ships as a HACS integration.** Supersedes ADR 0007, whose condition (another house) the owner met on 2026-11-30. The integration registers the panel and serves the bundle and does nothing else. The zip install stays supported.
- **ADR: saved options live in the frontend system data; one source at a time.** Not in the integration's storage: the panel already reads and writes system data (admins write, everyone reads), so on-screen settings work for a zip install too, the integration stays without a WebSocket API of its own, and the option schema stays in one language. It records the source rule and why there is no merge.
- **ADR: the editor is drawn from field descriptors beside the schema.** One table describes how each option is edited; a test fails when a schema key has no descriptor. It records the cost (a descriptor per option) and the escape hatch (a section MAY replace the generic form with its own element).
- **ADR: a third seam, a real Home Assistant, nightly.** Amends ADR 0005: the two seams stay the tests' seams; the nightly job crosses a real Home Assistant with the integration installed, to catch what a fake `hass` cannot. It never gates a pull request.

### The integration

- A custom integration at the repository root under `custom_components/home_panel/`, domain `home_panel`, about a hundred lines:
  - a manifest with `config_flow`, the documentation and issue-tracker links, the code owner and the version;
  - a config flow with no fields and a single instance; an options flow with two fields, the sidebar title and icon;
  - on setup, it serves its `frontend/` folder (the built bundle, with its `chunks/` and `fonts/`) at a static path and registers the panel through Home Assistant's `panel_custom` component with the module URL carrying the integration's version as its query, the web component's name, `require_admin` false and an empty `config`;
  - on unload, it removes the panel.
- **Both installs present.** If a panel is already registered at `home-panel` (the YAML block), setup does not overwrite it: it raises a repair issue, "Home panel is installed twice", that says to delete the `panel_custom:` block and restart, and the entry stays in a retry state.
- **No option of the panel's is known to Python.** The integration never reads, validates or stores the panel's config.
- The exact calls (static path registration, panel registration and removal, repairs) and the manifest's required keys MUST be checked against Home Assistant's developer documentation at the minimum version the integration declares; the ticket names the pages read. The minimum Home Assistant version is the oldest that has every call used, and is written in `hacs.json` and the README.
- **Python tooling** is kept apart from the Node tooling: ruff for lint and format, pytest with the Home Assistant custom-component test plugin, one CI job. Nothing in `npm` learns about Python.

### Packaging and release

- `hacs.json` at the root declares a zipped release and its file name. The release workflow, after building `dist/`, also assembles the integration with the bundle copied into its `frontend/` folder and attaches it as a second asset beside `home-panel.zip`; both come from the same build.
- `scripts/sync-version.mjs` writes the version into the manifest as it does into the README and the example.
- The hashed chunk files and the compressed copies ship as they do in the zip; the entry file is the only URL with a version query.
- CI runs Home Assistant's hassfest and HACS's validation on every pull request that touches the integration, `hacs.json` or the release workflow.
- The integration's icon and logo follow whatever Home Assistant requires for a custom integration at that time (checked by the ticket); they are the panel's own mark.
- **Beta channel**: a manually started workflow publishes a GitHub pre-release from a chosen commit with a pre-release version, which HACS offers to those who enabled pre-releases. It does not touch `main`, the changelog or the stable release.

### The nightly job

- A scheduled workflow starts Home Assistant in Docker, once on `stable` and once on `beta`, with the integration mounted and a config entry seeded, a made-up house of template and demo entities, and a long-lived token; Playwright signs in, opens the panel and asserts that Home draws, that one service call reaches Home Assistant and that the system data round-trips.
- A failure opens or updates one issue labelled `needs-triage`; it never blocks a pull request.

### Where the options are saved, and the source rule

- A second system-data key, `home_panel_config`, holds `{version: 1, config: <the config as the schema types it>}`. It is separate from `home_panel` (layouts, the look) so that a large config is not rewritten on every drag.
- `configSource(yamlConfig, saved) → {source: 'saved' | 'yaml' | 'none', config}` is pure: `saved` when the key holds a version the panel knows, else `yaml` when the panel's `config` is not empty, else `none`. The store resolves from that config exactly as today; `checkConfig` and `resolveConfig` do not change.
- The shell reads the key before the first resolve when it can and otherwise resolves from YAML and resolves again when the key arrives; a house with saved options MUST NOT flash its YAML ones.
- **Import** writes the YAML config, pruned of what `checkConfig` reported, as the saved config. **Return to YAML** deletes the key after a confirmation. **Copy as YAML** is a pure emitter for the closed shape (block style, quoted where YAML needs it), tested by parsing its output back.
- Saving re-reads the key first and refuses, with a message, when another admin saved since the editor opened.
- Other screens take a saved change when they next load or their panel is shown again; the saving screen applies it at once.

### The editor

- **Field descriptors** (core, pure data): for each path of the config schema a `{path, section, kind, label, help, ...}`. Kinds: `text`, `number` (with unit, min, max), `yesno`, `choice` (the schema's enum), `entity` (with the domains and device classes allowed), `entities` (a list), `color`, `url`, `time`, `list` (of a sub-descriptor) and `custom` (a named element). Labels and help are message keys.
- **The completeness test** walks the schema and fails for any key with no descriptor, and for any descriptor whose path the schema does not have.
- `formModel(descriptors, draft, problems, t) → sections` is pure: each field with its value, its label and help, and the problems whose path is its own. Problems come from `checkConfig(draft)` on every change, so the editor shows the same sentences as the config card.
- **`<hp-config-form>`** in the UI kit draws a section from the model with the kit's field elements: text and number inputs, the switch, the segmented choice or a native select, a native time field, the colour field, a reorderable list (the drag controller, with Move up and Move down buttons), and **`<hp-entity-picker>`**: a combobox by the WAI-ARIA pattern, filtered by the descriptor's domains, listing display name, room and entity id, searching all three, drawing at most fifty rows at a time.
- **House settings** is a full-height sheet opened from the gear, admins only: a list of sections on the left (a select on a phone), the section's form on the right, a banner at the top naming the source. A section holds a draft: **Save** writes the whole config with that section's changes and **Cancel** restores it; leaving a section with unsaved changes asks.
- Under the YAML source every field is read-only and the banner offers **Import and edit here**.
- Sections with their own element in place of the generic form: **Rooms** (drag to order, the thermostat, the icon grid, the picture, the names per language) and **Reminders** (the smart stack's list with time, title, text, lead). Every other section is the generic form.
- `light_links` is already edited in the light sheet and stays there; the editor shows it read-only with a line saying where to change it.
- The config card on Home gains a link per problem that opens House settings at the field; under the YAML source it keeps today's wording.

### Welcome, tour, What's new

- **Welcome**: a pure `discovery(env) → {found, missing}` from the feature registry: each available subject with a count in words, each unavailable one with the option that would enable it. The sheet shows once per house (a `welcomed` field in the `home_panel` system data, set when an admin closes it), to admins only, and only when the source is `none`. Each missing line has a button that opens House settings at its field.
- **Tour**: a sequence of at most six coach marks over the real panel (the dock, a tile's tap, a tile's slide, the header's pill, the gear, and edit mode's hold where spec 40 has landed and the person may arrange). Shown once per person (a `tour` field in the person's user data, spec 41), skippable at every step, replayable from Settings. It is a pure list of steps filtered by what this screen has; a step whose target is absent is skipped.
- **What's new**: at build time a script writes the last five releases' changelog sections to a small lazy chunk. After an update, once per person (`seen_version` in the user data), a sheet shows the sections newer than the version the person last saw; a person's first visit sets the version and shows nothing. The sentences are the changelog's own, in English, marked `lang="en"` for a French reader.
- None of the three opens over another sheet, a dialog, edit mode or the idle screen; they wait for the next quiet moment, and at most one shows per visit in the order Welcome, What's new, Tour.

### Copy diagnostics

- A pure `diagnostics(env) → string`: the panel's version, Home Assistant's version, the install kind (integration or zip, from the module's URL), the browser's user-agent, the viewport and pixel ratio, the design, theme and surface, the language, each subject and whether it is shown, the config's source and its problems as paths and message keys.
- It MUST NOT contain a person's name, a display name, an entity id, a URL of the house or a value of any option; a test runs it on the full test house and searches the output for every name and id in the house.
- The button is in the Settings popup beside the version: on a device with a share sheet it shares the text, otherwise it copies it and says so with a toast.

### Strings

- Keys live under `houseSettings.*` (one group per section, a label and a help per field), `welcome.*`, `tour.*`, `whatsNew.*` and `diagnostics.*`. Every key has its French. The integration's own strings (the config flow, the repair) are Home Assistant translation files in English and French.

### The moves

The issues are #726 to #744, in the order of the table. E19 is the owner's (`ready-for-human`).

| Ticket | What it delivers                                                                                                                    | Blocked by    | Visible |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------- |
| E1     | The four ADRs (0007 superseded) and the glossary words                                                                              | None          | No      |
| E2     | The integration: manifest, config and options flow, the panel registered and removed, the twice-installed repair, pytest and ruff   | E1            | No      |
| E3     | Packaging: `hacs.json`, the second release asset, the manifest's version synced, hassfest and HACS validation in CI                 | E2            | Yes     |
| E4     | The nightly run against a real Home Assistant, stable and beta                                                                      | E3            | No      |
| E5     | The beta channel: a manual pre-release                                                                                              | E3            | No      |
| E6     | The saved config: the `home_panel_config` key, `configSource`, the YAML emitter, and the store resolving from the source            | E1            | No      |
| E7     | The field descriptors for every option, the completeness test and `formModel`                                                       | None          | No      |
| E8     | The kit's form: `<hp-config-form>`, its fields, the reorderable list and `<hp-entity-picker>`                                       | None          | No      |
| E9     | The tracer: House settings with the People section, the source banner, Import and edit here, problems at the field, Save and Cancel | E6, E7, E8    | Yes     |
| E10    | The house, and Sensors and devices by subject (the `entities` block with pickers by kind, the car)                                  | E9            | Yes     |
| E11    | Rooms: order, thermostat, icon, picture, names                                                                                      | E9            | Yes     |
| E12    | Scenes and modes, Lights, Devices                                                                                                   | E9            | Yes     |
| E13    | The smart stack and its reminders, Names, every remaining block; Copy as YAML and Return to YAML; the config card's links           | E10, E11, E12 | Yes     |
| E14    | The welcome sheet                                                                                                                   | E10           | Yes     |
| E15    | The tour                                                                                                                            | D3            | Yes     |
| E16    | What's new                                                                                                                          | D3            | Yes     |
| E17    | Copy diagnostics                                                                                                                    | None          | Yes     |
| E18    | The README: HACS first, the zip second, moving from one to the other, the configuration reference pointing at House settings        | E3, E13       | No      |
| E19    | The live house (owner): install through HACS as a custom repository, import the options, delete the YAML block, report              | E18           | Yes     |

E2 to E5 (the install), E6 to E13 (the editor) and E14 to E17 are three groups that depend on one another only where the table says. E7, E8 and E17 can start today.

## Testing Decisions

A good test here installs, saves or reads what a household would, and never asserts how the editor keeps its draft.

- **The integration** is tested with pytest and Home Assistant's custom-component test plugin: setup registers a panel at the expected path with the version in its URL; unload removes it; a second panel at the same path raises the repair and does not overwrite; the options flow changes the title. Prior art: none in this repository, so the ticket follows Home Assistant's developer documentation for testing a config flow.
- **hassfest and HACS validation** are the contract for the manifest and the layout; they run in CI and nothing replaces them.
- **The nightly job** is the only test against a real Home Assistant. It asserts little and on purpose: the panel loads, draws Home, sends one call and round-trips system data.
- **`configSource`, the emitter, the descriptors' completeness, `formModel`, `discovery`, the tour's steps and `diagnostics` are table tests** in Vitest. The emitter is tested by parsing its output with a YAML parser (a development dependency) and comparing. Prior art: the config tests of spec 13.
- **The editor is tested through the `hass` seam** in Playwright: seed a YAML config, import, change a field, read the `frontend/set_system_data` write from the harness's log, reload with it and see the panel changed; a wrong value shows its problem at the field and Save is refused; a non-admin has no House settings. Prior art: `test/e2e/config-error.spec.ts`.
- **The entity picker** is tested as a combobox: typing filters, the arrow keys move, Enter picks, Escape closes, and axe passes with it open.
- **Diagnostics** is tested for what it must not contain.
- **Baselines**: House settings (three sections, tablet and phone, light and dark, both designs), the picker open, the welcome sheet on the full and the bare test house, one tour step, What's new.
- **One new seam, a real Home Assistant**, crossed only nightly (the ADR above). Everything else uses the two seams the panel has.

## Out of Scope

- Listing in HACS's default store: the repository is added as a custom repository first; submitting it is the owner's call after E19.
- Any server-side feature in the integration: entities, services, a WebSocket API, storage, access control.
- Merging YAML and saved options, or editing the YAML file from the panel.
- Editing Home Assistant itself: areas, entity names, users, the `panel_custom` block.
- Translating the changelog; a changelog per language.
- A safe mode (the panel runs no third-party code), telemetry of any kind, an update button of the panel's own (HACS has one).
- Per-widget settings beyond what the config has; the look, sleep and layout settings of specs 40 and 41, which are not config options and keep their own places.
- Raising or lowering the browser floor (ADR 0008).
- A documentation website and a public demo (dropped by the owner on 2026-11-30).

## Further Notes

- Decided by the owner on 2026-11-30: v3 is for other houses too, which is what reopens ADR 0007.
- The plan placed saved options in the integration's storage. This spec puts them in the frontend system data instead, so that the editor does not need the integration and the integration needs no API. If a later need calls for server-side validation, the key can move behind the same `configSource`.
- **Still open for the owner, not blocking:** the browser floor. Other houses' wall tablets are often older than Safari 26; ADR 0008 stands until he says otherwise, and the README's install section says so plainly.
- The owner's own house moves last, in E19, because its options live in his private infrastructure repository and every deploy there is his to make.
- The editor is built after the specs that add options so that it is built once; the completeness test is what keeps it whole afterwards: a pull request that adds an option fails until it adds the field.
- The reference dashboard's "Copy diagnostics" works from a phone through the share sheet; so does this one.
