// quebecGrid: the package's sensors and the three feeds' rows read into inputs, with the feeds' offset-less Québec local times as instants in the house's zone.
// Pattern: example-based tests over literal states (Meszaros, xUnit Test Patterns), the rules each in one test: the zone (never the browser's) across both daylight-saving changes, unpublished rows dropped, the sign of the exchanges, the import mix summed, a missing or
// unavailable sensor read as no value; the ids are checked against the package that defines them (examples/packages/quebec-grid.yaml).
import {readFileSync} from 'node:fs';
import {describe, expect, test} from 'vitest';
import {parse} from 'yaml';
import {createFormatters} from '../../../src/core/i18n/format.ts';
import {englishLocale} from '../../../src/core/i18n/locale.ts';
import {
  feedInstants,
  hasQuebecGrid,
  quebecGridIds,
  quebecGridSeries,
  readQuebecGrid,
} from '../../../src/providers/quebec-grid.ts';
import {entity} from '../fake-hass.ts';

const QUEBEC = createFormatters(englishLocale('America/Toronto'));
// a house far from Québec reads the same local times to other instants: the zone decides, never the browser's
const PARIS = createFormatters(englishLocale('Europe/Paris'));

const states = (...list: ReturnType<typeof entity>[]) => Object.fromEntries(list.map(s => [s.entity_id, s]));
const demand = entity('sensor.quebec_grid_demand', '21271', {unit_of_measurement: 'MW'});
const feed = (id: string, details: unknown) => entity(id, '2026-12-13T23:15:00', {details});

describe('the subject is the package, present with its demand sensor', () => {
  test('a house with no demand sensor has no grid, whatever else it has', () => {
    const house = states(entity('sensor.quebec_grid_production', '23433'));
    expect(hasQuebecGrid(house)).toBe(false);
    expect(readQuebecGrid(house, QUEBEC)).toBeNull();
    expect(readQuebecGrid({}, QUEBEC)).toBeNull();
    expect(hasQuebecGrid(undefined)).toBe(false);
  });

  test('the demand sensor alone is a grid with no figure but the demand and no feed', () => {
    const grid = readQuebecGrid(states(demand), QUEBEC)!;
    expect(hasQuebecGrid(states(demand))).toBe(true);
    expect(grid.reading.demand).toBe(21271);
    expect(grid.reading.production).toBeNull();
    expect(grid.reading.exchange).toBeNull();
    expect(Object.values(grid.reading.sources)).toEqual([null, null, null, null, null]);
    expect(Object.values(grid.reading.neighbours)).toEqual([null, null, null, null]);
    expect(grid.feeds).toEqual({demand: null, production: null, exchanges: null});
  });

  test('the value sensors are read in MW with the sign the package keeps: + out of Québec, - into it, a neighbour that is unavailable is null', () => {
    const grid = readQuebecGrid(
      states(
        demand,
        entity('sensor.quebec_grid_production', '23433'),
        entity('sensor.quebec_grid_production_hydro', '20164'),
        entity('sensor.quebec_grid_production_wind', '2902'),
        entity('sensor.quebec_grid_production_solar', '0'),
        entity('sensor.quebec_grid_production_thermal', '0'),
        entity('sensor.quebec_grid_production_other', '367'),
        entity('sensor.quebec_grid_exchange_net', '-2142.7'),
        entity('sensor.quebec_grid_exchange_new_england', '136.3'),
        entity('sensor.quebec_grid_exchange_new_york', '-1000'),
        entity('sensor.quebec_grid_exchange_ontario', '-1279'),
        entity('sensor.quebec_grid_exchange_new_brunswick', 'unavailable'),
      ),
      QUEBEC,
    )!;
    expect(grid.reading).toEqual({
      demand: 21271,
      production: 23433,
      sources: {hydro: 20164, wind: 2902, solar: 0, thermal: 0, other: 367},
      exchange: -2142.7,
      neighbours: {newEngland: 136.3, newYork: -1000, ontario: -1279, newBrunswick: null},
    });
  });
});

