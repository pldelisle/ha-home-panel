// The home's health rules as Home Assistant sensors: four scope sensors (Internet, DNS, Pi-hole, UniFi), the issues sensor, the internet's sensors, the two
// of DNS and the Wi-Fi's (the airtime and the retries of each access point, the devices with a weak signal, the people on the VPN and the DHCP pools' use) of the bridge package (`examples/packages/home-health.yaml`), read into `HealthInputs`; and the pure rules that read them,
// `internetState`, `activeLine`, `apLoad` (which joins an access point to the bridge's rows) and `internetOutages` (the spans the Internet scope sat at Problem, from its state history), here (not in the Network feature) because the header and the smart stack need them too and may not import a feature (the two-adapters rule).
// The package fixes the default ids; the config's `entities:` may rename them.
// Pattern: an anti-corruption layer (Evans) over Prometheus's vector shape, parsed once with superstruct at the boundary (ADR 0015: parse, don't validate:
// a row that does not parse is dropped, `NaN` and `±Inf` are no number); a scope or an issue the panel has no word for is dropped here, so nothing downstream can show it.
// Must not: call Prometheus (ADR 0068: it reaches the panel only as sensors), hold an address, word anything a person reads, read the clock (`internetState`
// is given the time), import a feature or another provider (so `apLoad` takes an access point's MAC and name as plain data), or join an access point by the household's own name for it (`name_by_user`): the bridge says the controller's name.
import {array, is, number, record, string, tuple, type, union} from 'superstruct';
import type {ResolvedConfig} from '../core/config.ts';
import type {EntityKey} from '../core/entities.ts';
import type {HassEntities} from '../core/hass.ts';
import type {HistoryPoint} from '../core/ha.ts';
import {attributeOf, hasState, numberOf, textOf} from '../core/states.ts';

/** The four areas the panel shows, as the rules' `scope` label names them: Internet, DNS, Pi-hole and UniFi. */
export type ScopeKey = 'internet' | 'dns' | 'pihole' | 'unifi';

/** A phase of the rules. The scope sensors give the first five (the rules' `order`, 0 to 4); Recovering and Maintenance come only from an issue's `phase` label. */
export type HealthState = 'healthy' | 'checking' | 'warning' | 'unknown' | 'problem' | 'recovering' | 'maintenance';

export interface HealthIssue {
  /** The rules' stable id (`wan_down`), which the catalog words. */
  issue: string;
  scope: ScopeKey;
  /** A name (data, not a code string); empty when the rules give none. */
  component: string;
  phase: HealthState;
  /** How long the issue has stood, in seconds; null when the rules' number is not one. */
  ageS: number | null;
}

/** One internet line (`wan_networkgroup`): up when the gateway reports it above 0, and its failover priority (the lowest is the primary). */
export interface InternetLine {
  group: string;
  up: boolean;
  priority: number | null;
}

/** What the bridge says of the line; each part reads null, empty or absent when its sensor is not in the house or has no value. */
export interface InternetInputs {
  /** Whether real websites can be reached over IPv4 and IPv6; null when there is no reading. */
  web: {v4: boolean | null; v6: boolean | null};
  rtt: {target: 'cloudflare' | 'google'; ms: number | null}[];
  /** The line's speed now, in bit/s. */
  bps: {down: number | null; up: number | null};
  /** The two line vectors joined by group, the lowest priority first, a line with none last. */
  lines: InternetLine[];
  /** The last speed test (the best of the gateways'), `at` in milliseconds; null unless the four sensors read. */
  speedtest: {downMbps: number; upMbps: number; pingMs: number; at: number} | null;
  plan: {downMbps: number; upMbps: number} | null;
  /** The drops in the last 30 days. */
  dropsMonth: number | null;
  /** When the sensors that decide `internetState` last changed (`last_changed`, in milliseconds): the later of the web checks, and the lines. */
  since: {web: number | null; lines: number | null};
}

