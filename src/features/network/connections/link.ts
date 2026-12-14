// The classifier of the connection map (spec 54, ticket 1): how each device reaches Home Assistant, which devices the map never draws, and which are hubs.
// Pattern: a rules table over the registries, pure functions at the registries seam (Fowler's decision table; the shape of `unifiNetwork`'s discovery by platform); an anti-corruption layer (Evans)
// for the integrations: a device is classed by the platform of its entities (`entity.platform`), never by a name or an entity id.
// Source of the table: the integrations' own manifests (`iot_class`, `dependencies`: `src/providers/integration-manifests.ts`, which the feature receives as data, and whose header says
// the call needs no admin and what a house without the manifests gets), and Home Assistant's registries (`via_device_id`, `connections`, which any signed-in person has).
// What `linkOf` gives: `zigbee`, `zwave`, `thread`, `bluetooth`, `cloud` or `network` (a local-network device whose cable or Wi-Fi is not known). `ethernet` and `wifi` are in the type because the map
// draws them, but they come from the UniFi trackers (ticket 4), never from here. A device with `via_device_id` keeps its own link: the via device is its hub, not its path.
// A Matter device is `thread` only when the registry says so: a `thread` connection, a via device that is a Thread border router (Matter's own integration sets neither today, so Matter reads as `network`), or a sensor of the Thread RSSI integration (spec 56).
// Must not: draw anything, word anything a person reads, call Home Assistant, read the clock, match on a name or an entity id, class a device the owner's rule leaves out (below), or import the shell or another feature.
// The owner's rule (spec 27, amendment 6; spec 54, Rules): nothing about the NAS or the home server is ever classed or drawn, so `linkOf` answers null for an integration in `EXCLUDED_INTEGRATIONS`
// and for a device whose model or manufacturer says NAS or names a NAS maker. A device with no entity has no platform to class by: null too, and the map leaves it out, except a radio coordinator
// (`coordinatorsOf`: a ZHA or Z-Wave coordinator may have no entity, and is then known only by the Zigbee or Z-Wave devices that hang off it through `via_device_id`).
// A service entry (`entry_type: 'service'`: a forecast, the sun, a Supervisor add-on) is drawn only as a cloud service (spec 54's "Cloud, N services"), never as a local device;
// an entity of a `calculated` integration (a helper, the sun) says nothing of how the device is reached and is not counted.
import type {DeviceRegistryEntry, Registries} from '../../../core/hass.ts';
import {isBluetooth, isCloud, type Manifests} from '../../../providers/integration-manifests.ts';

/** How a device reaches Home Assistant. `network` is the local network, cable or Wi-Fi not known. */
export type Link = 'ethernet' | 'wifi' | 'thread' | 'zigbee' | 'zwave' | 'bluetooth' | 'cloud' | 'network';

/**
 * The integrations never shown: the NAS, the containers and the monitoring ones, the home server's own (the Supervisor's host, OS and add-ons, its system monitor),
 * and the panel's own integration. A test names each.
 */
export const EXCLUDED_INTEGRATIONS: ReadonlySet<string> = new Set([
  'synology_dsm',
  'portainer',
  'glances',
  'prometheus',
  'uptime_kuma',
  'proxmoxve',
  'unraid',
  'truenas',
  'qnap',
  'hassio',
  'systemmonitor',
  'netdata',
  'home_panel',
]);

/**
 * A model or a manufacturer that says it is a NAS (`NAS`, `ReadyNAS`, `DiskStation`, `RackStation`), as a word of its own, or names a NAS maker (a Synology device is
 * never drawn, whatever its integration: spec 54, Rules).
 */
const NAS_WORDS =
  /(?<![a-z])(?:ready)?nas(?![a-z])|diskstation|rackstation|synology|qnap|truenas|ixsystems|unraid|asustor|terramaster/i;

// `thread_rssi` is the Thread RSSI integration (spec 56): it adds its sensors to the Matter device it reads, so a device that has them is on Thread, which Matter's own entities never say
const RADIO: Readonly<Record<string, Link>> = {
  zha: 'zigbee',
  zwave_js: 'zwave',
  thread: 'thread',
  otbr: 'thread',
  thread_rssi: 'thread',
};

/** The integrations that are one border router's own: any of their devices is a radio coordinator. */
const OWN_COORDINATOR_PLATFORMS: ReadonlySet<string> = new Set(['thread', 'otbr']);

/** Most specific first: a device with entities of two integrations takes the first of their links in this list. */
const PRECEDENCE: readonly Link[] = ['zigbee', 'zwave', 'thread', 'bluetooth', 'cloud', 'network'];

/** A hub: a device other devices hang off, or a radio coordinator. */
export interface Hub {
  /** The device registry id. */
  id: string;
  /** The hub's own link. */
  link: Link;
  /** The integration's own radio device: a Zigbee or Z-Wave coordinator, a Thread border router; the hub of its link. */
  coordinator: boolean;
}

type Platforms = ReadonlyMap<string, ReadonlySet<string>>;

/** The platforms of each device's entities, by device registry id. */
function platformsOf(registries: Registries): Platforms {
  const byDevice = new Map<string, Set<string>>();
  for (const entity of Object.values(registries.entities ?? {})) {
    if (!entity.device_id || !entity.platform) continue;
    const platforms = byDevice.get(entity.device_id) ?? new Set<string>();
    platforms.add(entity.platform);
    byDevice.set(entity.device_id, platforms);
  }
  return byDevice;
}