describe('the demand feed', () => {
  const details = [
    {date: '2026-12-13T23:00:00', valeurs: {demandeTotal: 21500}},
    {date: '2026-12-13T23:15:00', valeurs: {demandeTotal: 21271}},
    {date: '2026-12-13T23:30:00', valeurs: {}},
    {date: '2026-12-13T23:45:00'},
    {date: 'not a time', valeurs: {demandeTotal: 1}},
    {valeurs: {demandeTotal: 2}},
    {date: '2026-12-13T23:50:00', valeurs: {demandeTotal: 'n/a'}},
    'garbage',
  ];

  test('has the published rows, oldest first, their local times as instants in the house zone (Québec is UTC-5 in December)', () => {
    const grid = readQuebecGrid(states(demand, feed('sensor.quebec_grid_demand_feed', details)), QUEBEC)!;
    expect(grid.feeds.demand).toEqual([
      {at: Date.parse('2026-12-14T04:00:00Z'), mw: 21500},
      {at: Date.parse('2026-12-14T04:15:00Z'), mw: 21271},
    ]);
  });

  test('is read in the house zone and never the browser zone: the same local times in Paris are other instants', () => {
    const grid = readQuebecGrid(states(demand, feed('sensor.quebec_grid_demand_feed', details)), PARIS)!;
    expect(grid.feeds.demand!.map(row => row.at)).toEqual([
      Date.parse('2026-12-13T22:00:00Z'),
      Date.parse('2026-12-13T22:15:00Z'),
    ]);
  });

  test('is none for a sensor with no list, an empty one, one with no published row or no usable time', () => {
    for (const bad of [
      undefined,
      'text',
      [],
      [{date: '2026-12-13T23:30:00', valeurs: {}}],
      [{date: 'x', valeurs: {demandeTotal: 3}}],
    ]) {
      const grid = readQuebecGrid(states(demand, feed('sensor.quebec_grid_demand_feed', bad)), QUEBEC)!;
      expect(grid.feeds.demand, JSON.stringify(bad)).toBeNull();
    }
    const unavailable = entity('sensor.quebec_grid_demand_feed', 'unavailable', {});
    expect(readQuebecGrid(states(demand, unavailable), QUEBEC)!.feeds.demand).toBeNull();
  });
});

describe('the zone across a daylight-saving change', () => {
  const clockText = (at: number | null) => (at === null ? null : `${QUEBEC.isoDay(at)} ${QUEBEC.time24(at)}`);

  test('spring: the hour the clocks skip has no time, the rows after it are an hour later in real time', () => {
    const dates = ['2027-03-14T01:45:00', '2027-03-14T03:00:00', '2027-03-14T03:15:00'];
    const at = feedInstants(dates, QUEBEC);
    expect(at.map(clockText)).toEqual(['2027-03-14 01:45', '2027-03-14 03:00', '2027-03-14 03:15']);
    // 01:45 EST is 06:45Z and 03:00 EDT is 07:00Z: a quarter of an hour apart in real time
    expect(at).toEqual([
      Date.parse('2027-03-14T06:45:00Z'),
      Date.parse('2027-03-14T07:00:00Z'),
      Date.parse('2027-03-14T07:15:00Z'),
    ]);
  });

  test('spring: a feed that writes the skipped hour has those rows dropped, and the rows after it keep their own time', () => {
    const dates = [
      '2027-03-14T01:45:00',
      '2027-03-14T02:00:00',
      '2027-03-14T02:45:00',
      '2027-03-14T03:00:00',
      '2027-03-14T04:00:00',
    ];
    expect(feedInstants(dates, QUEBEC)).toEqual([
      Date.parse('2027-03-14T06:45:00Z'),
      null,
      null,
      Date.parse('2027-03-14T07:00:00Z'),
      Date.parse('2027-03-14T08:00:00Z'),
    ]);
  });

  test('autumn: the hour the clocks repeat is read twice, its second pass an hour after the first, and the time after it is back to the zone`s own reading', () => {
    const dates = [
      '2026-11-01T00:45:00',
      '2026-11-01T01:00:00',
      '2026-11-01T01:45:00',
      // the clock went back: 01:00 again, the second pass
      '2026-11-01T01:00:00',
      '2026-11-01T01:15:00',
      '2026-11-01T01:45:00',
      '2026-11-01T02:00:00',
      '2026-11-01T02:15:00',
    ];
    const at = feedInstants(dates, QUEBEC);
    expect(at).toEqual(
      [
        '2026-11-01T04:45:00Z', // 00:45 EDT
        '2026-11-01T05:00:00Z', // 01:00 EDT
        '2026-11-01T05:45:00Z', // 01:45 EDT
        '2026-11-01T06:00:00Z', // 01:00 EST, the second pass
        '2026-11-01T06:15:00Z',
        '2026-11-01T06:45:00Z',
        '2026-11-01T07:00:00Z', // 02:00 EST
        '2026-11-01T07:15:00Z',
      ].map(text => Date.parse(text)),
    );
    // strictly increasing, so a chart never draws backwards
    for (let i = 1; i < at.length; i++) expect(at[i]!).toBeGreaterThan(at[i - 1]!);
  });

  test('a text that is no time is null and does not move the rows after it', () => {
    expect(feedInstants(['2026-12-13T10:00:00', 'soon', 12, null, '2026-12-13T11:00:00'], QUEBEC)).toEqual([
      Date.parse('2026-12-13T15:00:00Z'),
      null,
      null,
      null,
      Date.parse('2026-12-13T16:00:00Z'),
    ]);
  });
});

