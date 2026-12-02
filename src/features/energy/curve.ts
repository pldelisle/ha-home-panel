// energyCurve: the readings of the chart card for a range, as points of a curve and the energy they add up to: the last 24 hours, today's hours, the week's hours, the month's days or the year's months, in kWh.
// Pattern: a pure function over the history Energy already loaded (ADR 0028, "No new data"): the same rows `mainRows` draws as stacked bars, here as the one height of each (the four uses stacked), so the card and the sheet's chart say the same figures.
// Must not: import Lit or the DOM, read the clock (`now` is passed in) or the zone (the formatters are), ask the recorder for anything, or word a string.
import {DAY_MS, HOUR_MS} from '../../core/figures.ts';
import {noonOf, type Formatters} from '../../core/i18n/format.ts';
import {sum} from '../../providers/power-history.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';
import {hoursOfToday, middleOf, stackOf, type EnergyRange} from './charts.ts';
import type {EnergyHistoryData} from './history.ts';

/** What a range draws in the card: the points (an hour, a day or a month each, in kWh) and their sum. */
export interface EnergyCurve {
  points: CurvePoint[];
  kwh: number;
}

/** The readings of a range, from what the history derived; none before it has loaded. */
export function energyCurve(
  range: EnergyRange,
  history: Pick<EnergyHistoryData, 'flow' | 'daily' | 'monthly'> | null,
  {fmt, now}: {fmt: Pick<Formatters, 'isoDay'>; now: number},
): EnergyCurve {
  if (!history) return {points: [], kwh: 0};
  const points = ((): CurvePoint[] => {
    switch (range) {
      case 'now':
        return history.flow
          .filter(([start]) => start > now - DAY_MS - HOUR_MS && start <= now)
          .map(row => ({t: row[0], v: stackOf(row)}));
      case 'today':
        return hoursOfToday(history, {fmt, now}).map(row => ({t: row[0], v: stackOf(row)}));
      case 'week':
        return history.flow.map(row => ({t: row[0], v: stackOf(row)}));
      case 'month':
        return history.daily
          .slice(-30)
          .map(row => ({t: noonOf(row.day, fmt), v: row.heat + row.wh + row.ev + row.rest}));
      case 'year':
        return history.monthly.map(([month, split]) => ({
          t: middleOf(month),
          v: split.heat + split.wh + split.ev + split.rest,
        }));
    }
  })();
  return {points, kwh: sum(points.map(point => point.v))};
}
