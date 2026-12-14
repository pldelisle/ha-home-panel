// The Québec grid as Hydro-Québec's open data gives it: the demand, the production by source, the exchanges with the neighbours and the three feeds' rows, read into inputs with their times as instants.
// Pattern: an adapter below the features, the anti-corruption layer of Evans (ADR 0025): the only module that names the package's sensors (examples/packages/quebec-grid.yaml fixes the ids) and the feeds' French keys (`demandeTotal`,
// `hydraulique`, `Exportations`), so a feature draws megawatts by source and by neighbour and knows no feed. The feeds' times are Québec local time with no offset: they become instants through the house's zone, which the formatters carry
// (`zonedInstant`, from `hass.config.time_zone`), never the browser's, so a tablet abroad draws them right; a wall time the zone repeats in the autumn is the second pass of the hour, and one it skips in the spring is no time (its row is dropped).
// Signs: an exchange is `+` out of Québec (export) and `-` into Québec (import), as the package keeps it. A row not yet published is dropped (a demand row has no `demandeTotal`, a production row no `hydraulique`, an exchange row no net), so a
// series ends where the data does and a chart never draws a fall to zero.
// Must not: word anything a person reads, read the clock or the browser's zone, or guess a figure the feeds do not give (a missing value is null, never 0).
import {HOUR_MS} from '../core/figures.ts';
import {zonedInstant, type Formatters} from '../core/i18n/format.ts';
import type {HassEntities} from '../core/hass.ts';
import {attributeOf, hasState, numberOf} from '../core/states.ts';

/** What the instants need of the house's formatters: its zone's day and clock. */
export type GridClock = Pick<Formatters, 'isoDay' | 'time24'>;

/** The five sources the production feed names, in the order the page stacks them. */
export const SOURCES = ['hydro', 'wind', 'solar', 'thermal', 'other'] as const;
export type Source = (typeof SOURCES)[number];

/** The four neighbours, in the order the page lists them. */
export const NEIGHBOURS = ['newEngland', 'newYork', 'ontario', 'newBrunswick'] as const;
export type Neighbour = (typeof NEIGHBOURS)[number];

/** What the imports are made of, summed over the neighbours: gas, nuclear, hydro, wind and the rest (solar, biomass, other and unknown). */
export const IMPORT_SOURCES = ['gas', 'nuclear', 'hydro', 'wind', 'other'] as const;
export type ImportSource = (typeof IMPORT_SOURCES)[number];

/** The sensors of the package: its fixed ids. */
const ID = {
  demand: 'sensor.quebec_grid_demand',
  production: 'sensor.quebec_grid_production',
  sources: {
    hydro: 'sensor.quebec_grid_production_hydro',
    wind: 'sensor.quebec_grid_production_wind',
    solar: 'sensor.quebec_grid_production_solar',
    thermal: 'sensor.quebec_grid_production_thermal',
    other: 'sensor.quebec_grid_production_other',
  },
  exchange: 'sensor.quebec_grid_exchange_net',
  neighbours: {
    newEngland: 'sensor.quebec_grid_exchange_new_england',
    newYork: 'sensor.quebec_grid_exchange_new_york',
    ontario: 'sensor.quebec_grid_exchange_ontario',
    newBrunswick: 'sensor.quebec_grid_exchange_new_brunswick',
  },
  demandFeed: 'sensor.quebec_grid_demand_feed',
  productionFeed: 'sensor.quebec_grid_production_feed',
  exchangeFeed: 'sensor.quebec_grid_exchange_feed',
} as const;

/** One published 15-minute demand value. */
export interface DemandRow {
  at: number;
  mw: number;
}

/** One published hour of production by source, in MW; a source the feed has not reported yet (thermal lags about six hours) is 0. */
export interface ProductionRow extends Record<Source, number> {
  at: number;
  total: number;
}

/** One complete hour of exchanges: the net and each neighbour in MW (null where the feed has none, as New Brunswick often), and what the imports are made of, summed over the neighbours. */
export interface ExchangeRow {
  at: number;
  net: number;
  neighbours: Record<Neighbour, number | null>;
  imports: Record<ImportSource, number>;
}

