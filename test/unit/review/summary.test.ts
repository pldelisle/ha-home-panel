// The summary written by AI (spec 45, Review 17): the observations of an invented month (the cards' own figures, in English for the model and in French for the sheet, with no room name),
// the instructions (the language named, no entity id, the household's own words), the reply read, and the number check: rewordings and rounding pass, an invented number does not, a French decimal comma is read.
// An invented house on the panel's own config with a tariff, in UTC; the ids and the room are invented.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {ReviewAppliances} from '../../../src/features/review/appliances.ts';
import {reviewSources, type HourlyReply} from '../../../src/features/review/core.ts';
import type {IndoorRoom, ReviewIndoor} from '../../../src/features/review/indoor.ts';
import {HOURS_BEFORE, reviewMonth, type MonthPeriod, type ReviewMonth} from '../../../src/features/review/model.ts';
import {englishWords, observations, type ObservationInputs} from '../../../src/features/review/observations.ts';
import {
  checkSummary,
  languageName,
  numbersIn,
  observationsHash,
  parseSummary,
  summaryInstructions,
  summaryStructure,
  uncheckedNumbers,
} from '../../../src/features/review/summary.ts';
import type {MonthWeather, ReviewWeather} from '../../../src/features/review/weather.ts';

const HOUR = 3_600_000;
const FR_FMT = createFormatters({
  language: 'fr',
  tag: 'fr-CA',
  timeZone: 'UTC',
  numberLocale: 'fr-CA',
  useGrouping: true,
});
const EN = englishWords('UTC', 'CAD');
const FR = {t: createMessages({language: 'fr', tag: 'fr-CA'}).t, fmt: FR_FMT, currency: 'CAD'};
const NOW = Date.parse('2026-12-02T15:20:00Z');
const OCTOBER: MonthPeriod = {kind: 'month', year: 2026, month: 10};
const CONFIG = resolveConfig({
  entities: {grid_power: 'sensor.grid', water_heater_power: 'sensor.tank', ev_charger_power: 'sensor.plug'},
  review: {tariff: {price: 0.1, fixed_per_day: 0.5}},
});

const power = (from: number, to: number, kw: number): StatisticRow[] => {
  const rows: StatisticRow[] = [];
  for (let at = from - HOURS_BEFORE * HOUR; at < to; at += HOUR) rows.push({start: at, end: at + HOUR, mean: kw});
  return rows;
};
const OCT_2026 = [Date.parse('2026-10-01T00:00:00Z'), Date.parse('2026-11-01T00:00:00Z')] as const;
const OCT_2025 = [Date.parse('2025-10-01T00:00:00Z'), Date.parse('2025-11-01T00:00:00Z')] as const;

// October 2026: the grid 1.1 kW (818.4 kWh), the water heater 0.3 kW; October 2025: the grid 1 kW (744 kWh), the water heater 0.25 kW
const MONTH: ReviewMonth = (() => {
  const sources = reviewSources(null, CONFIG, {});
  const hourly: HourlyReply = {
    'sensor.grid': power(...OCT_2026, 1.1),
    'sensor.tank': power(...OCT_2026, 0.3),
    'sensor.plug': power(...OCT_2026, 0),
  };
  const lastYear: HourlyReply = {
    'sensor.grid': power(...OCT_2025, 1),
    'sensor.tank': power(...OCT_2025, 0.25),
    'sensor.plug': power(...OCT_2025, 0),
  };
  const built = reviewMonth(
    sources,
    OCTOBER,
    {hourly, lastYear, monthly: {}},
    {config: CONFIG, zone: EN.fmt, now: NOW},
  );
  if (!built) throw new Error('no month');
  return built;
})();

const WEATHER: MonthWeather = {
  month: {
    mean: 6.3,
    degreeDays: 360,
    precip: 92,
    normal: {normal: {temp: 7.1, high: null, low: null, precip: 85, degreeDays: 340}},
  } as unknown as ReviewWeather,
  lastYear: {mean: 8, degreeDays: 310, precip: 70} as unknown as ReviewWeather,
};

const room = (configuredName: string, median: number): IndoorRoom =>
  ({key: configuredName.toLowerCase(), configuredName, climate: 'climate.x', known: true, median}) as IndoorRoom;
