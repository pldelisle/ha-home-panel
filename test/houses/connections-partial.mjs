// The partial states of the connection-map test house (spec 54, "Empty and partial states"), each a function of the house of connections.mjs: `plain` (no UniFi: no equipment layer, the branches hang off Home Assistant),
// `one` (only Zigbee, no UniFi: one link type, one branch) and `offline` (every device offline: the equipment disconnected, every tracker away, every other entity of a device unavailable).
// Pattern: Test Data Builder (Meszaros; Freeman and Pryce) as pure transforms of plain data: the house is copied, never changed, so the unit tests and the harness read the same variants.
// A house with no UniFi has no Network page of its own, so the two variants without it carry one sensor of the health bridge, which is what puts the Network subject in the dock (the sheet is then asked for with the sheet request, as there is no map card to hold the button).
// Must not: hold behaviour of its own, read a clock (times stay the markers of clock.mjs), or add a device the full house does not have.

import {stateOf} from './build.mjs';

/** The bridge's Internet scope, the one sensor that makes the Network page exist in a house with no UniFi. */
const bridged = house => ({
  ...house,
  states: {
    ...house.states,
    'sensor.home_health_internet': stateOf('sensor.home_health_internet', 0, {friendly_name: 'Home health internet'}),
  },
});

/** The house without the entities `drop` names, and without the devices that had entities and have none left; a device that never had one (the Zigbee hub) stays when `keepBare` says so. */
function without(house, drop, keepBare = () => true) {
  const had = new Set(Object.values(house.entities).map(entity => entity.device_id));
  const entities = Object.fromEntries(Object.entries(house.entities).filter(([, entity]) => !drop(entity)));
  const left = new Set(Object.values(entities).map(entity => entity.device_id));
  return {
    ...house,
    states: Object.fromEntries(Object.entries(house.states).filter(([id]) => entities[id])),
    entities,
    devices: Object.fromEntries(
      Object.entries(house.devices).filter(([id]) => left.has(id) || (!had.has(id) && keepBare(id))),
    ),
  };
}

/** What a state of a device becomes when the device is offline: the equipment says `disconnected`, a tracker `not_home`, anything else `unavailable`. */
const gone = state =>
  state.entity_id.startsWith('device_tracker.')
    ? 'not_home'
    : state.entity_id.endsWith('_state') && state.state === 'connected'
      ? 'disconnected'
      : 'unavailable';

export const PARTIAL = {
  /** No UniFi: its equipment and its trackers are gone, and the devices of the other integrations stay. */
  plain: house => bridged(without(house, entity => entity.platform === 'unifi')),
  /** One link type: the Zigbee devices and their coordinator alone. */
  one: house =>
    bridged(
      without(
        house,
        entity => entity.platform !== 'zha',
        id => id === 'z_hub',
      ),
    ),
  /** Every device offline, the equipment too; an entity of no device (the sun) and the equipment's uplinks, which are not states of a device, stay as they are. */
  offline: house => ({
    ...house,
    states: Object.fromEntries(
      Object.entries(house.states).map(([id, state]) => {
        const entity = house.entities[id];
        return [id, entity?.device_id && !id.endsWith('_uplink_mac') ? {...state, state: gone(state)} : state];
      }),
    ),
  }),
};

/** A variant of the connection house by name; an unknown name throws, listing the known ones (as an unknown outage does). */
export function variant(name, house) {
  if (!Object.hasOwn(PARTIAL, name))
    throw new Error(`no connection house "${name}": ${Object.keys(PARTIAL).join(', ')}`);
  return PARTIAL[name](house);
}