/** What the value sensors read now, in MW; null for one that is missing or unavailable. */
export interface GridReading {
  demand: number | null;
  production: number | null;
  sources: Record<Source, number | null>;
  /** + out of Québec, - into Québec. */
  exchange: number | null;
  neighbours: Record<Neighbour, number | null>;
}

/** The feeds' published rows, oldest first, or null when the feed's sensor is missing, unavailable or has no rows. */
export interface GridFeeds {
  demand: DemandRow[] | null;
  production: ProductionRow[] | null;
  exchanges: ExchangeRow[] | null;
}

export interface QuebecGrid {
  reading: GridReading;
  feeds: GridFeeds;
}

/** The ids the page reads: the value sensors and the three feeds. */
export const quebecGridIds = (): string[] => [
  ID.demand,
  ID.production,
  ...Object.values(ID.sources),
  ID.exchange,
  ...Object.values(ID.neighbours),
  ID.demandFeed,
  ID.productionFeed,
  ID.exchangeFeed,
];

/** The value sensors whose hourly statistics the page's long ranges read, by what they hold: the demand, each source, each neighbour. */
export const quebecGridSeries = (): {
  demand: string;
  sources: Record<Source, string>;
  neighbours: Record<Neighbour, string>;
} => ({demand: ID.demand, sources: {...ID.sources}, neighbours: {...ID.neighbours}});

/** The house has the package's demand sensor, which is what makes the subject available. */
export const hasQuebecGrid = (states: HassEntities | undefined): boolean => hasState(states, ID.demand);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const figure = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const record = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

/** The wall time a feed's text names, to the minute, as the formatters write it (`2026-12-13 23:15`); null for a text that names an offset or no time. */
const wallOf = (text: string): string | null => {
  const match = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:\d\d(\.\d+)?)?$/.exec(text);
  return match ? `${match[1]} ${match[2]}` : null;
};

/**
 * The instants of a feed's local times, oldest first, in step with `dates`: a time the zone reads once is that instant; the hour the zone repeats in the autumn (its times come twice, the clock having gone back) is its second pass for
 * the times that follow the first; a time the zone skips in the spring (no instant reads it) and a text that is no time are null. The rows are in the feed's order, so a time at or before the last one means the clock went back, and the
 * shift (one hour) lasts until the zone's own reading passes the row before; a skipped time is left out of that reckoning, so a feed that writes the lost hour does not push every row after it an hour late.
 */
export function feedInstants(dates: readonly unknown[], clock: GridClock): (number | null)[] {
  let shift = 0;
  let last = Number.NEGATIVE_INFINITY;
  return dates.map(date => {
    const raw = typeof date === 'string' ? zonedInstant(date, clock) : null;
    if (raw === null) return null;
    // a wall time the zone never reads (02:30 on the morning the clocks go forward) is no instant
    const wall = typeof date === 'string' ? wallOf(date) : null;
    if (wall !== null && `${clock.isoDay(raw)} ${clock.time24(raw)}` !== wall) return null;
    if (shift > 0 && raw > last) shift = 0;
    else if (shift === 0 && raw <= last) shift = HOUR_MS;
    last = raw + shift;
    return last;
  });
}

/** The rows of a feed's `details`: its records with their time as an instant, the rows with no usable time left out; null when the sensor has no list. */
function rowsOf(
  states: HassEntities,
  id: string,
  clock: GridClock,
): {at: number; row: Record<string, unknown>}[] | null {
  const details = attributeOf(states, id, 'details');
  if (!Array.isArray(details) || !details.length) return null;
  const rows = details.map(detail => record(detail));
  const instants = feedInstants(
    rows.map(row => row['date']),
    clock,
  );
  const out = rows.flatMap((row, index) => {
    const at = instants[index];
    return at === null || at === undefined ? [] : [{at, row}];
  });
  return out.length ? out : null;
}

const nonEmpty = <T>(rows: T[]): T[] | null => (rows.length ? rows : null);

function demandRows(states: HassEntities, clock: GridClock): DemandRow[] | null {
  const rows = rowsOf(states, ID.demandFeed, clock) ?? [];
  return nonEmpty(
    rows.flatMap(({at, row}) => {
      const mw = figure(record(row['valeurs'])['demandeTotal']);
      return mw === null ? [] : [{at, mw}];
    }),
  );
}

