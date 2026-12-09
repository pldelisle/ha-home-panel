// The icon of each node of the connection map (spec 54, ticket 3): what a device is, from the entities it has, else how it is linked.
// Pattern: a decision table over the registries and the states (Fowler's decision table, the shape of `linkOf`): the first of a fixed order of entity domains the device has wins, and a sensor is told apart by its device class.
// Source: Home Assistant's entity domains and sensor device classes; the equipment's icons are the Network map's (`router`, `switch`, `ap`).
// Must not: import Lit or the DOM, read the clock, match on a name or an entity id, or word anything.
import type {HassEntities, Registries} from '../../../core/hass.ts';
import type {IconName} from '../../../ui/icons.ts';
import type {Link} from './link.ts';
import type {ConnectionModel, ConnectionNode} from './model.ts';

/** The icon of a link type: the node of a group, a count and a device no entity tells apart. */
export const LINK_ICONS: Record<Link, IconName> = {
  ethernet: 'eth',
  wifi: 'wifi',
  thread: 'thread',
  zigbee: 'zigbee',
  zwave: 'link',
  bluetooth: 'bt',
  cloud: 'cloud',
  network: 'link',
};

/** Most specific first: a media player that also has a sensor is a speaker. */
const DOMAINS: readonly [string, IconName][] = [
  ['media_player', 'spk'],
  ['light', 'bulb'],
  ['cover', 'blind'],
  ['lock', 'lock'],
  ['climate', 'therm'],
  ['camera', 'cam'],
  ['fan', 'fan'],
  ['switch', 'plug'],
  ['weather', 'sun'],
];

const SENSOR_CLASSES: Readonly<Record<string, IconName>> = {
  temperature: 'therm',
  humidity: 'therm',
  power: 'meter',
  energy: 'meter',
  current: 'meter',
  voltage: 'meter',
  motion: 'motion',
  occupancy: 'motion',
  presence: 'motion',
  door: 'door',
  window: 'door',
  opening: 'door',
  garage_door: 'door',
  battery: 'batt',
  moisture: 'drop',
};

/** The icon of the first entity that says what the device is: a domain of the table, else a sensor's device class. */
function kindOf(entityIds: readonly string[], states: HassEntities): IconName | null {
  for (const [domain, icon] of DOMAINS) if (entityIds.some(id => id.startsWith(`${domain}.`))) return icon;
  for (const id of entityIds) {
    if (!id.startsWith('sensor.') && !id.startsWith('binary_sensor.')) continue;
    const deviceClass = states[id]?.attributes.device_class;
    const icon = typeof deviceClass === 'string' ? SENSOR_CLASSES[deviceClass] : undefined;
    if (icon) return icon;
  }
  return null;
}

const EQUIPMENT: Readonly<Record<string, IconName>> = {gateway: 'router', switch: 'switch', ap: 'ap'};

/** The icon of every node of the model, by id. A count or a group wears its link's, Home Assistant the house's, the equipment its own. */
export function nodeIcons(
  model: Pick<ConnectionModel, 'nodes' | 'equipmentDevices'>,
  registries: Registries,
  states: HassEntities,
): Map<string, IconName> {
  const byDevice = new Map<string, string[]>();
  for (const entity of Object.values(registries.entities ?? {})) {
    if (!entity.device_id || entity.disabled_by) continue;
    byDevice.set(entity.device_id, [...(byDevice.get(entity.device_id) ?? []), entity.entity_id]);
  }
  const kinds = new Map(model.equipmentDevices.map(({id, kind}) => [id, kind]));
  const icons = new Map<string, IconName>();
  for (const node of model.nodes) icons.set(node.id, iconOf(node, kinds.get(node.id), byDevice, states));
  return icons;
}

function iconOf(
  node: ConnectionNode,
  equipment: string | undefined,
  byDevice: ReadonlyMap<string, readonly string[]>,
  states: HassEntities,
): IconName {
  if (node.role === 'home') return 'house';
  if (node.role === 'equipment') return EQUIPMENT[equipment ?? ''] ?? 'router';
  const link = node.link ?? node.branch;
  const linkIcon = link ? LINK_ICONS[link] : 'more';
  if (node.role !== 'device') return linkIcon;
  return kindOf(byDevice.get(node.id) ?? [], states) ?? linkIcon;
}
