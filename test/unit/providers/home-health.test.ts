// homeHealth, healthIds and parseVector: the bridge package's four scope sensors and its issues sensor, read into HealthInputs.
// The vectors are what Prometheus's instant query returns, as Home Assistant keeps them in the `result` attribute. Only the four
// scopes of the panel (Internet, DNS, Pi-hole, UniFi) get through; any other scope's issue is dropped here.
import {describe, expect, test} from 'vitest';
import {entity} from '../fake-hass.ts';
import {houseOf, storeOf} from '../features/media/support.ts';
import {HEALTH_IDS, healthIds, homeHealth, parseVector} from '../../../src/providers/home-health.ts';

type State = ReturnType<typeof entity>;

const read = (states: State[], config: unknown = {}) => {
  const hass = houseOf([], states);
  return homeHealth(hass.states, storeOf(hass, config).config);
};

const row = (metric: Record<string, string>, value: string | number = '3600') => ({
  metric,
  value: [1_700_000_000, value],
});
const issue = (id: string, scope: string, phase: string, age: string | number = '60', component = 'Gateway') =>
  row({issue: id, scope, component, phase}, age);

const scope = (id: keyof typeof HEALTH_IDS, state: string, changed?: string): State => ({
  ...entity(HEALTH_IDS[id], state),
  ...(changed && {last_changed: changed}),
});
const issues = (...result: unknown[]) => entity(HEALTH_IDS.home_health_issues, String(result.length), {result});

const ALL_OK = [
  scope('home_health_internet', '0'),
  scope('home_health_dns', '0'),
  scope('home_health_pihole', '0'),
  scope('home_health_unifi', '0'),
];

describe('the ids', () => {
  test('are the contract defaults', () => {
    expect(healthIds(storeOf(houseOf([], [])).config)).toEqual(HEALTH_IDS);
  });

  test('take the entities: overrides under the key without the sensor prefix', () => {
    const {config} = storeOf(houseOf([], []), {
      entities: {home_health_issues: 'sensor.my_issues', home_health_unifi: 'sensor.my_unifi'},
    });
    expect(healthIds(config)).toEqual({
      ...HEALTH_IDS,
      home_health_issues: 'sensor.my_issues',
      home_health_unifi: 'sensor.my_unifi',
    });
  });

  test('an override is the sensor that is read', () => {
    const result = read([entity('sensor.my_unifi', '4')], {entities: {home_health_unifi: 'sensor.my_unifi'}});
    expect(result?.scopes).toEqual({unifi: {state: 'problem', since: Date.parse('2026-01-01T00:00:00+00:00')}});
  });
});

describe('parseVector', () => {
  test('types the rows of Prometheus, with the number read from its text', () => {
    expect(parseVector([row({scope: 'DNS'}, '2'), {metric: {}, value: [5, 7]}])).toEqual([
      {metric: {scope: 'DNS'}, value: 2, at: 1_700_000_000},
      {metric: {}, value: 7, at: 5},
    ]);
  });

  test('reads NaN, the infinities and empty text as no number', () => {
    const rows = parseVector(['NaN', '+Inf', '-Inf', 'Infinity', '', '  ', 'x', Infinity].map(v => row({}, v)));
    expect(rows).toHaveLength(8);
    expect(rows.every(r => r.value === null)).toBe(true);
  });

  test('drops a row that does not parse and answers an empty list for what is no list', () => {
    expect(
      parseVector([null, 'x', {metric: {a: 1}, value: [1, '2']}, {metric: {}, value: ['1', '2']}, {metric: {}}]),
    ).toEqual([]);
    expect(parseVector(undefined)).toEqual([]);
    expect(parseVector({metric: {}, value: [1, '2']})).toEqual([]);
  });
});

describe('homeHealth', () => {
  test('is null when the house has no bridge sensor', () => {
    expect(read([entity('sensor.other', '1')])).toBeNull();
  });

  test('maps the numbers 0 to 4 to Healthy, Checking, Warning, Unknown and Problem, with the time they changed', () => {
    const changed = '2026-12-01T12:00:00+00:00';
    const result = read([
      scope('home_health_internet', '0', changed),
      scope('home_health_dns', '1'),
      scope('home_health_pihole', '2'),
      scope('home_health_unifi', '4'),
      issues(issue('x', 'UniFi', 'Problem')),
    ]);
    expect(result?.scopes).toEqual({
      internet: {state: 'healthy', since: Date.parse(changed)},
      dns: {state: 'checking', since: Date.parse('2026-01-01T00:00:00Z')},
      pihole: {state: 'warning', since: Date.parse('2026-01-01T00:00:00Z')},
      unifi: {state: 'problem', since: Date.parse('2026-01-01T00:00:00Z')},
    });
    expect(read([scope('home_health_dns', '3')])?.scopes.dns?.state).toBe('unknown');
  });

  test('a number that is not 0 to 4 is no reading, and a time that is not one is no since', () => {
    const result = read([
      scope('home_health_internet', '7'),
      scope('home_health_dns', '1.5'),
      scope('home_health_pihole', '-1'),
      scope('home_health_unifi', '0', 'later'),
    ]);
    expect(result?.scopes).toEqual({unifi: {state: 'healthy', since: null}});
  });

  test('every scope sensor unknown or unavailable means the rules are stale: all unknown', () => {
    const result = read([
      scope('home_health_internet', 'unknown'),
      scope('home_health_dns', 'unavailable'),
      scope('home_health_pihole', 'unknown'),
      scope('home_health_unifi', 'unknown'),
    ]);
    expect(Object.entries(result?.scopes ?? {}).map(([k, v]) => [k, v.state])).toEqual([
      ['internet', 'unknown'],
      ['dns', 'unknown'],
      ['pihole', 'unknown'],
      ['unifi', 'unknown'],
    ]);
  });

  test('one scope unknown with an issue of its scope is unknown; with no issue it is absent from this house', () => {
    const states = [
      scope('home_health_internet', '0'),
      scope('home_health_dns', '0'),
      scope('home_health_pihole', 'unknown'),
      scope('home_health_unifi', 'unknown'),
    ];
    const result = read([...states, issues(issue('pihole_down', 'Pi-hole', 'Checking'))]);
    expect(Object.keys(result?.scopes ?? {})).toEqual(['internet', 'dns', 'pihole']);
    expect(result?.scopes.pihole?.state).toBe('unknown');
    expect(Object.keys(read(states)?.scopes ?? {})).toEqual(['internet', 'dns']);
  });

  test('a scope whose sensor does not exist is absent', () => {
    expect(Object.keys(read([scope('home_health_dns', '0')])?.scopes ?? {})).toEqual(['dns']);
  });

  test('the issues sensor alone is a bridge, and an empty or missing result is no issues', () => {
    expect(read([entity(HEALTH_IDS.home_health_issues, '0')])).toMatchObject({scopes: {}, issues: [], issueCount: 0});
    expect(read([issues()])).toMatchObject({scopes: {}, issues: [], issueCount: 0});
  });

  test('the blocks of the later tickets are null', () => {
    expect(read(ALL_OK)).toMatchObject({internet: null, dns: null, wifi: null, vpnUsers: null, dhcp: null});
  });
});

