# Network

What the Network subject computes and draws ([spec 27](../../../docs/specs/27-network.md), its v3 amendments): the UniFi Network integration's Wi-Fi networks, access points and equipment, on a dashboard. Since Network 3 ([#282](https://github.com/pldelisle/ha-home-panel/issues/282)) the subject is the thirteenth, between Cameras and Automations in the dock and under More on a phone; it is shown only in a house that has an enabled entity of the `unifi` platform. Its page is a dashboard ([spec 44](../../../docs/specs/44-every-pane-a-dashboard.md), [ADR 0047](../../../docs/adr/0047-every-pane-but-home-is-a-dashboard.md)): a bar and a page grid of items, modelled on Air's (`dashboard.ts`, `kinds.ts`, `<hp-network-item>`). Since Network 4 ([#283](https://github.com/pldelisle/ha-home-panel/issues/283)) the gateway and each switch have a card, and the bar a chip when firmware updates wait. Since Network 5 ([#284](https://github.com/pldelisle/ha-home-panel/issues/284)) the page ends with the map of how the equipment connects. The health bridge, the Internet and DNS cards, the devices card and the sheets come with their own tickets.

## The folder

```
src/providers/
  unifi-network.ts         unifiNetwork(states, registries, names): UnifiInputs | null; unifiIds(registries): the ids it reads (read by this feature, written by Network 2)
src/features/network/
  README.md
  ids.ts                   networkIds(store): every enabled UniFi entity (the bar reads the clients); wifiIds(store): each Wi-Fi network's count, each device's state and each access point's devices; equipmentIds(store): each device's state, CPU, memory, temperature and uptime; mapIds(store): each device's state and uplink
  inputs.ts                readNetwork(states, registries, names): NetworkInputs (`unifi`, and `health`, null until the bridge's provider exists); networkOf(store): the memoized read the bar and the items share
  rules.ts                 firmwareCount(unifi): the updates waiting; uptimeSpan(upSince, now): the days, hours or minutes a device has been up (pure)
  dashboard.ts             networkBar(inputs, deps): the bar's icon, name, sub-line and "2 updates" chip; networkLayout(inputs): the default keys; the keys and their readers (pure)
  kinds.ts                 the item kinds: `network:wifi:<entity id>` (a Wi-Fi network, listed under Sensors), `network:ap:<device id>` (an access point, under Devices), `network:device:<device id>` (the gateway or a switch, under Devices, `w`) and `network:map` (the map, a `row`, under Cards, known while the house has a gateway)
  model.ts                 networkModel(inputs, deps): NetworkViewModel: the line, a tile per Wi-Fi network and per access point, and the equipment (a card per gateway and switch, the firmware count, the map); networkBrief(inputs, t): the More sheet's word
  map.ts                   mapLayout(devices): MapGeometry (the tree of the equipment by uplink); edgePath(from, to); mapSentence(geometry, t, fmt): the one sentence a screen reader hears (pure)
  index.ts                 networkFeature: the descriptor, with `dashboard` and `items`; `available` is the integration's presence; `found` is "A network with 3 access points"
  network-item.ts          <hp-network-item>: draws both kinds on the kit's `<hp-stat-tile>`, told which by `which` and `sel`; network-item.element.css
  equipment-card.ts        <hp-equipment-card>: a gateway's or a switch's card, with its own store controller over `equipmentIds` and the kit's `<hp-ring>`; equipment-card.element.css
  network-map.ts           <hp-network-map>: the map as inline SVG on a glass card, with the kit's tokens; network-map.element.css
```

## What the page says

The bar is the Network badge and name with the number of devices that are home under it ("9 devices"), and the firmware chip described below; a house that tracks no client has the name alone. The default page is a tile for each Wi-Fi network (its name and how many devices are on it), then a tile for each access point (its name, whether it is online, updating, offline or unknown, and how many devices are on it when it is online and the integration counts them: that sensor is disabled by default). A tap opens nothing yet: the Wi-Fi history's and the access point's sheets are #295.

After them come the gateway's card and one for each switch (wide): its name and state, "Up 12 days" (days, then hours, then minutes, redrawn once a minute), its CPU and memory as rings and its temperature. A device with no CPU or memory sensor draws no ring, and one with no temperature sensor draws no temperature. The rings are in the subject's colour whatever the value: the health rules, not the card, own what is too high. The card opens nothing until the switch's front panel (#285). The bar says "2 updates" while firmware updates wait, the access points' counted too; the chip is gone when every device is up to date.

The map is the last item, a full row: the gateway at the top, what hangs off it below, each device a box with its name. A line is a cable; a dashed line is a meshed access point (one whose uplink is another access point) or a device whose uplink the house does not know, drawn under the gateway. A device that is offline has a red outline and a cross on its corner, and the one sentence a screen reader hears says it too ("Network map: Gateway connects Switch. Switch connects Hall AP, Upstairs AP. Hall AP has Garden AP meshed to it, with no cable. Upstairs AP is offline."). The drawing is not a button and not a Tab stop, unless it is wider than the card allows and scrolls sideways. It is drawn by hand: Mermaid's chunk is about 700 kB for ten boxes.

## What it needs

The UniFi Network integration of Home Assistant. Every entity is found by its registry `translation_key`, never by its id (`unifi-network.ts`). The access points' device counts and the line latency are disabled by default in the integration and are read when the household enables them.
