// What the Weather sheets say (sheet-data.ts): the request a card makes, the hours of a day from the forecast and the recorder, the charts and their words, and each reading's figure, word, sentence and facts, for a day with data and a day without.
import {describe, expect, test} from 'vitest';
import {
  chartsOf,
  dayAmount,
  dayCondition,
  forecastDays,
  hasCharts,
  hoursOf,
  KIND_NAME,
  KIND_OF_TILE,
  meanBearing,
  RANGE_TILE,
  SHEET_KINDS,
  sheetBody,
  sheetRequestOf,
  stats,
  TILES_OF_KIND,
  type SheetInput,
} from '../../../../src/features/weather/sheet-data.ts';
import type {ForecastEntry, WeatherInputs} from '../../../../src/providers/weather-source.ts';
import {depsOf, HOUR, hourlyFrom, MIDNIGHT} from './sheet-support.ts';
import {dayList, PAST_DAYS} from '../../../../src/features/weather/sheet-days.ts';
import {bucketMiddle} from '../../../../src/ui/ranges.ts';
import {inputsWith, modelFromInputs} from './support.ts';

const TODAY = '2026-11-07';
const TOMORROW = '2026-11-08';
const FAR = '2026-11-12';

// three days of hours: the temperature climbs through the day, the chance of rain with it, 1.5 mm falls at 3 pm
const hourly = hourlyFrom(MIDNIGHT, 72, i => ({
  temperature: 2 + (i % 24) / 2,
  apparent_temperature: (i % 24) / 2 - 1,
  precipitation_probability: (i % 24) * 4,
  precipitation: i % 24 === 15 ? 1.5 : 0,
  wind_speed: 8 + (i % 24),
  wind_gust_speed: 20 + (i % 24),
  wind_bearing: 90,
  humidity: 50 + (i % 24),
  dew_point: (i % 24) / 3,
  uv_index: i % 24 === 12 ? 5 : i % 24 === 13 ? 2 : 0,
  condition: 'cloudy',
}));
const daily: ForecastEntry[] = [
  {datetime: MIDNIGHT + 24 * HOUR, temperature: 9, templow: 1, condition: 'rainy', precipitation: 4},
];
const RICH: WeatherInputs = inputsWith({
  temperature: 7,
  condition: 'cloudy',
  humidity: 60,
  dewPoint: 3,
  uv: 4,
  aqhi: 3,
  visibility: 24,
  pressure: {kpa: 101.3, tendency: 'rising'},
  wind: {speed: 12, gust: 25, direction: 'NW', bearing: 315},
  feelsLike: {value: 5, kind: 'windChill'},
  normals: {hi: 6, lo: -2},
  today: {hi: 10, lo: 1, pop: 30},
});
const inputOf = (
  inputs: WeatherInputs,
  hours: ForecastEntry[],
  days: ForecastEntry[],
  extra: Partial<SheetInput> = {},
): SheetInput => ({
  inputs,
  cards: modelFromInputs(inputs, 'en', {forecast: {daily: days, hourly: hours}}).cards,
  hourly: hours,
  daily: days,
  history: {},
  ...extra,
});
const rich = inputOf(RICH, hourly, daily);
const empty = inputOf(inputsWith({}), [], []);
const deps = depsOf('en');
const clock = {now: deps.now, fmt: deps.fmt};

describe('sheetRequestOf', () => {
  test('is none for what is not a request of a known kind', () => {
    expect(sheetRequestOf(null)).toBeUndefined();
    expect(sheetRequestOf({kind: 'radar'})).toBeUndefined();
  });

  test('keeps a day that is a day key and a chart that is one of the three', () => {
    expect(sheetRequestOf({kind: 'uv', day: TOMORROW, chart: 'wind'})).toEqual({
      kind: 'uv',
      day: TOMORROW,
      chart: 'wind',
    });
    expect(sheetRequestOf({kind: 'uv', day: 'tomorrow', chart: 'sun'})).toEqual({
      kind: 'uv',
      day: undefined,
      chart: undefined,
    });
  });
});

describe('the tables', () => {
  test('every kind has a name, and the tiles of a kind are those that open it', () => {
    expect(Object.keys(KIND_NAME)).toHaveLength(SHEET_KINDS.length);
    expect(KIND_OF_TILE.pop).toBe('precipitation');
    expect(KIND_OF_TILE.normal).toBe('avg');
    expect(TILES_OF_KIND.conditions).toEqual(['feels', 'pop', 'wind']);
    expect(RANGE_TILE.wind).toBe('wind');
    expect(RANGE_TILE.conditions).toBeUndefined();
  });

  test('the kinds with a chart', () => {
    expect(SHEET_KINDS.filter(hasCharts)).toEqual([
      'conditions',
      'precipitation',
      'uv',
      'feels',
      'wind',
      'aqhi',
      'hum',
      'pres',
    ]);
  });
});

