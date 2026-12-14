// The Thread RSSI integration (HACS, github.com/thomaswitt/ha-thread-rssi, read at version 1.6.1): each Matter-over-Thread device's status sensor with its links, and the signal sensors that record both directions of a link, read into the generic inputs of spec 56, not a view.
// Pattern: attribute-driven discovery (never by entity id: the ids are the household's) as an anti-corruption layer (Evans), after `unifi-network.ts`: tolerant of a missing attribute, a number out of range, a status or a role it does not know. A status sensor is a `sensor` of platform
// `thread_rssi` whose attribute `thread_rssi` is `node` (or, while it is `unavailable` and says no attribute, whose registry `translation_key` is `status`: the integration's own); a signal sensor's attribute is `signal`. The status sensor's device (`entity.device_id`) is the Matter device in
// the registry (a border router's is the integration's own device), so a display name, an area and the connection map's node come from there. The integration names a border router only where Home Assistant's OpenThread Border Router integration knows it: an Apple or Google hub is
// `? <16 hex>`, an address, which this provider turns into a router of its own (`routers`) that `network.thread.names` (the last 16 digits, lower case) can name.
// Must not: word anything a person reads, rate a link (`src/features/network/thread/rules.ts` does), read the clock, match on an entity id, or look past the registries and the states.
import {threadAddress} from '../core/config.ts';
import type {EntityRegistryEntry, HassEntities, HassEntity, Registries} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {areaOf} from '../core/registry.ts';
import {isAvailable, numberAttributeOf, textAttributeOf} from '../core/states.ts';

/** What a status sensor says; any other value (and `unavailable`) is `unknown`. */
export type ThreadStatus =
  | 'ok'
  | 'partial'
  | 'empty'
  | 'stale'
  | 'unmeasured'
  | 'not_polled'
  | 'timeout'
  | 'error'
  | 'offline'
  | 'source_down'
  | 'unknown';

export type ThreadRole =
  'leader' | 'router' | 'reed' | 'end_device' | 'sleepy' | 'detached' | 'border_router' | 'unknown';

/** What the integration says of a link: its own rating, or null when it says none. */
export type ThreadQuality = 'good' | 'fair' | 'poor' | 'unknown' | 'trel';

export interface ThreadLink {
  /** The peer's opaque id (the same for a device's own status sensor, which is how a link finds its peer); null when the attribute is missing. */
  peerId: string | null;
  /** The peer's name as the panel shows it: the display name of the device when the peer is one of the nodes, the household's name for an address (`network.thread.names`), else the integration's text; null for an address with no name. */
  peer: string | null;
  /** The last 16 hex digits of the peer's address when the integration could only give one, else null. */
  address: string | null;
  peerRole: ThreadRole;
  /** dBm heard by this device; null when not measured. */
  rssi: number | null;
  /** dBm heard by the peer; null when not measured. */
  reverseRssi: number | null;
  /** 0 to 3. */
  lqi: number | null;
  /** Percent of frames in error. */
  errorRate: number | null;
  /** The integration's own rating, when it gave one. */
  quality: ThreadQuality | null;
  /** An end device's confirmed parent. */
  parent: boolean;
  /** The names of the routers this peer is the next hop for. */
  nextHopFor: string[];
}

export interface ThreadNode {
  /** `thread_rssi_id`, the opaque id; the entity id of the status sensor when the sensor is unavailable and has none. */
  id: string;
  /** The status sensor's entity id. */
  entityId: string;
  /** The device registry id of the status sensor's device (the Matter device); null when the entity has none. */
  deviceId: string | null;
  /** Through the display-name resolver. */
  name: string;
  /** The display name of the device's area; '' when it has none. */
  area: string;
  role: ThreadRole;
  status: ThreadStatus;
  /** When the status sensor was last written (a poll), in milliseconds; null when it has none. */
  readAt: number | null;
  /** When the status last changed, in milliseconds: for a device that stopped answering, about when it was last heard; null when it has none. */
  since: number | null;
  /** The parent first, then the others by signal. */
  links: ThreadLink[];
  /** A border router's own summary: the radio neighbours, its weakest reading and who it is with, and how many LAN links it has. */
  radioNeighbors: number | null;
  weakestRssi: number | null;
  weakestPeer: string | null;
  weakestPeerId: string | null;
  trelCount: number | null;
}

