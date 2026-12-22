// The Status checks: each rule applies or not (an absent integration gives null), says an item or its phrase, and holds its
// threshold at the edge exactly as the legacy `attention()` compared it; `runChecks` keeps the chain's order. The inputs are the
// test house's, read by `readLive`, with the one reading a case is about replaced.
import {describe, expect, test} from 'vitest';
import {registriesOf} from '../../../../src/core/registry.ts';
import {
  adBlockingHealth,
  alarmTriggered,
  carNotReporting,
  carUnlocked,
  CHECKS,
  criticalPeak,
  DOOR_OPEN_MS,
  doorOpenTenMinutes,
  dnsHealth,
  doorsClosed,
  heatPumpOffline,
  leakWet,
  hiloGatewayOffline,
  HYDRO_QUEBEC_STALE_MS,
  hydroQuebecStale,
  infraAlerts,
  internetHealth,
  networkHealth,
  runChecks,
  securityDigest,
  sensorBatteryLow,
  sensorOffline,
  thermostatsNotReporting,
  tirePressureLow,
  HA_BACKUPS_PATH,
  HA_REPAIRS_PATH,
  HA_UPDATES_PATH,
  upkeepBackup,
  upkeepRepairs,
  upkeepUpdates,
  unifiDeviceOffline,
  wallboxOffline,
  weatherWarnings,
  type Check,
  type CheckDeps,
} from '../../../../src/features/live/checks.ts';
import {readLive, type LiveInputs} from '../../../../src/features/live/inputs.ts';
import type {HeatPumpInputs} from '../../../../src/providers/heat-pump.ts';
import type {HydroQuebecInputs} from '../../../../src/providers/hydro-quebec.ts';
import type {HealthInputs, HealthIssue, HealthState, ScopeKey} from '../../../../src/providers/home-health.ts';
import type {InfraAlert} from '../../../../src/providers/infra-monitoring.ts';
import type {RepairIssue} from '../../../../src/core/api.ts';
import {DAY_MS, HOUR_MS} from '../../../../src/core/figures.ts';
import type {UnifiDevice} from '../../../../src/providers/unifi-network.ts';
import type {SensorInputs} from '../../../../src/providers/door-motion.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fullHouse, NOW, storeOf} from '../media/support.ts';

const store = storeOf(fullHouse, FULL_CFG);
const deps: CheckDeps = {t: store.t, fmt: store.fmt, names: store.names, language: store.language};
const french = storeOf({...fullHouse, locale: {...fullHouse.locale, language: 'fr'}}, FULL_CFG);
const frDeps: CheckDeps = {t: french.t, fmt: french.fmt, names: french.names, language: french.language};

/** The test house at its clock: a car, a Wallbox, four thermostats, a front door and a hall motion sensor, and the home health bridge with its four scopes all healthy; no Hilo, Hydro-Québec, heat pump or warnings sensor. */
const house: LiveInputs = readLive(fullHouse.states, registriesOf(fullHouse), store.config, store.names, NOW);
const car = house.car!;
/** The same house without the home health bridge: no scope, so no area speaks and the UniFi equipment is read from the integration's own devices. */
const bare: LiveInputs = {...house, health: null};

const run = (check: Check, over: Partial<LiveInputs>, d = deps) => check.run({...house, ...over}, d);

const hq = (over: Partial<HydroQuebecInputs> = {}): HydroQuebecInputs => ({
  balance: 10,
  peakNow: false,
  peakUpcoming: false,
  balancePresent: true,
  balanceUpdated: NOW,
  peakReporting: true,
  ...over,
});
const sensor = (over: Partial<SensorInputs>): SensorInputs => ({
  id: 'binary_sensor.back_door',
  kind: 'door',
  deviceClass: 'door',
  areaId: null,
  area: '',
  name: 'Back door',
  on: false,
  available: true,
  since: NOW,
  battery: null,
  batteryId: null,
  illuminance: null,
  illuminanceId: null,
  ...over,
});

describe('the test house', () => {
  test('has nothing to check but says the car is locked, the doors closed and the four network areas fine; the checks of what it lacks say nothing', () => {
    expect(runChecks(house, deps)).toEqual({
      items: [],
      clear: ['Car locked', 'Doors closed', 'Internet OK', 'DNS OK', 'Network OK', 'Ad blocking OK'],
    });
    for (const check of [
      hydroQuebecStale,
      heatPumpOffline,
      hiloGatewayOffline,
      criticalPeak,
      weatherWarnings,
      infraAlerts,
      securityDigest,
    ])
      expect(check.run(house, deps), check.key).toBeNull();
  });

  test('the same house without the bridge says nothing of the network at all', () => {
    expect(runChecks(bare, deps)).toEqual({items: [], clear: ['Car locked', 'Doors closed']});
  });
});

describe('Hydro-Québec not updating', () => {
  test('after 36 hours without an update, not at 36 hours; an unavailable balance is stale at once', () => {
    expect(run(hydroQuebecStale, {hydroQuebec: hq({balanceUpdated: NOW - HYDRO_QUEBEC_STALE_MS})})).toEqual({
      clear: 'Hydro-Québec updating',
    });
    expect(run(hydroQuebecStale, {hydroQuebec: hq({balanceUpdated: NOW - HYDRO_QUEBEC_STALE_MS - 1})})).toMatchObject({
      item: {level: 'warn', title: 'Hydro-Québec not updating'},
    });
    expect(run(hydroQuebecStale, {hydroQuebec: hq({balanceUpdated: null})})?.item?.title).toBe(
      'Hydro-Québec not updating',
    );
  });

  test('does not apply without the balance sensor, even when the peak sensors are there', () => {
    expect(run(hydroQuebecStale, {hydroQuebec: hq({balancePresent: false, balanceUpdated: null})})).toBeNull();
  });
});

