// The While you slept rules with literal histories over the sleep window of the test house's morning (22:00 to 7:00, Toronto), in English and in French.
import {describe, expect, test} from 'vitest';
import type {HistoryPoint, StatisticRow} from '../../../../src/core/ha.ts';
import {MINUTE_MS} from '../../../../src/core/figures.ts';
import type {BriefInputs} from '../../../../src/features/brief/inputs.ts';
import {
  car,
  doors,
  low,
  people,
  SLEPT_DOOR_LINES,
  SLEPT_RULES,
  sleptLines,
  water,
  type SleptHistory,
} from '../../../../src/features/brief/slept.ts';
import {at, deps, frDeps, house, WAKE} from './support.ts';

const WINDOW = {start: at(-2), end: WAKE};
const point = (state: string, when: number): HistoryPoint => ({state, lastChanged: when, lastUpdated: when});
const EMPTY: SleptHistory = {at: WAKE, states: {}, failed: false, sessions: [], water: [], outside: []};
const slept = (over: Partial<SleptHistory>): SleptHistory => ({...EMPTY, ...over});
const values = (lines: {label: string; value: string}[]) => lines.map(({label, value}) => `${label}: ${value}`);

const twoDoors: BriefInputs = {
  ...house,
  doors: [
    {id: 'binary_sensor.patio', name: 'Patio door'},
    {id: 'binary_sensor.front', name: 'Front door'},
  ],
};

describe('doors', () => {
  test('each opening in the order they began, across doors, with its start and end', () => {
    const lines = doors.run(
      twoDoors,
      slept({
        states: {
          'binary_sensor.patio': [point('off', at(-6)), point('on', at(2, 10)), point('off', at(2, 12))],
          'binary_sensor.front': [point('off', at(-6)), point('on', at(-1, 30)), point('off', at(-1, 31))],
        },
      }),
      WINDOW,
      deps,
    );
    expect(values(lines)).toEqual(['Front door: Opened 11:30 pm to 11:31 pm', 'Patio door: Opened 2:10 am to 2:12 am']);
    expect(lines[0].icon).toBe('door');
    expect(new Set(lines.map(line => line.key)).size).toBe(2);
  });

  test('a door still open at the wake is open since; one open at the window’s start is cut to it', () => {
    const lines = doors.run(
      twoDoors,
      slept({
        states: {
          'binary_sensor.patio': [point('on', at(6, 40))],
          'binary_sensor.front': [point('on', at(-3)), point('off', at(-1, 30))],
        },
      }),
      WINDOW,
      deps,
    );
    expect(values(lines)).toEqual(['Front door: Opened 10:00 pm to 11:30 pm', 'Patio door: Open since 6:40 am']);
  });

  test('past five openings, one line says how many more; a door that did not open, or opened before the window, says nothing', () => {
    const states = {
      'binary_sensor.patio': Array.from({length: 8}, (_, i) => [
        point('on', at(i - 1, 0)),
        point('off', at(i - 1, 1)),
      ]).flat(),
      'binary_sensor.front': [point('on', at(-4)), point('off', at(-3))],
    };
    const lines = doors.run(twoDoors, slept({states}), WINDOW, deps);
    expect(lines).toHaveLength(SLEPT_DOOR_LINES + 1);
    expect(values(lines).at(-1)).toBe('Doors: And 3 more openings');
    expect(values(doors.run(twoDoors, slept({states}), WINDOW, frDeps)).at(-1)).toBe('Portes: Et 3 autres ouvertures');
    expect(
      doors.run(twoDoors, slept({states: {'binary_sensor.front': states['binary_sensor.front']}}), WINDOW, deps),
    ).toEqual([]);
  });

  test('an opening within one minute says the minute once', () => {
    const states = {'binary_sensor.patio': [point('on', at(2, 17)), point('off', at(2, 17) + 40_000)]};
    expect(doors.run(twoDoors, slept({states}), WINDOW, deps)[0].value).toBe('Opened at 2:17 am');
    expect(doors.run(twoDoors, slept({states}), WINDOW, frDeps)[0].value).toBe('Ouverture à 2 h 17');
  });

  test('in French, in the 24-hour form', () => {
    const lines = doors.run(
      twoDoors,
      slept({states: {'binary_sensor.patio': [point('on', at(2, 10)), point('off', at(2, 12))]}}),
      WINDOW,
      frDeps,
    );
    expect(lines[0].value).toBe('Ouverture de 2 h 10 à 2 h 12');
  });
});

