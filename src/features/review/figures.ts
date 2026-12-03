// The household's own figures (spec 45, Review 16): `review.figures`, each a statistic with a way to sum a period up: its `total` (a meter's hourly differences,
// or a measurement's hourly means times an hour), its `mean`, `max` or `min` (of the hourly means, highs and lows), the `hours_above` a threshold (hours whose
// mean is above it), the `days_above` it (days with an hour whose high is above it) or its `runs` (the times its hourly high went above it after at least
// `gap_minutes` below: a run is a block of hours above, and blocks closer than the gap are one). Each also day by day, for its sheet, and the same days last year.
// Pattern: a pure model over the recorder's rows (Bernhardt, functional core), as appliances.ts: the sources from the config and the states, the reads, the
// replies in and a document out; a meter's hours are Review 3's (`hourlyDeltas`).
// Must not: import Lit or the DOM, read the clock (`now` is passed), call Home Assistant (the hub reads), or word anything (figure-words.ts does).
import type {FigureHow, OwnFigureSpec, ResolvedConfig} from '../../core/config.ts';
import {HOUR_MS} from '../../core/figures.ts';
import type {StatisticRow} from '../../core/ha.ts';
import type {HassEntities} from '../../core/hass.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {textAttributeOf} from '../../core/states.ts';
import {hourlyDeltas, type PeriodWindow} from './core.ts';
import type {StatisticsRead} from './model.ts';

/** The units Home Assistant converts to the kW and kWh the API client asks power and energy in. */
const POWER_UNITS = new Set(['mW', 'W', 'kW', 'MW', 'GW', 'TW', 'BTU/h']);
const ENERGY_UNITS = new Set(['Wh', 'kWh', 'MWh', 'GWh', 'MJ', 'GJ', 'cal', 'kcal', 'Mcal', 'Gcal']);
const TEMPERATURE_UNITS = new Set(['°C', '°F', 'K']);

/** One of the household's figures as this house has it: its spec, the unit its rows arrive in, and whether the sensor keeps long-term statistics. */
export interface FigureSource {
  spec: OwnFigureSpec;
  unit: string | null;
  /** False for a sensor the house has with no state class: the recorder keeps no statistics of it. */
  statistics: boolean;
}

/** The unit a statistic's rows arrive in: power in kW, energy in kWh, a temperature in °C (the units the API client asks), else the sensor's own. */
export function rowUnitOf(unit: string | null): string | null {
  if (unit === null) return null;
  if (POWER_UNITS.has(unit)) return 'kW';
  if (ENERGY_UNITS.has(unit)) return 'kWh';
  if (TEMPERATURE_UNITS.has(unit)) return '°C';
  return unit;
}

/** The household's figures in this house, in the config's order. */
export function figureSources(config: Pick<ResolvedConfig, 'review'>, states: HassEntities): FigureSource[] {
  return config.review.figures.map(spec => {
    const state = states[spec.statistic];
    return {
      spec,
      unit: rowUnitOf(textAttributeOf(states, spec.statistic, 'unit_of_measurement')),
      statistics: !state || typeof state.attributes.state_class === 'string',
    };
  });
}

/** What the figures ask: the period's hours and the same hours last year, from the hour before each (a meter's first difference). */
export function figureReads(
  sources: readonly FigureSource[],
  window: Pick<PeriodWindow, 'start' | 'end'>,
  lastYear: Pick<PeriodWindow, 'start' | 'end'>,
): {now: StatisticsRead; lastYear: StatisticsRead} | null {
  const ids = [...new Set(sources.filter(s => s.statistics).map(s => s.spec.statistic))];
  if (ids.length === 0) return null;
  const read = (w: Pick<PeriodWindow, 'start' | 'end'>): StatisticsRead => ({
    ids,
    period: 'hour',
    start: w.start - HOUR_MS,
    end: w.end,
    types: ['sum', 'mean', 'min', 'max'],
  });
  return {now: read(window), lastYear: read(lastYear)};
}

/** A figure's period: its value (null when nothing was read), each day's, and the unit both are in (a total of a measurement takes the hour: kW → kWh). */
export interface FigurePeriod {
  value: number | null;
  daily: {day: string; value: number | null}[];
  unit: string | null;
}

/** A figure of the Review: its source, the period's, and the same days last year's (null when nothing was read then). */
export interface ReviewFigure {
  source: FigureSource;
  now: FigurePeriod | null;
  lastYear: FigurePeriod | null;
}

type Reply = Readonly<Record<string, readonly StatisticRow[]>>;
type Zone = Pick<Formatters, 'dayParts'>;

const known = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
const high = (row: StatisticRow) => (known(row.max) ? row.max : row.mean);
const low = (row: StatisticRow) => (known(row.min) ? row.min : row.mean);

