// quebecModel: every card's words and figures in English and French, from the grid's inputs, the recorder's history and the weather's trace.
// Pattern: example-based tests over literal data (Meszaros, xUnit Test Patterns): the demand with its comparison and pills, the five charts' data in each range, the mix and its late hour, the neighbours' bars and what comes in; the partial states each have their sentence.
// The house is a made-up grid shaped like the feeds of 2026-12-13 at 23:20 in Québec (support.ts).
import {describe, expect, test} from 'vitest';
import {quebecCard, quebecModel, twoDays, type HistoryState} from '../../../../src/features/quebec-grid/model.ts';
import {deriveGridHistory} from '../../../../src/features/quebec-grid/history.ts';
import type {Range} from '../../../../src/ui/ranges.ts';
import type {GridInputs} from '../../../../src/features/quebec-grid/inputs.ts';
import {HOUR, DAY, FEED_START, MIN, NOW, bareGrid, demandRows, depsOf, fullGrid, historyOf} from './support.ts';

const NO_HISTORY: HistoryState = {data: null, failed: false};
const READY: HistoryState = {data: historyOf(), failed: false};
const model = (
  inputs: GridInputs,
  state: HistoryState = READY,
  range: Range = 'day',
  language: 'en' | 'fr' = 'en',
  outside: [number, number][] | null = null,
) => quebecModel(inputs, state, outside, range, depsOf(language));

describe('the demand right now', () => {
  test('is the demand with the time of its row and how it compares with this time yesterday, in English', () => {
    const {now} = model(fullGrid());
    expect(now.title).toBe('Demand right now');
    expect(now.sub).toBe('Whole province · every 15 minutes');
    expect(now.figure).toBe('21,271');
    expect(now.line).toMatch(/^at 11:15 pm · [\d,]+\u00a0MW (less|more) than this time yesterday$/);
  });

  test('is said in French with the house’s thousands and 24-hour clock', () => {
    const {now} = model(fullGrid(), READY, 'day', 'fr');
    expect(now.title).toBe('Demande en ce moment');
    expect(now.figure).toBe('21\u202f271');
    expect(now.line).toMatch(/^à 23 h 15 · [\d\u202f]+\u00a0MW de (moins|plus) qu’à la même heure hier$/);
  });

  test('says "less" when the demand fell since yesterday, "more" when it rose and "the same" when it did not move', () => {
    const rows = demandRows();
    const last = rows[rows.length - 1];
    const yesterday = rows.find(row => row.at === last.at - DAY)!;
    const at = (mw: number) => {
      yesterday.mw = mw;
      return model({...fullGrid(), feeds: {demand: rows, production: null, exchanges: null}}).now.line;
    };
    expect(at(24473)).toBe('at 11:15 pm · 3,202\u00a0MW less than this time yesterday');
    expect(at(18271)).toBe('at 11:15 pm · 3,000\u00a0MW more than this time yesterday');
    expect(at(21271.2)).toBe('at 11:15 pm · the same as this time yesterday');
  });

  test('says only the time when the feed no longer holds yesterday’s row', () => {
    const rows = demandRows().filter(row => row.at > FEED_START + DAY);
    expect(model({...fullGrid(), feeds: {demand: rows, production: null, exchanges: null}}).now.line).toBe(
      'at 11:15 pm',
    );
  });

  test('has the value sensor’s figure and no line when the feed is out, the feed’s row when the sensor is, and nothing when both are', () => {
    const noFeed = {...fullGrid(), feeds: {demand: null, production: null, exchanges: null}};
    expect(model(noFeed).now).toMatchObject({figure: '21,271', line: ''});
    const noSensor = {...fullGrid(), reading: {...fullGrid().reading, demand: null}};
    expect(model(noSensor).now.figure).toBe('21,271');
    expect(model(bareGrid()).now).toMatchObject({figure: null, line: ''});
  });

  test('has three pills: the last hour’s mean, the month’s peak and the year’s, the greater of the recorder’s maxima, today’s rows and the value now', () => {
    const rows = demandRows();
    rows.slice(-4).forEach((row, index) => (row.mw = [21000, 21500, 21600, 21900][index]!));
    const {pills} = model({
      ...fullGrid(),
      feeds: {demand: rows, production: null, exchanges: null},
      reading: {...fullGrid().reading, demand: 21900},
    }).now;
    expect(pills.map(pill => pill.label)).toEqual(['Last hour average', 'Peak this month', 'Peak this year']);
    expect(pills[0].value).toBe('21,500\u00a0MW');
    // the history's hours are 22,000 to 24,300 plus 100 for the maximum; the days top at 22,464 over a year, and the feed's own rows reach 23,026 on the Saturday
    expect(pills[1].value).toBe('24,400\u00a0MW');
    expect(pills[2].value).toBe('23,026\u00a0MW');
  });

  test('says "since" with the first day when the history starts after the period', () => {
    const inputs = {...fullGrid(), feeds: {demand: demandRows(), production: null, exchanges: null}};
    const pills = model(inputs, NO_HISTORY).now.pills;
    expect(pills[1].label).toBe('Peak since Dec 12');
    expect(pills[2].label).toBe('Peak since Dec 12');
    expect(model(inputs, NO_HISTORY, 'day', 'fr').now.pills[1].label).toBe('Pointe depuis le 12 déc.');
  });

  test('is the dash with no number to compare', () => {
    expect(model(bareGrid(), NO_HISTORY).now.pills.map(pill => pill.value)).toEqual(['–', '–', '–']);
    expect(model(bareGrid(), NO_HISTORY).now.pills.map(pill => pill.label)).toEqual([
      'Last hour average',
      'Peak this month',
      'Peak this year',
    ]);
  });
});

