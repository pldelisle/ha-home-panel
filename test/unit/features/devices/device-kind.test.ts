// The device item kind (src/features/devices/device-kind.ts): a `device:<entity_id>` key is the tile of any device the entity-kinds provider counts, in sizes small, wide and large (spec 40, ticket C10).
import {describe, expect, test} from 'vitest';
import {devicesFeature} from '../../../../src/features/devices/index.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {entity} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const envOf = (store: ReturnType<typeof storeOf>) =>
  ({store, rooms: [], roomCards: true, room: null, features: [devicesFeature]}) as unknown as FeatureEnv;
const fullEnv = envOf(storeOf(fullHouse, FULL_CFG));
const kind = devicesFeature.items!.find(k => k.prefix === 'device:')!;

describe('the device kind', () => {
  test('is a tile of a small, wide or large size, small to begin with, in the library’s Devices group', () => {
    expect(kind).toMatchObject({prefix: 'device:', group: 'devices', sizes: ['s', 'w', 'l'], default: 's'});
  });

  test('lists every device the house counts, by entity id, whatever its kind', () => {
    const keys = kind.keys(fullEnv, 'tablet');
    expect(keys).toEqual(
      expect.arrayContaining([
        'device:lock.front_door',
        'device:cover.garage_door',
        'device:switch.reading_lamp_plug',
        'device:fan.bedroom_ceiling_fan',
        'device:alarm_control_panel.house_alarm',
        'device:binary_sensor.kitchen_sink_leak',
        'device:calendar.family',
        'device:todo.chores',
        'device:sensor.front_door_lock_battery',
      ]),
    );
    expect(new Set(keys).size).toBe(keys.length);
    // not a light, a scene or a sensor that is no battery
    expect(keys).not.toContain('device:light.living_room');
    expect(keys.some(key => key.startsWith('device:scene.'))).toBe(false);
    expect(keys).not.toContain('device:sensor.house_power');
  });

  test('knows a device that is counted, and not one that is gone, never counted or of no kind', () => {
    expect(kind.known('device:lock.front_door', fullEnv, 'tablet')).toBe(true);
    expect(kind.known('device:lock.front_door', fullEnv, 'phone')).toBe(true);
    expect(kind.known('device:lock.gone', fullEnv, 'tablet')).toBe(false);
    expect(kind.known('device:sensor.house_power', fullEnv, 'tablet')).toBe(false);
    expect(kind.known('device:light.living_room', fullEnv, 'tablet')).toBe(false);
  });

  test('forgets a device removed from Home Assistant, which a page then drops', () => {
    const house = houseOf(
      [['lock.porch', 'locked', {friendly_name: 'Porch lock'}]],
      [entity('input_boolean.away', 'off', {})],
    );
    const env = envOf(storeOf(house, {}));
    expect(kind.known('device:lock.porch', env, 'tablet')).toBe(true);
    const removed = houseOf([], [entity('input_boolean.away', 'off', {})]);
    const after = envOf(storeOf(removed, {}));
    expect(kind.known('device:lock.porch', after, 'tablet')).toBe(false);
    expect(kind.keys(after, 'tablet')).toEqual([]);
  });

  test('is named by the house’s name for the device, else by its entity id', () => {
    expect(kind.name('device:lock.front_door', fullEnv)).toBe('Front door lock');
    expect(kind.name('device:lock.gone', fullEnv)).toBe(fullEnv.store.names.name('lock.gone'));
  });

  test('sits in the area of the device, and in none for a device that has none or is gone', () => {
    expect(kind.area!('device:lock.front_door', fullEnv)).toBe('living_room');
    expect(kind.area!('device:calendar.family', fullEnv)).toBeNull();
    expect(kind.area!('device:lock.gone', fullEnv)).toBeNull();
  });

  test('draws the device’s own element, keyed and sized for the page grid, handed the entity and whether the page is on screen', () => {
    const drawn = kind.template('device:lock.front_door', 'w', fullEnv, {active: true} as never);
    expect(drawn.strings.join('')).toContain('<hp-device-item');
    expect(drawn.values).toEqual(['device:lock.front_door', 'w', 'lock.front_door', true]);
  });

  test('has nothing to list, and knows nothing, before the house has answered', () => {
    const env = {
      store: {hass: null, config: {}},
      rooms: [],
      roomCards: true,
      room: null,
      features: [],
    } as unknown as FeatureEnv;
    expect(kind.keys(env, 'tablet')).toEqual([]);
    expect(kind.known('device:lock.front_door', env, 'tablet')).toBe(false);
  });
});
