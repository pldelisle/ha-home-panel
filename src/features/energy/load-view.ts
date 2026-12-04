// loadView: the words of a load's sheet (the water heater's, the charger's, the room heating's or the rest of the home's): its name, the range's title, how much it used over the range and the power it draws now.
// Pattern: a pure view-model function (Meszaros, the humble object's other half) over the history the pane loaded and the rows `mainRows` draws, so the sheet's number is the sum of the bars its chart draws and cannot say another figure.
// A sheet's ranges are the history's: Today, Week, Month and Year (the live flow has no bars of one load); a range the page holds as Now is read as Today. A range with no rows says the kit's one sentence in place of a chart.
// Must not: import Lit or the DOM, read the clock (`now` is passed in) or an entity, or hold a string the household reads (a catalog key says it).
import type {MessageKey} from '../../core/i18n/en.ts';
import {power, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {sum} from '../../providers/power-history.ts';
import {emptyChartText} from '../../ui/chart-notice.ts';
import type {RangeTab} from '../../ui/range-tabs.ts';
import {RANGES} from '../../ui/ranges.ts';
import {COLUMN, mainRows, type EnergyRange} from './charts.ts';
import {PERIOD_WORDS, type LoadId} from './dashboard.ts';
import type {EnergyHistoryData} from './history.ts';
import type {EnergyInputs} from './inputs.ts';
import {loadName, loadPower} from './loads.ts';
import {noteOf} from './model.ts';
import type {NoteSeries} from './notes.ts';

/** The anomaly note each load carries, on its tile and atop its sheet (spec 37): the charger's is never judged. */
export const LOAD_NOTES: Readonly<Record<LoadId, NoteSeries | null>> = {
  wh: 'water',
  ev: null,
  heat: 'heating',
  rest: 'rest',
};

/** The ranges a load's sheet offers, in the order of its tabs. */
export const LOAD_RANGES = ['today', 'week', 'month', 'year'] as const satisfies readonly EnergyRange[];
export type LoadRange = (typeof LOAD_RANGES)[number];

/** The range a load's sheet draws for the page's range: Now has no bars of one load, so it is Today. */
export const loadRangeOf = (range: EnergyRange): LoadRange => (range === 'now' ? 'today' : range);

/** The tabs' words: Energy's own Today, the kit's for the others. */
const TAB_WORDS: Record<LoadRange, MessageKey> = {
  today: 'energy.today',
  week: RANGES.week.tabKey,
  month: RANGES.month.tabKey,
  year: RANGES.year.tabKey,
};

/** The chart's title, by range: the same as the main chart's. */
const TITLES: Record<LoadRange, MessageKey> = {
  today: 'energy.detail.today',
  week: 'energy.detail.week',
  month: 'energy.detail.month',
  year: 'energy.detail.year',
};

export interface LoadView {
  /** The sheet's heading: the load's name. */
  name: string;
  /** The line under it: how much the load draws now. */
  sub: string;
  ranges: RangeTab<EnergyRange>[];
  /** The range the chart draws (Now is Today). */
  range: LoadRange;
  /** The chart's title ("Today, hour by hour"). */
  title: string;
  /** "17.7 kWh since midnight"; empty before the history. */
  caption: string;
  /** The one sentence a range with no history yet says in place of a chart; null when it draws or the history has not loaded. */
  notice: string | null;
  /** The history has loaded. */
  loaded: boolean;
  /** Yesterday's anomaly note of the load ("Used 3.1 kWh more than usual yesterday."); null on a usual day, for the charger, and before the history loads. */
  note: string | null;
}

export interface LoadViewDeps {
  now: number;
  t: Translate;
  fmt: Formatters;
}

/** A use's kWh in each row of the range's bars, summed. */
function used(
  history: EnergyHistoryData,
  id: LoadId,
  range: LoadRange,
  deps: Pick<LoadViewDeps, 'now' | 'fmt'>,
): {rows: number; kwh: number} {
  const main = mainRows(range, history, deps);
  switch (main.range) {
    case 'today':
    case 'week':
      return {rows: main.rows.length, kwh: sum(main.rows.map(row => row[COLUMN[id]]))};
    case 'month':
      return {rows: main.rows.length, kwh: sum(main.rows.map(row => row[id]))};
    case 'year':
      return {rows: main.rows.length, kwh: sum(main.rows.map(([, split]) => split[id]))};
  }
}

export function loadView(
  inputs: EnergyInputs,
  history: EnergyHistoryData | null,
  id: LoadId,
  range: EnergyRange,
  deps: LoadViewDeps,
): LoadView {
  const {t, fmt} = deps;
  const shown = loadRangeOf(range);
  const kw = loadPower(inputs, id);
  const sub = kw === null ? t('common.noReading') : t('energy.load.now', {power: power(fmt, kw * 1000)});
  const base = {
    name: loadName(id, t),
    sub,
    ranges: LOAD_RANGES.map(key => ({range: key, label: t(TAB_WORDS[key])})),
    range: shown,
    title: t(TITLES[shown]),
    note: LOAD_NOTES[id] ? noteOf(history, LOAD_NOTES[id], {t, fmt}) : null,
  };
  if (!history) return {...base, caption: '', notice: null, loaded: false};
  const {rows, kwh} = used(history, id, shown, deps);
  if (!rows) return {...base, caption: '', notice: emptyChartText(t), loaded: true};
  const figure = kwh >= 100 ? whole(fmt, kwh) : fmt.fixed(kwh, 1);
  return {
    ...base,
    caption: t('energy.load.sum', {kwh: figure, period: t(PERIOD_WORDS[shown])}),
    notice: null,
    loaded: true,
  };
}