/** What the bridge says of DNS: how fast lookups are answered and how many the ad blocker stopped. */
export interface DnsInputs {
  /** How long DNS takes to answer, in milliseconds. */
  responseMs: number | null;
  /** The share of lookups blocked in the last 24 hours (a rolling day, not since midnight), in percent: 18 is 18 %. */
  blockedShare: number | null;
}

/** One access point as the bridge says it: the MAC when the series carry one (an unconfirmed pitfall: the radio series may not) and the controller's name for it, with its airtime and its retries. */
export interface ApHealth {
  /** Lower-case with colons; null when the series carry no `mac`. */
  mac: string | null;
  /** The controller's name for the device (`name`, never the household's): empty when the series carry none. */
  name: string;
  /** How busy the radio's airtime is, in percent; null when the airtime sensor has no row for the access point or reads no number. */
  airtimePct: number | null;
  /** Retransmitted packets for each 100 sent. It can exceed 100: a clue, not a fault. */
  retriesPer100: number | null;
}

export interface WifiInputs {
  aps: ApHealth[];
  /** The devices whose signal is weak; null when the sensor is missing or reads no count. */
  weakSignal: number | null;
}

/** A DHCP pool's use: the network it serves and how much of it is taken, in percent. */
export interface DhcpPool {
  network: string;
  pct: number;
}

export interface HealthInputs {
  /** A scope the house's rules lack is absent; `since` is the sensor's `last_changed` in milliseconds. */
  scopes: Partial<Record<ScopeKey, {state: HealthState; since: number | null}>>;
  /** The kept issues: Problem, Unknown, Warning, Recovering, Checking, Maintenance, then the oldest first. */
  issues: HealthIssue[];
  /** The kept issues that are not in Maintenance: computed here, never the sensor's state (which counts every scope). */
  issueCount: number;
  /** Null when the house has none of the internet's sensors, so the block hides by construction; the blocks below stay null until the later tickets fill them in. */
  internet: InternetInputs | null;
  /** The DNS card's two figures: null when the house has neither sensor, else each part is null when its sensor is missing or reads no number. */
  dns: DnsInputs | null;
  /** The Wi-Fi's sensors: null when the house has none of the airtime, the retries or the weak-signal sensors. */
  wifi: WifiInputs | null;
  /** The people on the VPN; null when the sensor is missing or reads no count. */
  vpnUsers: number | null;
  /** The DHCP pools' use, one row for each network the bridge says (the pools under 80 % too: `dhcpPressure` picks); null when the house has no such sensor. */
  dhcp: DhcpPool[] | null;
}

/** The contract's default entity ids: what the package's `unique_id`s make. The keys are the `entities:` keys that rename them. */
export const HEALTH_IDS = {
  home_health_internet: 'sensor.home_health_internet',
  home_health_dns: 'sensor.home_health_dns',
  home_health_pihole: 'sensor.home_health_pihole',
  home_health_unifi: 'sensor.home_health_unifi',
  home_health_issues: 'sensor.home_health_issues',
  network_web_v4: 'sensor.network_web_v4',
  network_web_v6: 'sensor.network_web_v6',
  network_rtt_cloudflare: 'sensor.network_rtt_cloudflare',
  network_rtt_google: 'sensor.network_rtt_google',
  network_download: 'sensor.network_download',
  network_upload: 'sensor.network_upload',
  network_lines: 'sensor.network_lines',
  network_lines_priority: 'sensor.network_lines_priority',
  network_speedtest_download: 'sensor.network_speedtest_download',
  network_speedtest_upload: 'sensor.network_speedtest_upload',
  network_speedtest_ping: 'sensor.network_speedtest_ping',
  network_speedtest_at: 'sensor.network_speedtest_at',
  network_plan_download: 'sensor.network_plan_download',
  network_plan_upload: 'sensor.network_plan_upload',
  network_drops_month: 'sensor.network_drops_month',
  network_dns_response: 'sensor.network_dns_response',
  network_dns_blocked: 'sensor.network_dns_blocked',
  network_ap_airtime: 'sensor.network_ap_airtime',
  network_ap_retries: 'sensor.network_ap_retries',
  network_weak_signal: 'sensor.network_weak_signal',
  network_vpn_users: 'sensor.network_vpn_users',
  network_dhcp: 'sensor.network_dhcp',
} as const;
export type HealthIdKey = keyof typeof HEALTH_IDS;