describe('the bar’s line', () => {
  test('says when the demand was last updated, or only who publishes it', () => {
    expect(model(fullGrid()).sub).toBe('Hydro-Québec · updated 11:15 pm');
    expect(model(fullGrid(), READY, 'day', 'fr').sub).toBe('Hydro-Québec · mis à jour à 23 h 15');
    expect(model(bareGrid()).sub).toBe('Hydro-Québec');
  });
});

describe('the two days', () => {
  test('are yesterday’s midnight to the end of today, in the house’s zone', () => {
    const fmt = depsOf().fmt;
    expect(twoDays(NOW, fmt)).toEqual({from: FEED_START, to: FEED_START + 2 * DAY});
  });

  test('are 47 or 49 hours across a daylight-saving change: the zone’s days, not 48 hours back', () => {
    const fmt = depsOf().fmt;
    // Monday 2026-11-02, the day after the clocks went back (25 hours long on Sunday 1 November)
    const after = twoDays(Date.parse('2026-11-02T10:00:00-05:00'), fmt);
    expect(after.to - after.from).toBe(49 * HOUR);
    const spring = twoDays(Date.parse('2027-03-14T12:00:00-04:00'), fmt);
    expect(spring.to - spring.from).toBe(47 * HOUR);
  });
});

describe('the demand card', () => {
  test('draws the 15-minute rows over the two days with the month’s peak dashed and the legend under it', () => {
    const {demand} = model(fullGrid());
    expect(demand.title).toBe('Demand');
    expect(demand.sub).toBe('Last 48 hours');
    expect(demand.notice).toBeNull();
    expect(demand.chart).toMatchObject({
      kind: 'line',
      from: FEED_START,
      to: FEED_START + 2 * DAY,
      marker: true,
      outside: null,
    });
    expect(demand.chart!.series[0].points).toHaveLength(190);
    expect(demand.chart!.rules).toEqual([{value: 24400, color: 'var(--c-heat)', dash: true}]);
    expect(demand.legend.map(item => [item.label, item.kind])).toEqual([
      ['Every 15 min', 'line'],
      ['Peak this month', 'dash'],
    ]);
    expect(demand.label).toMatch(/^Demand, Last 48 hours: [\d,]+\u00a0MW to [\d,]+\u00a0MW$/);
  });

  test('draws the outside temperature on its own axis, for the two days only, with its legend', () => {
    const outside: [number, number][] = [
      [FEED_START + HOUR, -6],
      [FEED_START + 2 * HOUR, -7],
    ];
    const day = model(fullGrid(), READY, 'day', 'en', outside).demand;
    expect(day.chart!.outside).toEqual({points: outside, color: 'var(--c-grid)'});
    expect(day.legend.map(item => item.label)).toEqual(['Every 15 min', 'Peak this month', 'Outside']);
    expect(model(fullGrid(), READY, 'week', 'en', outside).demand.chart!.outside).toBeNull();
    expect(model(fullGrid(), READY, 'day', 'en', []).demand.chart!.outside).toBeNull();
  });

  test.each([
    ['week', 'Last 7 days', 'Hourly mean', 7 * 24],
    ['month', 'Last 30 days', 'Hourly mean', 30 * 24],
    ['year', 'Last 12 months', 'Daily mean', 365],
  ] as const)('draws %s from the recorder’s means: %s, the legend says "%s"', (range, sub, mean, n) => {
    const {demand} = model(fullGrid(), READY, range);
    expect(demand.sub).toBe(sub);
    expect(demand.chart!.marker).toBe(false);
    expect(demand.legend[0].label).toBe(mean);
    // the hours of the week are the last 168 of the month's; the year's days end at the last day
    expect(demand.chart!.series[0].points.length).toBeGreaterThan(n - 3);
    expect(demand.chart!.series[0].points.length).toBeLessThanOrEqual(n);
  });

  test('has no peak line or its legend entry when there is no peak', () => {
    const {demand} = model(bareGrid(), NO_HISTORY);
    expect(demand.chart).toBeNull();
    expect(demand.legend).toEqual([]);
    const fromRows = model(
      {...bareGrid(), feeds: {demand: [{at: NOW - 15 * MIN, mw: 1}], production: null, exchanges: null}},
      NO_HISTORY,
    ).demand;
    expect(fromRows.chart!.rules).toEqual([{value: 1, color: 'var(--c-heat)', dash: true}]);
  });

  test('says "No data yet" for the two days when the feed is out', () => {
    expect(model(bareGrid()).demand.notice).toBe('No data yet');
    expect(model(bareGrid(), READY, 'day', 'fr').demand.notice).toBe('Aucune donnée pour le moment');
    expect(model(bareGrid()).demand.label).toBe('Demand, Last 48 hours');
  });

  test('says it is loading, that the history failed, or where the history starts, for a range of the recorder’s', () => {
    expect(model(fullGrid(), NO_HISTORY, 'week').demand.notice).toBe('Loading history…');
    expect(model(fullGrid(), {data: null, failed: true}, 'week').demand.notice).toBe(
      'History is not available right now.',
    );
    const empty = {...historyOf(), hourly: {...historyOf().hourly, demand: []}, first: FEED_START};
    expect(model(fullGrid(), {data: empty, failed: false}, 'week').demand.notice).toBe('History starts Dec 12');
    expect(model(fullGrid(), {data: empty, failed: false}, 'week', 'fr').demand.notice).toBe(
      'L’historique commence le 12 déc.',
    );
    const none = {...empty, first: null};
    expect(model(bareGrid(), {data: none, failed: false}, 'month').demand.notice).toBe('History starts Dec 13');
    expect(model(fullGrid(), {data: none, failed: false}, 'month').demand.notice).toBe('History starts Dec 12');
  });
});

