// The cards of the Weather page as data (cards.ts, through `weatherModel`): the Conditions card's hours and modes, and what each reading's card says, in English and in French, at the afternoon instant (a Saturday, in Toronto).
import {describe, expect, test} from 'vitest';
import type {ForecastEntry} from '../../../../src/providers/weather-source.ts';
import {REFERENCE_MS} from '../../../houses/clock.mjs';
import {inEnglish, modelFromInputs, inputsWith, NO_FORECAST} from './support.ts';

const HOUR = 36e5;
// twelve hours and more, from now
const hours = (extra: (i: number) => Partial<ForecastEntry> = () => ({})): ForecastEntry[] =>
  Array.from({length: 24}, (_, i) => ({
    datetime: REFERENCE_MS + i * HOUR,
    temperature: 4 + (i % 5),
    condition: 'cloudy',
    ...extra(i),
  }));
const conditions = (hourly: ForecastEntry[], language: 'en' | 'fr' = 'en') =>
  modelFromInputs(inputsWith({}), language, {forecast: {daily: [], hourly}}).conditions;

describe('the Conditions card’s columns', () => {
  test('twelve hours from now, the first called Now, each with its temperature', () => {
    const {columns} = conditions(hours());
    const hourColumns = columns.filter(column => column.sun === null);
    expect(hourColumns).toHaveLength(12);
    expect(hourColumns[0].label).toBe('Now');
    expect(hourColumns[1].label).toBe('3 pm');
    expect(hourColumns.slice(0, 5).map(column => column.values.temperature)).toEqual(['4°', '5°', '6°', '7°', '8°']);
    expect(hourColumns[0].condition).toBe('cloudy');
  });

  test('the sunset that falls inside the hours is a column of its own, between the two hours it falls between', () => {
    const {columns} = conditions(hours());
    const sun = columns.filter(column => column.sun !== null);
    expect(sun.map(column => column.sun)).toEqual(['set']);
    expect(sun[0].values.temperature).toBe('Sunset');
    expect(sun[0].values.wind).toBe('Sunset');
    // the columns stay in time order
    const keys = columns.map(column => column.key);
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
  });

  test('a forecast that has only temperatures offers the temperature, one with a chance or an amount of precipitation and a wind offers all three', () => {
    expect(conditions(hours()).modes).toEqual(['temperature']);
    expect(conditions(hours(i => ({precipitation_probability: i * 5}))).modes).toEqual([
      'temperature',
      'precipitation',
    ]);
    expect(conditions(hours(() => ({precipitation: 0.4}))).modes).toEqual(['temperature', 'precipitation']);
    expect(conditions(hours(() => ({precipitation_probability: 10, wind_speed: 12}))).modes).toEqual([
      'temperature',
      'precipitation',
      'wind',
    ]);
  });

  test('each column says its chance (or amount) and its wind, and a dash where the forecast says nothing', () => {
    const {columns} = conditions(
      hours(i => ({
        precipitation_probability: i === 1 ? undefined : i * 10,
        precipitation: i === 1 ? 2.5 : undefined,
        wind_speed: i === 2 ? undefined : 14.4,
      })),
    );
    const hourColumns = columns.filter(column => column.sun === null);
    expect(hourColumns[0].values).toMatchObject({precipitation: '0%', wind: '14'});
    expect(hourColumns[1].values.precipitation).toBe('2.5 mm');
    expect(hourColumns[2].values.wind).toBe('–');
  });

  test('the wind and the amount of an entity in other units are in km/h and mm, and a dash in a unit the panel does not know', () => {
    const hourly = hours(() => ({precipitation: 0.1, wind_speed: 10}));
    const at = (forecastUnits: {kmh: number | null; mm: number | null}) =>
      modelFromInputs(inputsWith({forecastUnits}), 'en', {forecast: {daily: [], hourly}}).conditions.columns[0].values;
    expect(at({kmh: 1.609344, mm: 25.4})).toMatchObject({wind: '16', precipitation: '2.5 mm'});
    expect(at({kmh: null, mm: null})).toMatchObject({wind: '–', precipitation: '–'});
  });

  test('no hourly forecast is no columns and no mode; the French says the first column in its words', () => {
    expect(conditions([])).toEqual({columns: [], modes: []});
    expect(conditions(hours(), 'fr').columns[0].label).toBe('Maintenant');
  });
});

