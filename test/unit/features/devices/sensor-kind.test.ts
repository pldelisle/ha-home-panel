// The sensor item kind (src/features/devices/sensor-kind.ts): a `sensor:<entity_id>` key is the figure tile of spec 31's pins for any sensor or binary sensor the library offers, or that the config pins (spec 40, ticket C10).
import {describe, expect, test} from 'vitest';
import {devicesFeature} from '../../../../src/features/devices/index.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG, PINS_CFG} from '../../../e2e/houses.ts';
import {entity} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const envOf = (store: ReturnType<typeof storeOf>) =>
  ({store, rooms: [], roomCards: true, room: null, features: [devicesFeature]}) as unknown as FeatureEnv;
const kind = devicesFeature.items!.find(k => k.prefix === 'sensor:')!;

const house = houseOf(
  [
    ['sensor.kitchen_temperature', '21', {friendly_name: 'Kitchen temperature'}, {area_id: 'kitchen'}],
    ['binary_sensor.hall_motion', 'off', {friendly_name: 'Hall motion'}],
    ['sensor.router_uptime', '5', {friendly_name: 'Router uptime'}, {entity_category: 'diagnostic'}],
    ['sensor.old_probe', '3', {friendly_name: 'Old probe'}, {hidden: true}],
    ['light.hall', 'off', {friendly_name: 'Hall'}],
  ],
  [entity('sensor.loose', '7', {friendly_name: 'Loose'})],
  {kitchen: 'Kitchen'},
);
const env = envOf(
  storeOf(house, {
    pins: [
      {entity: 'sensor.old_probe', name: 'Probe'},
      {entity: 'sensor.not_there', icon: 'bolt'},
    ],
  }),
);

describe('the sensor kind', () => {
  test('is the figure tile, small or wide, small to begin with, in the library’s Sensors group', () => {
    expect(kind).toMatchObject({prefix: 'sensor:', group: 'sensors', sizes: ['s', 'w'], default: 's'});
  });

  test('lists every sensor and binary sensor that is not hidden, diagnostic or configuration, by entity id', () => {
    expect(kind.keys(env, 'tablet')).toEqual([
      'sensor:sensor.kitchen_temperature',
      'sensor:binary_sensor.hall_motion',
      'sensor:sensor.loose',
    ]);
  });

  test('knows what it lists, and a pinned sensor whatever the registry says of it, even one the house lacks', () => {
    for (const key of kind.keys(env, 'tablet')) expect(kind.known(key, env, 'tablet')).toBe(true);
    expect(kind.known('sensor:sensor.old_probe', env, 'phone')).toBe(true);
    expect(kind.known('sensor:sensor.not_there', env, 'tablet')).toBe(true);
    expect(kind.known('sensor:sensor.router_uptime', env, 'tablet')).toBe(false);
    expect(kind.known('sensor:light.hall', env, 'tablet')).toBe(false);
    expect(kind.known('sensor:sensor.gone', env, 'tablet')).toBe(false);
  });

  test('is named by the pin’s name when the config pins it, else by the house’s name for the sensor', () => {
    expect(kind.name('sensor:sensor.old_probe', env)).toBe('Probe');
    expect(kind.name('sensor:sensor.kitchen_temperature', env)).toBe('Kitchen temperature');
    expect(kind.name('sensor:sensor.not_there', env)).toBe(env.store.names.name('sensor.not_there'));
  });

  test('sits in the area of the sensor, and in none when it has none', () => {
    expect(kind.area!('sensor:sensor.kitchen_temperature', env)).toBe('kitchen');
    expect(kind.area!('sensor:binary_sensor.hall_motion', env)).toBeNull();
    expect(kind.area!('sensor:sensor.gone', env)).toBeNull();
  });

  test('draws the pins’ figure tile for the one sensor, keyed and sized for the page grid, and told whether the page is on screen', () => {
    const drawn = kind.template('sensor:sensor.loose', 'w', env, {active: true} as never);
    expect(drawn.strings.join('')).toContain('<hp-pin-tiles');
    expect(drawn.values).toEqual(['sensor:sensor.loose', 'w', 'sensor.loose', true]);
  });

  test('has nothing to list, and knows only the config’s pins, before the house has answered', () => {
    const early = {
      store: {hass: null, config: {pins: [{entity: 'sensor.a', room: null, name: null, icon: null}]}},
      rooms: [],
      features: [],
    } as unknown as FeatureEnv;
    expect(kind.keys(early, 'tablet')).toEqual([]);
    expect(kind.known('sensor:sensor.a', early, 'tablet')).toBe(true);
    expect(kind.known('sensor:sensor.b', early, 'tablet')).toBe(false);
    expect(kind.area!('sensor:sensor.a', early)).toBeNull();
    expect(kind.onHome!(early, 'tablet')).toEqual(['sensor:sensor.a']);
  });
});

describe('a pin from the config', () => {
  test('is the sensor item of the pin: the pins of the full house are known and named by the config', () => {
    const pinned = envOf(storeOf(fullHouse, PINS_CFG));
    expect(kind.known('sensor:sensor.house_power', pinned, 'tablet')).toBe(true);
    expect(kind.name('sensor:sensor.house_power', pinned)).toBe('Grid');
    expect(kind.name('sensor:sensor.house_energy', envOf(storeOf(fullHouse, FULL_CFG)))).toBe('house energy');
  });
});
