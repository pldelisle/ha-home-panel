// airBar, airLayout and the kinds of the Air dashboard (spec 44, Dashboards 9): the bar's chips, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (one purifier in the office, its station, pollen and the AQHI) and literal houses for two purifiers, a purifier without a station, a station without a purifier and no Mila device at all; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  airBar,
  airLayout,
  fanOfKey,
  metricKey,
  metricOfKey,
  pollenKey,
  pollenOfKey,
  roomKey,
} from '../../../../src/features/air/dashboard.ts';
import {airFeature} from '../../../../src/features/air/index.ts';
import {airOf} from '../../../../src/features/air/inputs.ts';
import {airKinds} from '../../../../src/features/air/kinds.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import type {FakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf, type Player} from '../media/support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: FakeHass, config: object = {}) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [airFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const inputsOf = (hass: FakeHass, config: object = {}) => {
  const {store, env} = envOf(hass, config);
  return {inputs: airOf(store)!, store, env};
};

const MILA = (device: string) => ({platform: 'mila', device_id: device});
/** A purifier in a room with the sensors named, a fan on and each sensor reading a number. */
const purifier = (slug: string, area: string | null, sensors: Record<string, string>): Player[] => [
  [`fan.${slug}`, 'on', {percentage: 40, preset_mode: 'Automagic'}, MILA(slug), {id: slug, name: slug, area_id: area}],
  ...Object.entries(sensors).map(([suffix, value]): Player => [`sensor.${slug}_${suffix}`, value, {}, MILA(slug)]),
];
const STATION: Player[] = [
  ['sensor.account_aqi', '30', {}, MILA('station'), {id: 'station', name: 'Station'}],
  ['sensor.account_pollen_status_trees', 'low', {}, MILA('station')],
];

const DEN = purifier('den', null, {pm2_5: '5', co2: '500', voc: '120', co: '0.4', pm1: '3', pm10: '8', humidity: '40'});

describe('airBar', () => {
  test('the Air heading, the sub-line the pane had and the chips of the house; no range', () => {
    const {inputs, store} = inputsOf(fullHouse);
    const bar = airBar(inputs, store);
    expect(bar.heading).toBe('Air');
    expect(bar.icon).toBe('aq');
    expect(bar.sub).toBe('1 purifier · Moderate · Office: PM2.5 20');
    expect(bar.chips.map(chip => chip.text)).toEqual(['Moderate', 'Outside good']);
    expect(bar.ranges).toBeUndefined();
    expect(bar.covers).toBeUndefined();
  });

  test('in French: the same chips, in the household’s words', () => {
    const {store} = envOf({...fullHouse, locale: {language: 'fr'}});
    const inputs = airOf(store)!;
    expect(airBar(inputs, store).chips.map(chip => chip.text)).toEqual(['Moyen', 'Dehors : bon']);
  });

  test('a purifier and no station has the room’s chip only; a station and no purifier the outside chip only', () => {
    const room = inputsOf(houseOf(DEN));
    expect(airBar(room.inputs, room.store).chips.map(chip => chip.text)).toEqual(['Good']);
    const outside = inputsOf(houseOf(STATION));
    expect(airBar(outside.inputs, outside.store).chips.map(chip => chip.text)).toEqual(['Outside good']);
  });

  test('a house with nothing to read has no chip and says there are no purifiers', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    const bar = airBar(inputs, store);
    expect(bar.chips).toEqual([]);
    expect(bar.sub).toBe('No purifiers found');
  });

  test('a station that reads nothing has no outside chip', () => {
    const {inputs, store} = inputsOf(
      houseOf([['sensor.account_aqi', 'unavailable', {}, MILA('station'), {id: 'station', name: 'Station'}]]),
    );
    expect(airBar(inputs, store).chips).toEqual([]);
  });
});

