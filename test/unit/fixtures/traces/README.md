# Automation traces

Fixtures in the shape `scripts/record-fixture.mjs --traces` writes (see `docs/architecture.md`, §5 Coding conventions, "Recorded fixtures"): one file per automation, `{recordedAt, source, automation, config, list, traces}`, where `config` is the `automation/config` reply's config, `list` the automation's `trace/list` rows (oldest first, as Home Assistant keeps them) and `traces` one `trace/get` reply per run, keyed by run id. The installation's ids are fakes: `item_…`, `run_…`, `context_…`, `user_…`, `device_…`. The graph's tests (#272) fold `config` with a run of `traces`.

Two kinds live here. The recorded ones (#602) are the owner's Home Assistant 2026.11.0 replies, put through the recorder's anonymiser with a mapping kept outside the repository: names, places and entity ids are the test house's, and `source` is the bare version. The made-up ones (the first six written on 2026-11-16, the seven of spec 35 on 2026-12-04, `recordedAt` being the made-up instant they describe) are in the reply shape of Home Assistant's _Automation trace_ (`trace/list`, `trace/get`, the path keys such as `action/0/choose/1/conditions/0`), with the test house's entity ids; `source` says so after the version. A made-up one goes when a recorded one covers its case and its assertions move to the recorded file. One line per file: the case it covers.

Recorded (2026-12-04 runs, recorded 2026-12-05):

- `heating_office_fan_off.json`: recorded; a state check that failed, its state and wanted state under `condition/0/entity_id/0`.
- `lights_night_hold_brightness.json`: recorded; a template condition that was false (`result` holds `result` and `entities`), started by the third of three triggers. Replaces the made-up `away_template.json`.
- `away_end.json`: recorded; two runs of an `or` whose two parts both failed, a trigger id check and a state check held `for` 10 min. Replaces the made-up `any_door_open.json`.
- `away_start.json`: recorded; six runs of a `mode: single` automation: four stopped inside an `and` within an `or` (one of them by a state check whose state was right but not held long enough: its result has `duration`, not `wanted_state`), one finished with two `if` blocks, and one `failed_single` started 6 ms into the finished one (by the scene the finished run turned on), which had checked its conditions before it was skipped. Replaces the made-up `entrance_light_skipped.json`.

Made up:

- `lights_off_at_sunrise.json`: a plain run, one trigger and one service call.
- `heating_evening.json`: two runs, a finished one and, the next day, one stopped by its condition (`failed_conditions`). Kept beside the recorded `heating_office_fan_off.json` (the same case): the fake house of `test/unit/houses.test.mjs` and the providers' tests read it.
- `entrance_light_until_closed.json`: a running run, waiting on a `wait_for_trigger` (`last_step` `action/1`, no finish).
- `heating_morning.json`: two triggers and a `choose` whose two options fail, so its `default` runs.
- `office_light_blink.json`: a `repeat` of three passes over a two-step sequence.
- `purifier_night_speed.json`: an error on the first service call (`script_execution` `error`).
- `water_heater_boost.json`: a numeric check that failed, its value and its limit under `condition/0/entity_id/0` (spec 35).
- `morning_blinds.json`: two runs of a time condition, one too early (`now_time` before `after`) and one on a Saturday (`now_weekday` not in `weekday`).
- `porch_light_after_dark.json`: a sun condition (`after: sunset`) that failed, with `wanted_time_after`.
- `door_light_halted.json`: a service call, then a `condition` action whose state check is false (`script_execution` `aborted`, `last_step` `action/1`).

No recorded run exists yet for these cases, so their made-up fixture stays (the owner's stored traces of 2026-12-04 held none):

- stopped by a numeric check: `water_heater_boost.json` stays.
- stopped by a time window or a weekday: `morning_blinds.json` stays.
- stopped by a sun condition: `porch_light_after_dark.json` stays.
- failed with an error: `purifier_night_speed.json` stays.
- stopped at a condition among the actions (`aborted`): `door_light_halted.json` stays.

The fields a template and a state check record in `result` are confirmed by the recordings above; those of a numeric, time and sun check are still taken from Home Assistant's condition helpers.