/** The `entities:` key that renames each default id (the config's own spelling of the same key, in camel case). */
const OVERRIDE = {
  home_health_internet: 'homeHealthInternet',
  home_health_dns: 'homeHealthDns',
  home_health_pihole: 'homeHealthPihole',
  home_health_unifi: 'homeHealthUnifi',
  home_health_issues: 'homeHealthIssues',
  network_web_v4: 'networkWebV4',
  network_web_v6: 'networkWebV6',
  network_rtt_cloudflare: 'networkRttCloudflare',
  network_rtt_google: 'networkRttGoogle',
  network_download: 'networkDownload',
  network_upload: 'networkUpload',
  network_lines: 'networkLines',
  network_lines_priority: 'networkLinesPriority',
  network_speedtest_download: 'networkSpeedtestDownload',
  network_speedtest_upload: 'networkSpeedtestUpload',
  network_speedtest_ping: 'networkSpeedtestPing',
  network_speedtest_at: 'networkSpeedtestAt',
  network_plan_download: 'networkPlanDownload',
  network_plan_upload: 'networkPlanUpload',
  network_drops_month: 'networkDropsMonth',
  network_dns_response: 'networkDnsResponse',
  network_dns_blocked: 'networkDnsBlocked',
  network_ap_airtime: 'networkApAirtime',
  network_ap_retries: 'networkApRetries',
  network_weak_signal: 'networkWeakSignal',
  network_vpn_users: 'networkVpnUsers',
  network_dhcp: 'networkDhcp',
} as const satisfies Record<HealthIdKey, EntityKey>;

/** The ids to read: the defaults, each replaced by the `entities:` override when the config gives one. */
export function healthIds(config: Pick<ResolvedConfig, 'entities'>): Record<HealthIdKey, string> {
  const keys = Object.keys(HEALTH_IDS) as HealthIdKey[];
  return Object.fromEntries(keys.map(k => [k, config.entities[OVERRIDE[k]] ?? HEALTH_IDS[k]])) as Record<
    HealthIdKey,
    string
  >;
}

/** The sensors that decide `internetState`: the Internet scope and the issues (the state is the rules'), the two web checks, the two line vectors and the response times. The header's stack follows these for its internet cards; the last speed test and the plan are `speedPlanIds`, the speed card's. */
const INTERNET_STATE_KEYS = [
  'home_health_internet',
  'home_health_issues',
  'network_web_v4',
  'network_web_v6',
  'network_lines',
  'network_lines_priority',
  'network_rtt_cloudflare',
  'network_rtt_google',
] as const satisfies readonly HealthIdKey[];

/** The ids `internetState` reads, whatever the config renamed them to. They need no registry, and a house without the bridge has none of them. */
export function internetStateIds(config: Pick<ResolvedConfig, 'entities'>): string[] {
  const ids = healthIds(config);
  return INTERNET_STATE_KEYS.map(key => ids[key]);
}

/** The last speed test's sensors and the plan's: what the stack's "speed below plan" card reads (the line's speed now and the drops stay the Network page's). */
const SPEED_PLAN_KEYS = [
  'network_speedtest_download',
  'network_speedtest_upload',
  'network_speedtest_ping',
  'network_speedtest_at',
  'network_plan_download',
  'network_plan_upload',
] as const satisfies readonly HealthIdKey[];

/** The ids the last speed test and the plan are read from, whatever the config renamed them to. */
export function speedPlanIds(config: Pick<ResolvedConfig, 'entities'>): string[] {
  const ids = healthIds(config);
  return SPEED_PLAN_KEYS.map(key => ids[key]);
}

