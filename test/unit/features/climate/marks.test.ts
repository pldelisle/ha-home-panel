// climateMarks: which marks each room's tile carries, over the test house and literal inputs.
import {describe, expect, test} from 'vitest';
import {readClimate} from '../../../../src/features/climate/inputs.ts';
import {climateMarks} from '../../../../src/features/climate/marks.ts';
import type {RoomReadings} from '../../../../src/providers/room-readings.ts';
import {fullHouse, readingOf} from '../media/support.ts';

const house = () => {
  const {states, registries, store} = readingOf(fullHouse);
  return readClimate(states, registries, store.config);
};
const rooms = (...temperatures: (number | null)[]) =>
  temperatures.map((temperature, i) => ({key: `r${i}`, temperature})) as never;
const reading = (over: Partial<RoomReadings>): RoomReadings => ({
  humidity: null,
  humidityIds: [],
  battery: null,
  batteryId: null,
  batteryLow: false,
  ...over,
});

describe('climateMarks over the test house', () => {
  test('the garage is Warmest, the living room Coolest, the bedroom Most humid and the office Driest', () => {
    expect(Object.fromEntries(climateMarks(house()))).toEqual({
      living_room: ['coolest'],
      office: ['dry'],
      bedroom: ['humid'],
      garage: ['warmest'],
    });
  });

  test('a battery at 15 comes first, and at 64 gives no mark', () => {
    const inputs = house();
    const readings = new Map(inputs.readings);
    readings.set('office', {...readings.get('office')!, battery: 15, batteryLow: true});
    expect(climateMarks({...inputs, readings}).get('office')).toEqual(['battery', 'dry']);
    expect(climateMarks(inputs).get('office')).toEqual(['dry']);
  });
});

describe('climateMarks over literal rooms', () => {
  test('one room that reads gives no pair', () => {
    const readings = new Map([['r0', reading({humidity: 40})]]);
    expect(climateMarks({rooms: rooms(20), readings}).get('r0')).toEqual([]);
    expect(climateMarks({rooms: rooms(20, null), readings}).get('r0')).toEqual([]);
  });

  test('equal readings give no pair', () => {
    const readings = new Map([
      ['r0', reading({humidity: 40})],
      ['r1', reading({humidity: 40})],
    ]);
    expect([...climateMarks({rooms: rooms(20, 20), readings}).values()]).toEqual([[], []]);
  });

  test('a room can be Warmest and Driest at once, and a battery sensor at the threshold is low', () => {
    const readings = new Map([
      ['r0', reading({humidity: 30, battery: 20, batteryLow: true})],
      ['r1', reading({humidity: 50})],
    ]);
    const marks = climateMarks({rooms: rooms(22, 19), readings});
    expect(marks.get('r0')).toEqual(['battery', 'warmest', 'dry']);
    expect(marks.get('r1')).toEqual(['coolest', 'humid']);
  });
});