describe('hoursOf', () => {
  test('the hours of the day from the forecast, in order', () => {
    const hours = hoursOf('temperature', TODAY, rich, clock);
    expect(hours).toHaveLength(24);
    expect(hours[0]).toMatchObject({hour: 0, value: 2, source: 'forecast'});
    expect(hoursOf('temperature', FAR, rich, clock)).toEqual([]);
  });

  test('an hour that is behind now is the recorder’s when it has it, and the forecast’s when it has not', () => {
    const history = {
      outT: [
        [MIDNIGHT + 3 * HOUR, -9],
        [MIDNIGHT + 20 * HOUR, 99],
      ] as [number, number][],
    };
    const hours = hoursOf('temperature', TODAY, {...rich, history}, clock);
    expect(hours[3]).toMatchObject({value: -9, source: 'history'});
    // 8 pm is after now (2 pm): the recorder's point is not read
    expect(hours[20]).toMatchObject({value: 12, source: 'forecast'});
    expect(hours[4].source).toBe('forecast');
  });

  test('a field with no forecast is the recorder’s alone; the first sensor of a field that has an hour wins', () => {
    const history = {pres: [[MIDNIGHT + HOUR, 101.2]] as [number, number][]};
    expect(hoursOf('pres', TODAY, {...rich, history}, clock)).toEqual([
      {hour: 1, value: 101.2, at: MIDNIGHT + HOUR, source: 'history'},
    ]);
    expect(hoursOf('pres', TODAY, rich, clock)).toEqual([]);
    const both = {chill: [[MIDNIGHT, 4]] as [number, number][], humidex: [[MIDNIGHT, 3]] as [number, number][]};
    expect(hoursOf('feels', TODAY, {hourly: [], history: both}, clock)[0].value).toBe(4);
  });

  test('the entity’s units are turned into the panel’s, and a unit the panel does not know leaves no hours', () => {
    expect(hoursOf('wind', TODAY, {...rich, units: {kmh: 2, mm: null}}, clock)[1].value).toBe(18);
    expect(hoursOf('amount', TODAY, {...rich, units: {kmh: 1, mm: 25.4}}, clock)[15].value).toBeCloseTo(38.1, 6);
    expect(hoursOf('wind', TODAY, {...rich, units: {kmh: null, mm: null}}, clock)).toEqual([]);
    expect(hoursOf('amount', TODAY, {...rich, units: {kmh: 1, mm: null}}, clock)).toEqual([]);
  });
});

// the recorder's rows of the week's hours are drawn at the middle of their hour, and the hour the clock is in already has its row: at five past midnight
// the only point of today is at 00:30, ahead of now, and it must still be today's (the Conditions sheet said "No data for this day" until half past)
describe.each([
  ['just after midnight', '2026-11-07T00:05:00-05:00', 1],
  ['just before the next one', '2026-11-07T23:55:00-05:00', 24],
])('the hours of a day, %s', (_, at, count) => {
  const now = Date.parse(at);
  const today = depsOf('en', now);
  const tomorrowAt = MIDNIGHT + 24 * HOUR;
  // the recorder's rows from three days back to the hour `now` is in, at the middle of each hour, as the loader draws them
  const rows = Array.from(
    {length: 24 * 3 + count},
    (_, i) => [MIDNIGHT - 72 * HOUR + i * HOUR + bucketMiddle('week'), i] as [number, number],
  );
  const history = {outT: rows, chill: rows};
  const noHours = {hourly: [], history};
  const daily: ForecastEntry[] = [
    {datetime: MIDNIGHT, temperature: 9, templow: 1, condition: 'cloudy'},
    {datetime: tomorrowAt, temperature: 7, templow: 0, condition: 'rainy'},
  ];
  const input = inputOf(RICH, [], daily, {history});

  test('today has the hours the recorder has, the hour now is in among them, with no forecast of hours', () => {
    const hours = hoursOf('temperature', TODAY, noHours, {now, fmt: today.fmt});
    expect(hours).toHaveLength(count);
    expect(hours.every(h => h.source === 'history')).toBe(true);
    expect(hours.at(-1)?.hour).toBe(count - 1);
  });

  test('a point of the hour after the one now is in is not read yet', () => {
    const next: [number, number][] = [[now - (now % HOUR) + HOUR + bucketMiddle('week'), 99]];
    expect(hoursOf('temperature', TODAY, {hourly: [], history: {outT: next}}, {now, fmt: today.fmt})).toEqual([]);
  });

  test('the Conditions sheet draws today’s charts, and tomorrow is in the strip', () => {
    const [temperature] = chartsOf('conditions', TODAY, input, today);
    expect(temperature.empty).toBe(false);
    const days = forecastDays([], daily, ms => today.fmt.isoDay(ms));
    expect(dayList(TODAY, days, PAST_DAYS)).toContain(TOMORROW);
  });
});

