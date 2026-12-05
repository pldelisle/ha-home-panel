// The pure views of the Energy dashboard's items (spec 44, Dashboards 6): a load's figure tile (`loadTile`), the chart card's curve (`energyCurve`), a load's sheet (`loadView`, `loadChartOptions`) and the range the page's cards share (`EnergyRangeHub`).
// The house is the test house and literal houses; the history is literal rows, so each figure is the sum of the rows a chart draws.
import {describe, expect, test} from 'vitest';
import {loadChartOptions, mainRows, type ChartDeps, type EnergyTokens} from '../../../../src/features/energy/charts.ts';
import {energyCurve} from '../../../../src/features/energy/curve.ts';
import {energyOf} from '../../../../src/features/energy/inputs.ts';
import type {DailyRow, EnergyHistoryData} from '../../../../src/features/energy/history.ts';
import {LOAD_RANGES, loadRangeOf, loadView} from '../../../../src/features/energy/load-view.ts';
import {loadTile} from '../../../../src/features/energy/loads.ts';
import {rangeHubFor} from '../../../../src/features/energy/range.ts';
import type {FlowRow} from '../../../../src/providers/power-history.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {entity} from '../../fake-hass.ts';
import {depsOf, fullHouse, houseOf, NOW, storeOf, type Language} from '../media/support.ts';

const HOUR = 36e5;
const house = (language: Language = 'en') => {
  const {t, fmt} = depsOf(fullHouse, language);
  const store = storeOf(fullHouse, FULL_CFG);
  return {t, fmt, inputs: energyOf(store)!};
};

describe('a load’s figure tile', () => {
  test('the water heater: the tank and what it does over its name, its power in the big figure', () => {
    const {t, fmt, inputs} = house();
    expect(loadTile('wh', inputs, {t, fmt})).toMatchObject({
      name: 'Water heater',
      kind: '50.0° · Idle',
      state: '0 W',
      active: false,
      icon: 'drop',
      object: 'waterHeater',
      tone: 'energy',
    });
  });

  test('the charger says its status, and is lit while it draws power', () => {
    const {t, fmt, inputs} = house();
    expect(loadTile('ev', inputs, {t, fmt})).toMatchObject({
      name: 'EV charging',
      kind: 'Charging',
      state: '7.1 kW',
      active: true,
    });
  });

  test('the heating counts the rooms that heat, the rest of the home is what is left of the meter', () => {
    const {t, fmt, inputs} = house();
    expect(loadTile('heat', inputs, {t, fmt})).toMatchObject({
      name: 'Room heating',
      kind: '2 of 4 rooms on',
      state: '2.4 kW',
    });
    const rest = loadTile('rest', inputs, {t, fmt});
    expect(rest).toMatchObject({name: 'Rest of home', kind: 'Everything else', icon: 'house', tone: 'neutral'});
    expect(rest.state).toMatch(/^\d+(\.\d)?\u00a0k?W$/);
  });

  test('in French, the words are French’s own', () => {
    const {t, fmt, inputs} = house('fr');
    expect(loadTile('wh', inputs, {t, fmt})).toMatchObject({name: 'Chauffe-eau', kind: '50,0° · Au repos'});
    expect(loadTile('heat', inputs, {t, fmt}).kind).toBe('2 sur 4 pièces en marche');
  });

  test('a sensor that reads nothing is the word for no reading, never a zero', () => {
    const store = storeOf(houseOf([], [entity('sensor.tank_power', 'unavailable')]), {
      entities: {water_heater_power: 'sensor.tank_power'},
    });
    const inputs = energyOf(store)!;
    const tile = loadTile('wh', inputs, {t: store.t, fmt: store.fmt});
    expect(tile).toMatchObject({state: 'No reading', active: false, kind: 'Idle'});
  });
});

// `[t, ev, wh, heat, rest, total]`: the hours of today, one of yesterday's and an older one
const FLOW: FlowRow[] = [
  [NOW - 3 * HOUR, 0, 0.5, 1, 0.5, 2],
  [NOW - 2 * HOUR, 7, 0.5, 2, 0.5, 10],
  [NOW - 30 * HOUR, 1, 1, 1, 1, 4],
  [NOW - 60 * HOUR, 1, 1, 1, 1, 4],
];
const day = (key: string): DailyRow => ({day: key, heat: 10, wh: 4, ev: 1, rest: 5, total: 20, rooms: []});
const history = (over: Partial<EnergyHistoryData> = {}): EnergyHistoryData => ({
  at: NOW,
  flow: FLOW,
  daily: Array.from({length: 40}, (_, index) => day(new Date(Date.UTC(2026, 9, 1 + index)).toISOString().slice(0, 10))),
  g30: [],
  room30: [],
  monthly: [
    ['2026-01', {heat: 100, wh: 20, ev: 0, rest: 30}],
    ['2026-02', {heat: 40, wh: 20, ev: 10, rest: 30}],
  ],
  totals: {today: 0, yesterday: null, d30: 0, month: 0},
  wh24: {t: [], p: []},
  wh14: [],
  notes: [],
  rings: [],
  ...over,
});

