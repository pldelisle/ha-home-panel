// roomReadings: each humidity source in order (the thermostat, the Mila purifiers of its area, a humidity sensor of its area) and the battery's two sources.
import {describe, expect, test} from 'vitest';
import {entity} from '../fake-hass.ts';
import {readingOf, houseOf, fullHouse, type Player} from '../features/media/support.ts';
import {readingIds, roomReadings} from '../../../src/providers/room-readings.ts';

const rooms = [{k: 'den', climate: 'climate.den'}];
const read = (players: Player[], others: ReturnType<typeof entity>[] = [], low = 20) => {
  const {states, registries} = readingOf(houseOf(players, others, {den: 'Den'}));
  return roomReadings(states, registries, rooms, low).get('den')!;
};
const thermostat = (
  attributes: Record<string, unknown> = {},
  device: object = {id: 'tdev', area_id: 'den'},
): Player => ['climate.den', 'heat', attributes, {device_id: 'tdev'}, device];
const humiditySensor = (id: string, state: string, row: object = {}): Player => [
  `sensor.${id}`,
  state,
  {device_class: 'humidity'},
  {area_id: 'den', ...row},
];

describe('humidity', () => {
  test('is the thermostat’s own first', () => {
    const r = read([thermostat({current_humidity: 47}), humiditySensor('h1', '30')]);
    expect(r.humidity).toBe(47);
    expect(r.humidityIds).toEqual([]);
  });

  test('is the Mila purifiers of the area when the thermostat has none', () => {
    const purifier: Player[] = [
      ['fan.den_purifier', 'on', {}, {platform: 'mila', device_id: 'air1'}, {id: 'air1', area_id: 'den'}],
      ['sensor.den_purifier_humidity', '41', {}, {platform: 'mila', device_id: 'air1'}],
    ];
    const r = read([thermostat(), ...purifier, humiditySensor('h1', '30')]);
    expect(r.humidity).toBe(41);
    expect(r.humidityIds).toEqual(['sensor.den_purifier_humidity']);
  });

  test('is the mean of the visible primary humidity sensors of the area, else', () => {
    const r = read([
      thermostat(),
      humiditySensor('h1', '30'),
      humiditySensor('h2', '40'),
      humiditySensor('h3', '90', {hidden: true}),
      humiditySensor('h4', '90', {entity_category: 'diagnostic'}),
      humiditySensor('h5', 'unavailable'),
      ['sensor.elsewhere', '99', {device_class: 'humidity'}, {area_id: 'kitchen'}],
    ]);
    expect(r.humidity).toBe(35);
    expect(r.humidityIds.sort()).toEqual(['sensor.h1', 'sensor.h2']);
  });

  test('is null with no source, and a thermostat with no area reads only its own', () => {
    expect(read([thermostat()]).humidity).toBeNull();
    const lonely = read([thermostat({}, {id: 'tdev'}), humiditySensor('h1', '30')]);
    expect(lonely.humidity).toBeNull();
  });
});

describe('battery', () => {
  test('is a battery sensor of the thermostat’s device, before its attribute', () => {
    const r = read([
      thermostat({battery_level: 90}),
      ['sensor.den_battery', '15', {device_class: 'battery'}, {device_id: 'tdev'}],
    ]);
    expect(r).toMatchObject({battery: 15, batteryId: 'sensor.den_battery', batteryLow: true});
    expect(readingIds(new Map([['den', r]]))).toEqual(['sensor.den_battery']);
  });

  test('is the thermostat’s attribute otherwise, null with none', () => {
    expect(read([thermostat({battery_level: 64})])).toMatchObject({battery: 64, batteryId: null, batteryLow: false});
    expect(read([thermostat()])).toMatchObject({battery: null, batteryLow: false});
  });

  test('is low at exactly the threshold, before rounding', () => {
    expect(read([thermostat({battery_level: 20})]).batteryLow).toBe(true);
    expect(read([thermostat({battery_level: 20.4})]).batteryLow).toBe(false);
  });
});

describe('without a room', () => {
  test('reads nothing', () => {
    const {states, registries} = readingOf(fullHouse);
    expect(roomReadings(states, registries, [], 20).size).toBe(0);
  });
});
