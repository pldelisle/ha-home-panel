// The Thread signal's view models (spec 56): the health tile, the card, the sheet (by router, weakest first, by room) and the device sheet, worded.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler), after `networkModel`: `ThreadInputs` in (`threadRssi`'s), the strings, figures and ratings the elements place out; it reads no clock (`deps.now` is the instant), no `hass` and no store, words every
// message through `deps.t` and every number through `deps.fmt`. A name a person gave (a device, a room, a border router) is data and comes as it is. The rules are `rules.ts`'s (credited there): this module rates nothing itself.
// An unnamed border router (an Apple or Google hub, which the integration can only give as an address) is "Border router ·3a1f" until `network.thread.names` names it; the sheet's group for it says so, which is when an admin is offered Name.
// Must not: import Lit, the DOM or the shell, read the clock, hold text a person reads (a catalog key says it), or rate a link.
import {fold} from '../../../core/fold.ts';
import {MINUTE_MS} from '../../../core/figures.ts';
import type {MessageKey} from '../../../core/i18n/en.ts';
import type {Formatters} from '../../../core/i18n/format.ts';
import type {Translate} from '../../../core/i18n/messages.ts';
import type {ThreadInputs, ThreadLink, ThreadNode, ThreadRole, ThreadRouter} from '../../../providers/thread-rssi.ts';
import type {StripSegment, StripView} from '../history.ts';
import {
  ERROR_ATTENTION,
  countLinks,
  isRouting,
  lastRead,
  linkTo,
  mainLink,
  needsAttention,
  parentOf,
  rateDbm,
  rateLink,
  standingOf,
  tailOf,
  tally,
  threadHealth,
  weakestDbm,
  type Attention,
  type HealthState,
  type Rating,
  type Standing,
} from './rules.ts';

/** What the view models' words are made with, and the instant "read 4 min ago" is told against (the models read no clock). */
export interface ThreadDeps {
  t: Translate;
  fmt: Pick<Formatters, 'ago' | 'integer'>;
  now: number;
}

/** The bars a rating fills: three, two, one, none (no reading), none (a LAN link is not rated). */
export const BARS: Record<Rating, 0 | 1 | 2 | 3> = {good: 3, fair: 2, weak: 1, unknown: 0, lan: 0};

const SIGNAL_WORDS: Record<Rating, MessageKey> = {
  good: 'network.thread.signal.good',
  fair: 'network.thread.signal.fair',
  weak: 'network.thread.signal.weak',
  unknown: 'network.thread.signal.unknown',
  lan: 'network.thread.signal.lan',
};
const RATING_WORDS: Record<Rating, MessageKey> = {
  good: 'network.thread.rating.good',
  fair: 'network.thread.rating.fair',
  weak: 'network.thread.rating.weak',
  unknown: 'network.thread.rating.unknown',
  lan: 'network.thread.rating.lan',
};
const ROLE_WORDS: Record<ThreadRole, MessageKey> = {
  leader: 'network.thread.role.leader',
  router: 'network.thread.role.router',
  reed: 'network.thread.role.reed',
  end_device: 'network.thread.role.end_device',
  sleepy: 'network.thread.role.sleepy',
  detached: 'network.thread.role.detached',
  border_router: 'network.thread.role.border_router',
  unknown: 'network.thread.role.unknown',
};
/** The longer words of a role, for the device sheet's sub-line: "sleepy end device". */
const ROLE_LONG: Partial<Record<ThreadRole, MessageKey>> = {
  sleepy: 'network.thread.role.sleepy.long',
  end_device: 'network.thread.role.end_device.long',
  reed: 'network.thread.role.reed.long',
};

/** The word of a rating as a sentence: "Weak signal". */
export const signalWord = (rating: Rating, t: Translate): string => t(SIGNAL_WORDS[rating]);

/** A reading in dBm as the figure: "-89"; "-" while it was not measured. */
const dbmText = (value: number | null, fmt: Pick<Formatters, 'integer'>): string =>
  value === null ? '–' : fmt.integer(value);

/** The name of an unnamed router: "Border router ·3a1f". */
export const routerName = (router: Pick<ThreadRouter, 'address' | 'name'>, t: Translate): string =>
  router.name ?? t('network.thread.borderRouter', {tail: tailOf(router.address)});