describe('stats and meanBearing', () => {
  test('the lowest, the highest, the mean and the hour of the highest; none for no hours', () => {
    const hours = hoursOf('temperature', TODAY, rich, clock).slice(0, 3);
    expect(stats(hours)).toEqual({min: 2, max: 3, mean: 2.5, maxHour: 2});
    expect(stats([])).toBeNull();
  });

  test('the mean of bearings goes through north, and is none for none', () => {
    expect(meanBearing([350, 10])).toBe(0);
    expect(meanBearing([90, 90])).toBe(90);
    expect(meanBearing([180])).toBe(180);
    expect(meanBearing([])).toBeNull();
  });
});

describe('the days', () => {
  test('forecastDays: the days of the hours and of the days, once each, in order', () => {
    expect(forecastDays(hourly, daily, ms => deps.fmt.isoDay(ms))).toEqual([TODAY, TOMORROW, '2026-11-09']);
    expect(forecastDays([], [], ms => deps.fmt.isoDay(ms))).toEqual([]);
  });

  test('dayCondition: the day’s own, else the hour nearest noon, else none', () => {
    expect(dayCondition(TOMORROW, rich, deps)).toBe('rainy');
    expect(dayCondition(TODAY, rich, deps)).toBe('cloudy');
    expect(dayCondition(FAR, rich, deps)).toBeNull();
    expect(dayCondition(TOMORROW, {...rich, daily: []}, deps)).toBe('cloudy');
  });

  test('dayAmount: the daily forecast’s, else the hours’ sum, else none; a unit unknown is none', () => {
    expect(dayAmount(TOMORROW, rich, deps)).toBe(4);
    expect(dayAmount(TODAY, rich, deps)).toBe(1.5);
    expect(dayAmount(FAR, rich, deps)).toBeNull();
    expect(dayAmount(TOMORROW, {...rich, units: {kmh: 1, mm: null}}, deps)).toBeNull();
    expect(dayAmount(TOMORROW, {...rich, units: {kmh: 1, mm: 2}}, deps)).toBe(8);
  });
});

