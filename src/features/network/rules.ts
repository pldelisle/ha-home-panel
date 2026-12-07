// The Network rules: the named pure functions the model and the bar read, each with its own test (spec 27, "The rules and the model").
// Pattern: small pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core): inputs in, a number, a span or a list out, the instant passed in; the words are the model's, but for the health tiles', which `healthTiles` words through `deps.t` and `deps.fmt`. A named function for each rule, tested at known inputs
// (spec 27, user story 41; Fowler, Refactoring, "Extract Function"), with a table of what each domain says online in place of a branch for each, so adding a rule is one function and one test.
// `firmwareCount` is the number of firmware updates waiting; `uptimeSpan` cuts the time since a device came up into a unit and a whole count; `adminHints` is what an admin is told to turn on in Home Assistant when a device
// has no port sensors or the gateway no latency sensors; `watchList` is the devices the config names, each online or not, with its wired link speed when known.
// `healthTiles` is the four health tiles (`cannotCheck` says when none can be checked): one view for each area the house's rules have, in the order Internet, DNS, Network (the `unifi` scope) and Ad blocking (the `pihole` scope), with no merge of scopes. An area's state is its
// scope's, whose number cannot say Recovering or Maintenance (only an issue's `phase` label does): a healthy scope whose top issue is one of those two takes it. The line is the top issue's by the severity order the provider sorted
// the issues in, in the household's words (`network.issue.<id>`), with how long it has stood; an id the catalog lacks reads "{component} needs a look".
// The Internet card's three: `lineInUse` says whether the house is on its main line or its backup (the provider's `activeLine` picks the line; this says which kind), `responseTime` is the quickest answer the bridge or the integration has (the line in use's, for the integration), `downFor` is how long the internet has been down.
// Must not: import Lit, the DOM or the shell, read the clock (`now` is an argument), word a string but through `deps.t` and `deps.fmt` (the model words the rest), read an entity (`readNetwork` does) of a domain it does not name: a watched id of any other domain is unknown, not guessed at, or show an issue the provider dropped or the rules' English labels.
import {DAY_MS, HOUR_MS, MINUTE_MS} from '../../core/figures.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Names} from '../../core/i18n/names.ts';
import {nameOwner} from '../../core/registry.ts';
import {
  activeLine,
  type HealthInputs,
  type HealthIssue,
  type HealthState,
  type InternetLine,
  type InternetState,
  type ScopeKey,
} from '../../providers/home-health.ts';
import type {UnifiInputs} from '../../providers/unifi-network.ts';

/** The number of firmware updates waiting, the access points' counted too. An update that is installing is still waiting: Home Assistant keeps its entity `on` until it is done. */
export const firmwareCount = (unifi: UnifiInputs | null): number =>
  unifi ? unifi.updates.filter(update => update.available).length : 0;

/** How long a device has been up, as the unit the household reads it in and a whole count of it. */
export interface UptimeSpan {
  unit: 'days' | 'hours' | 'minutes';
  n: number;
}

/**
 * How long a device has been up at `now`: whole days from a day, whole hours from an hour, else whole minutes (a minute at least, so a device that has just come up does not read "0"); null when it has no known start
 * (the uptime sensor is a timestamp, which a device may lack). A start after `now` (the device's clock and the panel's differ) is a minute.
 */
export function uptimeSpan(upSince: number | null, now: number): UptimeSpan | null {
  if (upSince === null) return null;
  const span = Math.max(0, now - upSince);
  if (span >= DAY_MS) return {unit: 'days', n: Math.floor(span / DAY_MS)};
  if (span >= HOUR_MS) return {unit: 'hours', n: Math.floor(span / HOUR_MS)};
  return {unit: 'minutes', n: Math.max(1, Math.floor(span / MINUTE_MS))};
}

/**
 * What an admin may turn on in Home Assistant: `ports` for a gateway or a switch that has no port sensors, `latency` for the gateway when the house has no line latency sensor. Home Assistant lists only the enabled
 * entities, so a sensor that is off and one that is absent look the same: the words say "turn on ... if you want", never that something is disabled. Nobody else is told anything: a household member cannot turn a sensor on.
 */
export interface AdminHint {
  hint: 'ports' | 'latency';
  /** The device registry id of the device the hint is about. */
  device: string;
}

export function adminHints(unifi: UnifiInputs | null, user: {isAdmin: boolean}): AdminHint[] {
  if (!unifi || !user.isAdmin) return [];
  const equipment = unifi.devices.filter(device => device.kind !== 'ap');
  const gateway = unifi.devices.find(device => device.kind === 'gateway');
  return [
    ...equipment.filter(device => device.ports.length === 0).map(({id}): AdminHint => ({hint: 'ports', device: id})),
    ...(gateway && unifi.latency.length === 0 ? [{hint: 'latency' as const, device: gateway.id}] : []),
  ];
}

/** Whether a watched device is reachable: `unknown` when its entity says neither (unavailable, unknown) or is of a domain the rule does not read. */
export type WatchState = 'online' | 'offline' | 'unknown';