describe('the heat pump', () => {
  const unit = (over: Partial<HeatPumpInputs>): HeatPumpInputs => ({
    ...({} as HeatPumpInputs),
    id: 'climate.pump',
    friendlyName: '',
    areaId: '',
    present: true,
    ...over,
  });
  const pump = (over: Partial<HeatPumpInputs>) => ({heatPumps: [unit(over)]});

  test('offline is critical and names its maker, or says the heat pump when its device names none, in each language', () => {
    expect(run(heatPumpOffline, pump({available: false, brand: 'Fujitsu'}))).toEqual({
      items: [
        {
          level: 'crit',
          key: 'heatPumpOffline:climate.pump',
          title: 'Heat pump offline',
          line: 'The Fujitsu unit shows as unavailable in Home Assistant.',
        },
      ],
    });
    expect(run(heatPumpOffline, pump({available: false, brand: null}), deps)?.items?.[0].line).toBe(
      'The Heat pump unit shows as unavailable in Home Assistant.',
    );
    expect(run(heatPumpOffline, pump({available: false, brand: null}), frDeps)?.items?.[0].line).toBe(
      'La thermopompe apparaît comme indisponible dans Home Assistant.',
    );
  });

  test('online says so; a unit the config names but the states lack is no check', () => {
    expect(run(heatPumpOffline, pump({available: true}))).toEqual({clear: 'Heat pump online'});
    expect(run(heatPumpOffline, pump({present: false}))).toBeNull();
    expect(run(heatPumpOffline, {heatPumps: []})).toBeNull();
  });

  test('of several, each one offline is an item with its own name', () => {
    const up = unit({available: true, areaId: 'living_room'});
    const down = unit({id: 'climate.second', available: false, areaId: 'office', brand: 'Daikin'});
    expect(run(heatPumpOffline, {heatPumps: [up, down]})?.items?.map(item => [item.key, item.title])).toEqual([
      ['heatPumpOffline:climate.second', 'Office heat pump offline'],
    ]);
    expect(run(heatPumpOffline, {heatPumps: [up, {...down, available: true}]})).toEqual({clear: 'Heat pumps online'});
  });
});

describe('the Hilo gateway', () => {
  const gateway = (on: boolean, disconnected: boolean) => ({hilo: {...house.hilo, gateway: {on, disconnected}}});

  test('is critical when off or disconnected, and online only when on and connected', () => {
    expect(run(hiloGatewayOffline, gateway(false, false))?.item).toMatchObject({
      level: 'crit',
      title: 'Hilo gateway offline',
    });
    expect(run(hiloGatewayOffline, gateway(true, true))?.item?.title).toBe('Hilo gateway offline');
    expect(run(hiloGatewayOffline, gateway(true, false))).toEqual({clear: 'Hilo gateway online'});
  });
});

describe('a leak sensor that is wet', () => {
  test('with the sink sensor made wet and the utility room’s dry: one red item, for the wet one', () => {
    const states = {
      ...fullHouse.states,
      'binary_sensor.kitchen_sink_leak': {...fullHouse.states['binary_sensor.kitchen_sink_leak'], state: 'on'},
    };
    const live = readLive(states, registriesOf(fullHouse), store.config, store.names, NOW);
    expect(live.leaks.map(leak => [leak.id, leak.wet])).toEqual([
      ['binary_sensor.kitchen_sink_leak', true],
      ['binary_sensor.utility_leak', false],
    ]);
    const inputs: LiveInputs = {...house, leaks: live.leaks};
    const items = [
      {
        level: 'crit',
        key: 'leakWet:binary_sensor.kitchen_sink_leak',
        title: 'Water leak: Kitchen sink leak sensor',
        line: 'Check the sensor and shut off the water if you can.',
      },
    ];
    expect(leakWet.run(inputs, deps)).toEqual({items});
    expect(leakWet.run(inputs, frDeps)).toEqual({
      items: [
        {
          ...items[0],
          title: 'Fuite d’eau : Kitchen sink leak sensor',
          line: 'Vérifiez le détecteur et fermez l’entrée d’eau si vous le pouvez.',
        },
      ],
    });
    // after the alarm, before the rest; the pill follows the sensor until it is dry
    const withAlarm: LiveInputs = {...inputs, alarms: [{...house.alarms[0], state: 'triggered'}], weatherWarnings: 2};
    expect(
      runChecks(withAlarm, deps)
        .items.map(item => item.key)
        .slice(0, 3),
    ).toEqual([
      'alarmTriggered:alarm_control_panel.house_alarm',
      'leakWet:binary_sensor.kitchen_sink_leak',
      'weatherWarnings',
    ]);
  });

  test('dry says nothing; a house with no leak sensor has no such check', () => {
    expect(leakWet.run(house, deps)).toEqual({items: []});
    expect(leakWet.run({...house, leaks: []}, deps)).toBeNull();
  });
});

describe('thermostats not reporting', () => {
  const rooms = house.power.rooms;

  test('names the unavailable ones in the config’s order, one plural title', () => {
    const down = rooms.map((room, i) => (i < 2 ? {...room, available: false} : room));
    expect(run(thermostatsNotReporting, {power: {...house.power, rooms: down}})).toEqual({
      item: {
        level: 'warn',
        key: 'thermostatsNotReporting',
        title: '2 thermostats not reporting',
        line: 'Bedroom, Garage',
      },
    });
    const one = rooms.map((room, i) => (i === 3 ? {...room, available: false} : room));
    expect(run(thermostatsNotReporting, {power: {...house.power, rooms: one}}, frDeps)?.item?.title).toBe(
      '1 thermostat ne répond pas',
    );
  });

  test('a thermostat missing from the states is not one; with none there, the check does not apply', () => {
    const missing = rooms.map(room => ({...room, present: false, available: false}));
    expect(run(thermostatsNotReporting, {power: {...house.power, rooms: missing}})).toBeNull();
    expect(run(thermostatsNotReporting, {})).toEqual({});
  });
});

