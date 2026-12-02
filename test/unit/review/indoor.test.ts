// The rooms indoors over a month (spec 45, Review 11): which sensors a room is read from, the one hourly read, each room's median, low, high, humidity, CO₂ and hours above 1000 ppm, the house's median over the rooms that
// read, a room with no reading left out of it ("No readings", last in the table), the table's order by any column, and the words in English and French. Invented rooms and invented hours, in UTC.
import {describe, expect, test} from 'vitest';
import type {RoomSpec} from '../../../src/core/config.ts';
import type {Registries} from '../../../src/core/hass.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {AirRoomInputs} from '../../../src/providers/mila.ts';
import {
  indoorRead,
  indoorSources,
  median,
  reviewIndoor,
  type IndoorSource,
} from '../../../src/features/review/indoor.ts';
import {
  indoorFigures,
  indoorHeadline,
  insideChip,
  roomRows,
  type InsideDeps,
} from '../../../src/features/review/inside.ts';
import type {ReviewMonth} from '../../../src/features/review/model.ts';

const fmtOf = (language: 'en' | 'fr') =>
  createFormatters({
    language,
    tag: `${language}-CA`,
    timeZone: 'UTC',
    numberLocale: `${language}-CA`,
    useGrouping: true,
  });
const named = (room: {key: string; configuredName: string | null}) => room.configuredName ?? room.key;
const EN: InsideDeps = {t: createMessages({language: 'en', tag: 'en-CA'}).t, fmt: fmtOf('en'), name: named};
const FR: InsideDeps = {t: createMessages({language: 'fr', tag: 'fr-CA'}).t, fmt: fmtOf('fr'), name: named};

const HOUR = 3_600_000;
const START = Date.UTC(2026, 9, 1);
const DAYS = ['2026-10-01', '2026-10-02', '2026-10-03'];
const WINDOW = {start: START, end: START + 3 * 24 * HOUR, days: DAYS};
const MONTH = {
  period: {kind: 'month', year: 2026, month: 10},
  window: {sofar: false, days: DAYS},
} as unknown as ReviewMonth;

const room = (k: string, climate: string, temp: string, n: string | null = null) => ({k, n, climate, temp}) as RoomSpec;
const registries: Registries = {
  areas: {office: {area_id: 'office', name: 'Office'}},
  devices: {mila: {id: 'mila', area_id: 'office'}},
  entities: {'climate.office': {entity_id: 'climate.office', area_id: 'office'}},
};
const purifier = {
  areaId: 'office',
  sensors: {humidity: 'sensor.mila_humidity', co2: 'sensor.mila_co2'},
} as unknown as AirRoomInputs;

describe('the sources', () => {
  test('a room with a temperature, and the humidity and CO₂ of the purifier in its area', () => {
    const sources = indoorSources(
      [
        room('office', 'climate.office', 'sensor.office_t', 'Study'),
        room('hall', 'climate.hall', 'sensor.hall_t'),
        room('bare', 'climate.bare', ''),
      ],
      [purifier],
      registries,
    );
    expect(sources).toEqual([
      {
        key: 'office',
        configuredName: 'Study',
        climate: 'climate.office',
        temp: 'sensor.office_t',
        humidity: 'sensor.mila_humidity',
        co2: 'sensor.mila_co2',
      },
      {key: 'hall', configuredName: null, climate: 'climate.hall', temp: 'sensor.hall_t', humidity: null, co2: null},
    ]);
  });

  test('one hourly read of every sensor, none without a room', () => {
    const sources = indoorSources([room('office', 'climate.office', 'sensor.office_t')], [purifier], registries);
    expect(indoorRead(sources, WINDOW)).toEqual({
      ids: ['sensor.office_t', 'sensor.mila_humidity', 'sensor.mila_co2'],
      period: 'hour',
      start: WINDOW.start,
      end: WINDOW.end,
      types: ['mean'],
    });
    expect(indoorRead([], WINDOW)).toBeNull();
  });
});

test('the median of an odd and an even count, and of none', () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 3, 2])).toBe(2.5);
  expect(median([])).toBeNull();
});

// three rooms: the office warm with a purifier, the hall cool, the attic never read
const SOURCES: IndoorSource[] = [
  {
    key: 'office',
    configuredName: 'Office',
    climate: 'climate.office',
    temp: 't.office',
    humidity: 'h.office',
    co2: 'c.office',
  },
  {key: 'hall', configuredName: 'Hall', climate: 'climate.hall', temp: 't.hall', humidity: null, co2: null},
  {key: 'attic', configuredName: 'Attic', climate: 'climate.attic', temp: 't.attic', humidity: null, co2: null},
];
const hours = (count: number, value: (i: number) => number, from = START) =>
  Array.from({length: count}, (_, i) => ({start: from + i * HOUR, end: from + (i + 1) * HOUR, mean: value(i)}));
const REPLY = {
  // 48 hours, alternating 21 and 23; the first day only, then nothing on the third
  't.office': [...hours(48, i => (i % 2 ? 23 : 21)), {start: START - HOUR, end: START, mean: 99}],
  't.hall': hours(48, () => 18),
  'h.office': hours(48, () => 40),
  // 10 hours above 1000 ppm
  'c.office': hours(48, i => (i < 10 ? 1200 : 600)),
  't.attic': [{start: START, end: START + HOUR, mean: Number.NaN}],
};