describe('the readings’ cards', () => {
  const cards = (patch: Parameters<typeof inputsWith>[0], daily: ForecastEntry[] = [], language: 'en' | 'fr' = 'en') =>
    modelFromInputs(inputsWith(patch), language, {forecast: {daily, hourly: []}}).cards;

  test('the UV index: its figure, its word, its advice, and the dot’s place on a bar from 0 to 11', () => {
    expect(cards({uv: 0}).uv).toEqual({value: '0', word: 'Low', sentence: 'Low for the rest of the day.', at: 0});
    expect(cards({uv: 9}).uv).toMatchObject({word: 'Very high', at: 82});
    expect(cards({uv: 12}).uv).toMatchObject({word: 'Extreme', at: 100});
    expect(cards({}).uv).toBeNull();
  });

  test('the air quality: its figure, the risk in words and the dot on a bar from 1 to 11', () => {
    expect(cards({aqhi: 4}).aqhi).toMatchObject({value: '4', word: 'Moderate health risk', at: 30});
    expect(cards({aqhi: 2}, [], 'fr').aqhi?.word).toBe('Risque faible pour la santé');
  });

  test('feels like says whether it feels warmer, colder or the same as the air', () => {
    expect(cards({temperature: 4, feelsLike: {value: 1, kind: 'windChill'}}).feels).toEqual({
      value: '1.0°',
      sentence: 'It feels colder than the actual temperature.',
    });
    expect(cards({temperature: 4, feelsLike: {value: 6, kind: 'humidex'}}).feels?.sentence).toBe(
      'It feels warmer than the actual temperature.',
    );
    expect(cards({temperature: 4}).feels).toEqual({
      value: '4.0°',
      sentence: 'It feels the same as the actual temperature.',
    });
    expect(cards({}).feels).toBeNull();
  });

  test('averages: today’s high against the normal high, as a signed figure and a sentence, and the two rows', () => {
    expect(cards({today: {hi: 5, lo: -4, pop: null}, normals: {hi: 3, lo: -3}}).averages).toEqual({
      value: '+2°',
      sentence: 'above the average daily high',
      today: 'H:5°',
      average: 'H:3°',
    });
    expect(cards({today: {hi: 1, lo: -4, pop: null}, normals: {hi: 3, lo: -3}}).averages).toMatchObject({
      value: '−2°',
      sentence: 'below the average daily high',
    });
    expect(cards({today: {hi: 3, lo: -4, pop: null}, normals: {hi: 3, lo: -3}}).averages).toMatchObject({
      value: '0°',
      sentence: 'in line with the average daily high',
    });
    expect(cards({normals: {hi: 3, lo: null}}).averages).toMatchObject({
      value: '3°',
      sentence: 'average daily high',
      today: '–',
    });
    expect(cards({}).averages).toBeNull();
  });

  test('wind: the rows, the compass’s arrow where the wind blows to, and the four points in the user’s language', () => {
    const wind = cards({wind: {speed: 14, gust: 25, direction: 'SW', bearing: 200}}).wind;
    expect(wind.rows).toEqual([
      {key: 'speed', label: 'Wind', value: '14 km/h'},
      {key: 'gusts', label: 'Gusts', value: '25 km/h'},
      {key: 'direction', label: 'Direction', value: '200° SW'},
    ]);
    expect(wind.arrow).toBe(20);
    expect(wind.speed).toBe('14');
    expect(cards({wind: {speed: 14, gust: null, direction: 'SW', bearing: 200}}, [], 'fr').wind.points.w).toBe('O');
    const none = cards({}).wind;
    expect(none.rows.map(row => row.key)).toEqual(['speed', 'direction']);
    expect(none.arrow).toBeNull();
  });

  test('humidity says its dew point, visibility says how far it sees, and neither is there without its reading', () => {
    expect(cards({humidity: 81, dewPoint: -3}).humidity).toEqual({
      value: '81',
      sentence: 'The dew point is -3.0° right now.',
    });
    expect(cards({humidity: 81}).humidity).toEqual({value: '81', sentence: ''});
    expect(cards({visibility: 27}).visibility).toEqual({value: '27', sentence: 'Perfectly clear view.'});
    expect(cards({visibility: 12}).visibility?.sentence).toBe('Good visibility.');
    expect(cards({visibility: 6}).visibility?.sentence).toBe('Reduced visibility.');
    expect(cards({visibility: 1}).visibility?.sentence).toBe('Poor visibility.');
    expect(cards({}).humidity).toBeNull();
    expect(cards({}).visibility).toBeNull();
  });

  test('pressure: the figure, the needle’s place on a gauge from 95 to 106 kPa, and the tendency', () => {
    expect(cards({pressure: {kpa: 101.9, tendency: 'Rising'}}).pressure).toEqual({
      value: '101.9',
      at: 63,
      tendency: 'rising',
      word: 'rising',
    });
    expect(cards({pressure: {kpa: 90, tendency: null}}).pressure).toMatchObject({at: 0, tendency: null, word: ''});
    expect(cards({}).pressure).toBeNull();
  });

  test('precipitation: today’s amount and the next day that has some, else the chance', () => {
    const day = (isoDay: string, precipitation: number): ForecastEntry => ({
      datetime: `${isoDay}T12:00:00-05:00`,
      precipitation,
    });
    const daily = [day('2026-11-07', 0), day('2026-11-08', 0), day('2026-11-09', 9), day('2026-11-10', 2.5)];
    expect(cards({}, daily).precipitation).toEqual({
      value: '0 mm',
      label: 'Today',
      sentence: 'Next expected is 9 mm Mon.',
    });
    expect(cards({}, [day('2026-11-07', 1.5), day('2026-11-08', 0)]).precipitation).toEqual({
      value: '1.5 mm',
      label: 'Today',
      sentence: 'None expected in the days ahead.',
    });
    expect(cards({today: {hi: null, lo: null, pop: 30}}, NO_FORECAST.daily).precipitation).toEqual({
      value: '30%',
      label: 'Chance today',
      sentence: '',
    });
    expect(cards({}).precipitation).toBeNull();
    // an amount in inches is in millimetres; one in a unit the panel does not know leaves the chance
    expect(cards({forecastUnits: {kmh: 1, mm: 25.4}}, [day('2026-11-07', 0.1)]).precipitation?.value).toBe('2.5 mm');
    expect(
      cards({forecastUnits: {kmh: 1, mm: null}, today: {hi: null, lo: null, pop: 30}}, [day('2026-11-07', 1)])
        .precipitation?.value,
    ).toBe('30%');
  });

  test('the moon is there for every house, from the cycle alone', () => {
    const {moon} = cards({});
    expect(moon).toMatchObject({
      phase: 'waningCrescent',
      name: 'Waning crescent',
      illumination: '2%',
      nextFull: 'In 17 days',
      nextNew: 'In 2 days',
    });
    expect(cards({}, [], 'fr').moon.name).toBe('Dernier croissant');
  });

  test('the Sun’s next event and the other one', () => {
    const {sun} = inEnglish({}).cards;
    expect(sun?.label).toMatch(/^Sun(set|rise)$/);
    expect(sun?.other).toMatch(/^Sun(set|rise): /);
  });

  test('the moon says today and tomorrow for a new moon that is that near', () => {
    const at = (days: number) => modelFromInputs(inputsWith({}), 'en', {now: REFERENCE_MS + days * 864e5}).cards.moon;
    // the reference instant is a day and a half before the new moon (2026-11-09, 07:02 UTC)
    expect(at(0.5).nextNew).toBe('Tomorrow');
    expect(at(1.2).nextNew).toBe('Today');
  });

  test('the Sun’s next event follows the clock: the sunset by day, the sunrise before dawn and after dusk', () => {
    const next = (hoursFromNow: number) =>
      modelFromInputs(inputsWith({}), 'en', {now: REFERENCE_MS + hoursFromNow * HOUR}).cards.sun;
    expect(next(0)).toMatchObject({label: 'Sunset', up: true});
    expect(next(-11)).toMatchObject({label: 'Sunrise', up: false});
    expect(next(8)).toMatchObject({label: 'Sunrise', up: false});
  });

  test('the Sun’s card is left out where the sun does not rise', () => {
    expect(modelFromInputs(inputsWith({}), 'en', {where: {latitude: 85, longitude: 0}}).cards.sun).toBeNull();
  });

  test('a very high air quality, a wind with a direction and no bearing, and a feels like with no air temperature', () => {
    expect(cards({aqhi: 12}).aqhi).toMatchObject({word: 'Very high health risk', at: 100});
    expect(cards({wind: {speed: 5, gust: null, direction: 'N', bearing: null}}).wind.rows.at(-1)).toEqual({
      key: 'direction',
      label: 'Direction',
      value: 'N',
    });
    expect(cards({wind: {speed: 5, gust: null, direction: null, bearing: 90}}).wind.rows.at(-1)?.value).toBe('90°');
    expect(cards({feelsLike: {value: -5, kind: 'windChill'}}).feels?.sentence).toBe(
      'It feels the same as the actual temperature.',
    );
  });
});

