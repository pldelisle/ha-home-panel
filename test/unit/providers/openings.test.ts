// openings: which contacts count and whether the heating each belongs to runs; openingFact: what the bar says of them at a given instant.
import {describe, expect, test} from 'vitest';
import type {HassEntities, Registries} from '../../../src/core/hass.ts';
import type {HeatPumpInputs} from '../../../src/providers/heat-pump.ts';
import {CLOSED_NOTE_MS, openingFact, openings, type Opening} from '../../../src/providers/openings.ts';
import type {RoomPower} from '../../../src/providers/power.ts';
import {entity} from '../fake-hass.ts';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const MIN = 60_000;
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const contact = (id: string, state: string, deviceClass: string, since: number, extra: object = {}) => ({
  ...entity(`binary_sensor.${id}`, state, {device_class: deviceClass}),
  last_changed: ago(since),
  ...extra,
});
const KEYS = {name: (key: string) => key};
const room = (climate: string, heating: boolean) => ({climate, heating}) as RoomPower;
const pump = (areaId: string, action: string) => ({areaId, action}) as HeatPumpInputs;
const config = (ignore: string[] = []) => ({comfort: {ignore}}) as never;
const registries = (areas: Record<string, string>): Registries => ({
  entities: Object.fromEntries(Object.entries(areas).map(([id, area_id]) => [id, {entity_id: id, area_id}])),
});
const read = (
  states: HassEntities,
  areas: Record<string, string>,
  rooms: RoomPower[],
  heatPumps: HeatPumpInputs[] = [],
  ignore: string[] = [],
) => openings(states, registries(areas), KEYS, config(ignore), {rooms, heatPumps});
const states = (...list: ReturnType<typeof contact>[]): HassEntities =>
  Object.fromEntries(list.map(s => [s.entity_id, s]));

describe('openings', () => {
  test('a door is heated while its room’s thermostat heats, and not while it is idle', () => {
    const house = states(contact('door', 'on', 'door', 0));
    const areas = {'binary_sensor.door': 'den', 'climate.den': 'den', 'climate.other': 'other'};
    expect(read(house, areas, [room('climate.den', true), room('climate.other', false)])[0].heated).toBe(true);
    expect(read(house, areas, [room('climate.den', false), room('climate.other', true)])[0].heated).toBe(false);
  });

  test('a window in an area with no thermostat, and a sensor with no area, follow the whole house', () => {
    const house = states(contact('window', 'on', 'window', 0), contact('hall', 'on', 'opening', 0));
    const areas = {'binary_sensor.window': 'hall', 'climate.den': 'den'};
    expect(read(house, areas, [room('climate.den', true)]).map(o => o.heated)).toEqual([true, true]);
    expect(read(house, areas, [room('climate.den', false)]).map(o => o.heated)).toEqual([false, false]);
  });

  test('the heat pump’s area counts, and the pump heating heats the house', () => {
    const house = states(contact('door', 'on', 'door', 0));
    const areas = {'binary_sensor.door': 'den'};
    expect(read(house, areas, [], [pump('den', 'heating')])[0].heated).toBe(true);
    expect(read(house, areas, [], [pump('den', 'idle')])[0].heated).toBe(false);
    // of several, the one of the door's own area decides
    expect(read(house, areas, [], [pump('attic', 'heating'), pump('den', 'idle')])[0].heated).toBe(false);
  });

  test('a garage door, a motion sensor and an ignored contact are not openings', () => {
    const house = states(
      contact('garage', 'on', 'garage_door', 0),
      contact('motion', 'on', 'motion', 0),
      contact('bedroom', 'on', 'door', 0),
      contact('front', 'on', 'door', 0),
    );
    expect(read(house, {}, [], [], ['binary_sensor.bedroom']).map(o => o.sensor.id)).toEqual(['binary_sensor.front']);
  });
});

describe('openingFact', () => {
  const op = (
    id: string,
    on: boolean,
    since: number,
    over: Partial<Opening['sensor']> = {},
    heated = true,
  ): Opening => ({
    heated,
    sensor: {
      id: `binary_sensor.${id}`,
      name: id,
      deviceClass: 'door',
      on,
      available: true,
      since: NOW - since,
      ...over,
    } as Opening['sensor'],
  });
  const OPEN = 5 * MIN;

  test('says nothing for a door open for less than the open time, and open at the open time', () => {
    expect(openingFact([op('a', true, OPEN - 1)], NOW, OPEN)).toBeNull();
    expect(openingFact([op('a', true, OPEN)], NOW, OPEN)).toMatchObject({kind: 'open', others: 0});
  });

  test('the one open longest is named, and the others counted', () => {
    const fact = openingFact([op('a', true, 6 * MIN), op('b', true, 9 * MIN), op('c', true, 7 * MIN)], NOW, OPEN);
    expect(fact).toMatchObject({kind: 'open', since: NOW - 9 * MIN, others: 2});
    expect((fact as {sensor: {id: string}}).sensor.id).toBe('binary_sensor.b');
  });

  test('an opening that is not heated, or not available, does not count', () => {
    expect(openingFact([op('a', true, 9 * MIN, {}, false)], NOW, OPEN)).toBeNull();
    expect(openingFact([op('a', true, 9 * MIN, {available: false})], NOW, OPEN)).toBeNull();
  });

  test('says the last close for ten minutes, only when none is open and its heating runs', () => {
    expect(openingFact([op('a', false, 3 * MIN)], NOW, OPEN)).toMatchObject({kind: 'closed', at: NOW - 3 * MIN});
    expect(openingFact([op('a', false, CLOSED_NOTE_MS)], NOW, OPEN)).toBeNull();
    expect(openingFact([op('a', false, 3 * MIN, {}, false)], NOW, OPEN)).toBeNull();
    expect(openingFact([op('a', false, 3 * MIN), op('b', true, 1 * MIN)], NOW, OPEN)).toBeNull();
  });

  test('the latest close is the one named', () => {
    const fact = openingFact([op('a', false, 5 * MIN), op('b', false, 2 * MIN)], NOW, OPEN);
    expect((fact as {sensor: {id: string}}).sensor.id).toBe('binary_sensor.b');
  });

  test('says nothing without openings', () => {
    expect(openingFact([], NOW, OPEN)).toBeNull();
  });
});
