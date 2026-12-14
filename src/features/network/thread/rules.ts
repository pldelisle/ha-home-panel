// The Thread signal rules (spec 56, "The rules"): how a link is rated, which link stands for a device, what needs attention, and how the health tile reads, each a named pure function with its own test.
// Pattern: small pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core): `ThreadInputs` in, a rating, a link or a list out; the words are the model's. They are the rules of the Thread RSSI integration (MIT, © 2026 Thomas Witt,
// `custom_components/thread_rssi/mesh.py`: the weaker of the measured directions, good at -75 dBm or more, fair to -85, a LAN link rated by nothing, an end device's confirmed parent) re-expressed here in TypeScript with tests; no code is copied.
// A link is rated by the integration's own `quality` when it gives one, and by the same rule computed here only where it is absent. A device stands for itself by one link: an end device's confirmed parent (else the strongest it hears), a router's weakest radio
// link (a router has no parent: its links are its peers). A device needs attention once, at its worst, and a link is counted once however many devices report it: it does not answer, its link is weak or fair, or 10 percent or more of its frames are in error.
// Must not: import Lit, the DOM or the shell, read the clock (`now` is an argument), word a string a person reads, or read an entity (`threadRssi` does).
import type {ThreadInputs, ThreadLink, ThreadNode, ThreadRole, ThreadStatus} from '../../../providers/thread-rssi.ts';

/** How well a link carries: the integration's three words with `unknown` for a link nobody measured and `lan` for a link over the local network (TREL), which has no radio reading and is not rated. */
export type Rating = 'good' | 'fair' | 'weak' | 'unknown' | 'lan';

/** The dBm from which a link is good, and from which it is fair; below the second it is weak. */
export const GOOD_DBM = -75;
export const FAIR_DBM = -85;
/** The share of frames in error, in percent, from which a link needs attention whatever its signal says. */
export const ERROR_ATTENTION = 10;

/** The rating of a pair of readings: the weaker of the directions that were measured, `unknown` when neither was. */
export function rateDbm(local: number | null, remote: number | null): Rating {
  const measured = [local, remote].filter((value): value is number => value !== null);
  if (!measured.length) return 'unknown';
  const worst = Math.min(...measured);
  if (worst >= GOOD_DBM) return 'good';
  return worst >= FAIR_DBM ? 'fair' : 'weak';
}

const QUALITY: Record<NonNullable<ThreadLink['quality']>, Rating> = {
  good: 'good',
  fair: 'fair',
  poor: 'weak',
  unknown: 'unknown',
  trel: 'lan',
};

/** A link's rating: the integration's own when it gave one, else the rule over the two readings. */
export const rateLink = (link: Pick<ThreadLink, 'quality' | 'rssi' | 'reverseRssi'>): Rating =>
  link.quality ? QUALITY[link.quality] : rateDbm(link.rssi, link.reverseRssi);

/** The weaker of a link's measured readings, in dBm; null when neither was measured. */
export function weakestDbm(link: Pick<ThreadLink, 'rssi' | 'reverseRssi'>): number | null {
  const measured = [link.rssi, link.reverseRssi].filter((value): value is number => value !== null);
  return measured.length ? Math.min(...measured) : null;
}

/** The statuses of a device that does not answer: "Not answering". */
const SILENT: ReadonlySet<ThreadStatus> = new Set(['timeout', 'error', 'offline', 'source_down']);
export const isSilent = (status: ThreadStatus): boolean => SILENT.has(status);

/** The roles that route for others: a router, the leader and a border router. A REED is an end device that may become a router. */
const ROUTING: ReadonlySet<ThreadRole> = new Set(['router', 'leader', 'border_router']);
export const isRouting = (role: ThreadRole): boolean => ROUTING.has(role);

/** A link that has a radio reading: not a LAN link. */
const isRadio = (link: ThreadLink): boolean => rateLink(link) !== 'lan';

