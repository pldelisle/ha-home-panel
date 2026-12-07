// The access point's sheet at the pure-function seam (ADR 0005, Network 16): the inputs of a house in, the words and figures the sheet places out.
// The test house's three access points have airtime of 22, 35 and 12 percent and 9, 17 and 4 retries per 100 packets from the bridge; literal houses give the ones it lacks.
import {describe, expect, test} from 'vitest';
import {apSheetModel} from '../../../../src/features/network/ap-sheet-model.ts';
import {networkOf} from '../../../../src/features/network/inputs.ts';
import {HEALTH_IDS} from '../../../../src/providers/home-health.ts';
import {entity, type FakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, NOW, storeOf, type Player} from '../media/support.ts';

const inFrench = {...fullHouse, locale: {language: 'fr'}} as FakeHass;
const viewOf = (hass: FakeHass, id: string, isAdmin = false) => {
  const store = storeOf(hass, {});
  return apSheetModel(networkOf(store)!, id, {t: store.t, fmt: store.fmt, now: NOW, isAdmin});
};

const unifi = (device_id: string | null, translation_key: string | null, extra: object = {}) => ({
  platform: 'unifi',
  ...(device_id ? {device_id} : {}),
  ...(translation_key ? {translation_key} : {}),
  ...extra,
});
const AP = {
  id: 'ap',
  name: 'Spare AP',
  model: 'U7LR',
  connections: [['mac', 'aa:bb:cc:00:00:09']] as [string, string][],
};
const HOUR = 3600e3;
/** A spare access point in a literal house: its state and the readings it has. */
const spare = (
  state: string,
  have: {clients?: number; cpu?: number; memory?: number; upHours?: number; model?: string | null} = {},
): Player[] => [
  ['sensor.spare_state', state, {}, unifi('ap', 'device_state'), have.model === null ? {...AP, model: null} : AP],
  ...(have.clients === undefined
    ? []
    : [['sensor.spare_clients', String(have.clients), {}, unifi('ap', 'device_clients')] as Player]),
  ...(have.cpu === undefined
    ? []
    : [['sensor.spare_cpu', String(have.cpu), {}, unifi('ap', 'device_cpu_utilization')] as Player]),
  ...(have.memory === undefined
    ? []
    : [['sensor.spare_memory', String(have.memory), {}, unifi('ap', 'device_memory_utilization')] as Player]),
  ...(have.upHours === undefined
    ? []
    : [
        [
          'sensor.spare_uptime',
          new Date(NOW - have.upHours * HOUR).toISOString(),
          {device_class: 'timestamp'},
          unifi('ap', null),
        ] as Player,
      ]),
];
const firmware = (state: 'on' | 'off', inProgress = false, device = 'ap'): Player => [
  'update.spare_firmware',
  state,
  {in_progress: inProgress},
  unifi(device, null),
];
const airtime = (...rows: unknown[]) => entity(HEALTH_IDS.network_ap_airtime, '20', {result: rows});
const retries = (...rows: unknown[]) => entity(HEALTH_IDS.network_ap_retries, '20', {result: rows});
const row = (metric: Record<string, string>, value: string | number) => ({
  metric,
  value: [1_700_000_000, String(value)],
});