/** A router the integration could only give as an address (an Apple or Google hub): a peer with no status sensor of its own. */
export interface ThreadRouter {
  /** The peer's opaque id; the address when the attribute is missing. */
  id: string;
  /** The last 16 hex digits, lower case. */
  address: string;
  /** The household's name for it (`network.thread.names`); null while it has none. */
  name: string | null;
}

export type ThreadMetric = 'rssi' | 'reverse_rssi' | 'weakest_rssi';

/** A signal sensor: one reading of one side of one link, which the recorder keeps statistics for. */
export interface ThreadSignal {
  /** The sensor's entity id. */
  id: string;
  /** The node it belongs to (`thread_rssi_id`). */
  nodeId: string;
  metric: ThreadMetric;
  /** The peer it measures; null on the device's current parent's sensor, which an end device has with no peer (a router's sensors always have one). */
  peerId: string | null;
}

export interface ThreadInputs {
  /** The devices that have a status sensor, by name. */
  nodes: ThreadNode[];
  /** The border routers the integration could name only by an address, by address. */
  routers: ThreadRouter[];
  signals: ThreadSignal[];
}

const STATUSES: ReadonlySet<string> = new Set([
  'ok',
  'partial',
  'empty',
  'stale',
  'unmeasured',
  'not_polled',
  'timeout',
  'error',
  'offline',
  'source_down',
]);
const ROLES: ReadonlySet<string> = new Set([
  'leader',
  'router',
  'reed',
  'end_device',
  'sleepy',
  'detached',
  'border_router',
]);
const QUALITIES: ReadonlySet<string> = new Set(['good', 'fair', 'poor', 'unknown', 'trel']);
const METRICS: ReadonlySet<string> = new Set(['rssi', 'reverse_rssi', 'weakest_rssi']);

const PLATFORM = 'thread_rssi';

/** The enabled sensors of the platform, in the registry's order. */
const entriesOf = ({entities}: Registries): EntityRegistryEntry[] =>
  Object.values(entities ?? {}).filter(
    entry => entry.platform === PLATFORM && !entry.disabled_by && entry.entity_id.startsWith('sensor.'),
  );

/** Every enabled sensor of the integration: what a reader of the Thread signal subscribes to. */
export const threadRssiIds = (registries: Registries): string[] => entriesOf(registries).map(entry => entry.entity_id);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A reading in dBm, from -128 to 0; null for anything else. */
const dbm = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= -128 && value <= 0 ? value : null;

const within = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

const roleOf = (value: unknown): ThreadRole =>
  typeof value === 'string' && ROLES.has(value) ? (value as ThreadRole) : 'unknown';

const moment = (iso: string | undefined): number | null => {
  const ms = Date.parse(iso ?? '');
  return Number.isNaN(ms) ? null : ms;
};

/** `? 00124b0001abcdef`: the integration's name for a peer it cannot name, with the 16 digits of the address; null for any other text. */
const addressOf = (peer: string | null): string | null => (peer?.startsWith('? ') ? threadAddress(peer) : null);

/** A status sensor's node, but for its links (which need every node's name first). */
interface Raw {
  entry: EntityRegistryEntry;
  state: HassEntity;
  id: string;
}

/** The status sensors: those whose attribute says `node`, and an `unavailable` one the registry says is the integration's `status`. */
function statusSensors(entries: EntityRegistryEntry[], states: HassEntities): Raw[] {
  const found: Raw[] = [];
  for (const entry of entries) {
    const state = states[entry.entity_id];
    if (!state) continue;
    const kind = textAttributeOf(states, entry.entity_id, 'thread_rssi');
    if (kind === 'node')
      found.push({entry, state, id: textAttributeOf(states, entry.entity_id, 'thread_rssi_id') ?? entry.entity_id});
    else if (kind === null && !isAvailable(state) && entry.translation_key === 'status')
      found.push({entry, state, id: entry.entity_id});
  }
  return found;
}