/** One row of a Prometheus instant vector: its labels, its value (null when `NaN` or `±Inf`) and its timestamp. */
export interface VectorRow {
  metric: Record<string, string>;
  value: number | null;
  at: number;
}

const Row = type({metric: record(string(), string()), value: tuple([number(), union([string(), number()])])});

/** A sample as Prometheus writes it: text (`"4"`, `"NaN"`, `"+Inf"`) or a number. Empty text is no number. */
function sampleOf(raw: string | number): number | null {
  const n = typeof raw === 'number' ? raw : raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** A sensor's `result` attribute (Prometheus's `data.result`) as typed rows; anything that is not a row is dropped. */
export function parseVector(attr: unknown): VectorRow[] {
  if (!is(attr, array())) return [];
  return attr.flatMap(row =>
    is(row, Row) ? [{metric: row.metric, value: sampleOf(row.value[1]), at: row.value[0]}] : [],
  );
}

const SCOPE_BY_LABEL: Record<string, ScopeKey> = {
  Internet: 'internet',
  DNS: 'dns',
  'Pi-hole': 'pihole',
  UniFi: 'unifi',
};
const SCOPE_SENSOR: Record<ScopeKey, HealthIdKey> = {
  internet: 'home_health_internet',
  dns: 'home_health_dns',
  pihole: 'home_health_pihole',
  unifi: 'home_health_unifi',
};
/** The rules' numbers 0 to 4, by their `order`. */
const STATE_BY_NUMBER: HealthState[] = ['healthy', 'checking', 'warning', 'unknown', 'problem'];

/** The ids of the four scope sensors, where the config puts them: what the 24-hour strip asks the recorder for. */
export function scopeIds(config: Pick<ResolvedConfig, 'entities'>): Record<ScopeKey, string> {
  const ids = healthIds(config);
  return {
    internet: ids[SCOPE_SENSOR.internet],
    dns: ids[SCOPE_SENSOR.dns],
    pihole: ids[SCOPE_SENSOR.pihole],
    unifi: ids[SCOPE_SENSOR.unifi],
  };
}

/** A scope sensor's state as the recorder's history keeps it (the rules' number as text, `"4"`) read as a phase; null for text that is no number of the rules' (`unavailable`, `unknown`, `7`). */
export function scopeStateOf(raw: string): HealthState | null {
  const n = parseFloat(raw);
  return STATE_BY_NUMBER[Number.isFinite(n) ? n : -1] ?? null;
}
/** An issue's phase label, and the order the list shows them in. */
const PHASE_BY_LABEL: Record<string, HealthState> = {
  Healthy: 'healthy',
  Checking: 'checking',
  Warning: 'warning',
  Unknown: 'unknown',
  Problem: 'problem',
  Recovering: 'recovering',
  Maintenance: 'maintenance',
};
const PHASE_ORDER: HealthState[] = [
  'problem',
  'unknown',
  'warning',
  'recovering',
  'checking',
  'maintenance',
  'healthy',
];

/** The issues the panel shows: a row with an id, a scope of the four and a phase; any other scope is dropped. */
function readIssues(attr: unknown): HealthIssue[] {
  const issues: HealthIssue[] = [];
  for (const {metric, value} of parseVector(attr)) {
    const scope = SCOPE_BY_LABEL[metric.scope ?? ''];
    if (!metric.issue || !scope) continue;
    // a phase the panel has no name for is read as Unknown, never as fine
    issues.push({
      issue: metric.issue,
      scope,
      component: metric.component ?? '',
      phase: PHASE_BY_LABEL[metric.phase ?? ''] ?? 'unknown',
      ageS: value,
    });
  }
  const rank = (i: HealthIssue) => PHASE_ORDER.indexOf(i.phase);
  return issues.sort((a, b) => rank(a) - rank(b) || (b.ageS ?? -1) - (a.ageS ?? -1));
}