const isThreadRouter = (platforms: ReadonlySet<string> | undefined): boolean =>
  [...(platforms ?? [])].some(platform => OWN_COORDINATOR_PLATFORMS.has(platform));

/** Whether the registry says a Matter device is on Thread: a `thread` connection, or a Thread border router as its via device. */
function matterOnThread(device: DeviceRegistryEntry, byDevice: Platforms): boolean {
  if (device.connections?.some(([type]) => type === 'thread')) return true;
  return device.via_device_id ? isThreadRouter(byDevice.get(device.via_device_id)) : false;
}

function linkOfPlatform(
  platform: string,
  device: DeviceRegistryEntry,
  byDevice: Platforms,
  manifests: Manifests | null,
): Link {
  const radio = RADIO[platform];
  if (radio) return radio;
  if (platform === 'matter' && matterOnThread(device, byDevice)) return 'thread';
  if (isBluetooth(manifests, platform)) return 'bluetooth';
  return isCloud(manifests, platform) ? 'cloud' : 'network';
}

/** Whether the owner's rule leaves the device out: an excluded integration among its entities, or a NAS by its model or manufacturer. */
function excluded(device: DeviceRegistryEntry, platforms: ReadonlySet<string>): boolean {
  return (
    [...platforms].some(platform => EXCLUDED_INTEGRATIONS.has(platform)) ||
    NAS_WORDS.test(`${device.model ?? ''} ${device.manufacturer ?? ''}`)
  );
}

function classify(device: DeviceRegistryEntry, byDevice: Platforms, manifests: Manifests | null): Link | null {
  const platforms = byDevice.get(device.id);
  if (!platforms || excluded(device, platforms)) return null;
  const links = new Set(
    [...platforms]
      .filter(platform => manifests?.get(platform)?.iotClass !== 'calculated')
      .map(platform => linkOfPlatform(platform, device, byDevice, manifests)),
  );
  if (device.entry_type === 'service') return links.has('cloud') ? 'cloud' : null;
  return PRECEDENCE.find(link => links.has(link)) ?? null;
}

/**
 * How the device reaches Home Assistant, from the platform of its entities and the manifests (`null` when they could not be read: the provider's table then says which
 * integrations are cloud ones, and the rest read `network`); null when the device is left out: it has no entity (or only `calculated` ones), the owner's rule excludes it, or it is a service entry that is no cloud one.
 */
export function linkOf(device: DeviceRegistryEntry, registries: Registries, manifests: Manifests | null): Link | null {
  return classify(device, platformsOf(registries), manifests);
}

/** The link of every device the map draws, by device registry id: a device `linkOf` answers null for is not in it. */
export function linksOf(registries: Registries, manifests: Manifests | null): Map<string, Link> {
  const byDevice = platformsOf(registries);
  const links = new Map<string, Link>();
  for (const device of Object.values(registries.devices ?? {})) {
    const link = classify(device, byDevice, manifests);
    if (link) links.set(device.id, link);
  }
  return links;
}

/**
 * The hubs among the devices the map draws: a device that is the via device of another drawn device, and a radio coordinator (a border router, or the
 * Zigbee or Z-Wave device the radio's devices hang off), whose hub is its own link. A device left out neither is one nor makes one.
 */
export function hubsOf(registries: Registries, manifests: Manifests | null): Hub[] {
  const links = linksOf(registries, manifests);
  const byDevice = platformsOf(registries);
  const parents = new Set<string>();
  for (const device of Object.values(registries.devices ?? {})) {
    if (device.via_device_id && links.has(device.id) && links.has(device.via_device_id))
      parents.add(device.via_device_id);
  }
  return [...links].flatMap(([id, link]) => {
    const isParent = parents.has(id);
    const coordinator = isThreadRouter(byDevice.get(id)) || (isParent && (link === 'zigbee' || link === 'zwave'));
    return isParent || coordinator ? [{id, link, coordinator}] : [];
  });
}

/**
 * The radio coordinators that have no entity of their own (a ZHA or Z-Wave coordinator device often has none), by device registry id: a device `linkOf` answers null for because it has no
 * entity, that Zigbee or Z-Wave devices the map draws hang off through `via_device_id`. Its link is the one most of them have (a tie takes the more specific). A device the owner's rule leaves
 * out (a NAS by its model) or a service entry is never one, and a device with entities is classed by `linkOf` already.
 */
export function coordinatorsOf(registries: Registries, manifests: Manifests | null): Map<string, Link> {
  const links = linksOf(registries, manifests);
  const byDevice = platformsOf(registries);
  const behind = new Map<string, Link[]>();
  for (const device of Object.values(registries.devices ?? {})) {
    const link = links.get(device.id);
    if (!device.via_device_id || (link !== 'zigbee' && link !== 'zwave')) continue;
    behind.set(device.via_device_id, [...(behind.get(device.via_device_id) ?? []), link]);
  }
  const coordinators = new Map<string, Link>();
  for (const [id, radios] of behind) {
    const device = registries.devices?.[id];
    if (!device || byDevice.has(id) || device.entry_type === 'service' || excluded(device, new Set())) continue;
    const share = (link: Link): number => radios.filter(radio => radio === link).length;
    coordinators.set(id, share('zigbee') >= share('zwave') ? 'zigbee' : 'zwave');
  }
  return coordinators;
}