describe('the production feed', () => {
  const details = [
    {
      date: '2026-12-13T18:30:00',
      valeurs: {total: 23400, hydraulique: 20100, eolien: 2900, solaire: 0, thermique: 0, autres: 400},
    },
    {date: '2026-12-13T19:30:00', valeurs: {total: 23433, hydraulique: 20164, eolien: 2902, solaire: 0, autres: 367}},
    // not yet published: only a total of 0
    {date: '2026-12-13T20:30:00', valeurs: {total: 0}},
    // a published hour whose total is missing: the sources add up
    {date: '2026-12-13T21:30:00', valeurs: {hydraulique: 1000, eolien: 200, thermique: 'lag'}},
  ];

  test('has the published hours by source, an unpublished hour dropped and a source not yet reported at 0', () => {
    const grid = readQuebecGrid(states(demand, feed('sensor.quebec_grid_production_feed', details)), QUEBEC)!;
    expect(grid.feeds.production).toEqual([
      {
        at: Date.parse('2026-12-13T23:30:00Z'),
        total: 23400,
        hydro: 20100,
        wind: 2900,
        solar: 0,
        thermal: 0,
        other: 400,
      },
      {
        at: Date.parse('2026-12-14T00:30:00Z'),
        total: 23433,
        hydro: 20164,
        wind: 2902,
        solar: 0,
        thermal: 0,
        other: 367,
      },
      {at: Date.parse('2026-12-14T02:30:00Z'), total: 1200, hydro: 1000, wind: 200, solar: 0, thermal: 0, other: 0},
    ]);
  });

  test('is none when every hour is unpublished', () => {
    const grid = readQuebecGrid(
      states(demand, feed('sensor.quebec_grid_production_feed', [{date: '2026-12-13T20:30:00', valeurs: {total: 0}}])),
      QUEBEC,
    )!;
    expect(grid.feeds.production).toBeNull();
  });
});

describe('the exchange feed', () => {
  const exchange = (date: string, out: Record<string, unknown> | undefined, imports?: unknown) => ({
    date,
    ...(out ? {Exportations: out} : {}),
    ...(imports ? {Importations_Sources: imports} : {}),
  });
  const details = [
    // the exchange of the last complete hour: out to New England, in from New York and Ontario, and New Brunswick with no number
    exchange(
      '2026-12-13T21:00:00',
      {NewEngland: 136.3, NewYork: -1000, Ontario: -1279, NewBrunswick: null, solde_net_total: -2142.7},
      {
        NewYork: {total: 1000, hydro: 591.1, wind: 100, solar: 2, other: 1},
        Ontario: {total: 1279, gas: 811.7, nuclear: 662.8, wind: 71.1, biomass: 3, unknown: 4.5},
        NewEngland: 'garbage',
      },
    ),
    // an hour with no net is not complete
    exchange('2026-12-13T22:00:00', {
      NewEngland: null,
      NewYork: null,
      Ontario: null,
      NewBrunswick: null,
      solde_net_total: null,
    }),
    exchange('2026-12-13T23:00:00', undefined),
  ];

  test('has the complete hours with the sign as published, a neighbour with no number null and the import mix summed over the neighbours', () => {
    const grid = readQuebecGrid(states(demand, feed('sensor.quebec_grid_exchange_feed', details)), QUEBEC)!;
    expect(grid.feeds.exchanges).toEqual([
      {
        at: Date.parse('2026-12-14T02:00:00Z'),
        net: -2142.7,
        neighbours: {newEngland: 136.3, newYork: -1000, ontario: -1279, newBrunswick: null},
        imports: {gas: 811.7, nuclear: 662.8, hydro: 591.1, wind: 171.1, other: 2 + 1 + 3 + 4.5},
      },
    ]);
  });

  test('a row with no import records has an empty mix', () => {
    const grid = readQuebecGrid(
      states(demand, feed('sensor.quebec_grid_exchange_feed', [exchange('2026-12-13T21:00:00', {solde_net_total: 5})])),
      QUEBEC,
    )!;
    expect(grid.feeds.exchanges![0]).toMatchObject({
      net: 5,
      neighbours: {newEngland: null, newYork: null, ontario: null, newBrunswick: null},
      imports: {gas: 0, nuclear: 0, hydro: 0, wind: 0, other: 0},
    });
  });
});

describe('the package contract', () => {
  const source = readFileSync(new URL('../../../examples/packages/quebec-grid.yaml', import.meta.url), 'utf8');
  const pkg = parse(source) as {
    rest: {sensor: {unique_id: string; unit_of_measurement?: string; state_class?: string}[]}[];
  };
  const sensors = pkg.rest.flatMap(resource => resource.sensor);
  const idOf = (uniqueId: string) => `sensor.${uniqueId}`;

  test('every id the page reads is a sensor the package defines, and the package defines no other', () => {
    expect(sensors.map(s => idOf(s.unique_id)).sort()).toEqual([...quebecGridIds()].sort());
  });

  test('the sensors the statistics read are the package`s measurements in MW, so Home Assistant keeps their hourly statistics', () => {
    const series = quebecGridSeries();
    const ids = [series.demand, ...Object.values(series.sources), ...Object.values(series.neighbours)];
    for (const id of ids) {
      const sensor = sensors.find(s => idOf(s.unique_id) === id)!;
      expect(sensor.unit_of_measurement, id).toBe('MW');
      expect(sensor.state_class, id).toBe('measurement');
    }
  });
});