describe('where it comes from', () => {
  test('stacks the five sources of the published hours over the two days, with a faint band after the last one', () => {
    const {mix} = model(fullGrid());
    expect(mix.title).toBe('Where it comes from');
    expect(mix.sub).toBe('Production by source · published about 90 minutes late');
    expect(mix.chart!.kind).toBe('stack');
    expect(mix.chart!.series.map(series => series.key)).toEqual(['hydro', 'wind', 'solar', 'thermal', 'other']);
    expect(mix.chart!.series[0].points).toHaveLength(44);
    // the sheet names the colours: a swatch for each source
    expect(mix.legend.map(item => [item.label, item.kind])).toEqual([
      ['Hydro', 'swatch'],
      ['Wind', 'swatch'],
      ['Solar', 'swatch'],
      ['Thermal', 'swatch'],
      ['Other renewables', 'swatch'],
    ]);
    // the last published hour is 19:30 on Sunday: its slot ends at 20:00
    expect(mix.chart!.band).toEqual({from: FEED_START + 24 * HOUR + 20 * HOUR, text: 'not yet published'});
    expect(model(fullGrid(), READY, 'day', 'fr').mix.chart!.band!.text).toBe('pas encore publié');
  });

  test('has no band when the feed reaches the end of the two days, nor a chart when it is out', () => {
    const rows = fullGrid().feeds.production!.map((row, i) => ({
      ...row,
      at: FEED_START + i * HOUR * (48 / 44) + 30 * MIN,
    }));
    rows.push({...rows[0], at: FEED_START + 2 * DAY - 10 * MIN});
    expect(model({...fullGrid(), feeds: {...fullGrid().feeds, production: rows}}).mix.chart!.band).toBeNull();
    expect(model(bareGrid()).mix.chart).toBeNull();
    expect(model(bareGrid()).mix.notice).toBe('No data yet');
  });

  test('stacks the recorder’s sources for a week and a year, the union of their times, a source missing one counting 0 there', () => {
    const data = historyOf();
    data.hourly.sources.wind = data.hourly.sources.wind.slice(5);
    const week = model(fullGrid(), {data, failed: false}, 'week').mix;
    const lengths = week.chart!.series.map(series => series.points.length);
    expect(new Set(lengths).size).toBe(1);
    expect(week.chart!.series[1].points.every(([, value]) => value >= 0)).toBe(true);
    expect(model(fullGrid(), READY, 'year').mix.chart!.series).toHaveLength(5);
    const noSolar = historyOf();
    noSolar.daily.sources.solar = [];
    expect(
      model(fullGrid(), {data: noSolar, failed: false}, 'year').mix.chart!.series.map(series => series.key),
    ).toEqual(['hydro', 'wind', 'solar', 'thermal', 'other']);
    expect(model(fullGrid(), NO_HISTORY, 'year').mix.notice).toBe('Loading history…');
  });

  test('is the latest published hour: the total, the time and a row for each source with its megawatts and its share', () => {
    const {mix} = model(fullGrid());
    expect(mix.figure).toBe('23,433');
    expect(mix.caption).toBe('MW produced at 7:30 pm');
    expect(mix.rows.map(row => [row.label, row.mw, row.share])).toEqual([
      ['Hydro', '20,164\u00a0MW', '86\u00a0%'],
      ['Wind', '2,902\u00a0MW', '12\u00a0%'],
      ['Solar', '0\u00a0MW', '0\u00a0%'],
      ['Thermal', '0\u00a0MW', '0\u00a0%'],
      ['Other renewables', '367\u00a0MW', '2\u00a0%'],
    ]);
    expect(mix.rows[0]).toMatchObject({icon: 'drop', color: 'var(--c-return)'});
    expect(mix.rows[0].fraction).toBeCloseTo(0.86, 2);
    expect(model(fullGrid(), READY, 'day', 'fr').mix.rows.map(row => row.label)).toEqual([
      'Hydraulique',
      'Éolien',
      'Solaire',
      'Thermique',
      'Autres renouvelables',
    ]);
  });

  test('says "published late" when the latest hour is more than four hours old, and only "MW produced" with no feed', () => {
    const late = model(fullGrid(), READY, 'day', 'en').mix;
    expect(late.caption).toBe('MW produced at 7:30 pm');
    const old = quebecModel(fullGrid(), READY, null, 'day', depsOf('en', NOW + 5 * HOUR));
    expect(old.mix.caption).toBe('MW produced at 7:30 pm, published late');
    expect(quebecModel(fullGrid(), READY, null, 'day', depsOf('fr', NOW + 5 * HOUR)).mix.caption).toBe(
      'MW produits à 19 h 30, publiés en retard',
    );
    const noFeed = {...fullGrid(), feeds: {demand: null, production: null, exchanges: null}};
    expect(model(noFeed).mix.caption).toBe('MW produced');
  });

  test('has the dash for a source that reads nothing, the total from the sources when the total sensor is out, and no total with no reading at all', () => {
    const partial = {
      ...fullGrid(),
      reading: {...fullGrid().reading, production: null, sources: {...fullGrid().reading.sources, wind: null}},
    };
    const {mix} = model(partial);
    expect(mix.figure).toBe('20,531');
    expect(mix.rows[1]).toMatchObject({mw: '–', share: '–', fraction: 0});
    expect(model(bareGrid()).mix).toMatchObject({figure: null});
    expect(model(bareGrid()).mix.rows.every(row => row.fraction === 0)).toBe(true);
  });
});

