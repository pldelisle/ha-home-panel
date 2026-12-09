# Spec 54: Connection map. One picture of every device and how it reaches Home Assistant, inside the Network page

Parent: [27 Network](27-network.md) and its v3 amendments; extends the equipment map of #284 (Network 5). Issue: #359. Related: #281 (UniFi provider), #292 (Wi-Fi health).
Depends on: #284 (`mapLayout`), #281 (the UniFi trackers). Blocks: nothing.
Status: approved by the owner on 2026-12-09 from the rendered mock-up (tablet and phone).

## What it is

A map, drawn in the panel's own glass, of **every device in the house and the path it takes to reach Home Assistant**: Home Assistant at the top, then the gateway, switches and access points, then what hangs off them; the Thread, Zigbee and Bluetooth radios behind their hubs; and the cloud services. Monitoring only: no controls, no pairing, no repair.

## Where it lives

Inside the Network page, as a second view of #284's map. It is **not a new dock subject**: Network is already the home of "how the house is connected" (spec 27), the dock has thirteen entries, and a map of paths is a way to read the same subject, not a new one.

The existing `network:map` item (equipment only, a row on the page grid) keeps its size and gets one button, **Whole house**. The button opens a large sheet, `network.connections` (spec 27 amendment 5: details open in sheets over the screen on every shape; it is added to `overSheets`). The sheet draws #284's tree as its top layers, so `mapLayout` is reused as is and the new layers are placed under it. A house with no UniFi still gets the sheet (see Partial states).

## What it reads

