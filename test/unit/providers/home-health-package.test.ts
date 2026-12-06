// The contract between the bridge package (examples/packages/home-health.yaml) and the provider that reads it: every default id of
// HEALTH_IDS is a sensor the package defines, with the unit, state class and `result` attribute the contract says, every resource asks
// with the freshness guard, every `result` sensor stays out of the recorder, and the only host is the placeholder. Later tickets extend it.
import {readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {parse} from 'yaml';
import {HEALTH_IDS, type HealthIdKey} from '../../../src/providers/home-health.ts';

interface Sensor {
  name: string;
  unique_id: string;
  unit_of_measurement?: string;
  state_class?: string;
  value_template: string;
  json_attributes_path?: string;
  json_attributes?: string[];
}
interface Resource {
  resource: string;
  params: {query: string};
  scan_interval: number;
  timeout: number;
  sensor: Sensor[];
}

const source = readFileSync(new URL('../../../examples/packages/home-health.yaml', import.meta.url), 'utf8');
const pkg = parse(source) as {rest: Resource[]; recorder: {exclude: {entities: string[]}}};
const sensors = pkg.rest.flatMap(r => r.sensor);
/** The entity id Home Assistant gives a sensor: `sensor.` and its name, lower case, words joined by underscores. */
const idOf = (s: Sensor) => `sensor.${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

/** What the contract says of each default id: its unit, its state class and whether it carries a `result` attribute. */
const CONTRACT: Record<HealthIdKey, {scope?: string; unit?: string; stateClass?: string; result?: boolean}> = {
  home_health_internet: {scope: 'Internet'},
  home_health_dns: {scope: 'DNS'},
  home_health_pihole: {scope: 'Pi-hole'},
  home_health_unifi: {scope: 'UniFi'},
  home_health_issues: {result: true},
};

describe('the package', () => {
  test('is a list of rest resources', () => {
    expect(pkg.rest.length).toBeGreaterThan(0);
  });

  test.each(Object.entries(HEALTH_IDS) as [HealthIdKey, string][])(
    'defines %s (%s) as the contract says',
    (key, id) => {
      const want = CONTRACT[key];
      const found = sensors.filter(s => idOf(s) === id);
      expect(found).toHaveLength(1);
      const [sensor] = found as [Sensor];
      expect(sensor.unique_id).toBe(id.replace('sensor.', ''));
      expect(sensor.unit_of_measurement).toBe(want.unit);
      expect(sensor.state_class).toBe(want.stateClass);
      expect(sensor.json_attributes?.includes('result') ?? false).toBe(want.result ?? false);
      if (want.result) expect(sensor.json_attributes_path).toBe('$.data');
      if (want.scope) expect(sensor.value_template).toContain(`'eq', '${want.scope}'`);
    },
  );

  test('defines no sensor the contract does not name', () => {
    expect(sensors.map(idOf).sort()).toEqual(Object.values(HEALTH_IDS).sort());
    expect(new Set(sensors.map(s => s.unique_id)).size).toBe(sensors.length);
  });

  test('has no id, string or query for what the panel does not show', () => {
    expect(source).not.toMatch(/synology|containers|nas_|disk|storage_|container_|app_/i);
  });

  test.each(pkg.rest.map(r => [r.params.query, r] as const))(
    'asks %s with the freshness guard, every 30 s, for 10 s at most',
    (_, r) => {
      expect(r.resource).toBe('http://prometheus.local:9090/api/v1/query');
      expect(r.params.query).toMatch(/^home:\S+ and on\(\) \(time\(\) - home:rules_heartbeat < 30\)$/);
      expect(r.scan_interval).toBe(30);
      expect(r.timeout).toBe(10);
    },
  );

  test('keeps every sensor with a result attribute out of the recorder', () => {
    const withResult = sensors.filter(s => s.json_attributes?.includes('result')).map(idOf);
    expect(withResult.length).toBeGreaterThan(0);
    expect([...withResult].sort()).toEqual([...pkg.recorder.exclude.entities].sort());
  });

  test('reads a missing series as none, so the sensor is unknown and never healthy', () => {
    const scopeSensors = sensors.filter(s => s.value_template.includes('selectattr'));
    expect(scopeSensors).toHaveLength(4);
    for (const s of scopeSensors) expect(s.value_template).toMatch(/if r else none/);
  });

  test('names no host but the placeholder', () => {
    const hosts = [...source.matchAll(/https?:\/\/([^/:\s"']+)/g)].map(m => m[1]);
    expect(hosts.length).toBeGreaterThan(0);
    expect(new Set(hosts)).toEqual(new Set(['prometheus.local']));
  });
});
