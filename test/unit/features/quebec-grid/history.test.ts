// gridWindows, deriveGridHistory and outsideTrace: what the Québec grid asks of the recorder, the series each reply makes and the weather's trace.
// Pattern: example-based tests over literal replies (Meszaros, xUnit Test Patterns): the two windows, the means and the maxima kept apart, a bucket drawn at its middle, a row with no number left out.
import {describe, expect, test} from 'vitest';
import {
  DAILY_DAYS,
  HOURLY_DAYS,
  deriveGridHistory,
  gridWindows,
  outsideStart,
  outsideTrace,
  seriesIds,
} from '../../../../src/features/quebec-grid/history.ts';
import {quebecGridIds, quebecGridSeries} from '../../../../src/providers/quebec-grid.ts';
import {DAY, HOUR, NOW, historyOf} from './support.ts';

describe('the windows', () => {
  test('ask for the demand, the five sources and the four neighbours, never the sensors of the feeds', () => {
    const ids = seriesIds();
    expect(ids).toHaveLength(10);
    expect(ids[0]).toBe(quebecGridSeries().demand);
    expect(ids.every(id => quebecGridIds().includes(id))).toBe(true);
    expect(new Set(ids).size).toBe(10);
  });

  test('are a month of hours and a year of days, each with the mean and the greatest value', () => {
    const {hour30, day365} = gridWindows(NOW);
    expect([hour30.period, day365.period]).toEqual(['hour', 'day']);
    expect(hour30.types).toEqual(['mean', 'max']);
    expect(day365.types).toEqual(['mean', 'max']);
    expect(hour30.ids).toEqual(seriesIds());
    // a start that is stable through the hour, so the cache's memo answers every item of the page
    expect(NOW - hour30.start.getTime()).toBeLessThanOrEqual(HOURLY_DAYS * DAY + 2 * HOUR);
    expect(NOW - hour30.start.getTime()).toBeGreaterThanOrEqual(HOURLY_DAYS * DAY);
    expect(NOW - day365.start.getTime()).toBeGreaterThanOrEqual(DAILY_DAYS * DAY);
  });

  test('ask for the weather over the last two days', () => {
    expect(NOW - outsideStart(NOW).getTime()).toBeGreaterThanOrEqual(2 * DAY);
    expect(NOW - outsideStart(NOW).getTime()).toBeLessThan(2 * DAY + 2 * HOUR);
  });
});

describe('what the replies make', () => {
  const demand = quebecGridSeries().demand;
  const hydro = quebecGridSeries().sources.hydro;
  const START = Date.parse('2026-12-12T05:00:00Z');

  test('are points at the middle of their bucket in MW (the recorder answers in kW), the means for the series and the maxima for the peaks', () => {
    const data = deriveGridHistory(
      {
        hour30: {
          [demand]: [
            {start: START, end: START + HOUR, mean: 21_000_000, max: 21_500_000},
            {start: START + HOUR, end: START + 2 * HOUR, mean: 22_000_000, max: 22_600_000},
          ],
          [hydro]: [{start: START, end: START + HOUR, mean: 20_000_000, max: 20_100_000}],
        },
        day365: {[demand]: [{start: START, end: START + DAY, mean: 21_500_000, max: 24_000_000}]},
      },
      NOW,
    );
    expect(data.at).toBe(NOW);
    expect(data.hourly.demand).toEqual([
      [START + HOUR / 2, 21000],
      [START + 1.5 * HOUR, 22000],
    ]);
    expect(data.hourly.sources.hydro).toEqual([[START + HOUR / 2, 20000]]);
    expect(data.hourly.sources.wind).toEqual([]);
    expect(data.daily.demand).toEqual([[START + DAY / 2, 21500]]);
    expect(data.peaks.hourly).toEqual([
      [START + HOUR / 2, 21500],
      [START + 1.5 * HOUR, 22600],
    ]);
    expect(data.peaks.daily).toEqual([[START + DAY / 2, 24000]]);
    expect(data.first).toBe(START);
  });

  test('leave out a row with no number, and have no first day for a house the recorder knows nothing of', () => {
    const data = deriveGridHistory(
      {hour30: {[demand]: [{start: START, end: START + HOUR, mean: null, max: null}]}, day365: {}},
      NOW,
    );
    expect(data.hourly.demand).toEqual([]);
    expect(data.first).toBeNull();
    expect(deriveGridHistory({hour30: {}, day365: {}}, NOW).peaks).toEqual({hourly: [], daily: []});
  });

  test('are the support house’s month and year', () => {
    const data = historyOf();
    expect(data.hourly.demand).toHaveLength(30 * 24);
    expect(data.daily.demand).toHaveLength(365);
  });
});

describe('the weather’s trace', () => {
  test('is the temperature of each point that has one, in order', () => {
    const point = (lastUpdated: number, attributes?: Record<string, unknown>) => ({
      state: 'cloudy',
      lastUpdated,
      lastChanged: lastUpdated,
      ...(attributes ? {attributes} : {}),
    });
    expect(
      outsideTrace([
        point(1, {temperature: -4}),
        point(2),
        point(3, {temperature: 'cold'}),
        point(4, {temperature: Number.NaN}),
        point(5, {temperature: -6.5}),
      ]),
    ).toEqual([
      [1, -4],
      [5, -6.5],
    ]);
  });
});