/** The unit of a figure's value: a total of a measurement is per hour (kW → kWh, else "·h"); a count has none. */
export function valueUnit(how: FigureHow, unit: string | null, meter: boolean): string | null {
  if (how === 'hours_above' || how === 'days_above' || how === 'runs') return null;
  if (how !== 'total' || meter || unit === null) return unit;
  return unit === 'kW' ? 'kWh' : `${unit}·h`;
}

/** The blocks of hours above the threshold, each its first hour; blocks less than `gap` apart are one. */
export function runsOf(rows: readonly StatisticRow[], threshold: number, gapMinutes: number): number[] {
  const starts: number[] = [];
  let lastAboveEnd: number | null = null;
  for (const row of [...rows].sort((a, b) => a.start - b.start)) {
    const top = high(row);
    if (!known(top) || top <= threshold) continue;
    if (lastAboveEnd === null || row.start - lastAboveEnd >= gapMinutes * 60_000) starts.push(row.start);
    lastAboveEnd = row.end;
  }
  return starts;
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

/** One way of summing up rows (`hours`: their starts in the window, for a meter's differences); null when they have nothing to say. */
function summed(
  how: FigureHow,
  rows: readonly StatisticRow[],
  spec: OwnFigureSpec,
  meter: Map<number, number> | null,
  zone: Zone,
): number | null {
  const threshold = spec.threshold ?? 0;
  switch (how) {
    case 'total': {
      if (meter) {
        const values = rows.map(row => meter.get(row.start)).filter(known);
        return values.length ? sum(values) : null;
      }
      const means = rows.flatMap(row => (known(row.mean) ? [row.mean * ((row.end - row.start) / HOUR_MS)] : []));
      return means.length ? sum(means) : null;
    }
    case 'mean': {
      const means = rows.map(row => row.mean).filter(known);
      return means.length ? sum(means) / means.length : null;
    }
    case 'max': {
      const highs = rows.map(high).filter(known);
      return highs.length ? Math.max(...highs) : null;
    }
    case 'min': {
      const lows = rows.map(low).filter(known);
      return lows.length ? Math.min(...lows) : null;
    }
    case 'hours_above': {
      const means = rows.map(row => row.mean).filter(known);
      return means.length ? means.filter(mean => mean > threshold).length : null;
    }
    case 'days_above': {
      if (!rows.some(row => known(high(row)))) return null;
      return new Set(rows.filter(row => (high(row) ?? -Infinity) > threshold).map(row => zone.dayParts(row.start).day))
        .size;
    }
    case 'runs':
      return rows.some(row => known(high(row))) ? runsOf(rows, threshold, spec.gapMinutes).length : null;
  }
}

/** Every hour of a window (a year's window lists its days, and a figure is read by the hour). */
const hoursOf = ({start, end}: Pick<PeriodWindow, 'start' | 'end'>): number[] => {
  const out: number[] = [];
  for (let at = Math.ceil(start / HOUR_MS) * HOUR_MS; at < end; at += HOUR_MS) out.push(at);
  return out;
};

/** A figure's period from the reply: the window's hours, then each of its days. */
export function figurePeriod(
  source: FigureSource,
  reply: Reply,
  window: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  zone: Zone,
): FigurePeriod | null {
  const {spec} = source;
  const all = reply[spec.statistic] ?? [];
  const rows = all.filter(row => row.start >= window.start && row.start < window.end);
  // a meter (a sum the recorder keeps) counts its differences; a measurement its means
  const isMeter = all.some(row => known(row.sum));
  const meter = isMeter ? hourlyDeltas(all, hoursOf(window), null).perHour : null;
  const value = summed(spec.how, rows, spec, meter, zone);
  if (value === null) return null;
  const byDay = new Map<string, StatisticRow[]>(window.days.map(day => [day, []]));
  for (const row of rows) byDay.get(zone.dayParts(row.start).day)?.push(row);
  // a run is counted on the day it starts
  const runs = spec.how === 'runs' ? runsOf(rows, spec.threshold ?? 0, spec.gapMinutes) : [];
  const daily = [...byDay].map(([day, own]) => ({
    day,
    value:
      spec.how === 'runs'
        ? own.length
          ? runs.filter(start => zone.dayParts(start).day === day).length
          : null
        : summed(spec.how, own, spec, meter, zone),
  }));
  return {value, daily, unit: valueUnit(spec.how, source.unit, isMeter)};
}

/** Every figure of the period and of the same days last year, from the replies of `figureReads` (a sensor with no statistics reads nothing). */
export function reviewFigures(
  sources: readonly FigureSource[],
  replies: {now: Reply; lastYear: Reply},
  window: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  lastYear: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  zone: Zone,
): ReviewFigure[] {
  return sources.map(source => ({
    source,
    now: source.statistics ? figurePeriod(source, replies.now, window, zone) : null,
    lastYear: source.statistics ? figurePeriod(source, replies.lastYear, lastYear, zone) : null,
  }));
}