describe('the critical peak', () => {
  test('in progress is critical and wins over one coming, which warns', () => {
    expect(run(criticalPeak, {hydroQuebec: hq({peakNow: true, peakUpcoming: true})})?.item).toMatchObject({
      level: 'crit',
      title: 'Critical peak in progress',
    });
    expect(run(criticalPeak, {hydroQuebec: hq({peakUpcoming: true})})?.item).toMatchObject({
      level: 'warn',
      title: 'Critical peak coming',
    });
  });

  test('none says so only when the peak sensor has a value', () => {
    expect(run(criticalPeak, {hydroQuebec: hq()})).toEqual({clear: 'No critical peak'});
    expect(run(criticalPeak, {hydroQuebec: hq({peakReporting: false})})).toEqual({});
  });
});

describe('weather warnings', () => {
  test('a count warns in a plural line; zero says no alerts', () => {
    expect(run(weatherWarnings, {weatherWarnings: 2})?.item?.line).toBe(
      'Environment Canada has 2 warnings for your area.',
    );
    expect(run(weatherWarnings, {weatherWarnings: 1})?.item?.line).toBe(
      'Environment Canada has 1 warning for your area.',
    );
    expect(run(weatherWarnings, {weatherWarnings: 0})).toEqual({clear: 'No weather alerts'});
  });
});

describe('the car', () => {
  test('tire pressure is low when the provider says so', () => {
    expect(run(tirePressureLow, {})).toEqual({});
    expect(run(tirePressureLow, {car: {...car, tiresLow: true}})?.item?.title).toBe('Tire pressure low');
  });

  test('unlocked warns; any other word of the lock is "Car locked"; a lock with no value says nothing', () => {
    expect(run(carUnlocked, {car: {...car, lockState: 'unlocked'}})?.item).toMatchObject({
      title: 'Car unlocked',
      line: 'Lock it from the car view.',
    });
    expect(run(carUnlocked, {car: {...car, lockState: 'jammed'}})).toEqual({clear: 'Car locked'});
    expect(run(carUnlocked, {car: {...car, lockState: null}})).toEqual({});
  });

  test('not reporting when the charge sensor has no value (a text one still reports)', () => {
    expect(run(carNotReporting, {})).toEqual({});
    expect(run(carNotReporting, {car: {...car, soc: null}})).toEqual({});
    expect(run(carNotReporting, {car: {...car, soc: null, socReporting: false}})?.item?.title).toBe(
      'Car not reporting',
    );
  });

  test('a house without a car has none of the three', () => {
    for (const check of [tirePressureLow, carUnlocked, carNotReporting]) expect(run(check, {car: null})).toBeNull();
  });
});

describe('the door and motion sensors', () => {
  test('a door open for more than ten minutes, one item each, with how long; at ten minutes, not yet', () => {
    const open = (since: number) => sensor({on: true, since});
    expect(run(doorOpenTenMinutes, {sensors: [open(NOW - DOOR_OPEN_MS)]})).toEqual({items: []});
    expect(run(doorOpenTenMinutes, {sensors: [open(NOW - DOOR_OPEN_MS - 1)], now: NOW})).toEqual({
      items: [{level: 'warn', key: 'door:binary_sensor.back_door', title: 'Back door open', line: 'Open for 10 min.'}],
    });
    expect(run(doorOpenTenMinutes, {sensors: [open(NOW - 2 * 3_600_000)]}, frDeps)?.items?.[0]?.line).toBe(
      'Ouverte depuis 2 h.',
    );
  });

  test('a motion sensor is never an open door, and without a door the open-door and doors-closed checks do not apply', () => {
    const motion = sensor({kind: 'motion', on: true, since: 0});
    expect(run(doorOpenTenMinutes, {sensors: [motion]})).toBeNull();
    expect(run(doorsClosed, {sensors: [motion]})).toBeNull();
  });

  test('doors closed only when no door is open', () => {
    expect(run(doorsClosed, {sensors: [sensor({})]})).toEqual({clear: 'Doors closed'});
    expect(run(doorsClosed, {sensors: [sensor({}), sensor({id: 'binary_sensor.side', on: true})]})).toEqual({});
  });

  test('an unavailable sensor of either kind is offline', () => {
    expect(run(sensorOffline, {sensors: [sensor({kind: 'motion', name: 'Hall motion', available: false})]})).toEqual({
      items: [
        {
          level: 'warn',
          key: 'offline:binary_sensor.back_door',
          title: 'Hall motion offline',
          line: 'The sensor is unavailable in Home Assistant.',
        },
      ],
    });
    expect(run(sensorOffline, {sensors: []})).toBeNull();
  });

  test('a battery at or under the house’s threshold (20 by default) is low, the raw percent compared and the rounded one shown', () => {
    const at = (battery: number | null, batteryLow = house.batteryLow) =>
      run(sensorBatteryLow, {sensors: [sensor({battery})], batteryLow});
    expect(house.batteryLow).toBe(20);
    expect(at(20.4)).toEqual({items: []});
    expect(at(null)).toEqual({items: []});
    const low = (line: string) => ({
      items: [{level: 'warn', key: 'battery:binary_sensor.back_door', title: 'Back door battery low', line}],
    });
    expect(at(20)).toEqual(low('20% left.'));
    expect(at(14.6)).toEqual(low('15% left.'));
    // `devices.battery_low` moves it
    expect(at(25, 30)).toEqual(low('25% left.'));
    expect(at(25, 24)).toEqual({items: []});
    expect(run(sensorBatteryLow, {sensors: []})).toBeNull();
  });
});

describe('the Wallbox', () => {
  test('offline when its status sensor is there with no value; a house without one has no check', () => {
    expect(run(wallboxOffline, {})).toEqual({});
    expect(run(wallboxOffline, {wallbox: {...house.wallbox, status: null}})?.item?.title).toBe('Wallbox offline');
    expect(run(wallboxOffline, {wallbox: {...house.wallbox, status: null, statusPresent: false}})).toBeNull();
  });
});