describe('airLayout', () => {
  test('the test house: the office’s card with its four rated readings, the outside card, the four pollen reports, then the three other readings', () => {
    const {inputs} = inputsOf(fullHouse);
    expect(airLayout(inputs)).toEqual([
      {key: 'air:room:fan.office_purifier', size: 'l'},
      {key: 'air:metric:fan.office_purifier:pm2_5', size: 's'},
      {key: 'air:metric:fan.office_purifier:co2', size: 's'},
      {key: 'air:metric:fan.office_purifier:voc', size: 's'},
      {key: 'air:metric:fan.office_purifier:co', size: 's'},
      {key: 'air:outside', size: 'w'},
      {key: 'air:pollen:trees', size: 's'},
      {key: 'air:pollen:grass', size: 's'},
      {key: 'air:pollen:weeds', size: 's'},
      {key: 'air:pollen:mold', size: 's'},
      {key: 'air:metric:fan.office_purifier:pm1', size: 's'},
      {key: 'air:metric:fan.office_purifier:pm10', size: 's'},
      {key: 'air:metric:fan.office_purifier:humidity', size: 's'},
    ]);
  });

  test('two purifiers each have a card with its readings beside it, one after the other, by name; the other readings come last', () => {
    const {inputs} = inputsOf(houseOf([...DEN, ...purifier('bed', null, {pm2_5: '9', humidity: '45'})]));
    const keys = airLayout(inputs).map(item => item.key);
    expect(keys.slice(0, 2)).toEqual(['air:room:fan.bed', 'air:metric:fan.bed:pm2_5']);
    expect(keys.slice(2, 7)).toEqual([
      'air:room:fan.den',
      ...['pm2_5', 'co2', 'voc', 'co'].map(metric => `air:metric:fan.den:${metric}`),
    ]);
    expect(keys.slice(7)).toEqual([
      'air:metric:fan.bed:humidity',
      ...['pm1', 'pm10', 'humidity'].map(metric => `air:metric:fan.den:${metric}`),
    ]);
  });

  test('a purifier with no station has its card and readings, and neither the outside card nor pollen', () => {
    const {inputs} = inputsOf(houseOf(DEN));
    const keys = airLayout(inputs).map(item => item.key);
    expect(keys).toContain('air:room:fan.den');
    expect(keys.filter(key => key === 'air:outside' || key.startsWith('air:pollen:'))).toEqual([]);
  });

  test('a station whose pollen is not reported has the outside card and no pollen tile', () => {
    const {inputs} = inputsOf(houseOf(STATION.slice(0, 1)));
    expect(airLayout(inputs)).toEqual([{key: 'air:outside', size: 'w'}]);
  });

  test('the AQHI with no station is an outside card all the same', () => {
    const {inputs} = inputsOf(houseOf([['sensor.ec_aqhi', '3']]), {entities: {aqhi: 'sensor.ec_aqhi'}});
    expect(airLayout(inputs)).toEqual([{key: 'air:outside', size: 'w'}]);
  });

  test('a purifier without a humidity sensor has no humidity tile', () => {
    const {inputs} = inputsOf(houseOf(purifier('den', null, {pm2_5: '5'})));
    expect(airLayout(inputs).map(item => item.key)).toEqual(['air:room:fan.den', 'air:metric:fan.den:pm2_5']);
  });

  test('an empty house has no item', () => {
    expect(airLayout(inputsOf(houseOf([])).inputs)).toEqual([]);
  });
});

describe('the descriptor’s default layout, for each class', () => {
  test.each(CLASSES)('the test house, on a %s, is the same page', cls => {
    const {env, inputs} = inputsOf(fullHouse);
    const keys = dashboardDefaults(airFeature, env, cls).map(item => item.key);
    expect(keys).toEqual(airLayout(inputs).map(item => item.key));
    expect(keys[0]).toBe('air:room:fan.office_purifier');
    expect(keys).toHaveLength(13);
  });

  test.each(CLASSES)('an empty house, on a %s, has no item', cls => {
    const {env} = envOf(houseOf([]));
    expect(dashboardDefaults(airFeature, env, cls)).toEqual([]);
  });

  test('the shell has the descriptor’s items, ids and sheets; before Home Assistant answers the page has nothing', () => {
    const {env} = envOf(fullHouse);
    expect(airFeature.items).toBe(airKinds);
    expect(airFeature.dashboard?.ids?.(env.store)).toEqual(expect.arrayContaining(['fan.office_purifier']));
    expect(airFeature.dashboard?.header(env).heading).toBe('Air');
    expect(airFeature.overSheets).toEqual(['air.detail', 'air.history', 'air.outside']);
    expect(airFeature.detailSheet).toBeUndefined();
  });

  test('without Home Assistant’s answer there is a bar with no chip and no item', () => {
    const {env} = envOf(fullHouse);
    const silent = {
      ...env,
      store: {...env.store, hass: undefined, t: env.store.t, fmt: env.store.fmt},
    } as unknown as FeatureEnv;
    expect(airFeature.dashboard?.header(silent).chips).toEqual([]);
    expect(airFeature.dashboard?.defaultLayout('tablet', silent)).toEqual([]);
  });
});