describe('chartsOf', () => {
  const conditions = chartsOf('conditions', TODAY, rich, deps, 'wind');

  test('the Conditions sheet has the temperature, the chance and the wind, and the focus is the one asked for', () => {
    expect(conditions.map(c => c.key)).toEqual(['temperature', 'precipitation', 'wind']);
    expect(conditions.map(c => c.focus)).toEqual([false, false, true]);
    expect(chartsOf('conditions', TODAY, rich, deps).some(c => c.focus)).toBe(false);
  });

  test('the temperature: Actual and Feels like, the marks, the axes and the icons along the top', () => {
    const [temperature] = conditions;
    expect(temperature.variants.map(v => v.label)).toEqual(['Actual', 'Feels like']);
    expect(temperature.marks).toEqual({high: 'H', low: 'L'});
    const actual = temperature.variants[0];
    expect(actual.highText).toBe('14°');
    expect(actual.lowText).toBe('2°');
    expect(actual.yLabels).toEqual(['0°', '5°', '10°', '15°']);
    expect(actual.times[0]).toBe('12:00 am');
    expect(actual.readings[0]).toBe('2°');
    expect(temperature.xLabels.map(l => l.text)).toEqual(['12 am', '6 am', '12 pm', '6 pm']);
    expect(temperature.icons).toHaveLength(12);
    expect(temperature.icons[0]).toMatchObject({condition: 'cloudy', day: false});
    expect(temperature.now).toBe(327);
    expect(temperature.empty).toBe(false);
  });

  test('the chance of rain says the day’s peak, today’s or the day’s name', () => {
    expect(conditions[1].sub).toBe('Today’s chance: 92%');
    expect(chartsOf('conditions', TOMORROW, rich, deps)[1].sub).toBe('Sunday’s chance: 92%');
    expect(conditions[1].now).toBe(327);
    expect(chartsOf('conditions', TOMORROW, rich, deps)[1].now).toBeNull();
  });

  test('the precipitation sheet’s amount is drawn in intensity bands, light, moderate and heavy', () => {
    const [amount] = chartsOf('precipitation', TOMORROW, rich, deps);
    expect(amount.variants[0].intensity?.labels).toEqual(['Light', 'Moderate', 'Heavy']);
    expect(amount.variants[0].readings[15]).toBe('1.5 mm');
  });

  test('a day with no hours is empty, with no sentence and no mark of now', () => {
    for (const chart of chartsOf('conditions', FAR, empty, deps)) {
      expect(chart.empty).toBe(true);
      expect(chart.sub).toBe('');
      expect(chart.now).toBeNull();
    }
  });

  test('each reading’s chart: the UV and its bands, the felt temperature first, the humidity with the dew point, the pressure from the recorder only', () => {
    expect(chartsOf('uv', TODAY, rich, deps)[0].variants[0].model.bands).toHaveLength(3);
    expect(chartsOf('feels', TODAY, rich, deps)[0].variants.map(v => v.key)).toEqual(['feels', 'actual']);
    expect(chartsOf('hum', TODAY, rich, deps)[0].variants.map(v => v.yLabels[0])).toEqual(['50%', '0°']);
    expect(chartsOf('pres', TODAY, rich, deps)[0].empty).toBe(true);
    expect(chartsOf('aqhi', TODAY, rich, deps)[0].empty).toBe(true);
    expect(chartsOf('wind', TODAY, rich, deps, 'temperature').map(c => c.focus)).toEqual([false]);
    expect(chartsOf('sun', TODAY, rich, deps)).toEqual([]);
  });

  test('the pressure and the air quality are drawn from the recorder', () => {
    const history = {
      pres: [
        [MIDNIGHT + HOUR, 101.2],
        [MIDNIGHT + 2 * HOUR, 101.4],
      ] as [number, number][],
      aqhi: [[MIDNIGHT + HOUR, 3]] as [number, number][],
    };
    const [pressure] = chartsOf('pres', TODAY, {...rich, history}, deps);
    expect(pressure.empty).toBe(false);
    expect(pressure.variants[0].readings[0]).toBe('101.2 kPa');
    expect(chartsOf('aqhi', TODAY, {...rich, history}, deps)[0].empty).toBe(false);
  });
});