describe('the issues', () => {
  test('drop any scope but the four, a Synology issue included, and the rows that are not issues', () => {
    const result = read([
      ...ALL_OK,
      issues(
        issue('wan_down', 'Internet', 'Problem'),
        issue('nas_unreachable', 'Synology', 'Problem'),
        issue('container_missing', 'Containers', 'Warning'),
        row({issue: 'no_scope', phase: 'Problem'}),
        row({scope: 'DNS', phase: 'Problem'}),
        {metric: {issue: 'bad'}},
      ),
    ]);
    expect(result?.issues.map(i => i.issue)).toEqual(['wan_down']);
    expect(JSON.stringify(result)).not.toMatch(/Synology|nas_|Containers|container_/);
  });

  test('keep the four scopes under their keys, with the component and the age', () => {
    const result = read([
      ...ALL_OK,
      issues(
        issue('a', 'Internet', 'Problem', '10', 'Line 1'),
        issue('b', 'DNS', 'Problem', '20'),
        issue('c', 'Pi-hole', 'Problem', '30'),
        issue('d', 'UniFi', 'Problem', '40'),
      ),
    ]);
    expect(result?.issues).toEqual([
      {issue: 'd', scope: 'unifi', component: 'Gateway', phase: 'problem', ageS: 40},
      {issue: 'c', scope: 'pihole', component: 'Gateway', phase: 'problem', ageS: 30},
      {issue: 'b', scope: 'dns', component: 'Gateway', phase: 'problem', ageS: 20},
      {issue: 'a', scope: 'internet', component: 'Line 1', phase: 'problem', ageS: 10},
    ]);
  });

  test('are sorted Problem, Unknown, Warning, Recovering, Checking, Maintenance, then the oldest first', () => {
    const result = read([
      ...ALL_OK,
      issues(
        issue('maint', 'DNS', 'Maintenance', '9000'),
        issue('check', 'DNS', 'Checking', '100'),
        issue('recover', 'DNS', 'Recovering', '100'),
        issue('warn_young', 'DNS', 'Warning', '10'),
        issue('warn_old', 'DNS', 'Warning', '500'),
        issue('unk', 'DNS', 'Unknown', '5'),
        issue('prob', 'DNS', 'Problem', '1'),
        issue('healthy', 'DNS', 'Healthy', '1'),
      ),
    ]);
    expect(result?.issues.map(i => i.issue)).toEqual([
      'prob',
      'unk',
      'warn_old',
      'warn_young',
      'recover',
      'check',
      'maint',
      'healthy',
    ]);
  });

  test('read Recovering and Maintenance from the phase label, and an unknown phase word as Unknown', () => {
    const result = read([
      ...ALL_OK,
      issues(issue('a', 'DNS', 'Recovering'), issue('b', 'DNS', 'Maintenance'), issue('c', 'DNS', 'Sleeping')),
    ]);
    expect(Object.fromEntries((result?.issues ?? []).map(i => [i.issue, i.phase]))).toEqual({
      a: 'recovering',
      b: 'maintenance',
      c: 'unknown',
    });
  });

  test('keep an issue whose age is no number, after the ones with an age, and a missing component as empty', () => {
    const result = read([
      ...ALL_OK,
      issues(issue('nan', 'DNS', 'Problem', 'NaN'), row({issue: 'old', scope: 'DNS', phase: 'Problem'}, '5')),
    ]);
    expect(result?.issues).toEqual([
      {issue: 'old', scope: 'dns', component: '', phase: 'problem', ageS: 5},
      {issue: 'nan', scope: 'dns', component: 'Gateway', phase: 'problem', ageS: null},
    ]);
  });

  test('are counted from the kept issues that are not in Maintenance, never from the sensor state', () => {
    const result = read([
      ...ALL_OK,
      {
        ...issues(
          issue('a', 'Internet', 'Problem'),
          issue('b', 'DNS', 'Maintenance'),
          issue('c', 'UniFi', 'Warning'),
          issue('d', 'Synology', 'Problem'),
          issue('e', 'Synology', 'Problem'),
        ),
        state: '4',
      },
    ]);
    expect(result?.issueCount).toBe(2);
  });
});