describe('the server alerts', () => {
  const firing = (over: Partial<InfraAlert> = {}): InfraAlert => ({
    name: 'BackupStale',
    critical: true,
    summary: 'The home VM has not been backed up for 36 hours',
    since: NOW - 12 * 60_000,
    identity: 'alertname=BackupStale,vm=home',
    ...over,
  });
  const alerts = (...list: InfraAlert[]) => ({infraAlerts: {answering: true, firing: list}});

  test('one item per firing alert: critical in red, the rest in amber, the summary as the title and how long it fires', () => {
    expect(
      run(infraAlerts, alerts(firing(), firing({critical: false, identity: 'alertname=DiskFilling', since: null}))),
    ).toEqual({
      items: [
        {
          level: 'crit',
          key: 'infra:alertname=BackupStale,vm=home',
          title: 'The home VM has not been backed up for 36 hours',
          line: 'Server alert, firing for 12 min.',
        },
        {
          level: 'warn',
          key: 'infra:alertname=DiskFilling',
          title: 'The home VM has not been backed up for 36 hours',
          line: 'Server alert from Prometheus.',
        },
      ],
    });
    expect(run(infraAlerts, alerts(firing()), frDeps)?.items?.[0]?.line).toBe('Alerte serveur, active depuis 12 min.');
  });

  test('an alert without a summary is titled by its rule', () => {
    expect(run(infraAlerts, alerts(firing({summary: null})))?.items?.[0]?.title).toBe('BackupStale');
  });

  test('monitoring that does not answer is one amber item; none firing says the servers are healthy', () => {
    expect(run(infraAlerts, {infraAlerts: {answering: false, firing: []}})).toEqual({
      item: {
        level: 'warn',
        key: 'infraSilent',
        title: 'Monitoring not answering',
        line: 'Home Assistant has no reply from Prometheus, so server alerts cannot show.',
      },
    });
    expect(run(infraAlerts, alerts())).toEqual({clear: 'Servers healthy'});
  });
});

describe('the security digest', () => {
  const digest = (level: 'ok' | 'watch' | 'act' | 'unknown', summary: string | null = 'Two logins from abroad.') => ({
    securityDigest: {level, summary},
  });

  test('watch is amber, act is red, each with the digest’s sentence', () => {
    expect(run(securityDigest, digest('watch'))).toEqual({
      item: {
        level: 'warn',
        key: 'securityDigest',
        title: 'Security digest: worth a look',
        line: 'Two logins from abroad.',
      },
    });
    expect(run(securityDigest, digest('act', null))).toEqual({
      item: {
        level: 'crit',
        key: 'securityDigest',
        title: 'Security digest: act now',
        line: "Last night's log review flagged something.",
      },
    });
  });

  test('ok says so; an unknown digest says nothing', () => {
    expect(run(securityDigest, digest('ok'))).toEqual({clear: 'Security digest clear'});
    expect(run(securityDigest, digest('unknown'))).toEqual({});
  });
});

describe('the chain', () => {
  test('is the alarm first, then a wet leak sensor, then the fourteen rules in the legacy order, then the network’s five, then the monitoring’s two, then Upkeep’s three', () => {
    expect(CHECKS.map(check => check.key)).toEqual([
      'alarmTriggered',
      'leakWet',
      'hydroQuebecStale',
      'heatPumpOffline',
      'hiloGatewayOffline',
      'thermostatsNotReporting',
      'criticalPeak',
      'weatherWarnings',
      'tirePressureLow',
      'carUnlocked',
      'carNotReporting',
      'doorOpenTenMinutes',
      'sensorOffline',
      'sensorBatteryLow',
      'doorsClosed',
      'wallboxOffline',
      'internetHealth',
      'dnsHealth',
      'networkHealth',
      'adBlockingHealth',
      'unifiDeviceOffline',
      'infraAlerts',
      'securityDigest',
      'upkeepRepairs',
      'upkeepUpdates',
      'upkeepBackup',
    ]);
  });

  test('keeps the chain’s order for items and phrases alike, and skips a rule that does not apply', () => {
    const inputs: LiveInputs = {
      ...house,
      hydroQuebec: hq({peakNow: true}),
      weatherWarnings: 0,
      car: {...car, socReporting: false},
      wallbox: {...house.wallbox, status: null},
    };
    const {items, clear} = runChecks(inputs, deps);
    expect(items.map(item => item.key)).toEqual(['criticalPeak', 'carNotReporting', 'wallboxOffline']);
    expect(clear).toEqual([
      'Hydro-Québec updating',
      'No weather alerts',
      'Car locked',
      'Doors closed',
      'Internet OK',
      'DNS OK',
      'Network OK',
      'Ad blocking OK',
    ]);
  });
});

describe('an alarm going off', () => {
  const alarm = house.alarms[0];

  test('the test house’s disarmed alarm says nothing; a house with no alarm has no such check', () => {
    expect(alarm.id).toBe('alarm_control_panel.house_alarm');
    expect(alarmTriggered.run(house, deps)).toEqual({items: []});
    expect(alarmTriggered.run({...house, alarms: []}, deps)).toBeNull();
  });

  test('a triggered alarm is a red item naming it, first in the pill', () => {
    const inputs: LiveInputs = {...house, alarms: [{...alarm, state: 'triggered'}], weatherWarnings: 2};
    expect(alarmTriggered.run(inputs, deps)).toEqual({
      items: [
        {
          level: 'crit',
          key: 'alarmTriggered:alarm_control_panel.house_alarm',
          title: 'Alarm triggered: House alarm',
          line: 'Check the house, then disarm it from Security.',
        },
      ],
    });
    expect(runChecks(inputs, deps).items[0].key).toBe('alarmTriggered:alarm_control_panel.house_alarm');
  });
});

