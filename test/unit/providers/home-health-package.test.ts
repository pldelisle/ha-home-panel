// The contract between the bridge package (examples/packages/home-health.yaml) and the provider that reads it: every default id of
// HEALTH_IDS is a sensor the package defines, with the unit, state class and `result` attribute the contract says, every resource asks
// with its freshness guard (the rules' heartbeat for a rule, the exporter's `up` for a metric), every `result` sensor stays out of the
// recorder, and the only host is the placeholder. Later tickets extend it.
import {readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {parse} from 'yaml';
import {HEALTH_IDS, type HealthIdKey} from '../../../src/providers/home-health.ts';

interface Sensor {
  name: string;
  unique_id: string;
  unit_of_measurement?: string;
  state_class?: string;
  device_class?: string;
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
const CONTRACT: Record<
  HealthIdKey,
  {scope?: string; unit?: string; stateClass?: string; deviceClass?: string; result?: boolean}
> = {
  home_health_internet: {scope: 'Internet'},
  home_health_dns: {scope: 'DNS'},
  home_health_pihole: {scope: 'Pi-hole'},
  home_health_unifi: {scope: 'UniFi'},
  home_health_issues: {result: true},
  network_web_v4: {},
  network_web_v6: {},
  network_rtt_cloudflare: {unit: 'ms', stateClass: 'measurement'},
  network_rtt_google: {unit: 'ms', stateClass: 'measurement'},
  network_download: {unit: 'bit/s', stateClass: 'measurement'},
  network_upload: {unit: 'bit/s', stateClass: 'measurement'},
  network_lines: {result: true},
  network_lines_priority: {result: true},
  network_speedtest_download: {unit: 'Mb/s', stateClass: 'measurement'},
  network_speedtest_upload: {unit: 'Mb/s', stateClass: 'measurement'},
  network_speedtest_ping: {unit: 'ms', stateClass: 'measurement'},
  network_speedtest_at: {deviceClass: 'timestamp'},
  network_plan_download: {unit: 'Mb/s'},
  network_plan_upload: {unit: 'Mb/s'},
  network_drops_month: {},
  network_dns_response: {unit: 'ms', stateClass: 'measurement'},
  network_dns_blocked: {unit: '%', stateClass: 'measurement'},
  network_ap_airtime: {unit: '%', result: true},
  network_ap_retries: {result: true},
  network_weak_signal: {stateClass: 'measurement'},
  network_vpn_users: {stateClass: 'measurement'},
  network_dhcp: {unit: '%', result: true},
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
      expect(sensor.device_class).toBe(want.deviceClass);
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

  // a rule is fresh while the rules beat; a metric is fresh while its exporter is up
  const RULE_GUARD = /^home:\S+ and on\(\) \(time\(\) - home:rules_heartbeat < 30\)$/;
  const EXPORTER_GUARD = /^[^\n]+ and on\(\) \(up\{job="[a-z0-9-]+"\} == 1\)$/;

  test.each(pkg.rest.map(r => [r.params.query, r] as const))(
    'asks %s with its freshness guard, every 30 s, for 10 s at most',
    (_, r) => {
      expect(r.resource).toBe('http://prometheus.local:9090/api/v1/query');
      expect(RULE_GUARD.test(r.params.query) || EXPORTER_GUARD.test(r.params.query)).toBe(true);
      expect(r.scan_interval).toBe(30);
      expect(r.timeout).toBe(10);
    },
  );

  test('guards every rule with the heartbeat and every metric with the exporter, never a metric with the heartbeat', () => {
    const rules = pkg.rest.filter(r => r.params.query.startsWith('home:'));
    expect(rules).toHaveLength(2);
    for (const r of pkg.rest) expect(RULE_GUARD.test(r.params.query)).toBe(rules.includes(r));
    expect(pkg.rest.length - rules.length).toBeGreaterThan(0);
  });

  test('asks each query once', () => {
    expect(new Set(pkg.rest.map(r => r.params.query)).size).toBe(pkg.rest.length);
  });

  test('takes the speed tests and the plan from the gateway that reports the most, the drops from every site', () => {
    const query = (id: string) => pkg.rest.find(r => r.sensor.some(s => idOf(s) === id))?.params.query;
    for (const id of ['download', 'upload', 'ping'].map(k => `sensor.network_speedtest_${k}`)) {
      expect(query(id)).toMatch(/^max\(/);
    }
    expect(query('sensor.network_plan_download')).toMatch(/^max\(/);
    expect(query('sensor.network_drops_month')).toMatch(
      /^sum\(increase\(unifipoller_site_intenet_drops_total\[30d\]\)\)/,
    );
  });

  test('takes DNS from the probes that succeeded and the ad blocker, the share as a rolling 24 hours the package says so', () => {
    const query = (id: string) => pkg.rest.find(r => r.sensor.some(s => idOf(s) === id))?.params.query;
    expect(query('sensor.network_dns_response')).toMatch(/^1000 \* avg\(probe_duration_seconds\{job="blackbox-dns"\}/);
    expect(query('sensor.network_dns_response')).toContain('probe_success{job="blackbox-dns"} == 1');
    expect(query('sensor.network_dns_blocked')).toBe(
      'max(pihole_summary_queries_percent_blocked) and on() (up{job="pihole"} == 1)',
    );
    expect(source).toMatch(/rolling 24 hours/);
    expect(source).toMatch(/`pihole`/);
  });

  test('takes the Wi-Fi from UnPoller: the airtime by access point name and MAC, the retries per 100 packets of the user networks, the weak signals, the VPN users and the DHCP pools by network', () => {
    const query = (id: string) => pkg.rest.find(r => r.sensor.some(s => idOf(s) === id))?.params.query;
    expect(query('sensor.network_ap_airtime')).toBe(
      '100 * max by (name, mac) (unifipoller_device_radio_channel_utilization_total_ratio) and on() (up{job="unpoller"} == 1)',
    );
    // as the owner's dashboard computes them, with the divisor kept above 0 so an access point with no traffic has no row rather than a NaN
    expect(query('sensor.network_ap_retries')).toContain(
      '100 * sum by (name) (rate(unifipoller_device_vap_transmit_retries_total{usage="user"}[5m])) / (sum by (name) (rate(unifipoller_device_vap_transmit_packets_total{usage="user"}[5m])) > 0)',
    );
    expect(query('sensor.network_weak_signal')).toBe(
      '(count(unifipoller_client_radio_signal_db < -75) or vector(0)) and on() (up{job="unpoller"} == 1)',
    );
    expect(query('sensor.network_vpn_users')).toBe(
      'sum(unifipoller_site_remote_user_active) and on() (up{job="unpoller"} == 1)',
    );
    expect(query('sensor.network_dhcp')).toBe(
      'max by (network) (unifipoller_dhcp_utilization_percent) and on() (up{job="unpoller"} == 1)',
    );
  });

  test('gives the vectors of the Wi-Fi the busiest value as their state, and colours no threshold', () => {
    for (const id of ['airtime', 'retries'].map(k => `sensor.network_ap_${k}`).concat('sensor.network_dhcp')) {
      const sensor = sensors.find(s => idOf(s) === id);
      expect(sensor?.value_template, id).toContain("map('float', 0) | max");
      expect(sensor?.state_class, id).toBeUndefined();
    }
  });

  test('joins the two line vectors by one row for each group', () => {
    const query = (id: string) => pkg.rest.find(r => r.sensor.some(s => idOf(s) === id))?.params.query;
    expect(query('sensor.network_lines')).toContain('max by (wan_networkgroup) (unifipoller_wan_interface_state)');
    expect(query('sensor.network_lines_priority')).toContain(
      'min by (wan_networkgroup) (unifipoller_wan_failover_priority)',
    );
  });

  test('keeps every sensor with a result attribute out of the recorder', () => {
    const withResult = sensors.filter(s => s.json_attributes?.includes('result')).map(idOf);
    expect(withResult.length).toBeGreaterThan(0);
    expect([...withResult].sort()).toEqual([...pkg.recorder.exclude.entities].sort());
  });

  test('reads a missing series as none, so the sensor is unknown and never healthy', () => {
    const scopeSensors = sensors.filter(s => s.value_template.includes('selectattr'));
    expect(scopeSensors).toHaveLength(4);
    for (const s of scopeSensors) expect(s.value_template).toMatch(/if r else none/);
    // every other sensor: an empty vector is none (an unknown sensor), never a 0 that reads as a line that is down
    for (const s of sensors.filter(s => !scopeSensors.includes(s) && idOf(s) !== HEALTH_IDS.home_health_issues)) {
      expect(s.value_template, s.name).toMatch(/if value_json\.data\.result else none/);
    }
  });

  test('names no host but the placeholder', () => {
    const hosts = [...source.matchAll(/https?:\/\/([^/:\s"']+)/g)].map(m => m[1]);
    expect(hosts.length).toBeGreaterThan(0);
    expect(new Set(hosts)).toEqual(new Set(['prometheus.local']));
  });
});
