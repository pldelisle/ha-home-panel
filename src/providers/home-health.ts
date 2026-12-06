// The home's health rules as Home Assistant sensors: four scope sensors (Internet, DNS, Pi-hole, UniFi) and the issues sensor of the
// bridge package (`examples/packages/home-health.yaml`), read into `HealthInputs`. The package fixes the default ids; the config's `entities:` may rename them.
// Pattern: an anti-corruption layer (Evans) over Prometheus's vector shape, parsed once with superstruct at the boundary (ADR 0015: parse, don't validate:
// a row that does not parse is dropped, `NaN` and `±Inf` are no number); a scope or an issue the panel has no word for is dropped here, so nothing downstream can show it.
// Must not: call Prometheus (ADR 0068: it reaches the panel only as sensors), hold an address, word anything a person reads, read the clock, or import a feature.
import {array, is, number, record, string, tuple, type, union} from 'superstruct';
import type {ResolvedConfig} from '../core/config.ts';
import type {HassEntities} from '../core/hass.ts';
import {attributeOf, hasState, numberOf} from '../core/states.ts';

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

/** The blocks the later tickets fill in; `null` until then, so a block hides by construction. */
export interface InternetInputs {
  web: {v4: boolean | null; v6: boolean | null};
  rtt: {target: 'cloudflare' | 'google'; ms: number | null}[];
  bps: {down: number | null; up: number | null};
  lines: {group: string; up: boolean; priority: number | null}[];
  speedtest: {downMbps: number; upMbps: number; pingMs: number; at: number} | null;
  plan: {downMbps: number; upMbps: number} | null;
  dropsMonth: number | null;
}

export interface HealthInputs {
  /** A scope the house's rules lack is absent; `since` is the sensor's `last_changed` in milliseconds. */
  scopes: Partial<Record<ScopeKey, {state: HealthState; since: number | null}>>;
  /** The kept issues: Problem, Unknown, Warning, Recovering, Checking, Maintenance, then the oldest first. */
  issues: HealthIssue[];
  /** The kept issues that are not in Maintenance: computed here, never the sensor's state (which counts every scope). */
  issueCount: number;
  internet: InternetInputs | null;
  dns: {responseMs: number | null; blockedPct: number | null} | null;
  wifi: {
    aps: {mac: string | null; name: string; airtimePct: number | null; retriesPer100: number | null}[];
    weakSignal: number | null;
  } | null;
  vpnUsers: number | null;
  dhcp: {network: string; pct: number}[] | null;
}

/** The contract's default entity ids: what the package's `unique_id`s make. The keys are the `entities:` keys that rename them. */
export const HEALTH_IDS = {
  home_health_internet: 'sensor.home_health_internet',
  home_health_dns: 'sensor.home_health_dns',
  home_health_pihole: 'sensor.home_health_pihole',
  home_health_unifi: 'sensor.home_health_unifi',
  home_health_issues: 'sensor.home_health_issues',
} as const;
export type HealthIdKey = keyof typeof HEALTH_IDS;

/** The ids to read: the defaults, each replaced by the `entities:` override when the config gives one. */
export function healthIds(config: Pick<ResolvedConfig, 'entities'>): Record<HealthIdKey, string> {
  const {entities: e} = config;
  return {
    home_health_internet: e.homeHealthInternet ?? HEALTH_IDS.home_health_internet,
    home_health_dns: e.homeHealthDns ?? HEALTH_IDS.home_health_dns,
    home_health_pihole: e.homeHealthPihole ?? HEALTH_IDS.home_health_pihole,
    home_health_unifi: e.homeHealthUnifi ?? HEALTH_IDS.home_health_unifi,
    home_health_issues: e.homeHealthIssues ?? HEALTH_IDS.home_health_issues,
  };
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

/**
 * The bridge's inputs; null when the house has none of its sensors. A scope sensor that reads no number is `unknown` when every
 * scope sensor reads none (the rules are stale) or when an issue names its scope; otherwise the house's rules lack that scope and it is left out.
 */
export function homeHealth(states: HassEntities, config: Pick<ResolvedConfig, 'entities'>): HealthInputs | null {
  const ids = healthIds(config);
  const scopes = (Object.keys(SCOPE_SENSOR) as ScopeKey[]).filter(scope => hasState(states, ids[SCOPE_SENSOR[scope]]));
  if (scopes.length === 0 && !hasState(states, ids.home_health_issues)) return null;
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
    internet: null,
    dns: null,
    wifi: null,
    vpnUsers: null,
    dhcp: null,
  };
}
