// The comfort rules: the ranges and their defaults per unit, the judgement of a room at each end of each range, the headline's tie and count, the dew point against published values, the open time by the season.
import {describe, expect, test} from 'vitest';
import {
  comfortHeadline,
  comfortRanges,
  dewPoint,
  judgeRoom,
  openTimeMs,
  unitOf,
  type ComfortRanges,
} from '../../../src/core/comfort.ts';
import type {ResolvedConfig} from '../../../src/core/config.ts';

const written = (over: Partial<ResolvedConfig['comfort']> = {}): ResolvedConfig['comfort'] => ({
  temperatureLow: null,
  temperatureHigh: null,
  humidityLow: null,
  humidityHigh: null,
  openMinutes: null,
  ignore: [],
  ...over,
});
const ranges: ComfortRanges = comfortRanges(written(), '°C');
const minutes = (n: number) => n * 60_000;

describe('unitOf', () => {
  test('is °F only when Home Assistant says so', () => {
    expect(unitOf({unit_system: {temperature: '°F'}} as never)).toBe('°F');
    expect(unitOf({unit_system: {temperature: '°C'}} as never)).toBe('°C');
    expect(unitOf({} as never)).toBe('°C');
    expect(unitOf(undefined)).toBe('°C');
  });
});

describe('comfortRanges', () => {
  test('are the unit’s defaults', () => {
    expect(comfortRanges(written(), '°C')).toEqual({temperature: [19, 25], humidity: [35, 60]});
    expect(comfortRanges(written(), '°F')).toEqual({temperature: [66, 77], humidity: [35, 60]});
  });

  test('take an end written and keep the other default', () => {
    expect(comfortRanges(written({temperatureLow: 18, humidityHigh: 55}), '°C')).toEqual({
      temperature: [18, 25],
      humidity: [35, 55],
    });
  });

  test('fall back to the default pair when the low is not under the high', () => {
    expect(comfortRanges(written({temperatureLow: 26}), '°C').temperature).toEqual([19, 25]);
    expect(comfortRanges(written({humidityLow: 50, humidityHigh: 50}), '°C').humidity).toEqual([35, 60]);
  });
});

describe('judgeRoom', () => {
  const judge = (temperature: number | null, humidity: number | null = null) =>
    judgeRoom({temperature, humidity}, ranges, '°C');

  test('a reading at an end of its range is comfortable', () => {
    for (const t of [19, 25]) expect(judge(t)).toBeNull();
    for (const h of [35, 60]) expect(judge(21, h)).toBeNull();
  });

  test('says cold, warm, dry and humid just outside, with the reading and the distance', () => {
    expect(judge(18.9)).toMatchObject({kind: 'cold', value: 18.9});
    expect(judge(18.9)!.severity).toBeCloseTo(0.1);
    expect(judge(25.1)).toMatchObject({kind: 'warm'});
    expect(judge(21, 34)).toMatchObject({kind: 'dry', value: 34});
    expect(judge(21, 34)!.severity).toBeCloseTo(0.2);
    expect(judge(21, 61)).toMatchObject({kind: 'humid'});
  });

  test('judges only what it reads', () => {
    expect(judge(null, null)).toBeNull();
    expect(judge(null, 70)).toMatchObject({kind: 'humid'});
  });

  test('the worse of the temperature and the humidity wins', () => {
    expect(judge(17, 61)).toMatchObject({kind: 'cold'});
    expect(judge(18.5, 70)).toMatchObject({kind: 'humid'});
  });

  test('a degree in °F is worth 1.8 of the °C severity', () => {
    const f = comfortRanges(written(), '°F');
    expect(judgeRoom({temperature: 64.2, humidity: null}, f, '°F')!.severity).toBeCloseTo(1);
  });
});

describe('comfortHeadline', () => {
  const rooms = [
    {name: 'a', temperature: 18 as number | null, humidity: null as number | null},
    {name: 'b', temperature: 20, humidity: 70},
    {name: 'c', temperature: 20, humidity: null},
    {name: 'd', temperature: null, humidity: 90},
  ];
  const headline = (list: typeof rooms) => comfortHeadline(list, room => room, ranges, '°C');

  test('names the room furthest out and counts the others', () => {
    expect(headline(rooms)).toMatchObject({room: {name: 'b'}, judgement: {kind: 'humid'}, others: 1});
  });

  test('a tie goes to the first room', () => {
    expect(
      headline([
        {name: 'x', temperature: 18, humidity: null},
        {name: 'y', temperature: 18, humidity: null},
      ]),
    ).toMatchObject({
      room: {name: 'x'},
      others: 1,
    });
  });

  test('is room null when every room that reads is comfortable, null when none reads a temperature', () => {
    expect(headline([rooms[2]])).toEqual({room: null});
    expect(headline([rooms[3]])).toBeNull();
    expect(headline([])).toBeNull();
  });
});

describe('dewPoint', () => {
  test('matches published values', () => {
    expect(dewPoint(20, 50, '°C')).toBeCloseTo(9.3, 1);
    expect(dewPoint(68, 50, '°F')).toBeCloseTo(48.7, 0);
  });

  test('is null for a missing reading and a humidity outside (0, 100]', () => {
    expect(dewPoint(null, 50, '°C')).toBeNull();
    expect(dewPoint(20, null, '°C')).toBeNull();
    expect(dewPoint(20, 0, '°C')).toBeNull();
    expect(dewPoint(20, 101, '°C')).toBeNull();
    expect(dewPoint(20, 100, '°C')).toBeCloseTo(20, 5);
  });
});

describe('openTimeMs', () => {
  test('is the config’s minutes when written', () => {
    expect(openTimeMs(7, -20, '°C')).toBe(minutes(7));
  });

  test('follows the outside at each boundary', () => {
    expect(openTimeMs(null, 0, '°C')).toBe(minutes(3));
    expect(openTimeMs(null, 0.1, '°C')).toBe(minutes(5));
    expect(openTimeMs(null, 10, '°C')).toBe(minutes(5));
    expect(openTimeMs(null, 10.1, '°C')).toBe(minutes(10));
    expect(openTimeMs(null, 32, '°F')).toBe(minutes(3));
    expect(openTimeMs(null, 50, '°F')).toBe(minutes(5));
    expect(openTimeMs(null, 50.1, '°F')).toBe(minutes(10));
  });

  test('is five minutes when the outside does not read', () => {
    expect(openTimeMs(null, null, '°C')).toBe(minutes(5));
  });
});