function linkOf(raw: unknown, byId: ReadonlyMap<string, ThreadNode>, named: Record<string, string>): ThreadLink | null {
  if (!isRecord(raw)) return null;
  const peerId = text(raw.peer_id);
  const given = text(raw.peer);
  const address = addressOf(given);
  const node = peerId ? byId.get(peerId) : undefined;
  const quality = typeof raw.quality === 'string' && QUALITIES.has(raw.quality) ? (raw.quality as ThreadQuality) : null;
  return {
    peerId,
    peer: node ? node.name : address ? (named[address] ?? null) : given,
    address,
    peerRole: roleOf(raw.peer_role),
    rssi: dbm(raw.rssi),
    reverseRssi: dbm(raw.reverse_rssi),
    lqi: within(raw.lqi, 0, 3),
    errorRate: within(raw.error_rate, 0, 100),
    quality,
    parent: raw.parent === true,
    nextHopFor: Array.isArray(raw.next_hop_for)
      ? raw.next_hop_for.filter((name): name is string => typeof name === 'string')
      : [],
  };
}

/**
 * The Thread signal of the house, read from the integration's sensors; null when the house has no enabled sensor of the platform, or none of them is a device's status. `config.network.thread.names` names the routers
 * the integration could only give as an address; a link to a device that is one of the nodes carries that device's display name.
 */
export function threadRssi(
  states: HassEntities,
  registries: Registries,
  names: Names,
  config: {network: {thread: {names: Readonly<Record<string, string>>}}},
): ThreadInputs | null {
  const entries = entriesOf(registries);
  if (!entries.length) return null;
  const raws = statusSensors(entries, states);
  if (!raws.length) return null;
  const named = config.network.thread.names;
  // the nodes first, with no links, so a link can find its peer's name
  const nodes: ThreadNode[] = raws.map(({entry, state, id}) => {
    const deviceId = entry.device_id ?? null;
    const device = deviceId ? registries.devices?.[deviceId] : undefined;
    const given = textAttributeOf(states, entry.entity_id, 'device');
    // the entity's own area, else its device's, as Home Assistant reads it
    const areaId = areaOf(entry.entity_id, registries);
    return {
      id,
      entityId: entry.entity_id,
      deviceId,
      name: device ? names.name(deviceId as string) : (given ?? names.name(entry.entity_id)),
      area: areaId ? names.name(areaId) : '',
      role: roleOf(textAttributeOf(states, entry.entity_id, 'role')),
      status: STATUSES.has(state.state) ? (state.state as ThreadStatus) : 'unknown',
      readAt: moment(state.last_updated),
      since: moment(state.last_changed),
      links: [],
      radioNeighbors: numberAttributeOf(states, entry.entity_id, 'radio_neighbors'),
      weakestRssi: dbm(state.attributes.weakest_rssi),
      weakestPeer: text(state.attributes.weakest_peer),
      weakestPeerId: text(state.attributes.weakest_peer_id),
      trelCount: numberAttributeOf(states, entry.entity_id, 'trel_count'),
    };
  });
  const byId = new Map(nodes.map(node => [node.id, node]));
  const routers = new Map<string, ThreadRouter>();
  raws.forEach(({state}, index) => {
    const links: unknown = state.attributes.links;
    if (!Array.isArray(links)) return;
    nodes[index].links = links.flatMap(raw => {
      const link = linkOf(raw, byId, named);
      if (!link) return [];
      if (link.address && !routers.has(link.address))
        routers.set(link.address, {
          id: link.peerId ?? link.address,
          address: link.address,
          name: named[link.address] ?? null,
        });
      return [link];
    });
  });
  const signals: ThreadSignal[] = [];
  for (const entry of entries) {
    if (textAttributeOf(states, entry.entity_id, 'thread_rssi') !== 'signal') continue;
    const metric = textAttributeOf(states, entry.entity_id, 'metric');
    const nodeId = textAttributeOf(states, entry.entity_id, 'thread_rssi_id');
    if (!metric || !METRICS.has(metric) || !nodeId) continue;
    signals.push({
      id: entry.entity_id,
      nodeId,
      metric: metric as ThreadMetric,
      peerId: textAttributeOf(states, entry.entity_id, 'peer_id'),
    });
  }
  return {
    nodes: nodes.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    routers: [...routers.values()].sort((a, b) => a.address.localeCompare(b.address)),
    signals,
  };
}