/** An end device's confirmed parent; undefined for a router (it has none) and for a device whose parent is not confirmed. */
export const parentOf = (node: Pick<ThreadNode, 'links'>): ThreadLink | undefined =>
  node.links.find(link => link.parent);

/**
 * The link that stands for a device: an end device's confirmed parent, else the strongest radio link it hears; a router's weakest radio link that has a reading. Null when the device has none.
 */
export function mainLink(node: Pick<ThreadNode, 'role' | 'links'>): ThreadLink | null {
  const radio = node.links.filter(isRadio);
  if (isRouting(node.role)) {
    const measured = radio.filter(link => weakestDbm(link) !== null);
    return measured.reduce<ThreadLink | null>(
      (worst, link) => (worst === null || (weakestDbm(link) as number) < (weakestDbm(worst) as number) ? link : worst),
      null,
    );
  }
  const parent = parentOf(node);
  if (parent) return parent;
  return radio.reduce<ThreadLink | null>(
    (best, link) => (best === null || (link.rssi ?? -999) > (best.rssi ?? -999) ? link : best),
    null,
  );
}

/** How a device stands: the link that stands for it, its rating and its weakest reading, the frame errors on it, and whether it answers. */
export interface Standing {
  node: ThreadNode;
  link: ThreadLink | null;
  rating: Rating;
  dbm: number | null;
  errorRate: number | null;
  silent: boolean;
}

export function standingOf(node: ThreadNode): Standing {
  const silent = isSilent(node.status);
  const link = mainLink(node);
  return {
    node,
    link,
    rating: link ? rateLink(link) : 'unknown',
    dbm: link ? weakestDbm(link) : null,
    errorRate: link?.errorRate ?? null,
    silent,
  };
}

/** Why a device needs attention: it does not answer, its link is weak or fair, or frames are in error on a link that is good. */
export type AttentionKind = 'silent' | 'weak' | 'errors' | 'fair';

export interface Attention extends Standing {
  kind: AttentionKind;
}

/** What a device's worst reason is, or null when it needs none. A device that does not answer says only that: its readings are old. */
export function attentionKind(standing: Standing): AttentionKind | null {
  if (standing.silent) return 'silent';
  if (standing.rating === 'weak') return 'weak';
  if ((standing.errorRate ?? 0) >= ERROR_ATTENTION) return 'errors';
  return standing.rating === 'fair' ? 'fair' : null;
}

/** The link between two devices, the same whichever of them reports it: the two ids, in order. A link to a peer with no id is the node's own. */
const linkKey = (node: Pick<ThreadNode, 'id'>, link: Pick<ThreadLink, 'peerId' | 'address'>): string =>
  [node.id, link.peerId ?? link.address ?? ''].sort().join('|');

/**
 * The standing of each device, the link it stands for counted once: two routers each report the link between them (the integration leaves a router's children out of its links, `mesh.py`, so a parent link is
 * reported by the end device alone), so when two routers stand for the same link the first by name keeps it and the other says nothing more of it; end devices come first, so a link one of them stands for is theirs.
 * A device that does not answer keeps its place whatever its link was.
 */
function standings(inputs: Pick<ThreadInputs, 'nodes'>): Standing[] {
  const seen = new Set<string>();
  const all = inputs.nodes.map(standingOf);
  const keep = new Set<Standing>();
  for (const standing of [...all].sort((a, b) => Number(isRouting(a.node.role)) - Number(isRouting(b.node.role)))) {
    const key = standing.link && !standing.silent ? linkKey(standing.node, standing.link) : null;
    if (key !== null && seen.has(key)) continue;
    if (key !== null) seen.add(key);
    keep.add(standing);
  }
  return all.filter(standing => keep.has(standing));
}

/**
 * What needs attention, each device once at its worst, a link once: the ones that do not answer first, then by the weakest reading (a device with none last), then by name. The Issues count and the card's list are this.
 */