/** One row of the Devices card. */
export interface WatchedDevice {
  /** The entity id the config names. */
  id: string;
  /** The display name, through the resolver (the household's rename, else Home Assistant's). */
  name: string;
  state: WatchState;
  /** The wired link speed in megabits a second; null for a device that is not online, is not wired, or has no reading. */
  mbps: number | null;
}

/** What each domain a watched id may have says online: the state that means it, for a tracker (`home`) and a binary sensor (`on`), and the one that means it is not (a tracker in any other zone, a binary sensor `off`). */
const READS: Record<string, {online: string; offline: (state: string) => boolean}> = {
  device_tracker: {online: 'home', offline: state => state !== 'unavailable' && state !== 'unknown'},
  binary_sensor: {online: 'on', offline: state => state === 'off'},
};

const domainOf = (id: string): string => id.slice(0, id.indexOf('.'));

function stateOf(id: string, states: HassEntities): WatchState {
  const reads = Object.hasOwn(READS, domainOf(id)) ? READS[domainOf(id)] : undefined;
  const state = states[id]?.state ?? '';
  if (!reads) return 'unknown';
  if (state === reads.online) return 'online';
  return reads.offline(state) ? 'offline' : 'unknown';
}

/**
 * The watched devices, in the config's order: each id the house has, with its display name, whether it is online and, for a device that is online and wired, its link speed. An id the house does not have has no
 * row (the config card names it, `checkHouse`). The speed is joined from `unifi.wired` by the name of the tracker's device (`nameOwner`, as the provider names the wired sensor), the client's own, so a rename of the
 * tracker alone in `names:` still joins; without the registries, or for a tracker with no named device, the tracker's own display name.
 */
export function watchList(
  watch: readonly string[],
  states: HassEntities,
  names: Names,
  unifi: Pick<UnifiInputs, 'wired'> | null,
  registries: Registries = {},
): WatchedDevice[] {
  return watch
    .filter(id => Object.hasOwn(states, id))
    .map(id => {
      const name = names.name(id);
      const state = stateOf(id, states);
      const owner = names.name(nameOwner(id, registries));
      const mbps = state === 'online' ? (unifi?.wired.find(client => client.name === owner)?.mbps ?? null) : null;
      return {id, name, state, mbps: mbps !== null && mbps > 0 ? mbps : null};
    });
}

/** What the rules' words are made with. */
export interface HealthDeps {
  t: Translate;
  fmt: Formatters;
}

/** The four areas, in the order the page shows them, with the words of each. */
const AREAS: readonly {scope: ScopeKey; word: MessageKey}[] = [
  {scope: 'internet', word: 'network.health.internet'},
  {scope: 'dns', word: 'network.health.dns'},
  {scope: 'unifi', word: 'network.health.network'},
  {scope: 'pihole', word: 'network.health.adBlocking'},
];

/** The scopes of the four areas, in the order the page shows them, and each area's name. */
export const HEALTH_SCOPES: readonly ScopeKey[] = AREAS.map(area => area.scope);
export const HEALTH_AREAS = Object.fromEntries(AREAS.map(area => [area.scope, area.word])) as Record<
  ScopeKey,
  MessageKey
>;

/** The word of each of the seven states, and its colour: the attention pill's tokens for what needs a look (`warn` and `crit`), `ok` for good, and the quiet `fg3` for a phase that is not a fault (checking, recovering, maintenance). */
const STATES: Record<HealthState, {word: MessageKey; color: string}> = {
  healthy: {word: 'network.health.healthy', color: 'var(--ok)'},
  checking: {word: 'network.health.checking', color: 'var(--fg3)'},
  warning: {word: 'network.health.warning', color: 'var(--warn)'},
  unknown: {word: 'network.health.unknown', color: 'var(--warn)'},
  problem: {word: 'network.health.problem', color: 'var(--crit)'},
  recovering: {word: 'network.health.recovering', color: 'var(--fg3)'},
  maintenance: {word: 'network.health.maintenance', color: 'var(--fg3)'},
};

/** The household's words for each issue id of the four kept scopes. The `nas_*`, `disk*`, `storage_*`, `container_*` and `app_*` ids have none: the provider drops those issues, so nothing downstream meets them. */
const ISSUE_WORDS = {
  dns_failure: 'network.issue.dns_failure',
  dns_failure_v6: 'network.issue.dns_failure_v6',
  dns_ipv6_unverified: 'network.issue.dns_ipv6_unverified',
  dns_slow: 'network.issue.dns_slow',
  https_cloudflare: 'network.issue.https_cloudflare',
  https_google: 'network.issue.https_google',
  https_v6_cloudflare: 'network.issue.https_v6_cloudflare',
  https_v6_google: 'network.issue.https_v6_google',
  icmp_cloudflare: 'network.issue.icmp_cloudflare',
  icmp_google: 'network.issue.icmp_google',
  icmp_v6_cloudflare: 'network.issue.icmp_v6_cloudflare',
  icmp_v6_google: 'network.issue.icmp_v6_google',
  internet_both: 'network.issue.internet_both',
  internet_v6: 'network.issue.internet_v6',
  pihole_api: 'network.issue.pihole_api',
  unifi_devices: 'network.issue.unifi_devices',
  unifi_web: 'network.issue.unifi_web',
  wan_down: 'network.issue.wan_down',
} as const satisfies Record<string, MessageKey>;

