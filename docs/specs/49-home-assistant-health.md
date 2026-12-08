# Spec 49: Home Assistant's own health. Repairs waiting, updates to install and an overdue backup as items of the Status checks, each opening Home Assistant's Settings page, and a quiet Backup overdue card in the smart stack

Parent: none; idea 4 of [origami-ideas-2026-12-07.md](../origami-ideas-2026-12-07.md). Issue: #1040.
Depends on: [spec 22](22-live.md) (the Status checks), [spec 24](24-home.md) (the smart stack) and [spec 42](42-install-and-settings.md) (House settings), all merged. Runs beside [spec 28](28-home-health.md) (#279).
Blocks: nothing.
Ships as: the tickets #1046, #1053, #1060 and #1065, one pull request each; #1066 is the owner's (the live house). ADR: [0070](../adr/0070-upkeep-reads-home-assistants-own-platforms.md).

## Parent

Idea 4 of `docs/origami-ideas-2026-12-07.md` ("Home Assistant's own health", PR #1037). It builds on the header's Status checks (spec 22, `src/features/live/`), the smart stack (spec 24, `src/features/stack/`), the API client (spec 12, `src/core/api.ts`), the entity store (spec 10, `src/core/store.ts`), the providers (ADR 0025) and House settings' field descriptors (spec 42, ADR 0055), all of which exist. It runs beside spec 28 (Home health in the header, #279), which adds the network's health to the same Status checks: the two specs share files but no names, and "Living beside spec 28" below says how. Committed as `docs/specs/49-home-assistant-health.md`, with ADR 0070. Ships as one pull request per ticket, in the order of "The moves".

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

**The household.** Home Assistant tells its admin three things in its own Settings page and nowhere else: a repair is waiting (an integration broke, a deprecated setting must change before the next release), updates are ready to install, and the automatic backup has not run. The person who looks at the panel all day never opens Settings. A repair can sit there for weeks until the release that breaks it arrives; a backup can quietly stop the day a network share filled up, and nobody learns it until the day a backup is needed.

**The owner.** The panel already has the one place where "something needs a look" lives: the header's Status checks, behind the attention pill. Home Assistant's health belongs there, about Home Assistant itself only: never another server, a NAS, the network's equipment or a device's firmware. Repairs are an admin's business and must never show to anyone else.

**The maintainer.** The Status checks are a chain of pure rules over `LiveInputs`, read synchronously from the states (`readLive`). Repairs are not states: they are a websocket list (`repairs/list_issues`) that changes when Home Assistant fires `repairs_issue_registry_updated`. The panel needs one subscription for it, held once per panel and not once per pill, read through the API client like every other message, and a rule over plain data, so the chain stays pure.

## Solution

Home Assistant's own health, called **Upkeep** in the code and the glossary, joins the Status checks as three links of the chain, after the house's own monitoring:

1. **Repairs waiting.** "2 repairs waiting", amber; red when one of them is critical. The line says how long the oldest has waited. Ignored (dismissed) repairs do not count. Shown only to an admin: for anyone else the panel does not even ask Home Assistant for the list.
2. **Updates to install.** "3 updates to install", amber, the line naming up to three ("Home Assistant Core 2026.12.1, Studio Code Server, Home panel"). Only Home Assistant's own software counts: Home Assistant Core, Operating System and Supervisor, the apps (formerly add-ons) and the Marketplace's (formerly HACS) projects. A device's firmware (a gateway, a switch, a light bulb, a NAS) never counts; spec 28 owns the network's firmware. A skipped update does not count. All clear, it says "Home Assistant up to date".
3. **Backup.** "Backup overdue", amber, when the last successful automatic backup is older than a week (an option) or the next scheduled one is more than three hours late; "Last backup failed", amber, when the last attempt came after the last success. The line says when the last good one was. All clear, it says "Backups up to date". A house with no automatic backup set up gets nothing, neither an item nor a phrase.

For an admin, each item is a link to the right page of Home Assistant's Settings: Repairs (`/config/repairs`), Updates (`/config/updates`) and Backups (`/config/backup`), the way the Security page's "Add UniFi Protect" already leads to Home Assistant's own page.

The smart stack gains one quiet card, **Backup overdue**, in the waking hours only, with no tone, so it takes its turn and never pins itself. Repairs and updates do not go to the stack: they are a job for the admin at a screen, not news for the wall.

All three are shown to admins only (see "Who sees it"). The panel switches nothing: it never installs an update, fixes a repair or starts a backup.

## User Stories

1. As the admin, I want the attention pill to turn amber when Home Assistant has a repair waiting, so that I learn about it before the release that breaks it.
2. As the admin, I want the pill red when a repair is critical, so that "Home Assistant cannot start this integration" is not mistaken for a suggestion.
3. As the admin, I want a repair I ignored in Home Assistant to stay out of the panel, so that the panel agrees with Settings, Repairs.
4. As the admin, I want to see how long the oldest repair has waited, so that I can judge whether it can wait for the weekend.
5. As the admin, I want the Status checks to say how many updates are ready and name them, so that I know whether it is Home Assistant itself or a small app.
6. As the admin, I want an update I skipped in Home Assistant to stay out of the count, so that the panel does not nag about a version I chose not to install.
7. As the admin, I want a gateway's or a light bulb's firmware left out, so that the item is about Home Assistant only.
8. As the admin, I want "Backup overdue" when the automatic backup has not succeeded for a week, so that a broken backup is noticed before I need it.
9. As the admin, I want "Last backup failed" when the last attempt failed, so that a full share or an unreachable location is noticed the next morning.
10. As the admin, I want nothing about backups when my house has no automatic backup set up, so that a house that backs up another way is not nagged.
11. As the admin, I want to tap an item and land on the right page of Home Assistant's Settings, so that the fix is one tap away.
12. As the admin, I want "Home Assistant up to date" and "Backups up to date" among the phrases of what is fine, so that I see the checks run.
13. As the admin, I want a quiet "Backup overdue" card in the smart stack during the day, so that the wall reminds me without an alarm.
14. As the admin, I want no backup card at night, so that the bedside or hallway screen stays calm.
15. As a household member who is not an admin, I want none of this, so that my Status checks hold only what I can act on.
16. As a household member who is not an admin, I want the panel never to ask Home Assistant for the repairs, so that admin-only data never reaches my screen.
17. As a French-speaking user, I want every new item, phrase and card in Québec French, so that the header is as good as the rest.
18. As an adopter, I want to turn the whole thing off (`upkeep: {enabled: false}`), so that a panel that only shows the house can stay that way.
19. As an adopter, I want to change how many days make a backup overdue, so that a house that backs up every three days or every month fits.
20. As an adopter whose updates come from another integration, I want to name which integrations count as Home Assistant's software, so that the default fits my install.
21. As an adopter, I want these options in House settings, in English and French, with sensible defaults, so that I never edit YAML for them.
22. As an adopter on Home Assistant Container (no Supervisor), I want the Marketplace's updates and the backups to work, so that the spec is not for Home Assistant OS only.
23. As the owner, I want nothing about another server, a NAS or the network in these items, so that the rule "Home Assistant itself only" holds.
24. As the owner, I want the panel to switch nothing (no install, no fix, no backup), so that the panel stays a monitor.
25. As a maintainer, I want one repairs subscription per panel, held by the shell and handed down by context, so that a second pill does not double the traffic.
26. As a maintainer, I want the repairs read at the API client's edge into the panel's own type, so that no feature parses a wire shape.
27. As a maintainer, I want each new check and the stack card as one named pure rule with its own table test, so that the chains grow by links.
28. As a maintainer, I want the updates and the backup read by one provider from the registries' platforms and translation keys, so that a renamed entity id still works.
29. As a maintainer, I want the full test house to hold a healthy Home Assistant (backup sensors, update entities that are off, no repair), so that every rule has a fixture and only the named baselines change.
30. As a maintainer, I want the test harness and the fake hass to answer `repairs/list_issues` and push `repairs_issue_registry_updated`, so that a test can add a repair and see the pill turn.
31. As a maintainer, I want the work of spec 28 and of this spec to touch the same files without clashing names, so that the two threads rebase in minutes.

## Implementation Decisions

### Fit to the v3 redesign (2026-12-07)

- **The Status checks** are `src/features/live/`: the chain `CHECKS` and `runChecks` in `checks.ts` (eighteen links today, `alarmTriggered` to `securityDigest`), the inputs `LiveInputs`/`readLive` in `inputs.ts`, the subscribed ids `liveIds` in `ids.ts`, the reading `LiveReading` in `reading.ts` (shared by `<hp-live-pill>` and `<hp-status-popup>`), the view model `liveModel` in `model.ts` and the popup's rows in `status-popup.ts` (`row()`, a `div.arow`). The Home sentence (spec 33, `sentence.ts`) leads with the checks' items, so an Upkeep item an admin sees can lead it too; that is intended.
- **The smart stack** is `src/features/stack/`: `RULES` and `stackCards` in `cards.ts`, `readStack`/`StackReading` in `inputs.ts`, `stackIds` in `ids.ts`, drawn by `<hp-smart-stack>` (`smart-stack.ts`) on Home and beside the idle clock.
- **Leaving the panel** for a page of Home Assistant uses the existing pattern: an `<a href="/config/…" target="_top">`, as `src/features/security/camera-card.ts` does for "Add UniFi Protect" (`ADD_PROTECT_URL`). No new navigation path.
- **The API client** (`src/core/api.ts`, ADR 0052's single door, ESLint forbids `callWS` elsewhere) gains the repairs. Subscriptions already go through `connection.subscribeMessage` (`subscribeForecast`, `subscribeTodoItems`, `calendarEvents`), so `PanelHass.connection` stays `Pick<Connection, 'subscribeMessage'>`: the event subscription is the message `{type: 'subscribe_events', event_type: 'repairs_issue_registry_updated'}`.
- **Panel-wide values by context** (`src/ui/contexts.ts`): the shell already provides `forecastContext` (ADR 0030); the repairs follow the same path.
- **House settings** (spec 42, ADR 0055): a new optional block gets its own section in `SECTION_IDS` (`src/core/config-fields.ts`), as `ask`, `climate_station` and `review` did.
- **Docs**: `docs/design.md` gains one line for a Status-checks row that leads to Home Assistant (a trailing chevron); `tokens.css` gains nothing.

### Who sees it

- **Admins only, all three.** Repairs MUST be admin-only (the owner's rule; Home Assistant's Repairs page is an admin page). Updates and backups follow: each item leads to an admin-only Settings page, and none is something a non-admin can act on. For a non-admin the three checks return `null` (no item, no phrase) and the stack card is never made. "Admin" is `store.isAdmin` (`hass.user.is_admin`), read at each reading, so a sign-in change takes effect at once.
- The panel MUST NOT send `repairs/list_issues` or subscribe to `repairs_issue_registry_updated` while the signed-in person is not an admin.

### Repairs: one subscription, held by the shell (the ADR)

- `PanelApi.subscribeRepairs(cb: (issues: RepairIssue[]) => void): Promise<() => void>`: sends `repairs/list_issues`, reads the reply's `issues` into `RepairIssue`s and calls `cb`; then subscribes to `subscribe_events` for `repairs_issue_registry_updated` and, at each event, lists again (a reply older than a newer list is dropped, so the last word wins). The returned function unsubscribes. The reader keeps an issue only when it is not ignored (`ignored !== true` and `dismissed_version` is null or absent).
- `RepairIssue` (exported from `src/core/api.ts`, beside `TodoItem`): `{domain: string; id: string; severity: 'critical' | 'error' | 'warning'; created: number}` (`created` in milliseconds; an unknown severity reads as `warning`).
- `repairsContext` in `src/ui/contexts.ts`: `readonly RepairIssue[] | null`; null means "not read" (not an admin, not yet, or the subscription failed).
- `src/shell/repairs-watch.ts` (new): a reactive controller on `<home-panel>` that subscribes while the store is connected and the person is an admin, lets go when either stops, and sets the context's value. One per panel; the pill, a second pill on a dashboard's header bar and the popup all read the context.
- The rule never sees the wire: `LiveInputs.upkeep.repairs` is the context's list (or null).

**ADR 0070, "Upkeep reads Home Assistant's own platforms, and repairs come through one admin-only subscription held by the shell".** Context: repairs are not states; the Status checks are pure over states; two elements read them; non-admins must not see them; update entities come from many integrations, most of them device firmware. Decision: (1) the API client owns the list-and-subscribe; the shell owns one subscription per panel and hands the list down by context (the same seam as the forecast, ADR 0030), so the chain stays pure; (2) the updates and the backup are found by the entity registry's `platform` (`hassio`, `marketplace`, `hacs` by default; `backup` with its `translation_key`s), never by entity id or by name. Consequences: a renamed entity still counts; a device's firmware never counts; the pill and the popup share one subscription; a non-admin's panel never asks. Rejected: polling `repairs/list_issues` on the pill's twenty-second tick (traffic for every open panel, a twenty-second lag); a subscription inside `LiveReading` (one per element: the pill, the dashboard's pill and the open popup would hold three); counting every `update.*` that is on (the gateway's firmware in the full test house would count, and spec 28 owns it); reading the backup's state through `backup/info` (admin-only websocket, a second subscription, and the sensors already say it).

### Updates and backup: the Upkeep provider

`src/providers/upkeep.ts` (new; header: what it is, the pattern "a specification over the registries and the states, after `unifiNetwork`'s registry reading (ADR 0025)", must not word anything, read the clock or name an entity id):

- `upkeepUpdates(states, registries, config): UpkeepUpdate[] | null` — every `update.*` entity whose registry `platform` is in `config.upkeep.updatePlatforms`, not disabled, with state `on`, and not skipped (`skipped_version` equal to `latest_version` is skipped even if the state says `on`): `{id, title, version, installing}` (`title` from the `title` attribute, else the friendly name; `version` from `latest_version`; `installing` from `in_progress === true`). Null when the house has no update entity of those platforms at all; `[]` when it has some and none waits.
- `upkeepBackup(states, registries): UpkeepBackup | null` — the backup integration's sensors, found by `platform: 'backup'` and `translation_key`: `last_successful_automatic_backup`, `last_attempted_automatic_backup`, `next_scheduled_automatic_backup`, `backup_manager_state` (Home Assistant names them `sensor.backup_last_successful_automatic_backup`, `sensor.backup_last_attempted_automatic_backup`, `sensor.backup_next_scheduled_automatic_backup` and `sensor.backup_backup_manager_state`; the provider never relies on those ids). `{lastSuccess: number | null; lastAttempt: number | null; next: number | null; running: boolean}`; a timestamp that is `unknown`, `unavailable` or not a date is null; `running` is `backup_manager_state === 'create_backup'`. Null when the house has none of the four.
- `upkeepIds(states, registries, config): string[]` — the ids above, for `liveIds` and `stackIds`.
- `backupLate(backup, now, overdueDays): 'overdue' | 'failed' | null` — the one rule both the check and the stack card read (two readers, so it is the provider's): null while `running`, or when both `lastSuccess` and `next` are null (automatic backups not set up); `failed` when `lastAttempt` is after `lastSuccess` (or there is an attempt and no success); `overdue` when `next` is more than three hours in the past, or `lastSuccess` is older than `overdueDays` days minus three hours (Home Assistant's own Backups page allows the same three hours for a daylight-saving shift); else null.

### The checks

Three links appended to `CHECKS` after `securityDigest`, so the existing order and every existing item are unchanged:

| Check           | Not an admin, disabled, or absent | Something waits                                                                                                                                                   | All clear                  |
| --------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `upkeepRepairs` | `null`                            | one item: `crit` when a repair is `critical`, else `warn`; title `live.upkeep.repairs` ({n}), line `live.upkeep.repairsLine` (oldest's age)                       | `{}` (no phrase)           |
| `upkeepUpdates` | `null`                            | one `warn` item: title `live.upkeep.updates` ({n}), line: up to three titles with their version, then `live.upkeep.more` ({n})                                    | `live.upkeep.updatesClear` |
| `upkeepBackup`  | `null`; also `{}` when not set up | one `warn` item: `live.upkeep.backupOverdue` or `live.upkeep.backupFailed`, line `live.upkeep.backupLast` (age of the last success, or `live.upkeep.backupNever`) | `live.upkeep.backupClear`  |

- Keys: `upkeep:repairs`, `upkeep:updates`, `upkeep:backup`.
- An item carries `href` (below) for an admin: `/config/repairs`, `/config/updates`, `/config/backup`.
- `LiveInputs` gains `upkeep: UpkeepInputs | null`: `{admin: boolean; repairs: readonly RepairIssue[] | null; updates: UpkeepUpdate[] | null; backup: UpkeepBackup | null; overdueDays: number}`; null when `upkeep.enabled` is false. `readLive` takes the repairs and the admin flag as a sixth argument (`extra: {repairs, admin}`), which `LiveReading` passes from the context and the store.

### An item that leads to Home Assistant

- `CheckItem` gains `href?: string`: "a page of Home Assistant's own; the row is a link to it, in the top window". Spec 28's #299 adds `go?: {tab}` beside it for the panel's own tabs; the two are separate fields so neither ticket waits for the other.
- `<hp-status-popup>`'s `row()` draws an item with `href` as `<a class="arow" href=… target="_top">` with a trailing `chev` icon, the same look otherwise; an item without stays a `div`. The link's accessible name is the title and the line. Tapping it leaves the panel (Home Assistant's frontend loads the Settings page); no event, no popup bookkeeping.

### The stack card

- `upkeepBackupCard` in `src/features/stack/cards.ts`: for an admin, while `backupLate` is `overdue` or `failed`, from 8:00 to 21:00 (`BACKUP_HOURS`, the house's hours through `fmt.hourNow`), tone `null`, not a filler, icon `clock`, colour `var(--warn)`, label `stack.upkeep.label` ("Backup"), body one `mid` part (`stack.upkeep.overdue` or `stack.upkeep.failed`) and a foot with the last success's age, `go: null` (the stack never leaves the panel; the Status checks item is the way to Settings). Placed in `RULES` after `chargingOvernight`, before `energyToday`.
- `StackInputs` gains `upkeep: {backup: UpkeepBackup | null; overdueDays: number} | null` (null for a non-admin or when disabled); `StackReading` gains `admin: boolean`.

### The config

A new optional block, documented in `README.md` and `examples/configuration.yaml`:

```yaml
upkeep:
  enabled: true # false: no repairs, updates or backup in the Status checks or the stack
  backup_overdue_days: 7 # a backup older than this is overdue (1 to 60)
  update_platforms: [hassio, marketplace, hacs] # the integrations whose updates are Home Assistant's own
```

Resolved as `config.upkeep: {enabled: boolean; backupOverdueDays: number; updatePlatforms: string[]}` with those defaults. House settings gains the section `upkeep` with three fields (`yesno`, `number` 1 to 60 in days, and a list of text), words under `houseSettings.section.upkeep` and `houseSettings.upkeep.*`.

### The test houses and the harness

- The full test house (`test/houses/full.mjs`) gains a healthy Home Assistant: the backup integration's four sensors (`platform: 'backup'`, their `translation_key`s, one "Backup" device; last success and last attempt 20 hours ago, the next at 4:45 tomorrow, the manager `idle`), and three update entities that are `off`: `update.home_assistant_core_update` and `update.studio_code_server_update` (`platform: 'hassio'`) and `update.home_panel_update` (`platform: 'marketplace'`), each with `title`, `installed_version`, `latest_version` and `skipped_version: null`. The UniFi firmware already there (`update.gateway_firmware`, `on`) is the fixture that proves firmware is left out. The house gains `repairs: []`. The bare house has none of it.
- `test/houses/read.mjs` answers `repairs/list_issues` with `{issues: house.repairs ?? []}`.
- `test/e2e/harness.html` keeps the list in a variable, answers `repairs/list_issues` from it, and gains `window.house.repairs(issues)`, which replaces the list and calls every live `subscribe_events` subscription for `repairs_issue_registry_updated` with an event, as Home Assistant does.
- `test/unit/fake-hass.ts`'s `defaultReplies` answers `repairs/list_issues` with `{issues: []}`.

### Living beside spec 28 (#279, #298–#302, PR #1036)

No name is shared: this spec's words are **Upkeep** (`upkeep*`, `live.upkeep.*`, `stack.upkeep.*`, `upkeep:`), spec 28's are **Home health** (`homeHealth`, `live.check.health.*`, `stack.internet*`). The shared files and how to rebase:

| File                                                                                         | Spec 28                                                                                 | This spec                                                   | On rebase                                                                                         |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `src/features/live/checks.ts`                                                                | #298: four checks and `unifiDeviceOffline` after `wallboxOffline`; #299: `CheckItem.go` | three checks after `securityDigest`; `CheckItem.href`       | keep both: their links stay after `wallboxOffline`, ours stay last; `go` and `href` both optional |
| `src/features/live/inputs.ts`, `ids.ts`                                                      | `health`, `unifi`; `healthIds`, `unifiDeviceStateIds`                                   | `upkeep`; `upkeepIds`; `readLive`'s sixth argument          | keep both fields and both id spreads; spec 28 adds no argument                                    |
| `src/features/live/status-popup.ts` `row()`                                                  | #299: an item with `go` is a `<button>`                                                 | an item with `href` is an `<a target="_top">`               | three branches: `href` → link, `go` → button, else `div`; one shared chevron rule                 |
| `src/features/stack/cards.ts`, `inputs.ts`, `ids.ts`                                         | #301 internet cards high in `RULES`, #302 a filler near the end                         | one rule after `chargingOvernight`                          | keep both; order: theirs where they say, ours after `chargingOvernight`                           |
| `src/core/i18n/en.ts`, `fr.ts`                                                               | `network.*`, `live.check.health.*`, `stack.internet*`                                   | `live.upkeep.*`, `stack.upkeep.*`, `houseSettings.upkeep.*` | different blocks; keep both                                                                       |
| `test/houses/full.mjs`                                                                       | PR #1036: the bridge's five sensors before `export const {states…}`                     | the Home Assistant block at the same place                  | keep both blocks, ours after the bridge's                                                         |
| `test/unit/features/live/checks.test.ts`                                                     | the health tables                                                                       | the upkeep tables                                           | separate `describe` blocks                                                                        |
| baselines `status-checks-tablet-light-en`, `live-popup-*` (`test/e2e/visual/states.spec.ts`) | #298 re-records for four clear phrases                                                  | HA health 3 re-records for two clear phrases                | whichever lands second re-records them once more, after rebase, and says so in its pull request   |

The e2e specs are separate files (`test/e2e/home-health.spec.ts` for spec 28, `test/e2e/upkeep.spec.ts` here).

### Strings

About twenty keys, in English and Québec French: `live.upkeep.repairs`, `.repairsLine`, `.updates`, `.updateLine`, `.more`, `.updatesClear`, `.backupOverdue`, `.backupFailed`, `.backupLast`, `.backupNever`, `.backupClear`, `.openSettings` (the link's description for screen readers); `stack.upkeep.label`, `.overdue`, `.failed`, `.foot`; `houseSettings.section.upkeep` and the three fields' `label`/`help`.

### Performance, by construction

- One `repairs/list_issues` at connection and one per `repairs_issue_registry_updated` event, for an admin only; nothing on the twenty-second tick.
- The pill's subscription grows by the Upkeep provider's ids (four sensors and the platforms' update entities, a handful), not every `update.*`.

### The moves

| Ticket            | What it delivers                                                                                                                       | Blocked by     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| #1043 HA health 1 | The spec file, ADR 0070 and the glossary                                                                                               | nothing        |
| #1046 HA health 2 | The repairs at the API client, the shell's one admin-only subscription, the context, the harness and fake hass                         | #1043          |
| #1053 HA health 3 | The Upkeep provider, the config block and its House settings section, the three checks, the full house's Home Assistant, the baselines | #1046          |
| #1060 HA health 4 | An item that opens Home Assistant's Settings page: `CheckItem.href` and the popup's row as a link                                      | #1053          |
| #1065 HA health 5 | The quiet "Backup overdue" card in the smart stack                                                                                     | #1053          |
| #1066 HA health 6 | The owner's live check                                                                                                                 | #1046 to #1065 |

## Testing Decisions

A good test states what a person sees (an admin with two repairs sees "2 repairs waiting"; a non-admin sees nothing and the panel asked nothing) and never how the element does it. The two seams of ADR 0005:

- **Pure functions (Vitest).** The repairs reader in `test/unit/api.test.ts` (ignored and dismissed dropped, an unknown severity, `created` in milliseconds, a relist on the event, an older reply dropped); `test/unit/providers/upkeep.test.ts` at 100 percent statements (each platform, a firmware update left out, a skipped one, a disabled one, the four sensors found by translation key under another id, `unknown` and `unavailable`, `backupLate` at known instants: 6 days 22 hours and 7 days 1 hour after the last success, next 2 and 4 hours late, a failed attempt, running, not set up); `checks.test.ts` (each check's table: non-admin null, disabled null, absent null, waiting, clear; the full house reads "Home Assistant up to date" and "Backups up to date" with the UniFi firmware on); `cards.test.ts` (the card at 7:59, 8:00, 20:59 and 21:00, for a non-admin, not set up); `config.test.ts` and `config-fields.test.ts` (defaults, range, the section).
- **The hass boundary (Playwright over the harness).** `test/e2e/upkeep.spec.ts`: an admin's panel lists the repairs once and subscribes once (`window.house.asked('repairs/list_issues')`, `window.house.subscribed('subscribe_events')`); `window.house.repairs([...])` turns the pill amber, a critical one red; an ignored one does not; `?admin=0` (fixture `admin: false`) sends no `repairs/list_issues` and shows none of the three; an update set `on` through `setState` shows the updates item; the link's `href` and `target`; axe on the open popup.
- **Baselines.** Re-recorded once, as a deliberate change named in the pull request (HA health 3): the full house's `status-checks-tablet-light-en` and `live-popup-*` for the two new phrases, and any House settings shot that lists the sections. New: `status-checks-upkeep-*` (a repair, two updates and an overdue backup; tablet and phone, light and dark, English and French) in HA health 4, once the rows are links. Every bare-house baseline and every idle-stack baseline MUST stay identical (the full house's backup is healthy).

Prior art: spec 22's `checks`, `model` and `live-pill` tests; spec 24's `cards` tests; `subscribeTodoItems`' tests in `api.test.ts`; the harness's `todoItems` push.

## Out of Scope

- Installing an update, fixing or ignoring a repair, or starting a backup from the panel.
- Anything about another server, a NAS, Docker containers, the network or device firmware (spec 28 owns the network's).
- Home Assistant's system health (`system_health/info`), its logs, its resources (CPU, memory, disk) or its database size.
- A repair's own words (Home Assistant's translated title): the panel counts repairs and leads to Settings.
- A push notification or a sound.
- Showing any of it to a non-admin (see Further Notes: the owner may widen this to updates and backups).

## Further Notes

- Home Assistant 2026.2 renamed add-ons to apps (still the `hassio` platform); 2026.11 replaced HACS with the built-in Marketplace (`marketplace` platform, one update entity per installed project). `hacs` stays in the default for houses that have not moved yet.
- The backup sensors arrived with the backup integration's automatic backups (2025.x); `last_successful_automatic_backup_size` and the `event.backup_automatic_backup` entity are not read.
- Patterns: Chain of Responsibility in its collecting form (Gamma et al.) for the checks and the stack's rules; a specification over the registries (Evans and Fowler) for the provider; context as a seam (ADR 0030) for the one subscription.
- Open to the owner: whether updates and an overdue backup should also show to non-admins (without a link, since Settings is an admin page). This spec says no; widening it later is a change to the three checks' first line and the card's.
- Reading: specs 22, 24, 28 and 42; ADRs 0005, 0017, 0025, 0030, 0052 and 0055.