export function needsAttention(inputs: Pick<ThreadInputs, 'nodes'>): Attention[] {
  return standings(inputs)
    .flatMap(standing => {
      const kind = attentionKind(standing);
      return kind ? [{...standing, kind}] : [];
    })
    .sort(
      (a, b) =>
        Number(b.silent) - Number(a.silent) ||
        (a.dbm ?? Infinity) - (b.dbm ?? Infinity) ||
        (b.errorRate ?? 0) - (a.errorRate ?? 0) ||
        a.node.name.localeCompare(b.node.name),
    );
}

/** The four figures of the card: links by their rating (one for each link, however many devices report it), and the devices that do not answer (counted there and nowhere else). */
export interface LinkCounts {
  good: number;
  fair: number;
  weak: number;
  silent: number;
}

export function countLinks(inputs: Pick<ThreadInputs, 'nodes'>): LinkCounts {
  const counts: LinkCounts = {good: 0, fair: 0, weak: 0, silent: 0};
  for (const {rating, silent} of standings(inputs)) {
    if (silent) counts.silent++;
    else if (rating === 'good' || rating === 'fair' || rating === 'weak') counts[rating]++;
  }
  return counts;
}

export type HealthState = 'good' | 'fair' | 'poor' | 'unknown';

/** What the tile's line names as the worst problem. */
export type HealthDetail = {kind: 'routerSilent' | 'weak' | 'silent' | 'fair'; n: number};

export interface ThreadHealth {
  state: HealthState;
  /** The worst problem, for the line "Thread · 1 weak link"; null when the state is good or unknown. */
  detail: HealthDetail | null;
}

/**
 * The health of the Thread network: Good with no weak link and nothing not answering; Fair with fair links, one weak link or a device that is not answering; Poor with two weak links or more, or a router not answering. Unknown while
 * every status sensor is unavailable (the integration has not read yet, or Home Assistant just started).
 */
export function threadHealth(inputs: Pick<ThreadInputs, 'nodes'>): ThreadHealth {
  const {nodes} = inputs;
  if (!nodes.length || nodes.every(node => node.status === 'unknown')) return {state: 'unknown', detail: null};
  const counts = countLinks(inputs);
  const routerSilent = nodes.filter(node => isRouting(node.role) && isSilent(node.status)).length;
  const detail: HealthDetail | null =
    routerSilent > 0
      ? {kind: 'routerSilent', n: routerSilent}
      : counts.weak > 0
        ? {kind: 'weak', n: counts.weak}
        : counts.silent > 0
          ? {kind: 'silent', n: counts.silent}
          : counts.fair > 0
            ? {kind: 'fair', n: counts.fair}
            : null;
  if (routerSilent > 0 || counts.weak >= 2) return {state: 'poor', detail};
  return {state: detail ? 'fair' : 'good', detail};
}

/** The devices the card counts (those that are not border routers) and the border routers: the nodes the integration reports as one, and the routers it could only give as an address. */
export function tally(inputs: Pick<ThreadInputs, 'nodes' | 'routers'>): {devices: number; borderRouters: number} {
  const borders = inputs.nodes.filter(node => node.role === 'border_router').length;
  return {devices: inputs.nodes.length - borders, borderRouters: borders + inputs.routers.length};
}

/** The last four hex digits of an address: what an unnamed border router is called ("Border router ·3a1f"). */
export const tailOf = (address: string): string => address.slice(-4);

/** The newest poll among the devices, in milliseconds: when the card says "read 4 min ago"; null while none has been written. */
export function lastRead(inputs: Pick<ThreadInputs, 'nodes'>): number | null {
  const times = inputs.nodes.map(node => node.readAt).filter((at): at is number => at !== null);
  return times.length ? Math.max(...times) : null;
}

/** The link of a node to a peer, by the peer's id; null when the node reports none. */
export const linkTo = (node: Pick<ThreadNode, 'links'>, peerId: string | null): ThreadLink | null =>
  (peerId !== null && node.links.find(link => link.peerId === peerId)) || null;