/** The issue ids the catalog words one by one (the `coverage_*` family has one message for all, with the component). */
export const ISSUE_IDS: readonly string[] = Object.keys(ISSUE_WORDS);

/** One of the four health tiles. */
export interface HealthTileView {
  scope: ScopeKey;
  /** The area's name: "Internet", "DNS", "Network", "Ad blocking". */
  area: string;
  state: HealthState;
  /** The state in one word. */
  word: string;
  /** The state's colour, a CSS token the attention pill's levels share. */
  color: string;
  /** The top issue's line with how long it has stood; empty when the area has no issue. */
  line: string;
  /** What a screen reader says: the area, the state and the line. */
  aria: string;
}

/** The words of an issue: its catalog message, the `coverage_*` family's, or "{component} needs a look" for an id the panel does not know (a new rule shows up before the panel learns it). */
function issueWords(issue: HealthIssue, area: string, t: Translate): string {
  const component = issue.component || area;
  const known = (ISSUE_WORDS as Record<string, MessageKey | undefined>)[issue.issue];
  if (known) return t(known);
  return t(issue.issue.startsWith('coverage_') ? 'network.issue.coverage' : 'network.issue.other', {component});
}

/**
 * The four health tiles at `now` (the clock the page reads, in milliseconds): one for each area the house's rules have, none for a house with no bridge.
 * The tile's state is the scope's, never the issues' (the two can disagree for a moment, two polls apart), except for the two phases the scope's number cannot carry.
 */
export function healthTiles(health: HealthInputs | null, now: number, deps: HealthDeps): HealthTileView[] {
  if (!health) return [];
  const {t, fmt} = deps;
  return AREAS.flatMap(({scope, word}) => {
    const reading = health.scopes[scope];
    if (!reading) return [];
    const area = t(word);
    // the issues are sorted by the severity order, so the first of the scope is its top one
    const top = health.issues.find(issue => issue.scope === scope);
    const state: HealthState =
      reading.state === 'healthy' && (top?.phase === 'recovering' || top?.phase === 'maintenance')
        ? top.phase
        : reading.state;
    const stateWord = t(STATES[state].word);
    let line = '';
    if (top) {
      // the rules' age when it is a number, else how long the scope has been where it is
      const ageMs =
        top.ageS !== null ? top.ageS * 1000 : reading.since !== null ? Math.max(0, now - reading.since) : null;
      const words = issueWords(top, area, t);
      line = ageMs === null ? words : t('network.health.aged', {line: words, age: fmt.durationShort(ageMs)});
    }
    return [
      {
        scope,
        area,
        state,
        word: stateWord,
        color: STATES[state].color,
        line,
        aria: line
          ? t('network.health.ariaLine', {area, state: stateWord, line})
          : t('network.health.aria', {area, state: stateWord}),
      },
    ];
  });
}

/** The bridge has scopes and not one of them can be checked: the rules are stale or the monitoring is down, so the page says it cannot check rather than claim anything. */
export function cannotCheck(health: HealthInputs | null): boolean {
  const states = Object.values(health?.scopes ?? {});
  return states.length > 0 && states.every(scope => scope.state === 'unknown');
}

/** Which line the house is on: its main line (the lowest priority), its backup (any other) or none (no line is up, or the house has no line to say). */
export function lineInUse(lines: readonly InternetLine[]): 'primary' | 'backup' | null {
  const active = activeLine(lines);
  if (!active) return null;
  const rank = (line: InternetLine) => line.priority ?? Infinity;
  const main = lines.reduce((best, line) => (rank(line) < rank(best) ? line : best));
  return active === main || rank(active) === rank(main) ? 'primary' : 'backup';
}

const lowestOf = (values: readonly (number | null)[]): number | null => {
  const numbers = values.filter((value): value is number => value !== null);
  return numbers.length ? Math.min(...numbers) : null;
};

/**
 * How fast the internet answers now, in milliseconds: the quickest of the bridge's web targets, else the quickest of the integration's latency sensors on the line in use (the main line's when none is known), else
 * any of them (a backup line's latency is a reading too, when the line in use has none); null when nothing reads a number.
 */
export function responseTime(
  health: Pick<HealthInputs, 'internet'> | null,
  latency: readonly {line: 'primary' | 'backup'; ms: number | null}[],
  inUse: 'primary' | 'backup' | null,
): number | null {
  const web = lowestOf(health?.internet?.rtt.map(target => target.ms) ?? []);
  if (web !== null) return web;
  const own = lowestOf(latency.filter(sensor => sensor.line === (inUse ?? 'primary')).map(sensor => sensor.ms));
  return own ?? lowestOf(latency.map(sensor => sensor.ms));
}

/** How long the internet has been down at `now`, in milliseconds: null unless it is down and a sensor says since when; a time ahead of the clock is no time at all. */
export function downFor(state: Pick<InternetState, 'state' | 'since'>, now: number): number | null {
  return state.state === 'down' && state.since !== null ? Math.max(0, now - state.since) : null;
}
