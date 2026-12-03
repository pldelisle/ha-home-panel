// About this review and the "new" dot (spec 45, Review 18): each case of the About sheet from fixtures (the sources, a setup issue, a meter that starts late, rooms with no readings, glitches,
// what leaves the house), in English and French; and the dot's rule and its storage, which reads a device that keeps nothing as "no dot". An invented house on the panel's own config, in UTC.
import {describe, expect, test, vi} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import type {StatisticRow} from '../../../src/core/ha.ts';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {aboutView, type AboutInputs} from '../../../src/features/review/about.ts';
import {reviewSources, type HourlyReply} from '../../../src/features/review/core.ts';
import type {IndoorRoom, ReviewIndoor} from '../../../src/features/review/indoor.ts';
import {HOURS_BEFORE, reviewMonth, type MonthPeriod, type ReviewMonth} from '../../../src/features/review/model.ts';
import {isNewReview, NEW_DAYS, SEEN_KEY, seenStore} from '../../../src/features/review/seen.ts';
import type {MonthWeather, ReviewWeather} from '../../../src/features/review/weather.ts';

const HOUR = 3_600_000;
const fmtOf = (language: 'en' | 'fr') =>
  createFormatters({
    language,
    tag: `${language}-CA`,
    timeZone: 'UTC',
    numberLocale: `${language}-CA`,
    useGrouping: true,
  });
const name = (room: IndoorRoom) => room.configuredName ?? room.key;
const EN = {t: createMessages({language: 'en', tag: 'en-CA'}).t, fmt: fmtOf('en'), name};
const FR = {t: createMessages({language: 'fr', tag: 'fr-CA'}).t, fmt: fmtOf('fr'), name};
const NOW = Date.parse('2026-12-02T15:20:00Z');
const OCTOBER: MonthPeriod = {kind: 'month', year: 2026, month: 10};
const CONFIG = resolveConfig({entities: {grid_power: 'sensor.grid'}, review: {tariff: {price: 0.1}}});
const SOURCES = reviewSources(null, CONFIG, {});

const power = (from: number, to: number): StatisticRow[] => {
  const rows: StatisticRow[] = [];
  for (let at = from - HOURS_BEFORE * HOUR; at < to; at += HOUR) rows.push({start: at, end: at + HOUR, mean: 1});
  return rows;
};
const MONTH: ReviewMonth = (() => {
  const hourly: HourlyReply = {
    'sensor.grid': power(Date.parse('2026-10-01T00:00:00Z'), Date.parse('2026-11-01T00:00:00Z')),
  };
  const built = reviewMonth(
    SOURCES,
    OCTOBER,
    {hourly, lastYear: {}, monthly: {}},
    {config: CONFIG, zone: EN.fmt, now: NOW},
  );
  if (!built) throw new Error('no month');
  return built;
})();

const WEATHER: MonthWeather = {
  month: {source: 'sensor', station: null, mean: 6, normal: null} as unknown as ReviewWeather,
  lastYear: null,
};
const room = (key: string, known: boolean): IndoorRoom => ({key, configuredName: key, known}) as IndoorRoom;
const INDOOR: ReviewIndoor = {
  rooms: [room('Den', true), room('Attic', false), room('Nook', false)],
  median: 21,
  humidity: null,
  warmest: null,
  coolest: null,
};

const INPUTS: AboutInputs = {
  month: MONTH,
  sources: SOURCES,
  weather: WEATHER,
  indoor: INDOOR,
  maxHourKwh: 25,
  openMeteo: true,
  summary: true,
  figures: false,
};