describe('people', () => {
  const persons: BriefInputs = {
    ...house,
    people: [
      {name: 'Alex', id: 'person.alex'},
      {name: 'Sam', id: 'person.sam'},
    ],
  };

  test('an arrival and a departure in the window, in order; a gap is neither, a state before the window no change', () => {
    const lines = people.run(
      persons,
      slept({
        states: {
          'person.alex': [point('not_home', at(-5)), point('unavailable', at(-1)), point('home', at(0, 40))],
          'person.sam': [point('home', at(-5)), point('not_home', at(5, 50)), point('not_home', at(6))],
        },
      }),
      WINDOW,
      deps,
    );
    expect(values(lines)).toEqual(['Alex: Came home at 12:40 am', 'Sam: Left at 5:50 am']);
    expect(lines.map(line => line.icon)).toEqual(['house', 'walk']);
  });

  test('a change before the window, or none, says nothing; in French', () => {
    const states = {'person.alex': [point('not_home', at(-5)), point('home', at(-3))]};
    expect(people.run(persons, slept({states}), WINDOW, deps)).toEqual([]);
    expect(
      people.run(
        persons,
        slept({states: {'person.sam': [point('not_home', at(-5)), point('home', at(1))]}}),
        WINDOW,
        frDeps,
      )[0].value,
    ).toBe('Retour à la maison à 1 h');
  });
});

describe('car', () => {
  const session = (end: number, kwh: number) => ({start: end - 3 * 3_600_000, end, kwh, peak: 7.4});
  // the test house's car charges at 14:00; at the wake, this one is parked
  const parked: BriefInputs = {...house, car: house.car && {...house.car, name: 'Mach-E', charging: false}};

  test('the last session that ended in the window: its end and its energy', () => {
    const lines = car.run(parked, slept({sessions: [session(at(-3), 9), session(at(3, 40), 12.42)]}), WINDOW, deps);
    expect(lines).toHaveLength(1);
    expect(lines[0].value).toBe('Finished charging at 3:40 am · 12.4 kWh');
    expect(lines[0].label).toBe('Mach-E');
    expect(car.run(parked, slept({sessions: [session(at(3, 40), 12.42)]}), WINDOW, frDeps)[0].value).toBe(
      'Recharge terminée à 3 h 40 · 12,4 kWh',
    );
  });

  test('none ended in the window, or the car still charges: nothing; a house without a car still says it', () => {
    expect(car.run(parked, slept({sessions: [session(at(-3), 9)]}), WINDOW, deps)).toEqual([]);
    const charging: BriefInputs = {...house, car: house.car && {...house.car, charging: true}};
    expect(car.run(charging, slept({sessions: [session(at(3), 9)]}), WINDOW, deps)).toEqual([]);
    expect(car.run({...house, car: null}, slept({sessions: [session(at(3), 9)]}), WINDOW, deps)[0].label).toBe('Car');
  });
});

describe('water', () => {
  const run = (from: number, count: number, kw = 4.5): [number, number][] =>
    Array.from({length: count}, (_, i) => [from + i * 5 * MINUTE_MS, kw]);

  test('the five-minute points above the threshold inside the window, from ten minutes', () => {
    const lines = water.run(
      house,
      slept({water: [...run(at(-4), 6), ...run(at(3), 9), ...run(at(4), 3, 0.1)]}),
      WINDOW,
      deps,
    );
    expect(values(lines)).toEqual(['Water heater: Heated for 45 min']);
    expect(water.run(house, slept({water: run(at(3), 1)}), WINDOW, deps)).toEqual([]);
    expect(water.run(house, slept({water: run(at(3), 2)}), WINDOW, frDeps)[0].value).toBe('A chauffé 10 min');
  });
});

describe('low', () => {
  const row = (start: number, min: number | null): StatisticRow => ({start, end: start + 5 * MINUTE_MS, min});

  test('the lowest five minutes inside the window, and when', () => {
    const outside = [row(at(-3), -12), row(at(1), -4.2), row(at(5, 35), -6.84), row(at(6), null), row(at(7, 5), -9)];
    expect(values(low.run(house, slept({outside}), WINDOW, deps))).toEqual(['Outside: Down to -6.8° at 5:35 am']);
    expect(low.run(house, slept({outside}), WINDOW, frDeps)[0].value).toBe('Minimum de -6,8° à 5 h 35');
    expect(low.run(house, slept({outside: [row(at(2), null)]}), WINDOW, deps)).toEqual([]);
  });
});

describe('sleptLines', () => {
  test('the chain in its order, and nothing for an empty night', () => {
    expect(SLEPT_RULES.map(rule => rule.key)).toEqual(['doors', 'people', 'car', 'water', 'low']);
    expect(sleptLines(house, EMPTY, WINDOW, deps)).toEqual([]);
    const lines = sleptLines(
      house,
      slept({
        outside: [{start: at(4), end: at(4, 5), min: -3}],
        states: {[house.doors[0].id]: [point('on', at(2)), point('off', at(2, 5))]},
      }),
      WINDOW,
      deps,
    );
    expect(lines.map(line => line.key.split(':')[0])).toEqual(['doors', 'low']);
  });
});