const sinceOf = (states: HassEntities, id: string): number | null => {
  const at = Date.parse(states[id]?.last_changed ?? '');
  return Number.isNaN(at) ? null : at;
};

/** The sensors of the DNS block: the house has the block when it has either of them. */
export const DNS_KEYS = ['network_dns_response', 'network_dns_blocked'] as const satisfies readonly HealthIdKey[];

/** The sensors the access points' tiles read: each access point's airtime and retries. */
export const AP_KEYS = ['network_ap_airtime', 'network_ap_retries'] as const satisfies readonly HealthIdKey[];

/** The sensors of the Wi-Fi block: the house has the block when it has any of them. */
export const WIFI_KEYS = [...AP_KEYS, 'network_weak_signal'] as const satisfies readonly HealthIdKey[];

/** The sensors the Devices card reads from the bridge: the devices with a weak signal, the people on the VPN and the DHCP pools' use. */
export const COUNT_KEYS = [
  'network_weak_signal',
  'network_vpn_users',
  'network_dhcp',
] as const satisfies readonly HealthIdKey[];

/** The sensors of the internet block (every `network_` sensor but the DNS, Wi-Fi, VPN and DHCP ones): the house has the block when it has any of them. */
export const INTERNET_KEYS: readonly HealthIdKey[] = (Object.keys(HEALTH_IDS) as HealthIdKey[]).filter(
  k => k.startsWith('network_') && !([...DNS_KEYS, ...WIFI_KEYS, ...COUNT_KEYS] as readonly string[]).includes(k),
);

/** 1 is true, 0 is false, anything else (no number, 0.5, 2) is no reading. */
function flagOf(states: HassEntities, id: string): boolean | null {
  const n = numberOf(states, id);
  return n === 1 ? true : n === 0 ? false : null;
}

/** The smaller or the larger of two numbers that may be missing: the one there is, or null when neither is. */
const best =
  (pick: (a: number, b: number) => number) =>
  (a: number | null, b: number | null): number | null =>
    a === null ? b : b === null ? a : pick(a, b);
const lowest = best(Math.min);
const latest = best(Math.max);

/** The primary line first: the lowest priority, then a line with none, each then by its name. */
function byPriority(a: InternetLine, b: InternetLine): number {
  const [pa, pb] = [a.priority ?? Infinity, b.priority ?? Infinity];
  return pa === pb ? a.group.localeCompare(b.group) : pa < pb ? -1 : 1;
}

/**
 * The two line vectors joined by `wan_networkgroup`: the state vector says which lines exist and whether each is up (a value above 0; a state that is no
 * number is no line), the priority vector gives each its priority. A group two gateways both report is one line, up if either is, with the lowest priority.
 */
function readLines(states: HassEntities, ids: Record<HealthIdKey, string>): InternetLine[] {
  const lines = new Map<string, InternetLine>();
  for (const {metric, value} of parseVector(attributeOf(states, ids.network_lines, 'result'))) {
    const group = metric.wan_networkgroup;
    if (!group || value === null) continue;
    lines.set(group, {group, up: (lines.get(group)?.up ?? false) || value > 0, priority: null});
  }
  for (const {metric, value} of parseVector(attributeOf(states, ids.network_lines_priority, 'result'))) {
    const line = lines.get(metric.wan_networkgroup ?? '');
    if (line) line.priority = lowest(line.priority, value);
  }
  return [...lines.values()].sort(byPriority);
}

/** The DNS block; null when the house has neither of its sensors. */
function readDns(states: HassEntities, ids: Record<HealthIdKey, string>): DnsInputs | null {
  if (!DNS_KEYS.some(k => hasState(states, ids[k]))) return null;
  return {
    responseMs: numberOf(states, ids.network_dns_response),
    blockedShare: numberOf(states, ids.network_dns_blocked),
  };
}

