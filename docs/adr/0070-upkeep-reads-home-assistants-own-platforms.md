# 0070: Upkeep reads Home Assistant's own platforms, and repairs come through one admin-only subscription held by the shell

Status: accepted (2026-12-07)

## Context

Spec 49 puts Home Assistant's own health in the Status checks: repairs waiting, updates to install and a backup overdue. Repairs are not states: they are a websocket list (`repairs/list_issues`) that changes when Home Assistant fires `repairs_issue_registry_updated`. The Status checks are a chain of pure rules over states, and two elements read them (the attention pill and the open popup), possibly a third (a second pill on a dashboard's header bar). Repairs are an admin's business and must never reach anyone else's screen. Update entities come from many integrations, and most of them are a device's firmware (a gateway, a switch, a light bulb), which spec 28 owns.

## Decision

- **The API client owns the list and the subscription; the shell owns one subscription per panel and hands the list down by context.** `PanelApi.subscribeRepairs` lists the repairs, then lists again at each `repairs_issue_registry_updated` event (the last reply wins). `RepairsWatch`, a reactive controller on `<home-panel>`, subscribes while the store is connected and the person is an admin, lets go when either stops, and sets `repairsContext`. It is the forecast's seam (ADR 0030). The rule never sees the wire: it reads a plain list, so the chain stays pure.
- **The updates and the backup are found by the entity registry's `platform`, never by entity id or by name.** An `update` entity counts when its platform is one of `upkeep.update_platforms` (`hassio`, `marketplace` and `hacs` by default); the backup's sensors are found by `platform: 'backup'` and their `translation_key`.

## Consequences

- A renamed entity still counts, and a device's firmware never does.
- The pill and the popup (and any second pill) share one subscription; a non-admin's panel never asks Home Assistant for the repairs.
- The pill's subscription grows by a handful of ids (the four backup sensors and the platforms' update entities), not every `update.*`.
- Nothing is polled: one list at connection and one per event.

Rejected:

- **Polling `repairs/list_issues` on the pill's twenty-second tick.** Traffic for every open panel and a twenty-second lag.
- **A subscription inside `LiveReading`.** One per element: the pill, the dashboard's pill and the open popup would hold three.
- **Counting every `update.*` that is on.** The gateway's firmware in the full test house would count, and spec 28 owns it.
- **Reading the backup through `backup/info`.** An admin-only websocket call and a second subscription, when the sensors already say it.

## Read

ADR 0005 (the two test seams), 0025 (providers), 0030 (the forecast by context), 0052 (the API client's single door); [spec 49](../specs/49-home-assistant-health.md).