describe('sheetBody, today, with every reading', () => {
  const body = (kind: (typeof SHEET_KINDS)[number], day = TODAY, input = rich) => sheetBody(kind, day, input, deps);
  const facts = (kind: (typeof SHEET_KINDS)[number], day = TODAY) =>
    Object.fromEntries(body(kind, day).facts.map(f => [f.label, f.value]));

  test('Conditions: the high and the low, the day’s icon and the chance, the total and the wind', () => {
    expect(body('conditions').head).toEqual({
      value: '14°',
      secondary: '2°',
      word: 'Temperature',
      icon: {condition: 'cloudy', day: true, label: ''},
    });
    expect(facts('conditions')).toEqual({
      'Chance of precipitation': '92%',
      'Total precipitation': '1.5 mm',
      'Strongest wind': '31 km/h',
    });
    expect(facts('conditions', TOMORROW)['Total precipitation']).toBe('4 mm');
  });

  test('Precipitation: the day’s total and the wettest hour', () => {
    expect(body('precipitation').head).toMatchObject({value: '1.5 mm', word: 'Total for the day'});
    expect(facts('precipitation')).toEqual({'Chance of precipitation': '92%', 'Wettest hour': '3 pm'});
    expect(body('precipitation', TOMORROW).head.value).toBe('4 mm');
  });

  test('UV: the reading and its word today, the day’s peak on another day', () => {
    expect(body('uv').head).toMatchObject({value: '4', word: 'Moderate'});
    expect(body('uv').explain).toBe('Wear sunscreen if you are out for long.');
    expect(facts('uv')).toEqual({Peak: '5', 'Peak at': '12 pm'});
    expect(body('uv', TOMORROW).head.value).toBe('5');
  });

  test('Feels like: the felt temperature, with the air and the day’s extremes', () => {
    expect(body('feels').head).toMatchObject({value: '5.0°', word: 'Feels like'});
    expect(facts('feels')).toEqual({
      'Air temperature': '7°',
      Highest: '11°',
      Lowest: '-1°',
      Humidity: '60%',
    });
    expect(body('feels', TOMORROW).head.value).toBe('4.8°');
  });

  test('Wind: the speed, the gusts, the direction with its point and the strongest hour', () => {
    expect(body('wind').head).toMatchObject({value: '12', word: 'km/h'});
    expect(facts('wind')).toEqual({Gusts: '25 km/h', Direction: '315° NW', 'Strongest wind': '31 km/h'});
    expect(facts('wind', TOMORROW)).toEqual({Gusts: '43 km/h', Direction: '90°', 'Strongest wind': '31 km/h'});
  });

  test('Air quality: the index and its risk today; a later day has no reading without a forecast', () => {
    expect(body('aqhi').head).toMatchObject({value: '3', word: 'Low health risk'});
    expect(body('aqhi', TOMORROW).head.value).toBe('–');
    expect(body('aqhi', TOMORROW).explain).toBe('No reading right now.');
  });

  test('Humidity: the share and the dew point', () => {
    expect(body('hum').head.value).toBe('60%');
    expect(facts('hum')).toEqual({'Dew point': '3°', Lowest: '50%', Highest: '73%'});
    expect(body('hum', TOMORROW).head.value).toBe('61.5%');
  });

  test('Pressure: the kPa and its tendency today', () => {
    expect(body('pres').head).toMatchObject({value: '101.3', word: 'kPa'});
    expect(facts('pres')).toEqual({Tendency: 'Rising'});
    expect(body('pres', TOMORROW).head.value).toBe('–');
  });

  test('Visibility: the distance with the humidity and the dew point', () => {
    expect(body('vis').head).toMatchObject({value: '24', word: 'km'});
    expect(facts('vis')).toEqual({Humidity: '60%', 'Dew point': '3°'});
  });

  test('Averages: the gap to the normal high, and the forecast against the normals', () => {
    expect(body('avg').head).toMatchObject({value: '+8°', word: 'above the average daily high'});
    expect(facts('avg')).toEqual({
      'Forecast high': '14°',
      'Average high': '6°',
      'Forecast low': '2°',
      'Average low': '-2°',
    });
  });

  test('the Sun and the Moon say nothing here: their sheets draw their own', () => {
    expect(body('sun')).toEqual({head: {value: '–', secondary: '', word: '', icon: null}, explain: '', facts: []});
    expect(body('moon').facts).toEqual([]);
  });

  test('the gap to the average, below and equal', () => {
    const at = (hi: number, normal: number) =>
      sheetBody(
        'avg',
        FAR,
        {
          ...empty,
          inputs: inputsWith({normals: {hi: normal, lo: 0}}),
          daily: [{datetime: Date.parse(`${FAR}T12:00:00Z`), temperature: hi}],
        },
        deps,
      ).head;
    expect(at(2, 5)).toMatchObject({value: '−3°', word: 'below the average daily high'});
    expect(at(5, 5)).toMatchObject({value: '0°', word: 'in line with the average daily high'});
  });
});

describe('sheetBody, with nothing to say', () => {
  test('each kind is a dash or a word, never a throw, today and on another day', () => {
    for (const kind of SHEET_KINDS) {
      for (const day of [TODAY, FAR]) {
        const body = sheetBody(kind, day, empty, deps);
        expect(body.facts).toEqual([]);
        expect(body.head.icon).toBeNull();
        expect(body.head.value === '–' || kind === 'avg').toBe(true);
      }
    }
  });

  test('today’s high and low are the reading’s own when the forecast has no hours', () => {
    const own = inputOf(RICH, [], []);
    expect(sheetBody('conditions', TODAY, own, deps).head).toMatchObject({value: '10°', secondary: '1°'});
    expect(sheetBody('conditions', FAR, own, deps).head).toMatchObject({value: '–', secondary: '–'});
    expect(sheetBody('conditions', TODAY, own, deps).head.icon).toEqual({condition: 'cloudy', day: true, label: ''});
  });
});

describe('in French', () => {
  const fr = depsOf('fr');
  test('the words, the compass and the decimals', () => {
    expect(sheetBody('wind', TODAY, rich, fr).facts).toEqual([
      {label: 'Rafales', value: '25 km/h'},
      {label: 'Direction', value: '315° NO'},
      {label: 'Vent le plus fort', value: '31 km/h'},
    ]);
    expect(sheetBody('conditions', TODAY, rich, fr).head.word).toBe('Température');
    expect(chartsOf('conditions', TODAY, rich, fr)[0].variants[0].times[0]).toBe('0 h');
  });
});