/** A MAC as the panel keeps it, lower-case with colons, from colons, dashes or bare hex; null when it is none. */
function macOf(raw: string | undefined): string | null {
  const hex = (raw ?? '').toLowerCase().replace(/[^0-9a-f]/g, '');
  return hex.length === 12 ? (hex.match(/../g) as string[]).join(':') : null;
}

/** An access point's identity in a vector row: the `mac` label when it has one, and the `name` label. */
const identityOf = (metric: Record<string, string>): {mac: string | null; name: string} => ({
  mac: macOf(metric.mac),
  name: (metric.name ?? '').trim(),
});

/**
 * Whether two access points are the same: by MAC when both have one, else by the controller's name (never an empty name). The radio series may carry no `mac` (an unconfirmed pitfall), so a row
 * without one joins on the name, and a device with no MAC in the registry does too; two MACs that differ are two devices whatever they are called.
 */
const sameAp = (a: {mac: string | null; name: string}, b: {mac: string | null; name: string}): boolean =>
  a.mac !== null && b.mac !== null ? a.mac === b.mac : a.name !== '' && a.name === b.name;

/** A count of devices or people: a number that is no less than 0, else no reading. */
function countOf(states: HassEntities, id: string): number | null {
  const n = numberOf(states, id);
  return n !== null && n >= 0 ? n : null;
}

/** The Wi-Fi block: the airtime vector and the retries vector joined into one row for each access point (by MAC when the rows have one, else by name), with the weak-signal count; null when the house has none of its sensors. */
function readWifi(states: HassEntities, ids: Record<HealthIdKey, string>): WifiInputs | null {
  if (!WIFI_KEYS.some(k => hasState(states, ids[k]))) return null;
  const aps: ApHealth[] = [];
  const rowOf = (key: 'airtimePct' | 'retriesPer100', attr: unknown) => {
    for (const {metric, value} of parseVector(attr)) {
      const who = identityOf(metric);
      if (who.mac === null && who.name === '') continue;
      let ap = aps.find(candidate => sameAp(candidate, who));
      if (!ap) aps.push((ap = {...who, airtimePct: null, retriesPer100: null}));
      // a row that names the MAC after one that did not teaches the access point its MAC
      ap.mac ??= who.mac;
      ap[key] = value;
    }
  };
  rowOf('airtimePct', attributeOf(states, ids.network_ap_airtime, 'result'));
  rowOf('retriesPer100', attributeOf(states, ids.network_ap_retries, 'result'));
  return {aps, weakSignal: countOf(states, ids.network_weak_signal)};
}

/** The DHCP pools, one for each network the bridge names (a row with no network or no number is dropped); null when the house has no such sensor. */
function readDhcp(states: HassEntities, ids: Record<HealthIdKey, string>): DhcpPool[] | null {
  if (!hasState(states, ids.network_dhcp)) return null;
  return parseVector(attributeOf(states, ids.network_dhcp, 'result')).flatMap(({metric, value}) => {
    const network = (metric.network ?? '').trim();
    return network && value !== null ? [{network, pct: value}] : [];
  });
}

/**
 * What the bridge says of one access point: the row whose MAC is the device's, else the one that has the same name as the controller gives the device (`name`, never the household's `name_by_user`);
 * null when the bridge has no row for it (an access point it does not see), or no Wi-Fi block.
 */
export function apLoad(
  wifi: Pick<WifiInputs, 'aps'> | null,
  device: {mac: string | null; controllerName: string},
): Pick<ApHealth, 'airtimePct' | 'retriesPer100'> | null {
  const who = {mac: macOf(device.mac ?? undefined), name: device.controllerName.trim()};
  return wifi?.aps.find(ap => sameAp(ap, who)) ?? null;
}