describe('the neighbours', () => {
  test('are the net as the big figure with its direction, and a bar from the centre line for each neighbour, left into Québec and right out of it', () => {
    const {ties} = model(fullGrid());
    expect(ties.title).toBe('Neighbours');
    expect(ties.sub).toBe('Interconnections at 9:00 pm');
    expect(ties.figure).toBe('2,143\u00a0MW');
    expect(ties.caption).toBe('coming into Québec');
    expect(ties.axisIn).toBe('← Into Québec');
    expect(ties.axisOut).toBe('Out of Québec →');
    expect(ties.rows.map(row => [row.label, row.text])).toEqual([
      ['New England', 'out 136'],
      ['New York', 'in 1,000'],
      ['Ontario', 'in 1,279'],
      ['New Brunswick', 'no data'],
    ]);
    expect(ties.rows.map(row => row.fraction)).toEqual([136.3 / 1500, -1000 / 1500, -1279 / 1500, null]);
    expect(ties.rows.map(row => row.color)).toEqual([
      'var(--c-grid)',
      'var(--c-home)',
      'var(--c-heat)',
      'var(--c-rest)',
    ]);
  });

  test('are said in French', () => {
    const {ties} = model(fullGrid(), READY, 'day', 'fr');
    expect(ties.caption).toBe('entre au Québec');
    expect(ties.sub).toBe('Interconnexions à 21 h');
    expect(ties.rows.map(row => [row.label, row.text])).toEqual([
      ['Nouvelle-Angleterre', 'sortie 136'],
      ['New York', 'entrée 1\u202f000'],
      ['Ontario', 'entrée 1\u202f279'],
      ['Nouveau-Brunswick', 'aucune donnée'],
    ]);
  });

  test('go out of Québec when the net is positive, and the bars scale to the largest flow in steps of 500 past 1,500', () => {
    const out = {
      ...fullGrid(),
      reading: {
        ...fullGrid().reading,
        exchange: 600,
        neighbours: {newEngland: 1800, newYork: 100, ontario: 0, newBrunswick: -50},
      },
    };
    const {ties} = model(out);
    expect(ties.caption).toBe('going out of Québec');
    expect(ties.figure).toBe('600\u00a0MW');
    expect(ties.rows.map(row => row.fraction)).toEqual([1800 / 2000, 100 / 2000, 0, -50 / 2000]);
    expect(ties.rows.map(row => row.text)).toEqual(['out 1,800', 'out 100', 'out 0', 'in 50']);
  });

  test('take the net from the neighbours when the net sensor is out, and say nothing of it with no reading at all', () => {
    const noNet = {...fullGrid(), reading: {...fullGrid().reading, exchange: null}};
    expect(model(noNet).ties.figure).toBe('2,143\u00a0MW');
    const bare = model(bareGrid()).ties;
    expect(bare).toMatchObject({figure: null, caption: '', sub: 'Interconnections', imports: null});
    expect(bare.rows.every(row => row.fraction === null && row.text === 'no data')).toBe(true);
  });

  test('say what is coming in: the imports of the latest complete hour as a stacked bar with a percent for each source', () => {
    const {ties} = model(fullGrid());
    expect(ties.importsTitle).toBe('What’s coming in'.replace('’', "'"));
    expect(ties.imports!.map(part => part.legend)).toEqual([
      'Gas 36%',
      'Nuclear 29%',
      'Hydro 26%',
      'Wind 8%',
      'Other 2%',
    ]);
    expect(ties.imports!.map(part => part.color)).toEqual([
      'var(--c-wh)',
      'var(--c-heat)',
      'var(--c-return)',
      'var(--c-ev)',
      'var(--c-rest)',
    ]);
    expect(ties.imports!.reduce((sum, part) => sum + part.fraction, 0)).toBeCloseTo(1, 5);
    expect(model(fullGrid(), READY, 'day', 'fr').ties.imports!.map(part => part.legend)).toEqual([
      'Gaz 36\u00a0%',
      'Nucléaire 29\u00a0%',
      'Hydraulique 26\u00a0%',
      'Éolien 8\u00a0%',
      'Autres 2\u00a0%',
    ]);
  });

  test('leave a source with nothing out of the bar, and the whole block out when the hour brought nothing', () => {
    const rows = fullGrid().feeds.exchanges!;
    const last = rows[rows.length - 1];
    const gasless = [...rows.slice(0, -1), {...last, imports: {...last.imports, gas: 0}}];
    expect(
      model({...fullGrid(), feeds: {...fullGrid().feeds, exchanges: gasless}}).ties.imports!.map(part => part.key),
    ).toEqual(['nuclear', 'hydro', 'wind', 'other']);
    const nothing = [...rows.slice(0, -1), {...last, imports: {gas: 0, nuclear: 0, hydro: 0, wind: 0, other: 0}}];
    expect(model({...fullGrid(), feeds: {...fullGrid().feeds, exchanges: nothing}}).ties.imports).toBeNull();
  });
});

