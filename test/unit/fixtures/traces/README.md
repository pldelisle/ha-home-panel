# Automation traces

Fixtures in the shape `scripts/record-fixture.mjs --traces` writes (see `docs/architecture.md`, §5 Coding conventions, "Recorded fixtures"): one file per automation, `{recordedAt, source, automation, config, list, traces}`, where `config` is the `automation/config` reply's config, `list` the automation's `trace/list` rows (oldest first, as Home Assistant keeps them) and `traces` one `trace/get` reply per run, keyed by run id. The installation's ids are fakes: `item_…`, `run_…`, `context_…`, `user_…`, `device_…`. The graph's tests (#272) fold `config` with a run of `traces`.

All of them are made up (the first six written on 2026-11-16, the seven of spec 35 on 2026-12-04, `recordedAt` being the made-up instant they describe) in the reply shape of Home Assistant's _Automation trace_ (`trace/list`, `trace/get`, the path keys such as `action/0/choose/1/conditions/0`), with the test house's entity ids; `source` says so after the version. Replace them with recorded ones by running the recorder with `--traces` and the same automation shapes. One line per file: the case it covers.

- `lights_off_at_sunrise.json`: a plain run, one trigger and one service call.
- `heating_evening.json`: two runs, a finished one and, the next day, one stopped by its condition (`failed_conditions`).
- `entrance_light_until_closed.json`: a running run, waiting on a `wait_for_trigger` (`last_step` `action/1`, no finish).
- `heating_morning.json`: two triggers and a `choose` whose two options fail, so its `default` runs.
- `office_light_blink.json`: a `repeat` of three passes over a two-step sequence.
- `purifier_night_speed.json`: an error on the first service call (`script_execution` `error`).
- `water_heater_below.json`: a numeric check that failed, its value and its limit under `condition/0/entity_id/0` (spec 35).
- `morning_window.json`: two runs of a time condition, one too early (`now_time` before `after`) and one on a Saturday (`now_weekday` not in `weekday`).
- `porch_light_after_dark.json`: a sun condition (`after: sunset`) that failed, with `wanted_time_after`.
- `any_door_open.json`: an `or` of two state checks, both false, triggered by the second of two triggers.
- `away_template.json`: a template condition that was false.
- `entrance_light_skipped.json`: a `mode: single` automation, one run still waiting and one `failed_single` that started during it.
- `door_light_halted.json`: a service call, then a `condition` action whose state check is false (`script_execution` `aborted`, `last_step` `action/1`).

The fields a numeric, time, sun and template check record in `result` are taken from Home Assistant's condition helpers and are not yet confirmed by a recording; the owner's ticket (#602) records real ones and replaces these.