describe('About this review', () => {
  test('where the figures come from: the panel’s settings, the tariff, the weather and the AI Task', () => {
    expect(aboutView(INPUTS, EN).sources).toEqual([
      'Electricity from the panel’s settings: the grid’s power and the power of each use',
      'Prices from the tariff in the settings',
      'Your outdoor sensor, no normal',
      'The summary is written by your AI Task from the figures',
    ]);
    const bare = aboutView(
      {...INPUTS, weather: null, summary: false, sources: {origin: 'energy-dashboard', issues: []}},
      EN,
    );
    expect(bare.sources).toEqual(['Electricity from your energy dashboard', 'Prices from the tariff in the settings']);
    expect(aboutView({...INPUTS, weather: null, summary: false, figures: true}, EN).sources.at(-1)).toBe(
      'Your own figures, from sensors that keep long-term statistics: a sensor with no state class has none',
    );
    const none = {...MONTH, energy: {...MONTH.energy, cost: {...MONTH.energy.cost, source: null}}};
    expect(aboutView({...INPUTS, month: none, sources: {origin: null, issues: []}}, EN).sources.slice(0, 2)).toEqual([
      'No electricity source',
      'No prices: the review has no cost',
    ]);
  });

  test('what was left out: a setup issue, a meter that starts late, rooms with no readings, the glitches of the meter and of the water', () => {
    const month = {
      ...MONTH,
      energy: {
        ...MONTH.energy,
        partialFrom: Date.parse('2026-10-12T04:00:00Z'),
        glitches: 3,
        utilities: {water: {total: 10, unit: 'L' as const, daily: [], glitches: 1}, gas: null},
      },
    };
    const inputs = {
      ...INPUTS,
      month,
      sources: {origin: 'energy-dashboard' as const, issues: ['no-price' as const, 'battery-without-soc' as const]},
    };
    expect(aboutView(inputs, EN).leftOut).toEqual([
      'The grid has no price: add one in the energy dashboard or a tariff in the settings',
      'The battery has no charge level: no cycles and no full days',
      'Electricity is counted from 12 October: the meter starts then',
      'No readings from Attic, Nook: left out of the house’s figures',
      '3 hours skipped: a meter jumped more than 25 kWh in one hour',
      '1 hour of water skipped: more than 2,000 L in one hour',
    ]);
    expect(aboutView(inputs, FR).leftOut.slice(2, 5)).toEqual([
      'L’électricité est comptée à partir du 12 octobre : le compteur commence alors',
      'Aucune lecture de Attic, Nook : laissées de côté dans les chiffres de la maison',
      '3 heures écartées : un compteur a sauté de plus de 25 kWh en une heure',
    ]);
  });

  test('nothing left out says so; the issues not named are worded too', () => {
    expect(aboutView({...INPUTS, indoor: null}, EN).leftOut).toEqual(['Nothing was left out']);
    const issues = ['no-grid', 'solar-without-power'] as const;
    expect(aboutView({...INPUTS, indoor: null, sources: {origin: null, issues: [...issues]}}, EN).leftOut).toEqual([
      'The energy dashboard has no grid: nothing to review',
      'The solar panels have no power sensor: no highest power',
    ]);
  });

  test('what leaves the house: the rounded location to Open-Meteo, or none; the figures to the AI Task', () => {
    expect(aboutView(INPUTS, EN).privacy).toEqual([
      'Where Environment Canada has nothing, Open-Meteo is asked for the weather at the house’s location rounded to about 10 km. Turn it off with review.open_meteo: false.',
      'Your AI Task is sent the figures in sentences, with the energy dashboard’s device names; no room name and no entity id.',
      'Everything else is computed on this screen from Home Assistant’s statistics. Nothing is stored but a summary an admin writes.',
    ]);
    expect(aboutView({...INPUTS, openMeteo: false, summary: false}, FR).privacy).toEqual([
      'Aucun emplacement ne sort de la maison pour la météo : Open-Meteo n’est pas interrogé.',
      'Tout le reste est calculé sur cet écran à partir des statistiques de Home Assistant. Rien n’est conservé, sauf un résumé écrit par un administrateur.',
    ]);
  });
});

describe('the "new" dot', () => {
  test('from the 1st to the 3rd, until the tab is opened this month on this device', () => {
    expect(NEW_DAYS).toBe(3);
    expect(isNewReview('2026-12-01', null)).toBe(true);
    expect(isNewReview('2026-12-03', '2026-11')).toBe(true);
    expect(isNewReview('2026-12-04', null)).toBe(false);
    expect(isNewReview('2026-12-02', '2026-12')).toBe(false);
    // a device that keeps nothing shows no dot rather than one that never goes away
    expect(isNewReview('2026-12-01', undefined)).toBe(false);
  });

  test('the device’s storage: what it keeps, and nothing when it is absent or refuses', () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    } as unknown as Storage;
    const store = seenStore(() => storage);
    expect(store.get()).toBeNull();
    store.set('2026-12');
    expect(kept.get(SEEN_KEY)).toBe('2026-12');
    expect(store.get()).toBe('2026-12');
    expect(seenStore(() => undefined).get()).toBeUndefined();
    const refusing = seenStore(() => {
      throw new Error('blocked');
    });
    expect(refusing.get()).toBeUndefined();
    expect(() => refusing.set('2026-12')).not.toThrow();
    const setItem = vi.fn();
    seenStore(() => ({setItem}) as unknown as Storage).set('2026-11');
    expect(setItem).toHaveBeenCalledWith(SEEN_KEY, '2026-11');
    // the default is the device's localStorage, which Node does not have
    expect(() => seenStore().set('2026-12')).not.toThrow();
  });
});