describe('the kinds', () => {
  test('each key the test house has is known by exactly the kind its prefix names, and is named', () => {
    const {env} = envOf(fullHouse);
    for (const kind of airKinds) {
      for (const key of kind.keys(env, 'tablet')) {
        expect(kind.known(key, env, 'tablet'), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe('');
      }
    }
    const all = airKinds.flatMap(kind => kind.keys(env, 'tablet'));
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(1 + 7 + 1 + 4);
  });

  test('every key the default layout lists is one a kind has', () => {
    const {env, inputs} = inputsOf(fullHouse);
    const all = new Set(airKinds.flatMap(kind => kind.keys(env, 'tablet')));
    for (const {key} of airLayout(inputs)) expect(all.has(key), key).toBe(true);
  });

  test('a house with no Mila device has none of them', () => {
    const {env} = envOf(houseOf([]));
    expect(airKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([]);
  });

  test('before Home Assistant has answered no kind has an item', () => {
    const {env} = envOf(fullHouse);
    const silent = {...env, store: {...env.store, hass: undefined}} as unknown as FeatureEnv;
    expect(airKinds.flatMap(kind => kind.keys(silent, 'tablet'))).toEqual([]);
    expect(airKinds.map(kind => kind.known(`${kind.prefix}x`, silent, 'tablet'))).toEqual([false, false, false, false]);
  });

  test('a purifier, a reading, a sensor or a pollen kind the house does not have is not known', () => {
    const {env} = envOf(houseOf(purifier('den', null, {pm2_5: '5'})));
    const [room, metric, , pollen] = airKinds;
    expect(room.known('air:room:fan.attic', env, 'tablet')).toBe(false);
    expect(metric.known('air:metric:fan.attic:pm2_5', env, 'tablet')).toBe(false);
    expect(metric.known('air:metric:fan.den:humidity', env, 'tablet')).toBe(false);
    expect(metric.known('air:metric:fan.den:nothing', env, 'tablet')).toBe(false);
    expect(metric.known('air:metric:fan.den:pm2_5', env, 'tablet')).toBe(true);
    expect(pollen.known('air:pollen:trees', env, 'tablet')).toBe(false);
    expect(pollen.known('air:pollen:nothing', env, 'tablet')).toBe(false);
  });

  test('the room cards are Devices by their room, the readings Sensors by theirs, the outside card and the pollen Cards', () => {
    expect(airKinds.map(kind => [kind.prefix, kind.group])).toEqual([
      ['air:room:', 'devices'],
      ['air:metric:', 'sensors'],
      ['air:outside', 'cards'],
      ['air:pollen:', 'cards'],
    ]);
    const {env} = envOf(houseOf(purifier('den', 'office', {pm2_5: '5'})));
    const [room, metric] = airKinds;
    expect(room.area?.('air:room:fan.den', env)).toBe('office');
    expect(metric.area?.('air:metric:fan.den:pm2_5', env)).toBe('office');
    expect(room.area?.('air:room:fan.den', envOf(houseOf(DEN)).env)).toBeNull();
    expect(metric.area?.('air:metric:fan.attic:pm2_5', env)).toBeNull();
    expect(metric.area?.('air:metric:nothing', env)).toBeNull();
  });

  test('the names: the room’s, the reading with its room’s, the outside air’s and the pollen’s', () => {
    const {env} = envOf(fullHouse);
    const [room, metric, outside, pollen] = airKinds;
    expect(room.name('air:room:fan.office_purifier', env)).toBe('Office');
    expect(room.name('air:room:fan.attic', env)).toBe('fan.attic');
    expect(metric.name('air:metric:fan.office_purifier:co2', env)).toBe('Office CO₂');
    expect(metric.name('air:metric:fan.attic:co2', env)).toBe('CO₂');
    expect(metric.name('air:metric:nothing', env)).toBe('air:metric:nothing');
    expect(outside.name('air:outside', env)).toBe('Outside');
    expect(pollen.name('air:pollen:grass', env)).toBe('Grass pollen');
    expect(pollen.name('air:pollen:nothing', env)).toBe('air:pollen:nothing');
  });

  test('the sizes a card allows: a room card a wide or a large one, a reading a small or a wide one, the outside card any width', () => {
    expect(airKinds.map(kind => [kind.sizes, kind.default])).toEqual([
      [['w', 'l'], 'l'],
      [['s', 'w'], 's'],
      [['w', 'l', 'row'], 'w'],
      [['s', 'w'], 's'],
    ]);
  });

  test('the cells: each template is one `<hp-air-item>` carrying its key and size', () => {
    const {env} = envOf(fullHouse);
    const ctx = {compact: false, active: true, empty: () => false, setEmpty: () => undefined};
    const cell = (key: string, size = 's' as const) => {
      const kind = airKinds.find(candidate => key.startsWith(candidate.prefix))!;
      return kind.template(key, size, env, ctx).strings.join('');
    };
    expect(cell('air:room:fan.office_purifier')).toContain('<hp-air-item');
    expect(cell('air:metric:fan.office_purifier:co2')).toContain('data-key=');
    expect(cell('air:metric:nothing')).toContain('<hp-air-item');
    expect(cell('air:outside')).toContain('<hp-air-item');
    expect(cell('air:pollen:grass')).toContain('<hp-air-item');
    expect(cell('air:pollen:nothing')).toContain('<hp-air-item');
  });
});

describe('the keys', () => {
  test('a room and a reading are named by the fan, which has no colon, and the reading after the last one', () => {
    expect(fanOfKey(roomKey('fan.den'))).toBe('fan.den');
    expect(metricOfKey(metricKey('fan.den', 'pm2_5'))).toEqual({fanId: 'fan.den', metric: 'pm2_5'});
    expect(metricOfKey('air:metric:fan.den:nothing')).toBeUndefined();
    expect(metricOfKey('air:metric::pm2_5')).toBeUndefined();
    expect(metricOfKey('air:metric:pm2_5')).toBeUndefined();
  });

  test('a pollen report names its kind', () => {
    expect(pollenOfKey(pollenKey('mold'))).toBe('mold');
    expect(pollenOfKey('air:pollen:ash')).toBeUndefined();
  });
});