Only what the frontend's websocket registries give every signed-in person (`hass.devices`, `hass.entities`, the states) plus one call, `manifest/list`, for each integration's `iot_class`. Nothing that needs an admin (config entries, ZHA's neighbour table, Matter and Thread diagnostics) in the first version.

| Question                                           | Source                                                                                                                                                                                                                                  | Certain?                                                                                                                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which hub does a device hang off?                  | device registry `via_device_id`                                                                                                                                                                                                         | Yes where the integration sets it (a Zigbee or MQTT bridge, a hub, a meshed access point).                                                                              |
| How does it reach Home Assistant?                  | the integration of its entities (`entity.platform`), classed by a table: `zha`, `zwave_js`, `matter`, Bluetooth integrations, `thread`; the manifest's `iot_class` (cloud_push or cloud_polling is Cloud; local_* is the local network) | Yes for the radio and the cloud; for the local network it only says "network".                                                                                          |
| Wi-Fi or cable, which access point or switch port? | UniFi client trackers and the device's MAC (`connections`), joined as the provider joins uplinks                                                                                                                                        | Only where the integration exposes the client's MAC and its access point or port. **The first ticket probes this on the real house**; the code never matches on a name. |
| Radio coordinators and Bluetooth proxies           | the integration's own device; a proxy is a Wi-Fi client with a Bluetooth scanner                                                                                                                                                        | Coordinators yes; proxies only when the scanner entity exists.                                                                                                          |

**What cannot be known** (and the map must say so rather than guess):

- Which border router a Thread device uses, and its parent in the mesh. Home Assistant gives this only to an admin's diagnostics, if at all. Thread devices are grouped under a "Thread group" with a dotted "router unknown" line; they hang off a named border router only where a source says so (the mock shows both cases).
- Zigbee mesh routes and link quality (ZHA's neighbour table is an admin call; Zigbee2MQTT's map is over MQTT). Every Zigbee device hangs off the coordinator.
- Which Bluetooth proxy hears which sensor. Bluetooth devices hang off a "Bluetooth" group.
- Signal strength and Wi-Fi band, unless the household enabled the UniFi entities that carry them.
- Whether a cloud service is reachable: the map shows the device's own state only.

## The layers

1. **Equipment**: Home Assistant (a label, no host details), then #284's tree.
2. **Radios and cloud**: one branch each for Thread, Zigbee, Bluetooth and Cloud, built from the registries alone.
3. **Clients**: Wi-Fi and wired devices under their access point or switch, from the UniFi trackers. A hub's devices are a count ("11 devices") that opens in place, so a hundred devices stay legible.

A border router or a Bluetooth proxy is itself a network device: it is drawn under its access point or switch when the tracker is known, else straight under Home Assistant. Each line is drawn by link type, and the type is never carried by colour alone: Ethernet solid, Wi-Fi dotted, Thread dashed, Zigbee dash-dot, Bluetooth fine dots, Cloud long dashes, and a thin grey line for a local-network link whose cable or Wi-Fi is not known, plus an icon on the node and the word in the filter and the detail.

## Interactions

- **Tap a device**: the path to Home Assistant is highlighted and everything else dims; a strip (a card on a tablet) says the path in words ("Kitchen bulb, over Thread, through Den speaker, to Home Assistant"), the link type, the state and when it was last seen, with **Open** where the device has a sheet elsewhere (a light, a sensor) and a link to its page in Home Assistant. No control here.
- **Filter by link type**: toggle buttons (Ethernet, Wi-Fi, Thread, Zigbee, Bluetooth, Cloud) with counts, and **Offline only**. A filter keeps each match's path so the picture stays connected.
- **Search**: by device name; matches stay lit, the rest dims, and the first match is centred.
- A tablet pans and zooms; a hub's count opens and closes.
- Screen readers: the drawing is an image with one sentence ("42 devices: 6 by cable, 14 on Wi-Fi, 9 over Thread, 7 Zigbee, 3 Bluetooth, 4 through the cloud; 2 are offline"), and the same data is available as the phone's outline, which is a real list.

## Phone and tablet

- **Tablet**: the sheet fills the screen beside the sidebar. The layered drawing, Home Assistant at the top, the filters and search above it, the path strip below.
- **Phone**: a drawing of a hundred devices does not read at 390 px, so the sheet is an **outline** of the same tree (an indented list with the link icon and state on each row, groups collapsed), the same filters in a scrolling row, and the path shown as a short vertical chain for the chosen device.

## Empty and partial states

- No UniFi: no equipment layer; the branches hang straight off Home Assistant, and a line says "Network equipment unknown".
- A layer with no devices is not drawn, not drawn empty. A house whose devices all go through one link type shows one branch.
- A path the house does not know is a dashed line to the group, never an invented parent.
- Fewer than three classed devices: the Whole house button is not drawn (`known` is false).
- Loading: the equipment tree first, the rest as the registries arrive; offline devices keep their place with the offline ring and the word.
- Until the device and entity registries have arrived the sheet says "Reading the devices…" and draws no picture (never Home Assistant alone); with them but before the manifests the picture is drawn from the provider's tables with the same line, redrawn when the manifests answer.

## Rules

- **Nothing about the NAS or the home server** (owner's rule, spec 27 amendment 6). No Synology, container, monitoring or storage device is drawn, whatever its integration; the table of excluded integrations lives with the classifier and a test names them. Home Assistant is a label, not a host.
- No real names, addresses or entity ids in the public repo: fixtures use neutral names ("Den speaker", "Kitchen bulb"), documentation addresses and invented ids.
- Names are data and go through the display-name resolver; every other string is in the catalog, English and Québec French from the first paint.
- Inline SVG with the kit's tokens; no diagramming library; one store controller on its own ids (ADR 0012); the model is pure functions with tests at a known instant.
- A config option to hide devices (`network.map.hide`) needs its field in `config-fields.ts` (ADR 0055). It is a device registry id or a display name (case and accents aside), one or a list; a hidden device is not drawn or counted, what hung off it through its via device hangs under its group, and the network equipment is never hidden.

## Québec French (a first list; the catalog follows `network.connections.*`)

| English                                        | Français (Québec)                                        |
| ---------------------------------------------- | -------------------------------------------------------- |
| Whole house                                    | Toute la maison                                          |
| Connection map                                 | Carte des connexions                                     |
| Ethernet / Wi-Fi / Thread / Zigbee / Bluetooth | Filaire / Wi-Fi / Thread / Zigbee / Bluetooth            |
| Cloud                                          | Nuage                                                    |
| Offline only                                   | Hors ligne seulement                                     |
| Search a device                                | Rechercher un appareil                                   |
| Path unknown                                   | Chemin inconnu                                           |
| 11 devices                                     | 11 appareils                                             |
| Border router                                  | Routeur de périphérie                                    |
| Network equipment unknown                      | Équipement réseau inconnu                                |
| Last seen 2 min ago                            | Vu il y a 2 min                                          |
| Open the light (a device's own sheet)          | Voir la lumière ("Ouvrir" would read as switching it on) |

## Tickets (proposed order)

1. Probe and classifier: what the real house's registries and UniFi trackers expose; `linkOf(device)` and the exclusion table (pure, tested).
2. The model and layout: `connectionLayout` over `mapLayout`, the path, the filters, the sentence (pure).
3. The sheet on a tablet: branches, filters, search, path strip. Whole house button on the map item.
4. Clients from the UniFi trackers, with hub counts.
5. The phone outline.
6. Strings in both languages, the states, the visual baselines.

## Decisions (2026-12-09)

1. **Entry point**: a **Whole house** button on the map card opens the `network.connections` sheet.
2. **Thread**: version one groups Thread devices under the Thread network, with a dotted "path unknown" line; a device hangs off a named border router only where a source says so.
3. **Cloud**: one collapsed "Cloud, N services" group that opens in place.
4. **Phone**: an outline list of the same tree, not a drawing.
