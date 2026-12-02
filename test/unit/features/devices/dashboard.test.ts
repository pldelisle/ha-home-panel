// The Devices page as a dashboard (spec 44, Dashboards 12): its bar, its default layout for the three classes (a row for each room, then its devices), the room heading kind, and a house with nothing to list.
// Pattern: table tests at the descriptor, over the real item registry and the test house (ADR 0005).
// Must not: draw anything, or name a real room, person or device.
import {describe, expect, test} from 'vitest';
import {devicesFeature} from '../../../../src/features/devices/index.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import {itemKind, itemKnown, itemName} from '../../../../src/shell/items.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {entity} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const envOf = (store: ReturnType<typeof storeOf>) =>
  ({store, rooms: [], roomCards: true, room: null, features: [devicesFeature]}) as unknown as FeatureEnv;
const env = envOf(storeOf(fullHouse, FULL_CFG));
const dashboard = devicesFeature.dashboard!;

describe('the Devices dashboard', () => {
  test('is a bar named Devices with the count of devices, and no chip', () => {
    const bar = dashboard.header(env);
    expect(bar).toMatchObject({icon: 'gear', heading: 'Devices', chips: []});
    expect(bar.sub).toMatch(/^\d+ devices$/);
  });

  test('lists the rooms by name, each as a row followed by its devices, the same order on every screen', () => {
    const tablet = dashboardDefaults(devicesFeature, env, 'tablet');
    const rooms = tablet.filter(item => item.key.startsWith('devices.room:'));
    expect(rooms.map(item => item.key)).toEqual([
      'devices.room:bedroom',
      'devices.room:garage',
      'devices.room:kitchen',
      'devices.room:living_room',
      'devices.room:office',
      'devices.room:-',
    ]);
    // a room's row comes before its devices, and no device comes before the first room
    expect(tablet[0]).toEqual({key: 'devices.room:bedroom', size: 'row'});
    expect(tablet.at(-1)?.key.startsWith('device:')).toBe(true);
    for (const cls of ['phone', 'wide'] as const) expect(dashboardDefaults(devicesFeature, env, cls)).toEqual(tablet);
  });

  test('lists every device the house counts once, small', () => {
    const items = dashboardDefaults(devicesFeature, env, 'tablet').filter(item => item.key.startsWith('device:'));
    const counted = itemKind('device:lock.front_door', env)!.keys(env, 'tablet');
    expect(items.map(item => item.key).sort()).toEqual([...counted].sort());
    expect(items.every(item => item.size === 's')).toBe(true);
  });

  test('is listening to the counted devices and what their tiles read, not to the whole house', () => {
    expect(dashboard.ids!(env.store)).toContain('lock.front_door');
  });

  test('a house with no device is a bar and nothing under it', () => {
    const bare = envOf(storeOf(houseOf([], [entity('input_text.note', 'x', {})]), {}));
    expect(dashboardDefaults(devicesFeature, bare, 'tablet')).toEqual([]);
    expect(dashboard.header(bare).sub).toBe('0 devices');
  });
});

describe('the room heading kind', () => {
  const kind = itemKind('devices.room:kitchen', env)!;

  test('is one row, never in the library, and drawn as the room’s name', () => {
    expect(kind).toMatchObject({prefix: 'devices.room:', sizes: ['row'], default: 'row'});
    expect(kind.keys(env, 'tablet')).toEqual([]);
    expect(itemName('devices.room:kitchen', env)).toBe('Kitchen');
    expect(itemName('devices.room:-', env)).toBe('No room');
    // a room that is gone is named by its key, as any item no one knows is
    expect(kind.name('devices.room:attic', env)).toBe('devices.room:attic');
  });

  test('is known while the house has devices in that room, so a layout drops a heading whose room is gone', () => {
    const known = itemKnown(env, 'tablet');
    expect(known('devices.room:kitchen')).toEqual({sizes: ['row'], default: 'row'});
    expect(known('devices.room:-')).not.toBeNull();
    expect(known('devices.room:attic')).toBeNull();
    expect(known('devices.room:')).toBeNull();
  });

  test('is drawn as <hp-devices-heading> of the room’s name, a row of the page', () => {
    const template = kind.template('devices.room:kitchen', 'row', env, {
      compact: false,
      active: true,
      empty: () => false,
      setEmpty: () => undefined,
    });
    expect(template.strings.join('')).toContain('<hp-devices-heading');
    expect(template.values).toEqual(['devices.room:kitchen', 'row', 'Kitchen']);
    const gone = kind.template('devices.room:attic', 'row', env, {
      compact: false,
      active: true,
      empty: () => false,
      setEmpty: () => undefined,
    });
    expect(gone.values.at(-1)).toBe('');
  });

  test('is no device: a device key is not mistaken for it', () => {
    expect(itemKind('device:lock.front_door', env)?.prefix).toBe('device:');
  });
});