/** A link's peer as the page names it: the device's display name, the household's name for a router, else "Border router ·3a1f". */
export const peerName = (link: Pick<ThreadLink, 'peer' | 'address'>, t: Translate): string =>
  link.peer ?? (link.address ? routerName({address: link.address, name: null}, t) : t('network.thread.unknownPeer'));

// ---------- the health tile ----------

const HEALTH_WORDS: Record<HealthState, MessageKey> = {
  good: 'network.thread.health.good',
  fair: 'network.thread.health.fair',
  poor: 'network.thread.health.poor',
  unknown: 'network.thread.health.unknown',
};
const HEALTH_COLORS: Record<HealthState, string> = {
  good: 'var(--ok)',
  fair: 'var(--warn)',
  poor: 'var(--crit)',
  unknown: 'var(--warn)',
};
const DETAIL_WORDS = {
  routerSilent: 'network.thread.detail.routerSilent',
  weak: 'network.thread.detail.weak',
  silent: 'network.thread.detail.silent',
  fair: 'network.thread.detail.fair',
} as const satisfies Record<string, MessageKey>;

/** One stretch of the tile's meter: a share of the devices, in the state's tone. */
export interface MeterPart {
  rating: 'good' | 'fair' | 'weak' | 'silent';
  n: number;
}

export interface ThreadTileView {
  state: HealthState;
  /** The state in one word: "Good", "Fair", "Poor". */
  word: string;
  color: string;
  /** "Thread", or "Thread · 1 weak link" with the worst problem. */
  line: string;
  /** What the meter is made of, in order: good, fair, weak, not answering; the ones that are 0 left out. */
  meter: MeterPart[];
  /** The meter in words, for a screen reader: "21 good links, 2 fair, 1 weak, 1 not answering". */
  meterWords: string;
  /** What a screen reader says of the tile. */
  aria: string;
}

/** The Thread health tile; null for a house the integration is not in. */
export function threadTile(inputs: ThreadInputs | null, deps: ThreadDeps): ThreadTileView | null {
  if (!inputs) return null;
  const {t} = deps;
  const health = threadHealth(inputs);
  const counts = countLinks(inputs);
  const area = t('network.thread.title');
  const line = health.detail
    ? t('network.thread.tile.detail', {detail: t(DETAIL_WORDS[health.detail.kind], {n: health.detail.n})})
    : area;
  const word = t(HEALTH_WORDS[health.state]);
  const meter = (['good', 'fair', 'weak', 'silent'] as const).flatMap(rating =>
    counts[rating] > 0 ? [{rating, n: counts[rating]}] : [],
  );
  const meterWords =
    health.state === 'unknown'
      ? ''
      : t('network.thread.meter', {good: counts.good, fair: counts.fair, weak: counts.weak, silent: counts.silent});
  return {
    state: health.state,
    word,
    color: HEALTH_COLORS[health.state],
    line,
    meter,
    meterWords,
    aria: health.detail
      ? t('network.health.ariaLine', {area, state: word, line})
      : t('network.health.aria', {area, state: word}),
  };
}

/**
 * The tile's meter as the health strip draws it: one stretch for each share of the devices, in the state's tone (good `healthy`, fair `warning`, weak and not answering `problem`), each as long in minutes as it has devices, which is the strip's flex share.
 * The strip's own sentence is for a day of an area; this one's is `meterWords`.
 */
export function meterStrip(meter: readonly MeterPart[]): StripView {
  const tone = {good: 'healthy', fair: 'warning', weak: 'problem', silent: 'problem'} as const;
  const segments: StripSegment[] = [];
  let at = 0;
  for (const part of meter) {
    segments.push({from: at, to: at + part.n * MINUTE_MS, state: tone[part.rating]});
    at += part.n * MINUTE_MS;
  }
  return {from: 0, to: at, segments};
}

// ---------- rows ----------