describe('the month', () => {
  const indoor = reviewIndoor(SOURCES, REPLY, WINDOW, fmtOf('en'));

  test('each room’s median, low, high, humidity, CO₂ and its hours above 1000 ppm; an hour outside the window ignored', () => {
    const [office, hall, attic] = indoor.rooms;
    expect(office).toMatchObject({known: true, median: 22, low: 21, high: 23, humidity: 40, co2: 600, co2High: 10});
    expect(hall).toMatchObject({known: true, median: 18, humidity: null, co2: null, co2High: null});
    expect(attic).toMatchObject({known: false, median: null, low: null, high: null});
    expect(office?.daily).toEqual([
      {day: '2026-10-01', mean: 22},
      {day: '2026-10-02', mean: 22},
      {day: '2026-10-03', mean: null},
    ]);
  });

  test('the house: the median of each hour’s mean over the rooms that read, its warmest and coolest room', () => {
    // each hour: (21 + 18) / 2 or (23 + 18) / 2, so 19.5 and 20.5, median 20
    expect(indoor.median).toBe(20);
    expect(indoor.humidity).toBe(40);
    expect(indoor.warmest?.key).toBe('office');
    expect(indoor.coolest?.key).toBe('hall');
  });

  test('one room: no coolest; no room: no median', () => {
    const one = reviewIndoor(SOURCES.slice(0, 1), REPLY, WINDOW, fmtOf('en'));
    expect(one.coolest).toBeNull();
    expect(indoorHeadline(one, EN)).toBe('A median of 22.0° inside');
    const none = reviewIndoor(SOURCES.slice(2), REPLY, WINDOW, fmtOf('en'));
    expect([none.median, none.warmest]).toEqual([null, null]);
    expect(indoorHeadline(none, EN)).toBe('No room was read this month');
    expect(indoorHeadline(null, EN)).toBe('No room was read this month');
    expect(insideChip(none, EN)).toBeNull();
  });

  test('the words, in English and French', () => {
    expect(indoorHeadline(indoor, EN)).toBe('A median of 20.0° inside, Office the warmest and Hall the coolest');
    expect(indoorHeadline(indoor, FR)).toBe(
      'Une médiane de 20,0° à l’intérieur, Office la pièce la plus chaude et Hall la plus fraîche',
    );
    expect(indoorFigures(MONTH, indoor, EN).map(f => [f.key, f.value])).toEqual([
      ['median', '20.0°'],
      ['humidity', '40%'],
      ['warmest', 'Office · 22.0°'],
      ['coolest', 'Hall · 18.0°'],
    ]);
    expect(insideChip(indoor, EN)).toBe('20.0° average inside');
  });
});

describe('the table', () => {
  const indoor = reviewIndoor(SOURCES, REPLY, WINDOW, fmtOf('en'));

  test('each room worded; a room with no reading says so, and is last', () => {
    const rows = roomRows(indoor, EN);
    expect(rows.map(r => r.key)).toEqual(['office', 'hall', 'attic']);
    expect(rows[0]?.cells).toEqual({
      name: 'Office',
      median: '22.0°',
      low: '21.0°',
      high: '23.0°',
      humidity: '40%',
      co2: '600 ppm',
      co2High: '10 h',
    });
    expect(rows[2]?.cells).toMatchObject({median: 'No readings', low: '—', co2: '—', co2High: '—'});
    expect(rows[0]?.bars).toEqual([1, 1, null]);
    expect(rows[1]?.bars).toEqual([0.15, 0.15, null]);
  });

  test('sorted by any column, either way, an empty cell after a full one', () => {
    expect(roomRows(indoor, EN, 'median', false).map(r => r.key)).toEqual(['hall', 'office', 'attic']);
    expect(roomRows(indoor, EN, 'name', false).map(r => r.key)).toEqual(['hall', 'office', 'attic']);
    expect(roomRows(indoor, EN, 'name', true).map(r => r.key)).toEqual(['office', 'hall', 'attic']);
    expect(roomRows(indoor, EN, 'co2High').map(r => r.key)).toEqual(['office', 'hall', 'attic']);
    expect(roomRows(indoor, EN, 'humidity', false).map(r => r.key)).toEqual(['office', 'hall', 'attic']);
  });
});

test('a flat month: the bars at their full height; nothing read: no figures; a room without humidity after one with, either way', () => {
  const flat = reviewIndoor(SOURCES.slice(1, 2), REPLY, WINDOW, fmtOf('en'));
  expect(roomRows(flat, EN)[0]?.bars).toEqual([0.15, 0.15, null]);
  expect(indoorFigures(MONTH, reviewIndoor(SOURCES.slice(2), REPLY, WINDOW, fmtOf('en')), EN)).toEqual([]);
  const three = reviewIndoor([SOURCES[1]!, SOURCES[0]!, {...SOURCES[1]!, key: 'den'}], REPLY, WINDOW, fmtOf('en'));
  expect(roomRows(three, EN, 'humidity').map(r => r.key)).toEqual(['office', 'hall', 'den']);
  expect(roomRows(three, EN, 'humidity', false).map(r => r.key)).toEqual(['office', 'hall', 'den']);
});