describe('the exchanges card', () => {
  test('draws a line for each neighbour over the two days with a zero line, a neighbour’s hours with no number left out', () => {
    const {exchanges} = model(fullGrid());
    expect(exchanges.sub).toBe('Last 48 hours · below the line is into Québec');
    expect(exchanges.chart!.zero).toBe(true);
    expect(exchanges.chart!.rules).toEqual([{value: 0, color: 'var(--fg2)', dash: false}]);
    expect(exchanges.chart!.series.map(series => series.points.length)).toEqual([46, 46, 46, 0]);
    expect(exchanges.legend.map(item => item.label)).toEqual(['New England', 'New York', 'Ontario', 'New Brunswick']);
    expect(model(fullGrid(), READY, 'day', 'fr').exchanges.sub).toBe(
      '48 dernières heures · sous la ligne, vers le Québec',
    );
  });

  test('draws the recorder’s hours and days for the other ranges, and says why it has nothing', () => {
    expect(model(fullGrid(), READY, 'week').exchanges.chart!.series[0].points.length).toBeGreaterThan(160);
    expect(model(fullGrid(), READY, 'year').exchanges.sub).toBe('Last 12 months · below the line is into Québec');
    expect(model(fullGrid(), NO_HISTORY, 'month').exchanges.notice).toBe('Loading history…');
    expect(model(bareGrid()).exchanges.notice).toBe('No data yet');
  });
});