/** One device of a list: who, where, how it hears and how it is heard. */
export interface ThreadRow {
  /** `thread_rssi_id`: what the device sheet is asked for. */
  key: string;
  name: string;
  /** "Garage · sleepy": the room and the role. */
  sub: string;
  rating: Rating;
  bars: 0 | 1 | 2 | 3;
  /** The device does not answer: no bars, "Not answering" and when it was last heard. */
  silent: boolean;
  /** dBm heard by the device and by its peer ("-89", "-86"); '–' while not measured. */
  heard: string;
  heardBy: string;
  /** "14 %"; null when the integration gave none. */
  error: string | null;
  /** The frame errors need attention (10 % or more). */
  errorHigh: boolean;
  /** Who the row's link goes to: "Bureau lamp"; null when there is none. */
  peer: string | null;
  /** The link is the device's confirmed parent ("Parent"). */
  parent: boolean;
  /** "Last heard 3 h ago" for a device that does not answer; null otherwise. */
  lastHeard: string | null;
  /** The name a screen reader hears: "Weak signal, -89 dBm heard by Garage door sensor, -86 dBm heard by Bureau lamp". */
  aria: string;
}

const roleOf = (node: ThreadNode, t: Translate): string => t(ROLE_WORDS[node.role]);

function lastHeard(node: ThreadNode, deps: ThreadDeps): string | null {
  if (node.since === null) return null;
  return deps.t('network.thread.lastHeard', {
    when: deps.t('network.connections.ago', deps.fmt.ago(node.since, deps.now)),
  });
}

/**
 * A row for a device over a link (its own `mainLink` unless one is given: a group lists the device over the link to that group's router). `peers` names the peer for a link whose peer is a device.
 */
function rowOf(node: ThreadNode, link: ThreadLink | null, deps: ThreadDeps): ThreadRow {
  const {t, fmt} = deps;
  const silent = standingOf(node).silent;
  const rating = link && !silent ? rateLink(link) : 'unknown';
  const peer = link ? peerName(link, t) : null;
  const error = link?.errorRate ?? null;
  const heard = dbmText(link?.rssi ?? null, fmt);
  const heardBy = dbmText(link?.reverseRssi ?? null, fmt);
  const aria = silent
    ? [node.name, t('network.thread.silent'), lastHeard(node, deps)].filter(Boolean).join(', ')
    : link && rating !== 'unknown'
      ? t('network.thread.row.aria', {
          rating: signalWord(rating, t),
          heard: heard,
          device: node.name,
          heardBy: heardBy,
          peer: peer ?? '',
        })
      : `${node.name}, ${signalWord(rating, t)}`;
  return {
    key: node.id,
    name: node.name,
    sub: [node.area, roleOf(node, t)].filter(Boolean).join(' · '),
    rating,
    bars: BARS[rating],
    silent,
    heard,
    heardBy,
    error: error === null ? null : t('network.thread.error', {n: fmt.integer(error)}),
    errorHigh: error !== null && error >= ERROR_ATTENTION,
    peer,
    parent: !!link?.parent,
    lastHeard: silent ? lastHeard(node, deps) : null,
    aria,
  };
}

// ---------- the card ----------

export interface ThreadFigure {
  id: 'good' | 'fair' | 'weak' | 'silent';
  n: number;
  label: string;
}

export interface ThreadCardView {
  title: string;
  /** "24 devices · 3 border routers · read 4 min ago". */
  sub: string;
  /** How many devices need attention: the Issues chip. */
  issues: number;
  figures: ThreadFigure[];
  /** At most four, worst first. */
  rows: ThreadRow[];
  /** "Every link is good" while there is nothing to attend to. */
  allGood: string | null;
  /** "See all 24 devices". */
  seeAll: string;
  /** The whole house has a map button: at least one device the integration reports. */
  devices: number;
}

/** The most rows the card lists. */
export const CARD_ROWS = 4;

const FIGURE_WORDS: Record<ThreadFigure['id'], MessageKey> = {
  good: 'network.thread.figure.good',
  fair: 'network.thread.figure.fair',
  weak: 'network.thread.figure.weak',
  silent: 'network.thread.figure.silent',
};

/** What a list of attention says of a device: the row over the link that stands for it. */
const attentionRow = (attention: Attention, deps: ThreadDeps): ThreadRow => rowOf(attention.node, attention.link, deps);