describe('apSheetModel', () => {
  test('says the access point of the test house: its name, its state with its devices, its airtime, retries and what it has', () => {
    const view = viewOf(fullHouse, 'u_ap1')!;
    expect(view).toMatchObject({id: 'u_ap1', name: 'Hall AP', tone: 'ok', sub: 'Online · 4 devices'});
    expect(view.rings).toEqual([{id: 'airtime', value: 0.22, text: '22%', label: 'Airtime'}]);
    expect(view.facts.map(fact => [fact.id, fact.label, fact.value])).toEqual([
      ['devices', 'Devices', '4'],
      ['retries', 'Retries', '9 per 100 packets'],
      ['model', 'Model', 'U7LR'],
    ]);
    expect(view.note).toBeNull();
  });

  test('is null for a device that is no access point, one the house does not have and a house with no UniFi', () => {
    expect(viewOf(fullHouse, 'u_sw')).toBeNull();
    expect(viewOf(fullHouse, 'u_gw')).toBeNull();
    expect(viewOf(fullHouse, 'nowhere')).toBeNull();
    const store = storeOf(houseOf([], [entity('sensor.network_ap_airtime', '1')]), {});
    expect(apSheetModel(networkOf(store)!, 'u_ap1', {t: store.t, fmt: store.fmt, now: NOW, isAdmin: false})).toBeNull();
  });

  test('has a ring for the CPU and the memory when the access point has them, after the airtime, in the subject’s order', () => {
    const view = viewOf(
      houseOf(spare('connected', {cpu: 43.4, memory: 61}), [
        airtime(row({name: 'Spare AP', mac: 'AA:BB:CC:00:00:09'}, 63.4)),
      ]),
      'ap',
    )!;
    expect(view.rings).toEqual([
      {id: 'airtime', value: 0.634, text: '63%', label: 'Airtime'},
      {id: 'cpu', value: 0.434, text: '43%', label: 'CPU'},
      {id: 'memory', value: 0.61, text: '61%', label: 'Memory'},
    ]);
  });

  test('keeps a ring between 0 and 1 whatever the bridge says, and gives it no tone: the rules own what is too busy', () => {
    const rings = (value: number) =>
      viewOf(houseOf(spare('connected'), [airtime(row({name: 'Spare AP'}, value))]), 'ap')!.rings;
    expect(rings(140)[0]).toMatchObject({value: 1, text: '140%'});
    expect(rings(0)[0]).toMatchObject({value: 0, text: '0%'});
  });

  test('says the retries with a tenth when it has one, and joins them by the controller’s name as the tile does', () => {
    const view = viewOf(houseOf(spare('connected'), [retries(row({name: 'Spare AP'}, 12.34))]), 'ap')!;
    expect(view.facts.find(fact => fact.id === 'retries')?.value).toBe('12.3 per 100 packets');
  });

  test('has no airtime or retries ring or line for an access point the bridge has no row for, or a house without the bridge', () => {
    const view = viewOf(houseOf(spare('connected', {clients: 2}), [airtime(row({name: 'Other AP'}, 40))]), 'ap')!;
    expect(view.rings).toEqual([]);
    expect(view.facts.map(fact => fact.id)).toEqual(['devices', 'model']);
  });

  test('says how long it has been up, in the unit the Equipment cards use', () => {
    const fact = (hours: number) =>
      viewOf(houseOf(spare('connected', {upHours: hours})), 'ap')!.facts.find(f => f.id === 'uptime')?.value;
    expect(fact(30 * 24 + 2)).toBe('30 days');
    expect(fact(5)).toBe('5 hours');
    expect(fact(0.25)).toBe('15 minutes');
    expect(viewOf(houseOf(spare('connected')), 'ap')!.facts.some(f => f.id === 'uptime')).toBe(false);
  });

  test('says its firmware: current, an update waiting, or installing, and nothing when Home Assistant has no entity for it', () => {
    const word = (...extra: Player[]) =>
      viewOf(houseOf([...spare('connected'), ...extra]), 'ap')!.facts.find(f => f.id === 'firmware')?.value;
    expect(word()).toBeUndefined();
    expect(word(firmware('off'))).toBe('Up to date');
    expect(word(firmware('on'))).toBe('Update available');
    expect(word(firmware('on', true))).toBe('Updating');
    // another device's update is not this one's
    expect(word(firmware('on', false, 'other'))).toBeUndefined();
  });

  test('an access point that is not online leaves its readings out and says so, in the warning tone, keeping its firmware', () => {
    const view = viewOf(
      houseOf(
        [...spare('disconnected', {clients: 5, cpu: 30, upHours: 40}), firmware('on')],
        [airtime(row({name: 'Spare AP'}, 50)), retries(row({name: 'Spare AP'}, 5))],
      ),
      'ap',
    )!;
    expect(view).toMatchObject({tone: 'bad', sub: 'Offline'});
    expect(view.rings).toEqual([]);
    expect(view.facts.map(fact => fact.id)).toEqual(['firmware', 'model']);
    expect(view.note).toBe('This access point is not online, so its readings are left out.');
  });

  test.each([
    ['upgrading', 'Updating'],
    ['mystery', 'Unknown'],
  ])('an access point that reads %s says %s', (state, word) => {
    expect(viewOf(houseOf(spare(state)), 'ap')).toMatchObject({sub: word, tone: 'bad'});
  });

  test('with no count of devices (the sensor is off by default) the sub-line is the state alone, and a model Home Assistant lacks is no line', () => {
    const view = viewOf(houseOf(spare('connected', {model: null})), 'ap')!;
    expect(view.sub).toBe('Online');
    expect(view.facts).toEqual([]);
  });

  test('is in the household’s words in French, with the formatters’ numbers', () => {
    const view = viewOf(inFrench, 'u_ap1')!;
    expect(view.sub).toBe('En ligne · 4 appareils');
    expect(view.rings[0]).toMatchObject({text: '22 %', label: 'Occupation'});
    expect(view.facts.map(fact => [fact.label, fact.value])).toEqual([
      ['Appareils', '4'],
      ['Retransmissions', '9 par 100 paquets'],
      ['Modèle', 'U7LR'],
    ]);
  });
});
