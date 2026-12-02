// readDevices and deviceIds (src/devices/reads.ts): every kind of device read at once or only the kinds asked for, and the ids one device's tile listens to (spec 31, spec 40's `device:` item).
// The expected lists are the full test house's: one or more devices of each kind, written out here.
import {describe, expect, test} from 'vitest';
import {deviceIds, readDevices} from '../../../src/devices/reads.ts';
import {DEVICE_KINDS, type DeviceKind} from '../../../src/providers/entity-kinds.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';

const store = storeOf(fullHouse, FULL_CFG);
const hass = fullHouse;
const read = (kinds?: readonly DeviceKind[]) => readDevices(hass, store.config, store.names, kinds);

/** The field of the reads that holds each kind, and one device of it with the ids its tile listens to. */
const CASES: [DeviceKind, keyof ReturnType<typeof read>, string, string[]][] = [
  ['lock', 'locks', 'lock.front_door', ['lock.front_door', 'sensor.front_door_lock_battery']],
  ['cover', 'covers', 'cover.garage_door', ['cover.garage_door']],
  ['switch', 'switches', 'switch.reading_lamp_plug', ['switch.reading_lamp_plug', 'sensor.reading_lamp_plug_power']],
  ['fan', 'fans', 'fan.bedroom_ceiling_fan', ['fan.bedroom_ceiling_fan']],
  ['vacuum', 'vacuums', 'vacuum.kitchen_vacuum', ['vacuum.kitchen_vacuum']],
  ['alarm', 'alarms', 'alarm_control_panel.house_alarm', ['alarm_control_panel.house_alarm']],
  ['humidifier', 'humidifiers', 'humidifier.bedroom_humidifier', ['humidifier.bedroom_humidifier']],
  ['waterHeater', 'waterHeaters', 'water_heater.tank', ['water_heater.tank']],
  ['valve', 'valves', 'valve.garden_valve', ['valve.garden_valve']],
  ['timer', 'timers', 'timer.kitchen_timer', ['timer.kitchen_timer']],
  ['battery', 'batteries', 'sensor.front_door_lock_battery', ['sensor.front_door_lock_battery']],
  ['leak', 'leaks', 'binary_sensor.kitchen_sink_leak', ['binary_sensor.kitchen_sink_leak']],
  ['calendar', 'calendars', 'calendar.family', ['calendar.family']],
  ['todo', 'todos', 'todo.chores', ['todo.chores']],
];

describe('readDevices', () => {
  test('reads every kind when no kind is asked for', () => {
    const all = read();
    for (const [, field, id] of CASES) expect((all[field] as {id: string}[]).map(d => d.id)).toContain(id);
  });

  test('reads only the kinds asked for and leaves the others empty', () => {
    const locks = read(['lock']);
    expect(locks.locks.map(l => l.id)).toEqual(['lock.front_door', 'lock.back_door']);
    const others = Object.entries(locks).filter(([field]) => field !== 'locks');
    expect(others).toHaveLength(DEVICE_KINDS.length - 1);
    for (const [, list] of others) expect(list).toEqual([]);
  });

  test('reads each kind into its own field', () => {
    for (const [kind, field, id] of CASES) {
      const one = read([kind]);
      expect((one[field] as {id: string}[]).map(d => d.id)).toContain(id);
      expect((Object.values(one) as unknown[][]).filter(list => list.length > 0)).toHaveLength(1);
    }
  });
});

describe('deviceIds', () => {
  test.each(CASES)('a %s listens to its own entity and what its tile reads beside it', (kind, _field, id, expected) => {
    expect(deviceIds(kind, read([kind]), id).sort()).toEqual([...expected].sort());
  });

  test('is empty for a device the house does not count', () => {
    expect(deviceIds('lock', read(['lock']), 'lock.gone')).toEqual([]);
  });
});