const INDOOR: ReviewIndoor = {
  rooms: [],
  median: 21.4,
  humidity: 38,
  warmest: room('Attic Den', 23.1),
  coolest: room('Cellar Nook', 18.2),
};

const APPLIANCES: ReviewAppliances = {
  heatPump: {electricity: 410, heat: 1230, daily: []},
  car: {km: 1240, kwh: 210, daily: [], sessions: []},
  lastYear: {heatPump: {electricity: 380, heat: null, daily: []}, car: {km: 1100, kwh: 190, daily: [], sessions: []}},
};

const INPUTS: ObservationInputs = {
  month: MONTH,
  weather: WEATHER,
  indoor: INDOOR,
  appliances: APPLIANCES,
  carCost: 21,
  gasHotWaterOnly: false,
};

describe('the observations', () => {
  const lines = observations(INPUTS, EN);

  test('the period first, then a sentence for each of the cards’ figures, with what it is compared with', () => {
    expect(lines[0]).toBe('Period: October 2026.');
    expect(lines).toContain('Electricity: Used, 818 kWh, 10% more than October last year (October 2025: 744 kWh).');
    expect(lines).toContain('Energy cost: Total, $97, 8% more than October last year (October 2025: $90).');
    expect(lines).toContain('Weather: Average outside, 6.3°, 0.8° colder than normal (Normal: 7.1°).');
    expect(lines).toContain('Indoors: Median inside, 21.4°.');
    expect(lines).toContain('Indoors: Humidity, 38%.');
    expect(lines.some(l => l.startsWith('Heat pump: '))).toBe(true);
    expect(lines.some(l => l.startsWith('Car: Driven, 1,240 km'))).toBe(true);
    expect(lines.some(l => l.startsWith('Where it went: Water heater: 223 kWh'))).toBe(true);
  });

  test('no room’s name, no entity id and no peak hour', () => {
    const text = lines.join('\n');
    expect(text).not.toMatch(/Attic|Cellar|sensor\.|climate\.|Highest/);
  });

  test('a month that runs says how many of its days', () => {
    const running = {...MONTH, window: {...MONTH.window, sofar: true, days: MONTH.window.days.slice(0, 12)}};
    expect(observations({...INPUTS, month: running}, EN)[0]).toBe('Period: October 2026 (the first 12 days).');
    expect(observations({...INPUTS, month: running}, FR)[0]).toBe(
      'Période\u00a0: octobre 2026 (les 12 premiers jours).',
    );
  });

  test('in French for the sheet, the same figures', () => {
    const french = observations(INPUTS, FR);
    expect(french).toHaveLength(lines.length);
    expect(french).toContain(
      'Électricité\u00a0: Consommé, 818 kWh, 10\u00a0% de plus qu’en octobre l’an dernier (octobre 2025\u00a0: 744 kWh).',
    );
  });

  test('without the weather, the rooms or the appliances, their topics are left out', () => {
    const bare = observations({...INPUTS, weather: null, indoor: null, appliances: null}, EN);
    expect(bare.some(l => /^(Weather|Indoors|Heat pump|Car):/.test(l))).toBe(false);
    const noUses = {...MONTH, energy: {...MONTH.energy, uses: []}};
    expect(observations({...INPUTS, month: noUses}, EN).some(l => l.startsWith('Where it went'))).toBe(false);
  });
});

describe('the instructions', () => {
  const lines = observations(INPUTS, EN);

  test('the language for each locale', () => {
    expect(languageName('en')).toBe('Canadian English');
    expect(languageName('fr')).toBe('Canadian French (Québec)');
    expect(languageName('de')).toBe('Canadian English');
    expect(summaryInstructions(lines, 'fr', null)).toContain('Write in Canadian French (Québec).');
  });

  test('the rules, the observations one per line, and the household’s own words', () => {
    const text = summaryInstructions(lines, 'en', '  Call it the cottage.  ');
    expect(text).toContain('at most 100 words');
    expect(text).toContain('Calculate nothing');
    expect(text).toContain('Add no cause, advice, praise or judgement');
    expect(text).toContain('The household adds: Call it the cottage.');
    expect(text).toContain(`- ${lines[1]}`);
    expect(summaryInstructions(lines, 'en', '  ')).not.toContain('The household adds');
  });

  test('no entity id and no room name in the prompt', () => {
    const text = summaryInstructions(lines, 'en', null);
    expect(text).not.toMatch(/sensor\.|climate\.|ai_task\.|Attic|Cellar/);
  });

  test('one text field to fill in', () => {
    expect(summaryStructure()).toEqual({
      text: {selector: {text: {multiline: true}}, description: expect.any(String) as string, required: true},
    });
  });
});