/** The internet's block; null when the house has none of its sensors. */
function readInternet(states: HassEntities, ids: Record<HealthIdKey, string>): InternetInputs | null {
  if (!INTERNET_KEYS.some(k => hasState(states, ids[k]))) return null;
  const n = (k: HealthIdKey) => numberOf(states, ids[k]);
  const [downMbps, upMbps, pingMs] = [
    n('network_speedtest_download'),
    n('network_speedtest_upload'),
    n('network_speedtest_ping'),
  ];
  const at = Date.parse(textOf(states, ids.network_speedtest_at) ?? '');
  const [planDown, planUp] = [n('network_plan_download'), n('network_plan_upload')];
  return {
    web: {v4: flagOf(states, ids.network_web_v4), v6: flagOf(states, ids.network_web_v6)},
    rtt: (['cloudflare', 'google'] as const).flatMap(target => {
      const id = ids[`network_rtt_${target}`];
      return hasState(states, id) ? [{target, ms: numberOf(states, id)}] : [];
    }),
    bps: {down: n('network_download'), up: n('network_upload')},
    lines: readLines(states, ids),
    speedtest:
      downMbps !== null && upMbps !== null && pingMs !== null && !Number.isNaN(at)
        ? {downMbps, upMbps, pingMs, at}
        : null,
    plan: planDown !== null && planUp !== null ? {downMbps: planDown, upMbps: planUp} : null,
    dropsMonth: n('network_drops_month'),
    since: {
      web: latest(sinceOf(states, ids.network_web_v4), sinceOf(states, ids.network_web_v6)),
      lines: sinceOf(states, ids.network_lines),
    },
  };
}

/**
 * The bridge's inputs; null when the house has none of its sensors. A scope sensor that reads no number is `unknown` when every
 * scope sensor reads none (the rules are stale) or when an issue names its scope; otherwise the house's rules lack that scope and it is left out.
 */
export function homeHealth(states: HassEntities, config: Pick<ResolvedConfig, 'entities'>): HealthInputs | null {
  const ids = healthIds(config);
  const scopes = (Object.keys(SCOPE_SENSOR) as ScopeKey[]).filter(scope => hasState(states, ids[SCOPE_SENSOR[scope]]));
  const internet = readInternet(states, ids);
  const dns = readDns(states, ids);
  const wifi = readWifi(states, ids);
  const dhcp = readDhcp(states, ids);
  const vpn = hasState(states, ids.network_vpn_users);
  if (
    scopes.length === 0 &&
    !hasState(states, ids.home_health_issues) &&
    internet === null &&
    dns === null &&
    wifi === null &&
    dhcp === null &&
    !vpn
  )
    return null;
  const issues = readIssues(attributeOf(states, ids.home_health_issues, 'result'));
  const readings = scopes.map(scope => {
    const id = ids[SCOPE_SENSOR[scope]];
    return {scope, state: STATE_BY_NUMBER[numberOf(states, id) ?? -1] ?? null, since: sinceOf(states, id)};
  });
  const stale = readings.every(r => r.state === null);
  const result: HealthInputs['scopes'] = {};
  for (const {scope, state, since} of readings) {
    if (state !== null) result[scope] = {state, since};
    else if (stale || issues.some(i => i.scope === scope)) result[scope] = {state: 'unknown', since};
  }
  return {
    scopes: result,
    issues,
    issueCount: issues.filter(i => i.phase !== 'maintenance').length,
    internet,
    dns,
    wifi,
    vpnUsers: countOf(states, ids.network_vpn_users),
    dhcp,
  };
}

/** A stretch the Internet scope sat at Problem, in milliseconds; `to` is null while it still does. */
export interface Outage {
  from: number;
  to: number | null;
}

/** The rules' number for Problem, the scope sensor's state while the internet is out. */
const PROBLEM_STATE = STATE_BY_NUMBER.indexOf('problem');

/**
 * The spans of `window` the Internet scope sensor's history sat at Problem, in order. A point holds from its change to the next point; the span ends at the first point
 * that is not Problem (a gap, `unavailable`, included: the panel does not claim the line came back through a hole in the monitoring), and one that began before the window
 * starts at the window. A point after the window's end is not read. Recovering is no state of the scope sensor, so it can never end a span early.
 */