describe('the shape of the day', () => {
  test('is the demand of each hour of today and of yesterday from the feed, and the 30-day average of each hour from the recorder', () => {
    const {day} = model(fullGrid());
    expect(day.title).toBe('Shape of the day');
    expect(day.sub).toBe('Demand by hour');
    expect(day.chart).toMatchObject({kind: 'line', from: 0, to: 24 * HOUR});
    const [average, yesterday, today] = day.chart!.series;
    expect([average.key, yesterday.key, today.key]).toEqual(['average', 'yesterday', 'today']);
    expect(average.points).toHaveLength(24);
    expect(yesterday.points).toHaveLength(24);
    // today has the hours the feed has reached: 00:00 to 23:15
    expect(today.points).toHaveLength(24);
    expect(average.dash).toBe(true);
    expect(day.chart!.ticks.map(tick => tick.label)).toEqual(['12 am', '6 am', '12 pm', '6 pm', '12 am']);
    expect(day.legend.map(item => item.label)).toEqual(['Today', 'Yesterday', '30-day average']);
    expect(model(fullGrid(), READY, 'day', 'fr').day.legend.map(item => item.label)).toEqual([
      'Aujourd’hui',
      'Hier',
      'Moyenne sur 30 jours',
    ]);
  });

  test('reads the recorder’s hours when the feed is out, and says why it has nothing', () => {
    const noFeed = {...fullGrid(), feeds: {demand: null, production: null, exchanges: null}};
    const fromStats = model(noFeed).day.chart!.series;
    expect(fromStats[2].points.length).toBeGreaterThan(0);
    expect(model(bareGrid(), NO_HISTORY).day.notice).toBe('Loading history…');
    expect(model(bareGrid(), {data: null, failed: true}).day.notice).toBe('History is not available right now.');
    expect(model(bareGrid()).day.notice).toBeNull();
    const empty: HistoryState = {data: deriveGridHistory({hour30: {}, day365: {}}, NOW), failed: false};
    expect(model(bareGrid(), empty).day.notice).toBe('No data yet');
  });
});