// the production feed's keys, by source
const PRODUCTION_KEYS: Record<Source, string> = {
  hydro: 'hydraulique',
  wind: 'eolien',
  solar: 'solaire',
  thermal: 'thermique',
  other: 'autres',
};

function productionRows(states: HassEntities, clock: GridClock): ProductionRow[] | null {
  const rows = rowsOf(states, ID.productionFeed, clock) ?? [];
  return nonEmpty(
    rows.flatMap(({at, row}) => {
      const values = record(row['valeurs']);
      // an hour not yet published has only `total: 0`: the hydro figure is what says an hour is in
      if (figure(values[PRODUCTION_KEYS.hydro]) === null) return [];
      const source = (name: Source): number => figure(values[PRODUCTION_KEYS[name]]) ?? 0;
      return [
        {
          at,
          total: figure(values['total']) ?? SOURCES.reduce((sum, name) => sum + source(name), 0),
          hydro: source('hydro'),
          wind: source('wind'),
          solar: source('solar'),
          thermal: source('thermal'),
          other: source('other'),
        },
      ];
    }),
  );
}

// the exchange feed's keys, by neighbour (`Exportations`) and the sources an import is made of (`Importations_Sources`, each neighbour's own record)
const NEIGHBOUR_KEYS: Record<Neighbour, string> = {
  newEngland: 'NewEngland',
  newYork: 'NewYork',
  ontario: 'Ontario',
  newBrunswick: 'NewBrunswick',
};
const IMPORT_KEYS: Record<ImportSource, readonly string[]> = {
  gas: ['gas'],
  nuclear: ['nuclear'],
  hydro: ['hydro'],
  wind: ['wind'],
  other: ['solar', 'biomass', 'other', 'unknown'],
};

/** What the imports are made of, summed over the neighbours' records. */
function importMix(sources: unknown): Record<ImportSource, number> {
  const mix: Record<ImportSource, number> = {gas: 0, nuclear: 0, hydro: 0, wind: 0, other: 0};
  for (const neighbour of Object.values(record(sources)))
    for (const name of IMPORT_SOURCES)
      for (const key of IMPORT_KEYS[name]) mix[name] += figure(record(neighbour)[key]) ?? 0;
  return mix;
}

function exchangeRows(states: HassEntities, clock: GridClock): ExchangeRow[] | null {
  const rows = rowsOf(states, ID.exchangeFeed, clock) ?? [];
  return nonEmpty(
    rows.flatMap(({at, row}) => {
      const out = record(row['Exportations']);
      const net = figure(out['solde_net_total']);
      if (net === null) return [];
      const of = (name: Neighbour): number | null => figure(out[NEIGHBOUR_KEYS[name]]);
      return [
        {
          at,
          net,
          neighbours: {
            newEngland: of('newEngland'),
            newYork: of('newYork'),
            ontario: of('ontario'),
            newBrunswick: of('newBrunswick'),
          },
          imports: importMix(row['Importations_Sources']),
        },
      ];
    }),
  );
}

/**
 * The grid as the package's sensors say it, or null when the house has no demand sensor (the subject is then not available): the value sensors now, in MW, and the three feeds' published rows with their times as instants in
 * the house's zone (`clock` is its formatters).
 */
export function readQuebecGrid(states: HassEntities, clock: GridClock): QuebecGrid | null {
  if (!hasQuebecGrid(states)) return null;
  const sources = (name: Source) => numberOf(states, ID.sources[name]);
  const neighbours = (name: Neighbour) => numberOf(states, ID.neighbours[name]);
  return {
    reading: {
      demand: numberOf(states, ID.demand),
      production: numberOf(states, ID.production),
      sources: {
        hydro: sources('hydro'),
        wind: sources('wind'),
        solar: sources('solar'),
        thermal: sources('thermal'),
        other: sources('other'),
      },
      exchange: numberOf(states, ID.exchange),
      neighbours: {
        newEngland: neighbours('newEngland'),
        newYork: neighbours('newYork'),
        ontario: neighbours('ontario'),
        newBrunswick: neighbours('newBrunswick'),
      },
    },
    feeds: {
      demand: demandRows(states, clock),
      production: productionRows(states, clock),
      exchanges: exchangeRows(states, clock),
    },
  };
}
