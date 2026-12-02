# 0049: The review is computed in the browser, when its tab is opened, from the long-term statistics

Status: accepted (2026-12-02); takes effect with the tickets of [spec 45](../specs/45-review.md)

## Context

On 2026-12-02 the owner asked for a tab that tells how the house did each month and each year (spec 45, the Review tab), after an open-source monthly-report integration for Home Assistant. That integration runs on the server: a scheduled job on the 1st reads the recorder and the energy dashboard's settings, writes a JSON document per month in the configuration folder, renders it through an HTTP view, and sends a notification.

The panel has no server part. Spec 42 keeps its settings in Home Assistant's system data rather than in an integration's storage, and it is installed as a frontend panel. Everything a review needs is readable from the browser over the WebSocket API the panel already uses: the energy dashboard's settings (`energy/get_prefs`), the long-term statistics by hour, week and month (`recorder/statistics_during_period`), and the AI Task the Ask sheet calls ([ADR 0040](0040-the-model-plans-the-panel-computes.md)). The statistics reads already go through one cache ([ADR 0028](0028-history-on-demand-one-cache.md)), and an outside weather archive is already a port with an adapter (`src/core/archive-statistics.ts`, `src/providers/climate-archive.ts`).

The alternatives were:

- **A companion integration** that does what the reference does and serves the documents to the panel. Rejected: a second thing to install, a second release train, Python beside TypeScript, and a server part spec 42 chose not to have.
- **Computing in the browser but storing each month's document in system data**, so a month is computed once. Rejected: a stored month goes stale when the energy dashboard or the panel's config changes (the reference has to re-make outdated months in the background for this reason), and twelve or more documents would grow a value that every screen of the house loads.

## Decision

- **A review is computed in the browser when its tab is opened.** The panel reads the statistics of the period on screen (one hourly read of the month's sums, from three hours before its start; one `month`-period read for the 13-month strips and the year review), builds the period's document with pure functions, and draws it. Nothing is stored but the summary text an AI Task wrote (spec 45, under `home_panel_review`) and the weather normals kept on the device.
- **There is no server part**: no job on the 1st, no stored reports, no HTTP view, no notification. On the 1st to the 3rd of a month the tab's dock entry shows a "new" dot until it is opened once on that device; a household that wants a notification writes its own automation.
- **The reads go through the statistics cache**, scoped `review`. A past month's start and end are stable, so a second look at the same month is a hit.
- **The document is plain data** (`ReviewMonth`, `ReviewYear`), built by `src/features/review/` from the replies of the reads, so a fixture test builds a month without a browser. The cards and sheets word it; nothing else computes.

## Consequences

- A change of the energy dashboard or of the panel's config shows in the next review opened, with nothing to re-make.
- Months older than the recorder's long-term statistics cannot be reviewed: the period stepper stops at the first month the meter has rows.
- Opening the tab costs a few statistics reads (a few dozen ids by about 745 hourly rows for a month; monthly rows only for a year), which the cache keeps for its time to live.
- The figures of the Review tab and of the Energy tab come from the same reads, so a month's kilowatt-hours are the same number on both (design.md "One figure, one source").
- There is no notification on the 1st, which the reference has; the dot is the panel's part.

## Read

[Spec 45](../specs/45-review.md); [ADR 0028](0028-history-on-demand-one-cache.md); [ADR 0040](0040-the-model-plans-the-panel-computes.md); Home Assistant's WebSocket API for `recorder/statistics_during_period` and `energy/get_prefs`.
