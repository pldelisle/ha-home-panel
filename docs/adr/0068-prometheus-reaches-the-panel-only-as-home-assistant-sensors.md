# 0068: Prometheus reaches the panel only as Home Assistant sensors

Status: accepted (2026-12-06)

## Context

The house runs a monitoring stack whose Prometheus holds health rules: `home:scope_state` for each area and `home:attention_age_seconds` for each issue, with confirmation delays, recovery and maintenance already decided. The Network subject (spec 27) needs them, so the panel can say whether the internet is down or the monitoring is, without deriving its own thresholds that would drift from the rules.

ADR 0014 makes the API client the only module that talks to the outside, and it talks to Home Assistant only. A browser that queried Prometheus would need its address, would bypass Home Assistant's sign-in, and would meet mixed-content and cross-origin rules on a wall tablet.

Three ways were weighed: the panel calls Prometheus; a Home Assistant integration or add-on carries the data; a Home Assistant package of `rest:` sensors carries it.

## Decision

Prometheus reaches the panel only as Home Assistant sensors. An optional package, `examples/packages/home-health.yaml`, polls Prometheus's query API from Home Assistant (every 30 seconds, 10 seconds at most) and defines the sensors. The package and the provider that reads it (`src/providers/home-health.ts`) are one contract, kept in step by a test that parses the package.

- **The panel never names an address.** The package carries the host (the placeholder `prometheus.local`, which the owner replaces); no module under `src/` holds one.
- **Every query ends with a freshness guard**: `and on() (time() - home:rules_heartbeat < 30)` for a rule, and `and on() (up{job="…"} == 1)`, its exporter being up, for a metric. Stale rules give an empty vector, the sensor's template returns `none`, its state is `unknown`, and the provider reads that as `null`: "can't check", never "healthy". When every scope sensor is `unknown` the rules are stale; when one is, an issue of its scope makes it unknown and no issue makes it absent from this house.
- **The panel reads four scopes**: Internet, DNS, Pi-hole and UniFi. An issue of any other scope is dropped in the provider, so nothing downstream can show it, and the count of issues is computed from the kept ones, not read from the sensor's state.
- **Parse, don't validate** (ADR 0015) at this boundary: a row of a vector that does not parse is dropped, and `NaN` and `±Inf` are no number.
- **The phases Recovering and Maintenance are read from the issues' `phase` label**, never from the number of a scope sensor, whose 0 to 4 are Healthy, Checking, Warning, Unknown and Problem.
- **Ids are a contract with overrides**: the package's `unique_id`s fix the defaults (`HEALTH_IDS`), and the config's `entities:` may rename each.

Pattern: an anti-corruption layer (Evans, _Domain-Driven Design_) at the boundary of Prometheus's vector shape, and a published contract with a contract test (Fowler, _Consumer-Driven Contracts_).

## Consequences

- The panel keeps one door, Home Assistant, so its sign-in, its permissions and its network position apply, and a house without Prometheus has no code path that fails.
- The owner's thresholds live in one place, the rules; the panel draws what they decide.
- The price: one more file to install and edit by hand (the host), and a sensor's `result` attribute is a vector Home Assistant keeps, so those sensors are kept out of the recorder.
- The price: the freshness guard cannot tell "no issue" from "stale" on the issues sensor alone (both are an empty vector); the scope sensors, which read `unknown` when stale, tell them apart.
- The price: Home Assistant polls every 30 seconds, so a change reaches the panel up to 30 seconds late.

Rejected:

- **The panel calls Prometheus**: it needs the address in the browser and bypasses Home Assistant's sign-in.
- **A custom integration or add-on**: code to maintain and install for what a package of `rest:` sensors already does.

## Read

[Spec 27](../specs/27-network.md), "The bridge package and its contract"; ADR 0014 (the API client is the only door) and ADR 0015 (parse, don't validate).