/** The Thread card; null for a house the integration is not in. */
export function threadCard(inputs: ThreadInputs | null, deps: ThreadDeps): ThreadCardView | null {
  if (!inputs) return null;
  const {t, fmt, now} = deps;
  const {devices, borderRouters} = tally(inputs);
  const attention = needsAttention(inputs);
  const counts = countLinks(inputs);
  const read = lastRead(inputs);
  const parts = [
    t('network.thread.devices', {n: devices}),
    t('network.thread.borderRouters', {n: borderRouters}),
    ...(read === null ? [] : [t('network.thread.read', {when: t('network.connections.ago', fmt.ago(read, now))})]),
  ];
  return {
    title: t('network.thread.title'),
    sub: parts.join(' · '),
    issues: attention.length,
    figures: (['good', 'fair', 'weak', 'silent'] as const).map(id => ({
      id,
      n: counts[id],
      label: t(FIGURE_WORDS[id], {n: counts[id]}),
    })),
    rows: attention.slice(0, CARD_ROWS).map(entry => attentionRow(entry, deps)),
    allGood: attention.length ? null : t('network.thread.allGood'),
    seeAll: t('network.thread.seeAll', {n: devices}),
    devices,
  };
}

// ---------- the sheet ----------

export type ThreadMode = 'router' | 'weakest' | 'rooms';

export interface ThreadSheetOptions {
  mode: ThreadMode;
  /** Only the devices that need attention. */
  issues: boolean;
  /** A search of the names (the tablet's field): case and accents do not matter. */
  query: string;
  /** The person may name an unnamed border router (an admin). */
  isAdmin: boolean;
}

/** A group of the sheet: a router with its children and router peers, a room, or the one list. */
export interface ThreadGroup {
  /** `router:<id>`, `room:<name>`, `other`, `all`: what the element keys the group by. */
  id: string;
  title: string;
  /** "Border router · not named in Home Assistant", "Router · Salon"; '' for a room. */
  sub: string;
  /** The router's icon: a border router's or a router's. */
  kind: 'border' | 'router' | 'room' | 'list';
  rows: ThreadRow[];
  /** The group's router is an address: the household may name it (`Name`), the key being its last 16 hex digits. */
  nameable: {address: string; name: string} | null;
}

export interface ThreadSheetView {
  title: string;
  /** "24 devices · by router". */
  sub: string;
  modes: {value: ThreadMode; label: string}[];
  issues: {count: number; label: string};
  legend: {rating: 'good' | 'fair' | 'weak'; label: string}[];
  groups: ThreadGroup[];
  /** The line a list says when nothing is in it: "Every link is good" with Issues on, "No device found" for a search. */
  empty: string | null;
}

const MODE_WORDS: Record<ThreadMode, MessageKey> = {
  router: 'network.thread.mode.router',
  weakest: 'network.thread.mode.weakest',
  rooms: 'network.thread.mode.rooms',
};
const SUB_WORDS: Record<ThreadMode, MessageKey> = {
  router: 'network.thread.sub.router',
  weakest: 'network.thread.sub.weakest',
  rooms: 'network.thread.sub.rooms',
};

/** The link a node has to a router by its id, or the router's own link to the node turned round (the node hears what the router hears of it). */
function linkBetween(node: ThreadNode, hub: ThreadNode | null, hubId: string): ThreadLink | null {
  const own = linkTo(node, hubId);
  if (own) return own;
  const theirs = hub ? linkTo(hub, node.id) : null;
  if (!theirs) return null;
  return {
    ...theirs,
    peerId: hubId,
    peer: hub?.name ?? null,
    address: null,
    rssi: theirs.reverseRssi,
    reverseRssi: theirs.rssi,
    parent: false,
  };
}