describe('the reply', () => {
  test('its text, trimmed; nothing when it has none', () => {
    expect(parseSummary({text: '  Hello.  '})).toBe('Hello.');
    expect(parseSummary('Plain.')).toBe('Plain.');
    expect(parseSummary({text: '   '})).toBeNull();
    expect(parseSummary({text: 3})).toBeNull();
    expect(parseSummary(null)).toBeNull();
  });
});

describe('the numbers of a text', () => {
  test('English: a comma groups thousands, a point is the decimal mark, a sentence’s point is not', () => {
    expect(numbersIn('Used 1,240 km and 0.43 m³ in 2025. Then 928.', 'en')).toEqual([
      {value: 1240, decimals: 0},
      {value: 0.43, decimals: 2},
      {value: 2025, decimals: 0},
      {value: 928, decimals: 0},
    ]);
  });

  test('French: a comma is the decimal mark; a space of any kind groups thousands, not a year beside a number', () => {
    expect(numbersIn('1\u00a0240 km, 0,43 m³, 12\u202f345,6 kWh, 3 450 et 21\u00a0%', 'fr').map(n => n.value)).toEqual([
      1240, 0.43, 12345.6, 3450, 21,
    ]);
    expect(numbersIn('octobre 2025 928 kWh', 'fr').map(n => n.value)).toEqual([2025, 928]);
    expect(numbersIn('1 234 567', 'fr').map(n => n.value)).toEqual([1234567]);
    expect(numbersIn('1  234', 'fr').map(n => n.value)).toEqual([1, 234]);
    expect(numbersIn('version 1.2.3', 'en').map(n => n.value)).toEqual([1, 2, 3]);
  });
});

describe('the number check', () => {
  const lines = observations(INPUTS, EN);

  test('a rewording with the same numbers, or rounded either way, passes', () => {
    expect(
      checkSummary(
        'The house used 818 kWh in October, 10% more than in October 2025. The energy cost about $97. It was colder than normal, at 6°.',
        'en',
        lines,
      ),
    ).toBe(true);
    // 6.3° rounded up is 7: either way passes
    expect(checkSummary('It was 7° outside.', 'en', lines)).toBe(true);
    expect(checkSummary('The car drove 1,240 km.', 'en', lines)).toBe(true);
  });

  test('a French text with a decimal comma passes', () => {
    expect(
      checkSummary(
        'La maison a consommé 818\u00a0kWh en octobre, 10\u00a0% de plus qu’en octobre 2025. Il a fait 6,3° dehors et 21,4° dedans.',
        'fr',
        lines,
      ),
    ).toBe(true);
  });

  test('an invented number is refused, and named', () => {
    const text = 'The house used 818 kWh, saving $45 on heating.';
    expect(checkSummary(text, 'en', lines)).toBe(false);
    expect(uncheckedNumbers(text, 'en', lines)).toEqual([{value: 45, decimals: 0}]);
    // a calculated difference: 818 − 744
    expect(checkSummary('The house used 74 kWh more.', 'en', lines)).toBe(false);
  });

  test('a text without a number passes', () => {
    expect(checkSummary('The house used more electricity than last year.', 'en', lines)).toBe(true);
  });
});

describe('the hash', () => {
  test('the same observations, the same hash; one figure changed, another', () => {
    const lines = observations(INPUTS, EN);
    expect(observationsHash(lines)).toMatch(/^[0-9a-f]{8}$/);
    expect(observationsHash(lines)).toBe(observationsHash([...lines]));
    expect(observationsHash(lines)).not.toBe(observationsHash([...lines.slice(0, -1), 'Water: Used, 1 L.']));
  });
});