describe('the home health areas', () => {
  const issue = (over: Partial<HealthIssue> = {}): HealthIssue => ({
    issue: 'wan_down',
    scope: 'internet',
    component: '',
    phase: 'problem',
    ageS: 240,
    ...over,
  });
  const health = (
    scopes: Partial<Record<ScopeKey, HealthState>>,
    issues: HealthIssue[] = [],
    since: number | null = null,
  ): HealthInputs => ({
    scopes: Object.fromEntries(Object.entries(scopes).map(([scope, state]) => [scope, {state, since}])),
    issues,
    issueCount: issues.length,
    internet: null,
    dns: null,
    wifi: null,
    vpnUsers: null,
    dhcp: null,
  });
  const internet = (state: HealthState, ...issues: HealthIssue[]) => ({health: health({internet: state}, issues)});

  test('the test house’s bridge has all four scopes healthy: each area says it is fine, and no item', () => {
    expect([internetHealth, dnsHealth, networkHealth, adBlockingHealth].map(check => check.run(house, deps))).toEqual([
      {clear: 'Internet OK'},
      {clear: 'DNS OK'},
      {clear: 'Network OK'},
      {clear: 'Ad blocking OK'},
    ]);
  });

  test('a house with no bridge has no area saying anything, not even that it is fine', () => {
    for (const check of [internetHealth, dnsHealth, networkHealth, adBlockingHealth])
      expect(check.run(bare, deps), check.key).toBeNull();
  });

  test('an area the house’s rules lack yields nothing, though the bridge has other areas', () => {
    const inputs = {health: health({dns: 'healthy'})};
    expect(run(internetHealth, inputs)).toBeNull();
    expect(run(networkHealth, inputs)).toBeNull();
    expect(run(adBlockingHealth, inputs)).toBeNull();
    expect(run(dnsHealth, inputs)).toEqual({clear: 'DNS OK'});
  });

  test('a Problem is a red item: the area’s word, the issue’s line and how long it has stood, keyed by the issue and its component', () => {
    expect(run(internetHealth, internet('problem', issue()))).toEqual({
      items: [
        {
          level: 'crit',
          key: 'health:wan_down:',
          title: 'Internet',
          line: 'The internet line is down · Down for 4 min',
          go: {tab: 'network'},
        },
      ],
    });
    expect(run(internetHealth, internet('problem', issue()), frDeps)?.items?.[0]).toMatchObject({
      title: 'Internet',
      line: 'La ligne Internet est coupée · Panne depuis 4 min',
    });
  });

  test('one red item per Problem, each with its own key, and the amber ones after: the issues are the rules’ order', () => {
    const result = run(networkHealth, {
      health: health({unifi: 'problem'}, [
        issue({issue: 'unifi_devices', scope: 'unifi', component: 'Switch', ageS: 60}),
        issue({issue: 'unifi_devices', scope: 'unifi', component: 'Hall AP', ageS: 3600}),
        issue({issue: 'unifi_web', scope: 'unifi', phase: 'warning', ageS: 600}),
        issue({issue: 'wan_down', scope: 'internet'}),
      ]),
    });
    expect(result?.items?.map(item => [item.level, item.key, item.title])).toEqual([
      ['crit', 'health:unifi_devices:Switch', 'Network'],
      ['crit', 'health:unifi_devices:Hall AP', 'Network'],
      ['warn', 'health:unifi_web:', 'Network'],
    ]);
    expect(result?.items?.map(item => item.line)).toEqual([
      'Network equipment is offline · Down for 1 min',
      'Network equipment is offline · Down for 1 h',
      "The network controller isn't answering · For 10 min",
    ]);
    expect(result?.clear).toBeUndefined();
  });

  test('a Warning is an amber item with its age', () => {
    expect(
      run(dnsHealth, {health: health({dns: 'warning'}, [issue({issue: 'dns_slow', scope: 'dns', phase: 'warning'})])}),
    ).toEqual({
      items: [
        {
          level: 'warn',
          key: 'health:dns_slow:',
          title: 'DNS',
          line: 'Websites are slow to look up · For 4 min',
          go: {tab: 'network'},
        },
      ],
    });
  });

  test('when the rules give no age the item says how long the area has been where it is, and with neither, no age at all', () => {
    const noAge = issue({ageS: null});
    expect(
      run(internetHealth, {health: health({internet: 'problem'}, [noAge], NOW - 5 * 60_000)})?.items?.[0].line,
    ).toBe('The internet line is down · Down for 5 min');
    expect(run(internetHealth, {health: health({internet: 'problem'}, [noAge], NOW + 60_000)})?.items?.[0].line).toBe(
      'The internet line is down · Down for 1 min',
    );
    expect(run(internetHealth, internet('problem', noAge))?.items?.[0].line).toBe('The internet line is down');
  });

  test('an issue the panel has no word for reads that its component needs a look, and a nameless one names the area', () => {
    expect(
      run(adBlockingHealth, {
        health: health({pihole: 'warning'}, [
          issue({issue: 'new_rule', scope: 'pihole', phase: 'warning', component: 'Resolver'}),
        ]),
      })?.items?.[0].line,
    ).toBe('Resolver needs a look · For 4 min');
    expect(
      run(adBlockingHealth, {
        health: health({pihole: 'warning'}, [issue({issue: 'new_rule', scope: 'pihole', phase: 'warning'})]),
      })?.items?.[0],
    ).toMatchObject({
      title: 'Ad blocking',
      line: 'Ad blocking needs a look · For 4 min',
    });
  });

  test('a scope whose number says Problem or Warning with no issue to say why still shows, as an area that needs a look', () => {
    expect(run(internetHealth, internet('problem'))).toEqual({
      items: [
        {
          level: 'crit',
          key: 'health:other:internet',
          title: 'Internet',
          line: 'Internet needs a look',
          go: {tab: 'network'},
        },
      ],
    });
    expect(run(dnsHealth, {health: health({dns: 'warning'})})?.items).toEqual([
      {level: 'warn', key: 'health:other:dns', title: 'DNS', line: 'DNS needs a look', go: {tab: 'network'}},
    ]);
  });

  const itemsOf = (check: Check, inputs: Partial<LiveInputs>) => run(check, inputs)?.items ?? [];

  test('every item of the four health areas, whatever its level, asks for the Network tab', () => {
    const items = [
      ...itemsOf(internetHealth, internet('problem', issue())),
      ...itemsOf(dnsHealth, {health: health({dns: 'warning'}, [issue({scope: 'dns', phase: 'warning'})])}),
      ...itemsOf(networkHealth, {health: health({unifi: 'unknown'})}),
      ...itemsOf(adBlockingHealth, {health: health({pihole: 'problem'})}),
    ];
    expect(items.map(item => item.level)).toEqual(['crit', 'warn', 'warn', 'crit']);
    expect(items.map(item => item.go)).toEqual(Array(4).fill({tab: 'network'}));
  });

  test('Unknown is one amber item for the area, whatever the issues, in each language', () => {
    const two = [
      issue({issue: 'dns_failure', scope: 'dns', phase: 'unknown'}),
      issue({issue: 'dns_slow', scope: 'dns', phase: 'unknown'}),
    ];
    expect(run(dnsHealth, {health: health({dns: 'unknown'}, two)})).toEqual({
      items: [
        {
          level: 'warn',
          key: 'health:unknown:dns',
          title: 'DNS',
          line: "Can't check DNS right now",
          go: {tab: 'network'},
        },
      ],
    });
    // the scope's number may still say Warning for a moment while an issue is already Unknown: one item all the same
    expect(run(dnsHealth, {health: health({dns: 'warning'}, two)})?.items).toHaveLength(1);
    expect(run(networkHealth, {health: health({unifi: 'unknown'})}, frDeps)?.items?.[0]).toMatchObject({
      title: 'Réseau',
      line: 'Impossible de vérifier le réseau pour le moment',
    });
    expect(run(adBlockingHealth, {health: health({pihole: 'unknown'})})?.items?.[0].line).toBe(
      "Can't check ad blocking right now",
    );
    expect(run(internetHealth, {health: health({internet: 'unknown'})})?.items?.[0].line).toBe(
      "Can't check the internet right now",
    );
    expect(run(networkHealth, {health: health({unifi: 'unknown'})})?.items?.[0].line).toBe(
      "Can't check the network right now",
    );
  });

  test('Checking and Maintenance show nothing: no item and no phrase', () => {
    expect(run(internetHealth, internet('checking', issue({phase: 'checking'})))).toEqual({});
    expect(run(internetHealth, internet('checking'))).toEqual({});
    expect(run(internetHealth, internet('healthy', issue({phase: 'maintenance'})))).toEqual({});
    expect(run(internetHealth, internet('healthy', issue({phase: 'checking'})))).toEqual({});
  });

  test('Recovering gives the clear phrase “recovering”, and no item', () => {
    expect(run(internetHealth, internet('healthy', issue({phase: 'recovering'})))).toEqual({
      clear: 'Internet recovering',
    });
    expect(
      run(
        adBlockingHealth,
        {health: health({pihole: 'healthy'}, [issue({scope: 'pihole', phase: 'recovering'})])},
        frDeps,
      ),
    ).toEqual({
      clear: 'Blocage des pubs\u00a0: en reprise',
    });
  });

  test('Healthy gives the clear phrase “OK”, in each language', () => {
    expect(run(internetHealth, internet('healthy'))).toEqual({clear: 'Internet OK'});
    expect(run(networkHealth, {health: health({unifi: 'healthy'})})).toEqual({clear: 'Network OK'});
    expect(run(adBlockingHealth, {health: health({pihole: 'healthy'})})).toEqual({clear: 'Ad blocking OK'});
    expect(run(internetHealth, internet('healthy'), frDeps)).toEqual({clear: 'Internet\u00a0: OK'});
  });

  test('an issue of another area never shows under this one', () => {
    const inputs = {
      health: health({internet: 'healthy', dns: 'healthy'}, [
        issue({issue: 'dns_slow', scope: 'dns', phase: 'warning'}),
      ]),
    };
    expect(run(internetHealth, inputs)).toEqual({clear: 'Internet OK'});
  });

  test('a Problem in one area turns the pill red, and the chain keeps the four in their order after the Wallbox', () => {
    const inputs: LiveInputs = {
      ...house,
      wallbox: {...house.wallbox, status: null},
      health: health({internet: 'healthy', dns: 'warning', unifi: 'problem', pihole: 'healthy'}, [
        issue({issue: 'dns_slow', scope: 'dns', phase: 'warning'}),
        issue({issue: 'unifi_web', scope: 'unifi'}),
      ]),
    };
    const {items, clear} = runChecks(inputs, deps);
    expect(items.map(item => [item.level, item.key])).toEqual([
      ['warn', 'wallboxOffline'],
      ['warn', 'health:dns_slow:'],
      ['crit', 'health:unifi_web:'],
    ]);
    expect(clear).toEqual(['Car locked', 'Doors closed', 'Internet OK', 'Ad blocking OK']);
  });
});