function routerGroups(
  inputs: ThreadInputs,
  keep: (node: ThreadNode) => boolean,
  deps: ThreadDeps,
  isAdmin: boolean,
): ThreadGroup[] {
  const {t} = deps;
  const byId = new Map(inputs.nodes.map(node => [node.id, node]));
  const parents = new Set(inputs.nodes.flatMap(node => parentOf(node)?.peerId ?? []));
  const placed = new Set<string>();
  const group = (hub: {
    id: string;
    name: string;
    sub: string;
    kind: 'border' | 'router';
    node: ThreadNode | null;
    router: ThreadRouter | null;
  }): ThreadGroup => {
    const children = inputs.nodes.filter(node => node.id !== hub.id && parentOf(node)?.peerId === hub.id);
    const peers = inputs.nodes.filter(
      node =>
        node.id !== hub.id &&
        isRouting(node.role) &&
        !children.includes(node) &&
        (!!linkTo(node, hub.id) || !!(hub.node && linkTo(hub.node, node.id))),
    );
    const rows = [...children, ...peers]
      .filter(keep)
      .map(node => {
        placed.add(node.id);
        return rowOf(node, linkBetween(node, hub.node, hub.id), deps);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      id: `router:${hub.id}`,
      title: hub.name,
      sub: hub.sub,
      kind: hub.kind,
      rows,
      nameable: isAdmin && hub.router && hub.router.name === null ? {address: hub.router.address, name: ''} : null,
    };
  };
  const borders = [
    ...inputs.nodes
      .filter(node => node.role === 'border_router')
      .map(node =>
        group({
          id: node.id,
          name: node.name,
          sub: t('network.thread.group.border'),
          kind: 'border',
          node,
          router: null,
        }),
      ),
    ...inputs.routers.map(router =>
      group({
        id: router.id,
        name: routerName(router, t),
        sub: router.name === null ? t('network.thread.group.unnamed') : t('network.thread.group.border'),
        kind: 'border',
        node: null,
        router,
      }),
    ),
  ].sort((a, b) => a.title.localeCompare(b.title));
  const routers = inputs.nodes
    .filter(node => node.role !== 'border_router' && parents.has(node.id) && byId.has(node.id))
    .map(node =>
      group({
        id: node.id,
        name: node.name,
        sub: [t('network.thread.group.router'), node.area].filter(Boolean).join(' · '),
        kind: 'router',
        node,
        router: null,
      }),
    )
    .sort((a, b) => a.title.localeCompare(b.title));
  const groups = [...borders, ...routers];
  const left = inputs.nodes.filter(
    node => keep(node) && !placed.has(node.id) && node.role !== 'border_router' && !parents.has(node.id),
  );
  if (left.length)
    groups.push({
      id: 'other',
      title: t('network.thread.group.other'),
      sub: '',
      kind: 'list',
      rows: left.map(node => rowOf(node, mainLink(node), deps)).sort((a, b) => a.name.localeCompare(b.name)),
      nameable: null,
    });
  // a group with nothing to show (a filter left it empty) is not drawn
  return groups.filter(entry => entry.rows.length);
}

/** The devices by their weakest link first: the ones that do not answer, then by dBm (a device with no reading last), each once. */
function weakestFirst(nodes: readonly ThreadNode[]): ThreadNode[] {
  return nodes
    .map(node => standingOf(node))
    .sort(
      (a: Standing, b: Standing) =>
        Number(b.silent) - Number(a.silent) ||
        (a.dbm ?? Infinity) - (b.dbm ?? Infinity) ||
        a.node.name.localeCompare(b.node.name),
    )
    .map(entry => entry.node);
}

/** The Thread sheet over its three arrangements; null for a house the integration is not in. */
export function threadSheet(
  inputs: ThreadInputs | null,
  options: ThreadSheetOptions,
  deps: ThreadDeps,
): ThreadSheetView | null {
  if (!inputs) return null;
  const {t} = deps;
  const attention = needsAttention(inputs);
  const attending = new Set(attention.map(entry => entry.node.id));
  const words = fold(options.query).trim();
  const keep = (node: ThreadNode): boolean =>
    (!options.issues || attending.has(node.id)) && (!words || fold(node.name).includes(words));
  let groups: ThreadGroup[];
  if (options.mode === 'router') groups = routerGroups(inputs, keep, deps, options.isAdmin);
  else if (options.mode === 'weakest')
    groups = [
      {
        id: 'all',
        title: '',
        sub: '',
        kind: 'list',
        rows: weakestFirst(inputs.nodes.filter(keep)).map(node => rowOf(node, mainLink(node), deps)),
        nameable: null,
      },
    ];
  else {
    const rooms = new Map<string, ThreadNode[]>();
    for (const node of inputs.nodes.filter(keep)) rooms.set(node.area, [...(rooms.get(node.area) ?? []), node]);
    groups = [...rooms]
      .sort(([a], [b]) => Number(a === '') - Number(b === '') || a.localeCompare(b))
      .map(([room, nodes]) => ({
        id: `room:${room}`,
        title: room || t('network.thread.noRoom'),
        sub: '',
        kind: 'room' as const,
        rows: weakestFirst(nodes).map(node => rowOf(node, mainLink(node), deps)),
        nameable: null,
      }));
  }
  const {devices} = tally(inputs);
  const shown = groups.some(group => group.rows.length);
  return {
    title: t('network.thread.title'),
    sub: t(SUB_WORDS[options.mode], {n: devices}),
    modes: (Object.keys(MODE_WORDS) as ThreadMode[]).map(value => ({value, label: t(MODE_WORDS[value])})),
    issues: {count: attention.length, label: t('network.thread.issues')},
    legend: [
      {rating: 'good', label: t('network.thread.legend.good')},
      {rating: 'fair', label: t('network.thread.legend.fair')},
      {rating: 'weak', label: t('network.thread.legend.weak')},
    ],
    groups,
    empty: shown ? null : t(options.query.trim() ? 'network.thread.noMatch' : 'network.thread.allGood'),
  };
}

// ---------- the device sheet ----------

/** One direction of a link, as a card of the device sheet. */
export interface DirectionCard {
  id: 'heard' | 'heardBy';
  /** "Garage door sensor hears Bureau lamp". */
  label: string;
  /** The figure, "-89"; '–' while it was not measured. */
  value: string;
  unit: string;
  /** "Weak"; the word of the rating of the link. */
  word: string;
  rating: Rating;
  bars: 0 | 1 | 2 | 3;
}

export interface ThreadFact {
  id: 'parent' | 'lqi' | 'errors' | 'others' | 'route' | 'read';
  label: string;
  /** One or more lines (the other neighbours are a line each). */
  values: string[];
  /** The value needs attention (frame errors at 10 % or more). */
  high?: boolean;
}

export interface PeerChoice {
  /** The peer's id (the key the picker keeps). */
  id: string;
  label: string;
}

export interface ThreadDeviceView {
  /** The status sensor's id. */
  key: string;
  /** The device registry id, for "In Home Assistant"; null without one. */
  deviceId: string | null;
  title: string;
  /** "Garage · sleepy end device · Thread". */
  sub: string;
  /** The device does not answer: the line that says so, and no cards. */
  silent: string | null;
  cards: DirectionCard[];
  /** The peer shown: for a router, its weakest first and the others to pick; only when it has more than one. */
  peers: PeerChoice[];
  peer: string | null;
  facts: ThreadFact[];
  /** The chart's two signal sensors, or null while the link has no pair of them. */
  signals: {heard: string; heardBy: string} | null;
  /** The legend of the chart: "Heard by the sensor", "Heard by Bureau lamp". */
  legend: {heard: string; heardBy: string};
  /** The chart's title: "Last 24 hours". */
  chartTitle: string;
  /** What the chart says while it has no history yet. */
  chartEmpty: string;
  /** "In Home Assistant" for an admin; null for anyone else or a device with no registry entry. */
  haPath: string | null;
  haLabel: string;
}

/** The link a router's sheet starts on: its weakest, else the first; for an end device, its parent. A peer id the router has chooses its link. */
function shownLink(node: ThreadNode, peerId: string | null): ThreadLink | null {
  return (peerId ? linkTo(node, peerId) : null) ?? mainLink(node) ?? node.links[0] ?? null;
}

/** The sheet of one device, by its status sensor's id (`thread_rssi_id`); null for a device the house does not have. `peerId` picks the link of a router that has several. */
export function threadDevice(
  inputs: ThreadInputs | null,
  key: string,
  peerId: string | null,
  deps: ThreadDeps & {isAdmin: boolean},
): ThreadDeviceView | null {
  const node = inputs?.nodes.find(candidate => candidate.id === key);
  if (!inputs || !node) return null;
  const {t, fmt} = deps;
  const standing = standingOf(node);
  const link = shownLink(node, peerId);
  const peer = link ? peerName(link, t) : null;
  const roleWord = ROLE_LONG[node.role] ? t(ROLE_LONG[node.role] as MessageKey) : roleOf(node, t);
  // each direction is rated by its own reading: the card says what that side hears
  const card = (id: DirectionCard['id'], value: number | null): DirectionCard => {
    const side = rateDbm(value, null);
    return {
      id,
      label:
        id === 'heard'
          ? t('network.thread.hears', {device: node.name, peer: peer ?? ''})
          : t('network.thread.heardBy', {peer: peer ?? '', device: node.name}),
      value: dbmText(value, fmt),
      unit: t('network.thread.dbm'),
      word: t(RATING_WORDS[side]),
      rating: side,
      bars: BARS[side],
    };
  };
  const radioPeers = node.links.filter(candidate => rateLink(candidate) !== 'lan' && candidate.peerId !== null);
  const peers =
    isRouting(node.role) && radioPeers.length > 1
      ? [...radioPeers]
          .sort((a, b) => (weakestDbm(a) ?? Infinity) - (weakestDbm(b) ?? Infinity))
          .map(entry => ({id: entry.peerId as string, label: peerName(entry, t)}))
      : [];
  const others = node.links
    .filter(entry => entry !== link && rateLink(entry) !== 'lan')
    .slice(0, 6)
    .map(entry =>
      t('network.thread.other', {
        peer: peerName(entry, t),
        heard: dbmText(entry.rssi, fmt),
        heardBy: dbmText(entry.reverseRssi, fmt),
      }),
    );
  const facts: ThreadFact[] = [];
  if (link?.parent) facts.push({id: 'parent', label: t('network.thread.fact.parent'), values: [peer ?? '']});
  if (link?.lqi != null)
    facts.push({id: 'lqi', label: t('network.thread.fact.lqi'), values: [t('network.thread.lqiValue', {n: link.lqi})]});
  if (link?.errorRate != null)
    facts.push({
      id: 'errors',
      label: t('network.thread.fact.errors'),
      values: [t('network.thread.error', {n: fmt.integer(link.errorRate)})],
      high: link.errorRate >= ERROR_ATTENTION,
    });
  if (others.length) facts.push({id: 'others', label: t('network.thread.fact.others'), values: others});
  if (link?.nextHopFor.length)
    facts.push({id: 'route', label: t('network.thread.fact.route'), values: [link.nextHopFor.join(', ')]});
  if (node.readAt !== null)
    facts.push({
      id: 'read',
      label: t('network.thread.fact.read'),
      values: [t('network.connections.ago', fmt.ago(node.readAt, deps.now))],
    });
  const pair = link && link.peerId !== null ? signalsOf(inputs, node, link) : null;
  return {
    key: node.id,
    deviceId: node.deviceId,
    title: node.name,
    sub: [node.area, roleWord, t('network.thread.title')].filter(Boolean).join(' · '),
    silent: standing.silent ? [t('network.thread.silent'), lastHeard(node, deps)].filter(Boolean).join('. ') : null,
    cards: link && !standing.silent ? [card('heard', link.rssi), card('heardBy', link.reverseRssi)] : [],
    peers,
    peer: link?.peerId ?? null,
    facts,
    signals: pair,
    legend: {
      heard: t('network.thread.legend.heard', {device: node.name}),
      heardBy: t('network.thread.legend.heardBy', {peer: peer ?? ''}),
    },
    chartTitle: t('network.thread.last24'),
    chartEmpty: t('network.thread.historyStarts'),
    haPath: deps.isAdmin && node.deviceId ? `/config/devices/device/${node.deviceId}` : null,
    haLabel: t('network.thread.inHa'),
  };
}

/**
 * The two signal sensors of a link: what the device hears (`rssi`) and what its peer hears (`reverse_rssi`). A sensor that names its peer belongs to that link. An end device's current sensors have no peer: the
 * integration gives them to its first link (`sensor.py`, `_link`: the confirmed parent, else the strongest it hears, which is the order the links come in), and an end device with one link has only those, so they stand for
 * that first link whether or not its parent is confirmed; a router has none. Null while either is missing, which is when the chart is not drawn.
 */
export function signalsOf(
  inputs: Pick<ThreadInputs, 'signals'>,
  node: Pick<ThreadNode, 'id' | 'role' | 'links'>,
  link: ThreadLink,
): {heard: string; heardBy: string} | null {
  const own = inputs.signals.filter(signal => signal.nodeId === node.id);
  const current = !isRouting(node.role) && (link.parent || node.links[0] === link);
  const find = (metric: 'rssi' | 'reverse_rssi'): string | undefined =>
    (
      own.find(signal => signal.metric === metric && signal.peerId === link.peerId && link.peerId !== null) ??
      (current ? own.find(signal => signal.metric === metric && signal.peerId === null) : undefined)
    )?.id;
  const [heard, heardBy] = [find('rssi'), find('reverse_rssi')];
  return heard && heardBy ? {heard, heardBy} : null;
}
