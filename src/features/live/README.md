# Live

The header's live-activity pill and its Status checks ([spec 22](../../../docs/specs/22-live.md)). This is the one feature without a tab: it has no `FeatureDescriptor`, because the pill is not a pane. The shell places its elements in the header (#256), and the folder keeps the dependency rule: it reads the providers and the kit, never another feature. The first move (#254) holds the Status checks as pure rules; the second (#255) the activities, the finished state and the model, the elements in #256, the peak chip and the deletion in #257.

## The folder

```
src/providers/
  infra-monitoring.ts      infraAlerts and securityDigest: the house's own monitoring, from two Home Assistant sensors
  hilo.ts                  gains hiloGateway(states, config): {on, disconnected} | null
  environment-canada.ts    gains warningCount(states, config): number | null
  hydro-quebec.ts          gains balancePresent, balanceUpdated and peakReporting on its inputs
  power.ts                 a room gains present (its thermostat is in the states); waterHeaterNow(states, config)
  fordpass.ts              the car gains lockState, tiresLow, socReporting, chargePowerKw, chargeEstimates and plugChangedAt
  wallbox.ts               gains statusPresent and DEFAULT_KWH_PRICE (shared with Car)
  home-health.ts           homeHealth: the four areas' phases and the kept issues (spec 27), read by the network's checks (spec 28)
  unifi-network.ts         unifiNetwork: the UniFi equipment, read for unifiDeviceOffline (spec 28)
src/core/i18n/
  format.ts                gains durationShort(ms): `52 min`, `1 h 50`, `3 h`
  issue-words.ts           issueWords(issue, component, t): an issue's line, shared with the Network page (spec 28)
src/features/live/
  README.md
  inputs.ts                readLive(states, registries, config, names, now): LiveInputs, the providers composed
  checks.ts                the twenty-three checks, CHECKS (the chain) and runChecks(inputs, deps)
  ids.ts                   liveIds(store): every id readLive reads
  activities.ts            hiloActivity, carActivity, waterActivity: each running activity's pill text, ring and card
  done.ts                  nextDone(previous, activities, inputs): the ten-minute "finished" state, LiveState
  model.ts                 liveModel(inputs, history, state, deps): the pill, the popup, the Home sentence and the state to keep
  sentence.ts              sentenceLead, CLAUSES and homeSentence(inputs, items, deps): Home's sentence (spec 33)
  tiles.ts                 homeTiles(inputs, items, deps): the sentence cut into Status, Car, Doors and Lights tiles, the smart stack's leading cards on a tablet (ADR 0076)
  home-sentence.ts         <hp-home-sentence>: the sentence under the greeting's line, on Home
  loader.ts                LiveHistory: the water heater's 25 hours and the charging sessions, through the cache
  peak-chip.ts             <hp-peak-chip>: the header's "Critical peak now" status text with a dot, before the pill (#257)
```

## The activities and the model

