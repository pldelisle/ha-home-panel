# Spec 56: Thread signal. How well each Thread device and its router hear each other, on the Network page

Parent: the owner's request of 2026-12-14 ("Bring it to our dashboard, refactor the code, make it even better with our patterns, and integrate with the Network pane"), about the open-source Thread RSSI integration for Home Assistant (github.com/thomaswitt/ha-thread-rssi, MIT, © 2026 Thomas Witt). Builds on [spec 27](27-network.md) (Network) and [spec 54](54-connection-map.md) (the connection map). ADR: [0080](../adr/0080-thread-signal-comes-from-the-thread-rssi-integration.md).
Depends on: nothing open. Blocks: nothing.
Ships as: one pull request for the whole spec. The render the owner approved on 2026-12-14 is the look: a Thread health tile, a Thread card that lists what needs attention, a Thread sheet grouped by router, and a device sheet with both directions and a 24-hour chart.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be read as in RFC 2119.

## Problem Statement

A Matter-over-Thread device that drops off is the house's most common fault, and the panel can't say why. Spec 54 had to draw every Thread device on a dotted "path unknown" line, because which router a device uses, and how well each end hears the other, is not in anything a signed-in person's `hass` gives. The Thread RSSI integration reads each device's Thread neighbour table (Matter attribute `0/53/7`) and route table (`0/53/8`) through Home Assistant's Matter client and turns each side of each link into a sensor. With it installed, the panel can say which device is on a weak link, which router it hangs off, and whether that is getting worse.

## Where the data comes from

The integration is installed by the household (HACS, then **Thread RSSI** in Devices & services). The panel reads its entities; it MUST NOT poll Matter itself. It works with both Matter servers Home Assistant supports (python-matter-server and matterjs-server: both serve `read_attribute`). A house without the integration has none of this spec: no tile, no card, no change to the map.