describe('the chart card’s curve', () => {
  const {fmt} = depsOf(fullHouse, 'en');
  const curve = (range: Parameters<typeof energyCurve>[0], data: EnergyHistoryData | null = history()) =>
    energyCurve(range, data, {fmt, now: NOW});

  test('today is the hours of the local day, each as the four uses stacked, and their sum', () => {
    const {points, kwh} = curve('today');
    expect(points).toEqual([
      {t: NOW - 3 * HOUR, v: 2},
      {t: NOW - 2 * HOUR, v: 10},
    ]);
    expect(kwh).toBe(12);
  });

  test('now is the last 24 hours, and the week all the hours', () => {
    expect(curve('now').points).toHaveLength(2);
    expect(curve('week').points).toHaveLength(4);
    expect(curve('week').kwh).toBe(2 + 10 + 4 + 4);
  });

  test('the month is the last 30 days, the year the months, each the four uses summed', () => {
    const month = curve('month');
    expect(month.points).toHaveLength(30);
    expect(month.points[0].v).toBe(20);
    expect(month.kwh).toBe(600);
    expect(curve('year').points.map(point => point.v)).toEqual([150, 100]);
  });

  test('before the history there is no point and no energy', () => {
    expect(curve('today', null)).toEqual({points: [], kwh: 0});
  });
});

describe('a load’s sheet', () => {
  const {t, fmt, inputs} = house();
  const view = (
    id: Parameters<typeof loadView>[2],
    range: Parameters<typeof loadView>[3],
    data: EnergyHistoryData | null = history(),
  ) => loadView(inputs, data, id, range, {now: NOW, t, fmt});

  test('yesterday’s note of the load atop its sheet; the charger’s is never judged', () => {
    const noted = history({
      notes: [
        {series: 'heating', difference: 4.2, score: 5},
        {series: 'rest', difference: -1.5, score: -4},
      ],
    });
    expect(view('heat', 'week', noted).note).toBe(
      'Heating used 4.2 kWh more than usual yesterday, for a day this cold.',
    );
    expect(view('rest', 'today', noted).note).toBe('The rest of the home used 1.5 kWh less than usual yesterday.');
    expect(view('ev', 'today', noted).note).toBeNull();
    expect(view('heat', 'today').note).toBeNull();
    expect(view('heat', 'today', null).note).toBeNull();
  });

  test('the ranges the history has, and Now is read as Today', () => {
    expect(view('ev', 'today').ranges.map(tab => tab.label)).toEqual(['Today', 'Week', 'Month', 'Year']);
    expect([...LOAD_RANGES]).toEqual(['today', 'week', 'month', 'year']);
    expect(loadRangeOf('now')).toBe('today');
    expect(view('ev', 'now').range).toBe('today');
    expect(view('ev', 'now').title).toBe('Today, hour by hour');
  });

  test('how much the load used is the sum of the bars its chart draws, in a sentence with the range', () => {
    expect(view('ev', 'today')).toMatchObject({
      name: 'EV charging',
      sub: 'Drawing 7.1 kW now',
      caption: '7.0 kWh since midnight',
      notice: null,
    });
    expect(view('heat', 'week').caption).toBe('5.0 kWh last 7 days');
    expect(view('heat', 'month').caption).toBe('300 kWh last 30 days');
    expect(view('rest', 'year').caption).toBe('60.0 kWh last 12 months');
  });

  test('before the history the sheet says only what the load draws now; a range with no rows says the one sentence', () => {
    expect(view('ev', 'today', null)).toMatchObject({caption: '', notice: null, loaded: false});
    expect(view('ev', 'today', history({flow: []}))).toMatchObject({
      caption: '',
      notice: 'No history yet. It fills in as Home Assistant records the next hour.',
      loaded: true,
    });
  });

  const tokens: EnergyTokens = {
    heat: 'red',
    wh: 'blue',
    ev: 'green',
    rest: 'grey',
    card: 'white',
    fg: 'black',
    fg2: 'dim',
    numberFont: 'Num',
  };
  const deps: ChartDeps = {t, fmt, tokens, compact: false};

  test('the chart has the one series of the load, in its colour', () => {
    const rows = mainRows('week', history(), {fmt, now: NOW});
    const names = ['EV charging', 'EV charging', 'EV charging', 'EV charging'];
    const options = loadChartOptions(rows, 'ev', names, deps) as {
      series: {name: string; data: [number, number][]}[];
      colors: string[];
    };
    expect(options.colors).toEqual(['green']);
    expect(options.series).toHaveLength(1);
    expect(options.series[0].data.map(([, kwh]) => kwh)).toEqual([0, 7, 1, 1]);
  });

  test('its axis keeps a tenth on a tick that is not whole, so a short bar’s ticks never read the same; the year’s is in MWh as the main chart’s', () => {
    const label = (range: 'today' | 'year') =>
      (
        loadChartOptions(mainRows(range, history(), {fmt, now: NOW}), 'ev', ['EV'], deps) as {
          yaxis: {labels: {formatter: (v: number) => string}};
        }
      ).yaxis.labels.formatter;
    expect([0, 0.6, 1, 2.4].map(label('today'))).toEqual(['0 kWh', '0.6 kWh', '1 kWh', '2.4 kWh']);
    expect(label('year')(1500)).toBe('1.5 MWh');
  });
});

describe('the page’s range', () => {
  test('is Today until a card chooses another, shared by every reader of one store and by no other', () => {
    const a = storeOf(fullHouse, FULL_CFG);
    const b = storeOf(fullHouse, FULL_CFG);
    const seen: string[] = [];
    const stop = rangeHubFor(a).subscribe(() => seen.push(rangeHubFor(a).value));
    expect(rangeHubFor(a).value).toBe('today');
    rangeHubFor(a).set('week');
    rangeHubFor(a).set('week');
    expect(seen).toEqual(['week']);
    expect(rangeHubFor(b).value).toBe('today');
    stop();
    rangeHubFor(a).set('month');
    expect(seen).toEqual(['week']);
    expect(rangeHubFor(a)).toBe(rangeHubFor(a));
  });
});
