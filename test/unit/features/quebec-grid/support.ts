// What the Québec grid's tests share: the formatters and messages of the house in both languages, and a made-up grid shaped like the feeds of 2026-12-13 at 23:20 in Québec.
// Pattern: Object Mother (Fowler, ObjectMother): literal, deterministic data, never read from a clock; every figure is made up from the row's index.
// Must not: read the clock or the browser's zone, or hold an assertion.
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import type {PanelLocaleSpec} from '../../../../src/core/i18n/locale.ts';
import type {GridInputs} from '../../../../src/features/quebec-grid/inputs.ts';
import type {ModelDeps} from '../../../../src/features/quebec-grid/model.ts';
import {KW_PER_MW, deriveGridHistory, type GridHistoryData} from '../../../../src/features/quebec-grid/history.ts';
import {
  quebecGridSeries,
  type DemandRow,
  type ExchangeRow,
  type ProductionRow,
} from '../../../../src/providers/quebec-grid.ts';
import type {StatsReply} from '../../../../src/providers/power-history.ts';

const ZONE = 'America/Toronto';
const LOCALES: Record<'en' | 'fr', PanelLocaleSpec> = {
  en: {language: 'en', tag: 'en-CA', timeZone: ZONE, hour12: true, numberLocale: 'en-CA', useGrouping: true},
  fr: {language: 'fr', tag: 'fr-CA', timeZone: ZONE, hour12: false, numberLocale: 'fr-CA', useGrouping: true},
};

/** Sunday 2026-12-13 at 23:20 in Québec. */
export const NOW = Date.parse('2026-12-13T23:20:00-05:00');
/** Saturday 2026-12-12 at 00:00 in Québec: where the feeds begin. */
export const FEED_START = Date.parse('2026-12-12T00:00:00-05:00');
export const MIN = 6e4;
export const HOUR = 36e5;
export const DAY = 864e5;

export const depsOf = (language: 'en' | 'fr' = 'en', now = NOW): ModelDeps => ({
  now,
  fmt: createFormatters(LOCALES[language]),
  t: createMessages(LOCALES[language]).t,
});

/** The demand rows every 15 minutes from Saturday 00:00 to Sunday 23:15: 21,000 MW and a swing of the day, 23:15 on Sunday at 21,271. */
export const demandRows = (): DemandRow[] => {
  const rows: DemandRow[] = [];
  for (let i = 0; i < 190; i++) {
    const at = FEED_START + i * 15 * MIN;
    rows.push({at, mw: 21000 + 2000 * Math.sin((i / 96) * 2 * Math.PI) + (i % 4) * 10});
  }
  rows[rows.length - 1].mw = 21271;
  return rows;
};

/** Production hours at :30 from Saturday 00:30 to Sunday 19:30. */
export const productionRows = (): ProductionRow[] =>
  Array.from({length: 44}, (_, i) => ({
    at: FEED_START + i * HOUR + 30 * MIN,
    total: 23000 + i,
    hydro: 20000 + i,
    wind: 2500,
    solar: 0,
    thermal: 0,
    other: 500,
  }));

/** Exchange hours on the hour from Saturday 00:00 to Sunday 21:00: out to New England, in from New York and Ontario, New Brunswick with no number. */
export const exchangeRows = (): ExchangeRow[] =>
  Array.from({length: 46}, (_, i) => ({
    at: FEED_START + i * HOUR,
    net: -2142.7,
    neighbours: {newEngland: 136.3, newYork: -1000, ontario: -1279, newBrunswick: null},
    imports: {gas: 811.7, nuclear: 662.8, hydro: 591.1, wind: 171.1, other: 43.6},
  }));

/** The house at 23:20: every sensor and every feed. */
export const fullGrid = (): GridInputs => ({
  reading: {
    demand: 21271,
    production: 23433,
    sources: {hydro: 20164, wind: 2902, solar: 0, thermal: 0, other: 367},
    exchange: -2142.7,
    neighbours: {newEngland: 136.3, newYork: -1000, ontario: -1279, newBrunswick: null},
  },
  feeds: {demand: demandRows(), production: productionRows(), exchanges: exchangeRows()},
  weather: 'weather.springfield_forecast',
});

/** The house with the demand sensor and nothing else. */
export const bareGrid = (): GridInputs => ({
  reading: {
    demand: null,
    production: null,
    sources: {hydro: null, wind: null, solar: null, thermal: null, other: null},
    exchange: null,
    neighbours: {newEngland: null, newYork: null, ontario: null, newBrunswick: null},
  },
  feeds: {demand: null, production: null, exchanges: null},
  weather: null,
});

/** The recorder's rows for the package's sensors: `count` buckets of `step` from `start`, the value of each by sensor and index in MW, written in kW as the recorder answers the API client's `units`. */
export function rowsFor(
  start: number,
  step: number,
  count: number,
  value: (id: string, index: number) => number,
): StatsReply {
  const {demand, sources, neighbours} = quebecGridSeries();
  const ids = [demand, ...Object.values(sources), ...Object.values(neighbours)];
  return Object.fromEntries(
    ids.map(id => [
      id,
      Array.from({length: count}, (_, index) => ({
        start: start + index * step,
        end: start + (index + 1) * step,
        mean: value(id, index) * KW_PER_MW,
        max: (value(id, index) + 100) * KW_PER_MW,
      })),
    ]),
  );
}

/** The history of an installed package: thirty days of hours and a year of days ending at `now`; demand 22,000 MW and a little more with each hour of the day. */
export function historyOf(now = NOW): GridHistoryData {
  const hours = Math.floor(now / HOUR) * HOUR;
  const demand = quebecGridSeries().demand;
  const value = (id: string, index: number): number =>
    id === demand ? 22000 + (index % 24) * 100 : 1000 + (index % 24);
  const hour30 = rowsFor(hours - 30 * DAY, HOUR, 30 * 24, value);
  // the days start at their midnight in Québec
  const day365 = rowsFor(Date.parse('2025-12-14T00:00:00-05:00'), DAY, 365, (id, index) => value(id, 0) + index);
  return deriveGridHistory({hour30, day365}, now);
}