describe('a Status check that opens the Network tab (#299)', () => {
  test('the test house’s own items, every other check’s, carry no go: they are words only', () => {
    const others = CHECKS.filter(
      check => ![internetHealth, dnsHealth, networkHealth, adBlockingHealth, unifiDeviceOffline].includes(check),
    );
    const items = others.flatMap(check => {
      const result = check.run(house, deps);
      return [...(result?.item ? [result.item] : []), ...(result?.items ?? [])];
    });
    expect(items.every(item => item.go === undefined)).toBe(true);
  });
});

describe('a UniFi device that is offline, without the bridge', () => {
  const device = (over: Partial<UnifiDevice>): UnifiDevice => ({
    id: 'u_x',
    kind: 'switch',
    name: 'Basement switch',
    mac: null,
    model: null,
    state: 'offline',
    upSince: null,
    cpu: null,
    memory: null,
    temperature: null,
    clients: null,
    uplink: null,
    ports: [],
    ...over,
  });
  const unifi = (...devices: UnifiDevice[]) => ({health: null, unifi: {devices}});

  test('the test house’s equipment is online: no item, and no phrase either', () => {
    expect(bare.unifi?.devices.length).toBeGreaterThan(0);
    expect(unifiDeviceOffline.run(bare, deps)).toEqual({items: []});
    expect(unifiDeviceOffline.run(house, deps), 'with the bridge, its own issue is the one source').toBeNull();
  });

  test('a gateway or a switch offline is red and an access point offline is amber, each by name', () => {
    expect(
      run(
        unifiDeviceOffline,
        unifi(
          device({id: 'u_gw', kind: 'gateway', name: 'Gateway'}),
          device({id: 'u_sw'}),
          device({id: 'u_ap', kind: 'ap', name: 'Hall AP'}),
        ),
      ),
    ).toEqual({
      items: [
        {
          level: 'crit',
          key: 'unifiOffline:u_gw',
          title: 'Gateway offline',
          line: 'The gateway has lost its connection, so the internet may be down.',
          go: {tab: 'network'},
        },
        {
          level: 'crit',
          key: 'unifiOffline:u_sw',
          title: 'Basement switch offline',
          line: 'Whatever hangs off this switch has no network.',
          go: {tab: 'network'},
        },
        {
          level: 'warn',
          key: 'unifiOffline:u_ap',
          title: 'Hall AP offline',
          line: 'Wi-Fi is weaker where this access point is.',
          go: {tab: 'network'},
        },
      ],
    });
    expect(run(unifiDeviceOffline, unifi(device({kind: 'ap', name: 'Hall AP'})), frDeps)?.items?.[0]).toMatchObject({
      title: 'Hall AP hors ligne',
      line: 'Le Wi-Fi est plus faible là où se trouve ce point d’accès.',
    });
  });

  test('a device that is updating, unknown or online is not offline', () => {
    expect(
      run(
        unifiDeviceOffline,
        unifi(device({state: 'upgrading'}), device({state: 'unknown'}), device({state: 'online'})),
      ),
    ).toEqual({items: []});
  });

  test('yields nothing when the house has no UniFi integration', () => {
    expect(run(unifiDeviceOffline, {unifi: null})).toBeNull();
  });

  test('yields nothing whenever the bridge has the UniFi scope, even Healthy: the rules’ issue is the one source, so there is no duplicate', () => {
    const offline = unifi(device({}));
    for (const state of ['healthy', 'problem', 'unknown', 'checking'] as const)
      expect(
        run(unifiDeviceOffline, {...offline, health: {scopes: {unifi: {state, since: null}}} as HealthInputs}),
      ).toBeNull();
  });

  test('with a bridge whose rules lack the UniFi scope, the integration speaks again', () => {
    const inputs = {
      ...unifi(device({})),
      health: {scopes: {internet: {state: 'healthy', since: null}}} as HealthInputs,
    };
    expect(run(unifiDeviceOffline, inputs)?.items).toHaveLength(1);
    expect(run(unifiDeviceOffline, {...unifi(device({})), health: null})?.items).toHaveLength(1);
  });
});

