// The clients of the connection map (spec 54, ticket 4): the devices that are on the UniFi network, as the model takes them (`ConnectionClient`), from the integration's trackers.
// Pattern: an anti-corruption layer (Evans) over the provider's `unifiClients`, which does the join by MAC (a tracker's MAC against the `connections` of the device registry, its `ap_mac` against the access points' MACs; never by name);
// this only gives the join its words for the model: a name through the display-name resolver, a state and a last-seen moment.
// What the integration exposes of a client, and so what the map can draw: a client that is connected through an access point says which (`ap_mac`), so it hangs under that access point, over Wi-Fi; a client that is connected with no access point
// is on a cable, but the integration does not say which switch or port (there is no switch MAC or port in a tracker's attributes), so it hangs under the "Ethernet" group with a path-unknown line, never under a switch it was not told; a client that is
// not connected says how it was only when it has the wired-link-speed sensor, and is otherwise a device of the local network (its cable or Wi-Fi is not known), offline while its tracker says it is away. A border router or a Bluetooth proxy that is a client (the tracker is on its own device)
// keeps its own link and sits under its access point. Clients the equipment does not know the access point of (its `ap_mac` is no device of the house) hang under the "Wi-Fi" group, path unknown.
// Must not: import Lit, the DOM or the shell, read the clock, match on a name or an entity id, word anything a person reads, or place a client under equipment its tracker did not name.
import type {HassEntities, Registries} from '../../../core/hass.ts';
import type {Names} from '../../../core/i18n/names.ts';
import {unifiClients, type UnifiInputs} from '../../../providers/unifi-network.ts';
import type {ConnectionClient} from './model.ts';

/** The clients of the house, by device registry id; `[]` for a house without UniFi. A client whose link the tracker does not say (it is not connected, and has no wired link speed) is on the local network, cable or Wi-Fi not known. */
export function clientsOf(
  unifi: UnifiInputs | null,
  registries: Registries,
  states: HassEntities,
  names: Pick<Names, 'name'>,
): ConnectionClient[] {
  if (!unifi) return [];
  return unifiClients(states, registries, unifi.devices).map(client => ({
    id: client.id,
    name: names.name(client.id),
    link: client.link ?? 'network',
    via: client.accessPoint,
    state: client.connected === null ? 'unknown' : client.connected ? 'online' : 'offline',
    lastSeen: client.lastSeen,
  }));
}