describe('the Conditions card across the night', () => {
  test('a sunrise inside the hours is a column of its own, and an hour with no temperature says a dash', () => {
    // from eight in the evening the twelve hours reach the next morning's sunrise
    const evening = REFERENCE_MS + 6 * HOUR;
    const night = Array.from({length: 24}, (_, i) => ({
      datetime: evening + i * HOUR,
      temperature: i === 1 ? null : 2,
      condition: 'clear-night',
    }));
    const view = modelFromInputs(inputsWith({}), 'en', {now: evening, forecast: {daily: [], hourly: night}}).conditions;
    expect(view.columns.filter(column => column.sun !== null).map(column => column.sun)).toEqual(['rise']);
    expect(view.columns[1].values.temperature).toBe('–');
    const dawn = REFERENCE_MS + 17 * HOUR;
    const morning = Array.from({length: 24}, (_, i) => ({
      datetime: dawn + i * HOUR,
      temperature: 1,
      condition: 'cloudy',
    }));
    const early = modelFromInputs(inputsWith({}), 'en', {now: dawn - 2 * HOUR, forecast: {daily: [], hourly: morning}});
    expect(early.conditions.columns.filter(column => column.sun !== null).map(column => column.sun)).toEqual([
      'rise',
      'set',
    ]);
  });
});