describe('upkeep (spec 49)', () => {
  const admin = readLive(fullHouse.states, registriesOf(fullHouse), store.config, store.names, NOW, {
    repairs: [],
    admin: true,
  });
  const upkeep = admin.upkeep!;
  const only = (over: Partial<NonNullable<LiveInputs['upkeep']>>): Partial<LiveInputs> => ({
    upkeep: {...upkeep, ...over},
  });
  const repair = (over: Partial<RepairIssue> = {}): RepairIssue => ({
    domain: 'demo',
    id: 'old_setting',
    severity: 'warning',
    created: NOW - 3 * DAY_MS,
    ...over,
  });
  const update = (title: string, version: string | null = '1.0') => ({
    id: `update.${title}`,
    title,
    version,
    installing: false,
  });

  test('the full house as an admin says Home Assistant and the backups are up to date, and the gateway’s firmware that is on does not count', () => {
    expect(fullHouse.states['update.gateway_firmware'].state).toBe('on');
    expect(runChecks(admin, deps)).toEqual({
      items: [],
      clear: [
        'Car locked',
        'Doors closed',
        'Internet OK',
        'DNS OK',
        'Network OK',
        'Ad blocking OK',
        'Home Assistant up to date',
        'Backups up to date',
      ],
    });
    expect(runChecks(admin, frDeps).clear.slice(-2)).toEqual(['Home Assistant à jour', 'Sauvegardes à jour']);
  });

  test('a person who is not an admin sees none of the three, and the house read with no extra is not an admin’s', () => {
    for (const check of [upkeepRepairs, upkeepUpdates, upkeepBackup]) {
      expect(run(check, only({admin: false, repairs: [repair()]})), check.key).toBeNull();
      expect(check.run(house, deps), check.key).toBeNull();
    }
    expect(house.upkeep?.admin).toBe(false);
  });

  test('a house with upkeep off, or with none of it, says nothing', () => {
    for (const check of [upkeepRepairs, upkeepUpdates, upkeepBackup])
      expect(run(check, {upkeep: null}), check.key).toBeNull();
    expect(run(upkeepRepairs, only({repairs: null}))).toBeNull();
    expect(run(upkeepUpdates, only({updates: null}))).toBeNull();
    expect(run(upkeepBackup, only({backup: null}))).toBeNull();
  });

  describe('repairs', () => {
    test('none says nothing, not even a phrase', () => {
      expect(run(upkeepRepairs, only({repairs: []}))).toEqual({});
    });

    test('are one amber item with their number and how long the oldest has waited', () => {
      const item = run(
        upkeepRepairs,
        only({repairs: [repair(), repair({id: 'b', created: NOW - 10 * HOUR_MS})]}),
      )?.item;
      expect(item).toMatchObject({level: 'warn', key: 'upkeep:repairs', title: '2 repairs waiting'});
      expect(item?.line).toMatch(/^Waiting since /);
    });

    test('one is "1 repair waiting", its age in hours or minutes, and red when one is critical', () => {
      expect(run(upkeepRepairs, only({repairs: [repair({created: NOW - 5 * HOUR_MS})]}))?.item).toMatchObject({
        level: 'warn',
        title: '1 repair waiting',
        line: 'Waiting for 5 h',
      });
      expect(run(upkeepRepairs, only({repairs: [repair({created: NOW - 5 * 60_000})]}))?.item?.line).toBe(
        'Waiting for 5 min',
      );
      expect(run(upkeepRepairs, only({repairs: [repair({created: NOW})]}))?.item?.line).toBe('Raised just now');
      expect(
        run(upkeepRepairs, only({repairs: [repair(), repair({id: 'c', severity: 'critical'})]}))?.item?.level,
      ).toBe('crit');
      expect(run(upkeepRepairs, only({repairs: [repair({severity: 'error'})]}))?.item?.level).toBe('warn');
    });

    test('with no date at all the line points to Settings, and it is French in French', () => {
      expect(run(upkeepRepairs, only({repairs: [repair({created: 0})]}))?.item?.line).toBe('In Settings, Repairs');
      expect(run(upkeepRepairs, only({repairs: [repair(), repair({id: 'b'})]}), frDeps)?.item?.title).toBe(
        '2 réparations en attente',
      );
    });
  });

  describe('updates', () => {
    test('none waiting says Home Assistant is up to date', () => {
      expect(run(upkeepUpdates, only({updates: []}))).toEqual({clear: 'Home Assistant up to date'});
    });

    test('are one amber item naming up to three with their versions', () => {
      expect(
        run(upkeepUpdates, only({updates: [update('Core', '2026.12.1'), update('Studio Code Server', null)]})),
      ).toEqual({
        item: {
          level: 'warn',
          key: 'upkeep:updates',
          href: '/config/updates',
          title: '2 updates to install',
          line: 'Core 2026.12.1, Studio Code Server',
        },
      });
      expect(run(upkeepUpdates, only({updates: [update('A')]}))?.item?.title).toBe('1 update to install');
    });

    test('four read "A, B, C, 1 more"', () => {
      const four = [update('A'), update('B'), update('C'), update('D')];
      expect(run(upkeepUpdates, only({updates: four}))?.item?.line).toBe('A 1.0, B 1.0, C 1.0, 1 more');
      expect(run(upkeepUpdates, only({updates: four}), frDeps)?.item?.title).toBe('4 mises à jour à installer');
    });
  });

  test('each Upkeep item leads to its page of Home Assistant’s Settings, and no other check sets an href', () => {
    const waiting = {
      repairs: [repair()],
      updates: [update('Core')],
      backup: {lastSuccess: NOW - 9 * DAY_MS, lastAttempt: NOW - 9 * DAY_MS, next: NOW - 5 * HOUR_MS, running: false},
    };
    expect(run(upkeepRepairs, only(waiting))?.item?.href).toBe(HA_REPAIRS_PATH);
    expect(run(upkeepUpdates, only(waiting))?.item?.href).toBe(HA_UPDATES_PATH);
    expect(run(upkeepBackup, only(waiting))?.item?.href).toBe(HA_BACKUPS_PATH);
    expect([HA_REPAIRS_PATH, HA_UPDATES_PATH, HA_BACKUPS_PATH]).toEqual([
      '/config/repairs',
      '/config/updates',
      '/config/backup',
    ]);
    // every other check, with something waiting for it, has no page
    const everything: LiveInputs = {
      ...house,
      ...only(waiting),
      hydroQuebec: hq({peakNow: true}),
      weatherWarnings: 2,
      car: {...car, socReporting: false},
      wallbox: {...house.wallbox, status: null},
      sensors: [sensor({on: true, since: NOW - DOOR_OPEN_MS - 1, battery: 3, available: false})],
    };
    const {items} = runChecks(everything, deps);
    expect(items.filter(item => item.href).map(item => item.key)).toEqual([
      'upkeep:repairs',
      'upkeep:updates',
      'upkeep:backup',
    ]);
    expect(items.length).toBeGreaterThan(3);
  });

  describe('backup', () => {
    const backup = (over: Partial<NonNullable<typeof upkeep.backup>> = {}) => ({
      lastSuccess: NOW - 20 * HOUR_MS,
      lastAttempt: NOW - 20 * HOUR_MS,
      next: NOW + 10 * HOUR_MS,
      running: false,
      ...over,
    });

    test('on time says the backups are up to date, and a house with no automatic backup says nothing', () => {
      expect(run(upkeepBackup, only({backup: backup()}))).toEqual({clear: 'Backups up to date'});
      expect(run(upkeepBackup, only({backup: backup({lastSuccess: null, lastAttempt: null, next: null})}))).toEqual({});
    });

    test('a week without a success is one amber item with when the last good one was', () => {
      const old = NOW - 9 * DAY_MS;
      const item = run(
        upkeepBackup,
        only({backup: backup({lastSuccess: old, lastAttempt: old, next: NOW - 4 * HOUR_MS})}),
      )?.item;
      expect(item).toMatchObject({level: 'warn', key: 'upkeep:backup', title: 'Backup overdue'});
      expect(item?.line).toMatch(/^Last good backup on /);
    });

    test('a failed last attempt says so, with the last good one in hours, or that none has succeeded', () => {
      const failed = run(upkeepBackup, only({backup: backup({lastAttempt: NOW - 2 * HOUR_MS})}))?.item;
      expect(failed).toMatchObject({title: 'Last backup failed', line: 'Last good backup 20 h ago'});
      const never = run(upkeepBackup, only({backup: backup({lastSuccess: null, lastAttempt: NOW})}))?.item;
      expect(never?.line).toBe('No automatic backup has succeeded yet');
    });

    test('an outage that makes every sensor unavailable reads as no backup set up: no item and no phrase', () => {
      expect(run(upkeepBackup, only({backup: backup({lastSuccess: null, lastAttempt: null, next: null})}))).toEqual({});
    });
  });
});