describe('the energy used each day', () => {
  test('is thirty bars of the daily mean times 24 in MWh, today’s last and solid, with the average in the card’s line and dashed on the chart', () => {
    const {daily} = model(fullGrid());
    expect(daily.title).toBe('Energy used each day');
    expect(daily.chart!.kind).toBe('bars');
    expect(daily.chart!.solidLast).toBe(true);
    expect(daily.chart!.series[0].points).toHaveLength(30);
    const values = daily.chart!.series[0].points.map(([, value]) => value);
    const average = values.reduce((sum, value) => sum + value, 0) / 30;
    expect(daily.chart!.rules).toEqual([{value: average, color: 'var(--c-heat)', dash: true}]);
    expect(daily.sub).toMatch(/^Last 30 days · average [\d,]+ MWh$/);
    // a bar begins at its day’s start: the last one is today’s
    const last = daily.chart!.series[0].points[29][0];
    expect(daily.chart!.to).toBe(last + DAY);
    expect(daily.chart!.ticks).toHaveLength(4);
  });

  test('is said in French', () => {
    expect(model(fullGrid(), READY, 'day', 'fr').daily.sub).toMatch(
      /^30 derniers jours · moyenne de [\d\u202f]+\u00a0MWh$/,
    );
  });

  test('says why it has nothing: loading, failed or where the history starts', () => {
    expect(model(fullGrid(), NO_HISTORY).daily.notice).toBe('Loading history…');
    expect(model(fullGrid(), {data: null, failed: true}).daily.notice).toBe('History is not available right now.');
    const empty = {...historyOf(), daily: {...historyOf().daily, demand: []}, first: FEED_START};
    const view = model(fullGrid(), {data: empty, failed: false}).daily;
    expect(view.notice).toBe('History starts Dec 12');
    expect(view.chart).toBeNull();
    expect(model(fullGrid(), {data: {...empty, first: null}, failed: false}).daily.notice).toBe(
      'History starts Dec 13',
    );
  });

  test('has fewer bars and fewer ticks for a short history', () => {
    const short = historyOf();
    short.daily.demand = short.daily.demand.slice(-2);
    const view = model(fullGrid(), {data: short, failed: false}).daily;
    expect(view.chart!.series[0].points).toHaveLength(2);
    expect(view.chart!.ticks).toHaveLength(2);
  });
});

describe('every card in French is a card in English', () => {
  test('no key is missing: the views of both languages have the same shape', () => {
    const shape = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(shape)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
          : typeof value;
    expect(shape(model(fullGrid(), READY, 'day', 'fr'))).toEqual(shape(model(fullGrid())));
  });
});

describe('one card alone', () => {
  test('is what the whole model says of it, in every range', () => {
    for (const range of ['day', 'week', 'month', 'year'] as const) {
      const whole = model(fullGrid(), READY, range);
      for (const key of ['now', 'demand', 'mix', 'ties', 'exchanges', 'day', 'daily'] as const)
        expect(quebecCard(key, fullGrid(), READY, null, range, depsOf('en')), `${key} ${range}`).toEqual(whole[key]);
    }
  });
});
