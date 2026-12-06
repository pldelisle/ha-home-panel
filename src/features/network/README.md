# Network

What the Network subject computes and draws ([spec 27](../../../docs/specs/27-network.md), its v3 amendments): the UniFi Network integration's Wi-Fi networks and access points, on a dashboard. Since Network 3 ([#282](https://github.com/pldelisle/ha-home-panel/issues/282)) the subject is the thirteenth, between Cameras and Automations in the dock and under More on a phone; it is shown only in a house that has an enabled entity of the `unifi` platform. Its page is a dashboard ([spec 44](../../../docs/specs/44-every-pane-a-dashboard.md), [ADR 0047](../../../docs/adr/0047-every-pane-but-home-is-a-dashboard.md)): a bar and a page grid of items, modelled on Air's (`dashboard.ts`, `kinds.ts`, `<hp-network-item>`). The health bridge, the Internet and DNS cards, the devices and equipment cards, the map and the sheets come with their own tickets.

## The folder

```
src/providers/
  unifi-network.ts         unifiNetwork(states, registries, names): UnifiInputs | null; unifiIds(registries): the ids it reads (read by this feature, written by Network 2)
src/features/network/
  README.md
  ids.ts                   networkIds(store): every enabled UniFi entity (the bar reads the clients); wifiIds(store): each Wi-Fi network's count, each device's state and each access point's devices
  inputs.ts                readNetwork(states, registries, names): NetworkInputs (`unifi`, and `health`, null until the bridge's provider exists); networkOf(store): the memoized read the bar and the items share
  dashboard.ts             networkBar(inputs, deps): the bar's icon, name and sub-line; networkLayout(inputs): the default keys; the keys and their readers (pure)
  kinds.ts                 the item kinds: `network:wifi:<entity id>` (a Wi-Fi network, listed under Sensors) and `network:ap:<device id>` (an access point, under Devices)
  model.ts                 networkModel(inputs, deps): NetworkViewModel: the line, and a tile per Wi-Fi network and per access point; networkBrief(inputs, t): the More sheet's word
  index.ts                 networkFeature: the descriptor, with `dashboard` and `items`; `available` is the integration's presence; `found` is "A network with 3 access points"
  network-item.ts          <hp-network-item>: draws both kinds on the kit's `<hp-stat-tile>`, told which by `which` and `sel`; network-item.element.css
```

## What the page says

The bar is the Network badge and name with the number of devices that are home under it ("9 devices"), and no chip yet; a house that tracks no client has the name alone. The default page is a tile for each Wi-Fi network (its name and how many devices are on it), then a tile for each access point (its name, whether it is online, updating, offline or unknown, and how many devices are on it when it is online and the integration counts them: that sensor is disabled by default). A tap opens nothing yet: the Wi-Fi history's and the access point's sheets are #295.

## What it needs

The UniFi Network integration of Home Assistant. Every entity is found by its registry `translation_key`, never by its id (`unifi-network.ts`). The access points' device counts and the line latency are disabled by default in the integration and are read when the household enables them.
