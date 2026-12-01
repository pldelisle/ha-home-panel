// The batteries' rules (spec 31, B11): which batteries are read and which are low (20 % by default, `devices.battery_low` to change it, or a battery
// binary sensor that is on), the one house tile and the list, lowest first, in English and French.
import {describe, expect, test} from 'vitest';
import {
  batteryIds,
  batterySheet,
  batteryTile,
  figure,
  lowBatteries,
  lowestFirst,
  readBatteries,
  type BatteryInputs,
} from '../../../src/devices/batteries.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass} from '../fake-hass.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const batteryOf = (name: string, level: number | null, more: Partial<BatteryInputs> = {}): BatteryInputs => ({
  id: `sensor.${name}`,
  name,
  areaId: null,
  level,
  low: level !== null && level <= 20,
  available: true,
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('five batteries, one low: the kitchen sink’s leak sensor at 12%', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const batteries = readBatteries(fullHouse, store.config, store.names);
    expect(batteries.map(b => [b.id, b.name, b.level, b.low])).toEqual([
      ['sensor.front_door_lock_battery', 'Front door lock', 85, false],
      ['sensor.back_door_lock_battery', 'Back door lock', 64, false],
      ['sensor.kitchen_sink_leak_battery', 'Kitchen sink leak sensor', 12, true],
      ['sensor.utility_leak_battery', 'Utility room leak sensor', 97, false],
      ['sensor.hall_motion_battery', 'Hall motion', 80, false],
    ]);
    expect(batteries.at(-1)?.areaId).toBe('office');
    expect(batteryIds(batteries)).toHaveLength(5);
    expect(lowBatteries(batteries).map(b => b.id)).toEqual(['sensor.kitchen_sink_leak_battery']);
  });

  test('the tile names the lowest and says how many are low; the list is every battery, lowest first', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const batteries = readBatteries(fullHouse, store.config, store.names);
    expect(batteryTile(batteries, en)).toMatchObject({
      kind: '1 battery low',
      name: 'Kitchen sink leak sensor',
      state: '12%',
      tone: 'warn',
      attention: true,
      acts: true,
      hint: 'Opens the list',
    });
    expect(batteryTile(batteries, fr)).toMatchObject({
      kind: '1 pile faible',
      name: 'Kitchen sink leak sensor',
      state: '12 %',
      hint: 'Ouvre la liste',
    });
    const sheet = batterySheet(batteries, en);
    expect([sheet.heading, sheet.sub]).toEqual(['Batteries', '5 batteries, lowest first']);
    expect(sheet.rows.map(r => [r.name, r.figure, r.low])).toEqual([
      ['Kitchen sink leak sensor', '12%', true],
      ['Back door lock', '64%', false],
      ['Hall motion', '80%', false],
      ['Front door lock', '85%', false],
      ['Utility room leak sensor', '97%', false],
    ]);
    expect(batterySheet(batteries, fr).sub).toBe('5 piles, de la plus faible à la plus forte');
  });

  test('`devices.battery_low` moves the threshold, and a value out of range is the default', () => {
    const lows = (config: Record<string, unknown>) => {
      const store = storeOf(fullHouse, {...FULL_CFG, ...config});
      return lowBatteries(readBatteries(fullHouse, store.config, store.names)).map(b => b.level);
    };
    expect(lows({devices: {battery_low: 70}})).toEqual([12, 64]);
    expect(lows({devices: {battery_low: 5}})).toEqual([]);
    expect(lows({devices: {battery_low: 0}})).toEqual([12]);
    expect(lows({devices: {battery_low: 100}})).toEqual([12]);
    expect(lows({devices: {}})).toEqual([12]);
  });
});

describe('what a battery is', () => {
  const house = (states: Record<string, [string, Record<string, unknown>]>) => {
    const hass = fakeHass({
      states: Object.fromEntries(Object.entries(states).map(([id, [state, attrs]]) => [id, entity(id, state, attrs)])),
    });
    const store = storeOf(hass, {});
    return readBatteries(hass, store.config, store.names);
  };

  test('low is the raw percent at or under the threshold; the rounded one is only shown', () => {
    const [at, over, under] = house({
      'sensor.a': ['20', {device_class: 'battery', friendly_name: 'A'}],
      'sensor.b': ['20.4', {device_class: 'battery', friendly_name: 'B'}],
      'sensor.c': ['19.6', {device_class: 'battery', friendly_name: 'C'}],
    });
    expect([at.low, at.level]).toEqual([true, 20]);
    expect([over.low, over.level]).toEqual([false, 20]);
    expect([under.low, under.level]).toEqual([true, 20]);
  });

  test('a binary sensor of class battery is low when on; one that cannot be read is neither low nor ranked among the others', () => {
    const batteries = house({
      'binary_sensor.a': ['on', {device_class: 'battery', friendly_name: 'A'}],
      'binary_sensor.b': ['off', {device_class: 'battery', friendly_name: 'B'}],
      'sensor.c': ['unavailable', {device_class: 'battery', friendly_name: 'C'}],
      'sensor.d': ['9.6', {device_class: 'battery', friendly_name: 'D'}],
    });
    expect(batteries.map(b => [b.name, b.level, b.low, b.available])).toEqual([
      ['A', null, true, true],
      ['B', null, false, true],
      ['C', null, false, false],
      ['D', 10, true, true],
    ]);
    // a battery that says only "low" ranks at 0, "normal" at 100, an unreadable one last
    expect(lowestFirst(batteries).map(b => b.name)).toEqual(['A', 'D', 'B', 'C']);
    expect(lowBatteries(batteries).map(b => b.name)).toEqual(['A', 'D']);
    expect(batteryTile(batteries, en)).toMatchObject({kind: '2 batteries low', name: 'A', state: 'Low'});
    expect(batteryTile(batteries, fr)).toMatchObject({kind: '2 piles faibles', name: 'A', state: 'Faible'});
    expect(batterySheet(batteries, en).rows.map(r => r.figure)).toEqual(['Low', '10%', 'Normal', 'Unavailable']);
    expect(batterySheet(batteries, fr).rows.map(r => r.figure)).toEqual(['Faible', '10 %', 'Normale', 'Indisponible']);
  });

  test('no battery low: no tile', () => {
    expect(batteryTile([], en)).toBeNull();
    expect(batteryTile([batteryOf('a', 21), batteryOf('b', null)], en)).toBeNull();
    expect(batteryTile([batteryOf('a', 20)], en)).toMatchObject({name: 'a', state: '20%'});
  });

  test('the figure of each state, in both languages', () => {
    expect(figure(batteryOf('a', 40), en)).toBe('40%');
    expect(figure(batteryOf('a', null, {low: true}), fr)).toBe('Faible');
    expect(figure(batteryOf('a', null, {available: false}), fr)).toBe('Indisponible');
  });
});