What the panel reads, by attributes and never by entity id (the ids are the household's):

| Entity                       | How it is found                                                              | What it carries                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A device's **status** sensor | a `sensor` of platform `thread_rssi` whose attribute `thread_rssi` is `node` | state: `ok`, `partial`, `empty`, `stale`, `unmeasured`, `not_polled`, `timeout`, `error`, `offline`, `source_down` (any other is unknown); attributes `thread_rssi_id` (an opaque id), `device` (its name), `role` (`leader`, `router`, `reed`, `end_device`, `sleepy`, `detached`, `border_router`), `role_cached`, `links[]` and, on a border router, `radio_neighbors`, `weakest_rssi`, `weakest_peer`, `weakest_peer_id`, `trel_count` |
| a **link** of `links[]`      | the status sensor's attribute                                                | `peer` (a name, or `? <16 hex>` for an address Home Assistant can't name), `peer_id`, `peer_role`, `rssi` (dBm heard by this device), `reverse_rssi` (dBm heard by the peer), `lqi` (0 to 3), `error_rate` (%), `quality` (`good`, `fair`, `poor`, `unknown`, `trel`), `parent` (true for an end device's confirmed parent), `next_hop_for[]`                                                                                              |
| a **signal** sensor          | attribute `thread_rssi` is `signal`                                          | `thread_rssi_id`, `metric` (`rssi`, `reverse_rssi`, `weakest_rssi`), and on a router's per-peer sensor `peer_id`; state in dBm, a measurement, so the recorder keeps its statistics                                                                                                                                                                                                                                                        |

The status sensor's device (`entity.device_id`) is the Matter device in the registry, so its area, its display name and the connection map's node come from there. The integration polls every 5 to 60 minutes (10 by default); "Read 4 min ago" is the status sensor's `last_updated`.

## The rules (pure, after the integration's own)

- **Quality** of a link is the weaker of its measured directions: good at −75 dBm or more, fair from −76 to −85, weak below −85, unknown when neither is measured. A LAN (`trel`) link has no radio reading and is not rated. The panel MUST take the integration's `quality` when it is given, and compute the same rule only where it is absent.
- **Parent**: the link with `parent: true`. A router has no parent; its links are its peers.
- **Needs attention** (the Issues count and the card's list): a link rated fair or weak, a frame error rate of 10 % or more, a device whose status is `timeout`, `error`, `offline` or `source_down` ("Not answering"), each device once, at its worst.
- **Health tile**: Good with no weak link and nothing not answering; Fair with fair links or one weak link; Poor with two or more weak links or a router not answering; the line under it names the worst ("Thread · 1 weak link"). Unknown while every status sensor is unavailable.
- **Unnamed border routers.** The integration names a border router only when Home Assistant's OpenThread Border Router integration knows it; an Apple or Google hub is an address. Such a peer is "Border router ·3a1f" (the last four hex digits), and an admin can name it (below). A name is data: it goes through the display-name resolver like any other.

## The page

- **The Thread health tile** (`network:health:thread`, `s`), after the bridge's health tiles, or first when the house has no bridge. The kit's stat tile: the word (Good, Fair, Poor), "Thread" with the worst problem, and the meter. It opens the Thread sheet.
- **The Thread card** (`network:thread`, `w`, `row` allowed), after the DNS card. Head: the badge, "Thread", "24 devices · 3 border routers · read 4 min ago", an **On the map** button (opens the connection map with the Thread filter on) and an **Issues 4** chip that opens the Thread sheet with Issues on. Then four figures (good links, fair links, weak links, not answering). Then **Needs attention**: at most four rows, worst first (not answering, then by weakest dBm), each the device and its room, the parent ("→ Bureau lamp · Parent", or "Last heard 3 h ago"), the bars, "−89 / −86" (heard by the device / by its router) and the error rate. Then **See all 24 devices**. With nothing to attend to, the list is one line: "Every link is good".
- **Signal bars** are three bars, filled by the rating, in `--ok`, `--warn`, `--crit`; the rating is also the bar count and the row's accessible name ("Weak signal, −89 dBm heard by the sensor, −86 dBm heard by Bureau lamp"), never colour alone. No red or green trend colours elsewhere.

## The Thread sheet (`network.thread`, over the screen on every shape)

- Title "Thread", "24 devices · by router"; a search field (tablet); **By router** / **Weakest first** / **Rooms** (the kit's segmented control); the Issues toggle with its count; the legend (≥ −75, −76…−85, < −85 dBm).
- **By router**: a group per border router and per router that is someone's parent, border routers first, then routers by name; each lists its children (end devices whose parent it is) and its router peers, with the bars, both readings and the error rate. A tablet lays the groups out in two columns, a phone in one. A border router that is an address carries **Name** (admins only).
- **Weakest first**: one list, every device once at its weakest link. **Rooms**: grouped by area, devices without one last.
- A row opens the device sheet.

## The device sheet (`network.thread.device`, `{key}` is the status sensor's `thread_rssi_id`)

- Back to the Thread sheet when it came from there; title the device, "Garage · sleepy end device · Thread".
- Two cards: "Sensor hears Bureau lamp −89 dBm Weak" and "Bureau lamp hears the sensor −86 dBm Weak" (a router: its weakest peer first, and a peer picker under the cards when it has more than one).
- **Last 24 hours**: the two signal sensors of that link as two lines (solid and dashed, two link colours, a legend in words), the −75 and −85 bands shaded faintly, through the shell's statistics cache (ADR 0028), `<hp-chart>`, its chunk loaded by the sheet. Absent when either sensor has no statistics yet ("History starts with the next readings").
- Lines: Parent router, Link quality (LQI) "1 of 3", Frame errors, Other neighbours ("Office ceiling 1 · −91 / −88"), "Likely route to …" when `next_hop_for` has names, Read "4 min ago", and **In Home Assistant** for an admin (the device's page).

## The connection map (spec 54)

With the integration installed, a Thread device hangs off its **parent** (`parent: true`) instead of the Thread group's "path unknown" line, and a router off the border router or router it has the strongest link to; an unnamed border router is a node of its own under the Thread branch, its name as above. The strip says the path in words ("Garage door sensor, over Thread, through Bureau lamp, through Border router ·3a1f, to Home Assistant") and adds the link's rating ("Weak signal"). A device the integration doesn't report keeps the group and the dotted line. The drawing's Thread lines stay dashed; a weak link gets the `--crit` stroke and a "weak" word in its accessible name.

## Naming a border router

A config option `network.thread.names`, a map of the last 16 hex digits of an address to a name, with its field in `config-fields.ts` (ADR 0055) and its row in House settings › Network. The sheet's **Name** button (admins only) opens a small field over the group and saves through the same writer House settings uses (ADR 0079: written as it is made, optimistic lock). A non-admin sees no button.

## Code

- `src/providers/thread-rssi.ts`: `threadRssi(states, registries, names, config)`: `ThreadInputs | null` (the nodes, their links, the unnamed routers named) and `threadRssiIds(registries)`; an anti-corruption layer like `unifi-network.ts`: tolerant of a missing attribute, a number out of range or a role it doesn't know. It MUST NOT word anything.
- `src/features/network/thread/`: `rules.ts` (rating, parent, needs attention, health, pure), `model.ts` (the card's, the sheet's and the device sheet's view models, worded through `deps.t`, pure), `history.ts` (the chart's series and options, pure), and the elements `thread-card.ts`, `thread-sheet.ts`, `thread-device.ts`, `signal-bars.ts` with their `.element.css`. The Thread tile is `<hp-network-item>`'s health tile. The connection model takes the parents as an input (`connections/model.ts`), so the map stays pure.
- Every module opens with the header (`docs/architecture.md`). The rules' header credits the integration's rules (MIT, © 2026 Thomas Witt) where they are re-expressed. No code is copied; if a line is, its file carries the MIT notice.
- Strings in `en.ts` and Québec French `fr.ts` from the first paint (`network.thread.*`).
- Tests: unit tests for the provider (a fixture of status sensors with every status, a TREL link, an address peer, a missing attribute), the rules and the models at a fixed instant; e2e on the test house (`test/houses`) with a Thread RSSI fixture of neutral names; visual baselines for the card, the sheet and the device sheet, tablet and phone, light and dark, English and French.

## Québec French (first list)

| English                                             | Français (Québec)                                       |
| --------------------------------------------------- | ------------------------------------------------------- |
| Thread                                              | Thread                                                  |
| Needs attention                                     | À surveiller                                            |
| Every link is good                                  | Tous les liens sont bons                                |
| Good links / Fair links / Weak link / Not answering | Liens bons / Liens moyens / Lien faible / Ne répond pas |
| Parent                                              | Parent                                                  |
| Border router ·3a1f                                 | Routeur de périphérie ·3a1f                             |
| See all 24 devices                                  | Voir les 24 appareils                                   |
| By router / Weakest first / Rooms                   | Par routeur / Plus faibles d'abord / Pièces             |
| Sensor hears Bureau lamp                            | Le capteur entend Lampe bureau                          |
| Frame errors                                        | Erreurs de trame                                        |
| Link quality (LQI)                                  | Qualité du lien (LQI)                                   |
| Last heard 3 h ago                                  | Entendu il y a 3 h                                      |
| Name                                                | Nommer                                                  |

## Out of scope

The integration's force-directed mesh drawing (the connection map is the panel's picture of paths), polling interval settings (the integration's own options), any control, and a fallback that reads Matter without the integration.