export function internetOutages(points: readonly HistoryPoint[], window: {start: number; end: number}): Outage[] {
  const known = points.filter(p => p.lastChanged < window.end).sort((a, b) => a.lastChanged - b.lastChanged);
  const spans: Outage[] = [];
  let open: Outage | null = null;
  for (const point of known) {
    // a number, as `homeHealth` reads the sensor: `4.0` is Problem as `4` is
    if (Number(point.state) === PROBLEM_STATE) {
      open ??= {from: Math.max(window.start, point.lastChanged), to: null};
    } else if (open) {
      open.to = Math.max(window.start, point.lastChanged);
      spans.push(open);
      open = null;
    }
  }
  if (open) spans.push(open);
  return spans;
}

/** What the internet is doing, in the five states the panel words. */
export type InternetStatus = 'online' | 'degraded' | 'backup' | 'down' | 'unknown';

export interface InternetState {
  state: InternetStatus;
  /** When the sensor that decided it last changed, in milliseconds, never after `now`; null when that sensor has no time (or nothing decided it). */
  since: number | null;
}

/** The issues of the Internet scope that say the house has no internet: both lines lost, or the one line. */
const NO_INTERNET_ISSUES = new Set(['internet_both', 'wan_down']);

/** The line with the lowest priority that is up, or null when none is: the line the house is using. A line with no priority counts last. */
export function activeLine(lines: readonly InternetLine[]): InternetLine | null {
  return lines.filter(l => l.up).sort(byPriority)[0] ?? null;
}

/** The primary line (the lowest priority) is down while a backup (any other line with a priority) is up. An unconnected backup is not up, so it is not a backup in use. */
function onBackup(lines: readonly InternetLine[]): boolean {
  const [primary, ...backups] = lines.filter(l => l.priority !== null).sort(byPriority);
  return primary !== undefined && !primary.up && backups.some(l => l.up);
}

/**
 * Whether the internet works, in the spec's order of five steps; `health` is null without the bridge and `latency` is the UniFi integration's line latency
 * (`[]` when its sensors are disabled), which stands in for the bridge.
 *  1. No bridge and no latency, or the Internet scope is Unknown: unknown.
 *  2. Both web checks false, or the scope is Problem with the issue `internet_both` or `wan_down`: down.
 *  3. The primary line is down and a backup line is up: backup.
 *  4. The scope is Warning: degraded.
 *  5. Otherwise online by the scope. Without a scope to go on (no bridge, or a bridge whose rules lack the Internet scope): online if a web check
 *     reads true, or any latency (the integration's, or the bridge's response times) reads a number; else unknown.
 * `since` is the `last_changed` of the sensor that decided (the scope, the later web check or the lines), so a time without a sensor is null; a sensor
 * ahead of the tablet's clock reads as now, never as a time to come.
 */
export function internetState(
  health: HealthInputs | null,
  latency: readonly {ms: number | null}[],
  now: number,
): InternetState {
  const scope = health?.scopes.internet;
  const block = health?.internet ?? null;
  const decided = (state: InternetStatus, since: number | null | undefined): InternetState => ({
    state,
    since: since == null ? null : Math.min(since, now),
  });
  if ((health === null && latency.length === 0) || scope?.state === 'unknown') return decided('unknown', scope?.since);
  if (block?.web.v4 === false && block.web.v6 === false) return decided('down', block.since.web);
  if (
    scope?.state === 'problem' &&
    health?.issues.some(i => i.scope === 'internet' && NO_INTERNET_ISSUES.has(i.issue))
  ) {
    return decided('down', scope.since);
  }
  if (block && onBackup(block.lines)) return decided('backup', block.since.lines);
  if (scope?.state === 'warning') return decided('degraded', scope.since);
  if (scope) return decided('online', scope.since);
  if (block?.web.v4 === true || block?.web.v6 === true) return decided('online', block.since.web);
  const answers = [...latency, ...(block?.rtt ?? [])].some(l => l.ms !== null);
  return decided(answers ? 'online' : 'unknown', null);
}