An activity is one thing running now: a Hilo challenge, the car charging (or paused) and the water heater heating. Each has a pill text (`{label, value, extra}`: the long one on a phone, where the pill has the header to itself, and the short one on a tablet), a ring (an icon, a color and a progress) and a card for the popup. `sortActivities` keeps the legacy order. `nextDone` follows the legacy `laSeen` and `laDone`: when an activity seen last time ends (the car reached its limit, a challenge's recovery passed), a "finished" state lasts ten minutes (`DONE_MS`). `liveModel` is a Presentation Model (Fowler): pure, it takes the inputs, the history, the kept state and the formats, and returns the pill (`attention`, `activity` or `done`, or null when there is nothing), the popup (the activity cards and the Status block) and the next state, which the element keeps. The water heater's history and the charging sessions come from `LiveHistory`, which asks the very windows Energy's water card and Car's history ask, so the panel-wide cache answers it from what they loaded.

## The Status checks

Each check is a named `Check`: a key and `run(inputs, deps)`, which returns `null` when the check does not apply to this house (its integration is absent, so a house without Hilo has no Hilo line at all), else what it says: an `item` (`crit` or `warn`, a title and a line), `items` (one per sensor, for the open doors, the offline sensors and the low batteries) and the phrase it says when all is well (`clear`, such as "Car locked"). `CHECKS` lists them in the legacy `attention()`'s order, then the network's five (spec 28), then the two of the house's own monitoring, which is the popup's list order, and `runChecks` folds the chain: the items in chain order, then the phrases in chain order. This is Chain of Responsibility in its collecting form (Gamma et al., _Design Patterns_): every link is asked and none stops the chain.

The thresholds are the legacy panel's, compared the same way: the Hydro-Québec balance is stale after more than 36 hours, a door is a warning after more than ten minutes open, a sensor's battery under 15 percent. A new check is one function, one line in `CHECKS` and one test. The fifteenth and sixteenth read the house's own monitoring: the alerts Prometheus fires and the nightly security digest, each through a Home Assistant sensor, never Prometheus itself (spec 27).

| Check                     | Applies when                                 | Item                                                      | Phrase                                         |
| ------------------------- | -------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------- |
| `hydroQuebecStale`        | the balance sensor is in the states          | warn, stale or unavailable                                | Hydro-Québec updating                          |
| `heatPumpOffline`         | the heat pump is in the states               | crit, with its maker                                      | Heat pump online                               |
| `hiloGatewayOffline`      | the gateway sensor is in the states          | crit, off or disconnected                                 | Hilo gateway online                            |
| `thermostatsNotReporting` | a room's thermostat is in the states         | warn, the rooms' names                                    |                                                |
| `criticalPeak`            | Hydro-Québec is there                        | crit now, warn coming                                     | No critical peak (the peak sensor has a value) |
| `weatherWarnings`         | the warnings sensor reads a number           | warn                                                      | No weather alerts                              |
| `tirePressureLow`         | a car                                        | warn                                                      |                                                |
| `carUnlocked`             | a car                                        | warn                                                      | Car locked                                     |
| `carNotReporting`         | a car                                        | warn, no charge reading                                   |                                                |
| `doorOpenTenMinutes`      | a door sensor                                | warn, one per door                                        |                                                |
| `sensorOffline`           | a door or motion sensor                      | warn, one per sensor                                      |                                                |
| `sensorBatteryLow`        | a door or motion sensor                      | warn, one per sensor                                      |                                                |
| `doorsClosed`             | a door sensor                                |                                                           | Doors closed                                   |
| `wallboxOffline`          | the charger's status sensor is in the states | warn                                                      |                                                |
| `internetHealth`          | the bridge's Internet scope is there         | crit per Problem, warn per Warning, one warn when Unknown | Internet OK, Internet recovering               |
| `dnsHealth`               | the bridge's DNS scope is there              | as `internetHealth`                                       | DNS OK, DNS recovering                         |
| `networkHealth`           | the bridge's UniFi scope is there            | as `internetHealth`                                       | Network OK, Network recovering                 |
| `adBlockingHealth`        | the bridge's Pi-hole scope is there          | as `internetHealth`                                       | Ad blocking OK, Ad blocking recovering         |
| `unifiDeviceOffline`      | the UniFi integration, and no UniFi scope    | crit per gateway or switch, warn per access point         |                                                |
| `infraAlerts`             | the alerts sensor is in the states           | one per alert, or warn when silent                        | Servers healthy                                |
| `securityDigest`          | the digest sensor is in the states           | warn on watch, crit on act                                | Security digest clear                          |

The legacy `attention()` keeps drawing the popup until #256 switches the header to these rules.

An item may carry a `go: {tab}` (spec 28, #299): the four health areas' items and `unifiDeviceOffline`'s carry `{tab: 'network'}`, the others none. `<hp-status-popup>` draws an item with a `go` as a button (`button.arow`, the kit's row that opens something, with Material's chevron) and one without as the row it always was. A tap dispatches `SheetDismissEvent(STATUS_SHEET)`, which the shell answers by closing the popup (an activity card's Open does the same), and then `TabSelectEvent`, which the shell answers as it does for More's tiles and the Home card's header: it shows the tab and puts the focus in its view. The feature asks and never imports the shell ([ADR 0017](../../../docs/adr/0017-feature-registry.md)).

## The Home sentence

Under the greeting on Home, one or two sentences say how the house is ([spec 33](../../../docs/specs/33-home-sentence.md), [ADR 0058](../../../docs/adr/0058-homes-sentence-is-folded-by-rules.md)): "All good. Car charging, at 64%, doors closed, 4 lights on." `sentenceLead` folds the Status checks' items into the lead ("All good.", the one item's title, or the first critical item's title and how many others), so the sentence never words a problem differently from the popup. `CLAUSES` is a second chain in the collecting form, in order `challenge`, `car`, `doors`, `lights`; each returns null where the house has no such subject (or, for the doors, where the lead is an open door), and `homeSentence` keeps the first `MAX_CLAUSES` (three), joins them with `fmt.list` (the locale's list format) and puts each part into a whole catalog message. With nothing wrong and fewer than `MIN_CLAUSES_ALONE` (two) clauses there is no sentence: the bare test house, one light and nothing else, keeps its header. The car's estimate is `chargeEta`, the live activity's own, and the lights are counted as the header bar's capsule counts them. A new subject is one `Clause`, one line in `CLAUSES`, two catalog entries and a test. `<hp-home-sentence>` draws `liveModel`'s `sentence` through `LiveReading`; the shell's greeting places it.
