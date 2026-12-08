// energyModel: the live power, Hilo, the water heater and the loaded history in, every text, figure and shape the Energy detail, the two cards and the phone's tiles place out.
// Pattern: a pure view-model function, a humble object's other half (Meszaros, Fowler): it reads no clock, no `hass` and no store, words every message through
// `deps.t` and every number through `deps.fmt`, and delegates the two drawings to the pure geometry of flow-layout.ts and water-chart.ts. Each rule is the legacy
// panel's own (`renderEnergy`, `renderWater`, `renderHilo`, `renderEnergyTiles` and, in #240, `energySheet` and `sankeyData`, deleted; `energySummary`, deleted in #241); the detail's blocks and the donut included.
// Must not: import the DOM, Lit or the shell, read the clock, or hold text the household reads (a catalog key says it).
import type {MessageKey} from '../../core/i18n/en.ts';
import {fixedOr, money, power, temperatureFigure, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {HiloTier} from '../../providers/hilo.ts';
import {sum} from '../../providers/power-history.ts';
import type {Names} from '../../core/i18n/names.ts';
import {roomName} from '../../core/i18n/room-name.ts';
import type {RangeTab} from '../../ui/range-tabs.ts';
import type {AskAboutKind, AskAboutRange} from '../../ui/events.ts';
import {emptyChartText} from '../../ui/chart-notice.ts';
import {reading, type Reading} from '../../ui/reading.ts';
import {RANGES} from '../../ui/ranges.ts';
import {
  COLUMN,
  ENERGY_RANGES,
  hoursOfToday,
  mainRows,
  middleOf,
  stackOf,
  type EnergyRange,
  type MainRows,
} from './charts.ts';
import {flowLayout, LIVE_KW, type FlowGeometry} from './flow-layout.ts';
import {
  GROUPS,
  groupTotals,
  roomTotals,
  waterCycles,
  type DailyRow,
  type EnergyHistoryData,
  type MonthSplit,
} from './history.ts';
import {detailNotes, type AnomalyNote, type NoteSeries} from './notes.ts';
import {RING_KEYS, type RingKey, type RingReading} from './rings.ts';
import {fractionOf, ringsLayout, type RingsGeometry} from './rings-layout.ts';
import type {EnergyInputs} from './inputs.ts';
import {sankeyLayout, type GroupKey, type SankeyGeometry} from './sankey-layout.ts';
import {waterChartGeometry, type WaterChartGeometry} from './water-chart.ts';

/** A tier's name and its short form, in running text ("Low tier", "low rate"), by tier. */
const TIER_WORDS: Record<HiloTier, {name: MessageKey; short: MessageKey}> = {
  low: {name: 'energy.tier.low', short: 'energy.rate.low'},
  medium: {name: 'energy.tier.medium', short: 'energy.rate.medium'},
  challenge: {name: 'energy.tier.challenge', short: 'energy.rate.challenge'},
  current: {name: 'energy.tier.current', short: 'energy.rate.current'},
  unknown: {name: 'energy.tier.unknown', short: 'energy.rate.unknown'},
};

/** The phases Hilo's challenge sensor reports that the catalog words; any other state is shown as the sensor says it. */
const PHASE_WORDS: ReadonlyMap<string, MessageKey> = new Map([
  ['appreciation', 'energy.phase.appreciation'],
  ['pre_heat', 'energy.phase.preHeat'],
  ['reduction', 'energy.phase.reduction'],
  ['recovery', 'energy.phase.recovery'],
]);

/** The legend of the water heater's chart: a swatch kind and its label, in order. */
const LEGEND: readonly {kind: 'line' | 'bars'; label: MessageKey}[] = [
  {kind: 'line', label: 'energy.water.temperature'},
  {kind: 'bars', label: 'energy.water.power'},
];

/** The range tabs' words: the kit's for the four it has (the last 24 hours is the kit's Day), Energy's own `Today` (since midnight). */
const RANGE_WORDS: Record<EnergyRange, MessageKey> = {
  now: RANGES.day.tabKey,
  today: 'energy.today',
  week: RANGES.week.tabKey,
  month: RANGES.month.tabKey,
  year: RANGES.year.tabKey,
};

/** The four uses' words, by key: the legend, the donut's table and the Sankey's nodes say them. */
const GROUP_WORDS: Record<GroupKey, MessageKey> = {
  heat: 'energy.tile.heat',
  wh: 'energy.tile.water',
  ev: 'energy.tile.ev',
  rest: 'energy.flow.rest',
};

/** How many of the history's last days each range sums: the days the Sankey and the donut draw (the history reaches 400 days back). */
const PERIOD_DAYS: Record<EnergyRange, number> = {now: 1, today: 1, week: 7, month: 30, year: 365};

/**
 * What the cards that sum the history draw for the tab's one range: the Sankey's period (`live` for Now, else that many days) and the donut's
 * (Now draws today's, the one day). The hours chart needs none: `mainRows` draws today's hours for Now, as for Today.
 */
export interface Periods {
  sankey: 'live' | number;
  donut: number;
}

export const periodsOf = (range: EnergyRange): Periods => ({
  sankey: range === 'now' ? 'live' : PERIOD_DAYS[range],
  donut: PERIOD_DAYS[range],
});

/** A month's heating over this many kWh is worth naming as the peak, (the legacy `energyMain`'s own). */
const HEATING_PEAK_KWH = 50;

/** The unit symbols the tiles write small after a figure; words ("kW · HOME") are catalog keys. */
const UNIT = {kwh: 'kWh', degrees: '°', cents: '¢', centsPerKwh: '¢/kWh', dollars: '$'} as const;

export interface EnergyModelDeps {
  /** The instant the model is read at, in milliseconds: the water heater's 24 hours end here. */
  now: number;
  t: Translate;
  fmt: Formatters;
  /** A room's name is the resolver's, in the profile's language (`store.names` and `store.language`). */
  names: Names;
  language: string;
  /** The tab's one range (now when absent), which every card of the detail follows: the pane keeps it for the panel's life. */
  range?: EnergyRange;
  /** Why the history did not load (`EnergyHistory.error`); null or absent when it did. */
  error?: string | null;
}

/** A tile of the Hilo card: a reading with its label and a line under it (empty when there is none). */
export interface EnergyTile extends Reading {
  label: string;
  sub: string;
}

/** A tile of the phone's Energy tab, which opens its card in a sheet. */
export interface PhoneTile extends EnergyTile {
  key: 'water' | 'hilo';
  /** The water heater is heating. */
  on: boolean;
}

/** A use, by its key (which names its colour token) and its word. */
export interface LegendItem {
  key: GroupKey;
  name: string;
}

/** What the Sankey block draws: the live flow, the ribbons of a period, or the line it says when there is nothing to draw. */
export type SankeyBody =
  {kind: 'flow'; flow: FlowGeometry} | {kind: 'ribbons'; geometry: SankeyGeometry} | {kind: 'empty'; text: string};

/** A row of the donut's table: a use, its energy and share of the 30 days, already written. */
export interface DonutRow extends LegendItem {
  kwh: string;
  share: string;
}

/** What stands in a card's place when its range holds no history yet: the one sentence, in place of axes, a donut or tiles of 0 kWh; null when the card draws. */
export type Notice = string | null;

export interface EnergyDetailView {
  title: string;
  /** The same sentence as the pane's. */
  sub: string;
  /** "History didn't load: …"; null when it did. */
  error: string | null;
  /** The range tabs, now to year. */
  ranges: RangeTab<EnergyRange>[];
  /** The house's energy meter, which the sheet's Ask about names (spec 36), and the range it asks over (none for Now); null without a meter. */
  ask: {entity: string; range: AskAboutRange | undefined} | null;
  /** Now: the live flow is the whole detail, and the history's cards (the hours, the donut) are for the other ranges. */
  live: boolean;
  main: {title: string; caption: string; legend: LegendItem[]; notice: Notice};
  sankey: {title: string; note: string; body: SankeyBody};
  /** Yesterday's anomaly notes of the heating and the rest of the home (spec 37), the furthest from usual first, two at most; none on a usual day or before the history loads. */
  notes: string[];
  donut: {
    title: string;
    hint: string;
    note: string;
    parts: (LegendItem & {kwh: number})[];
    rows: DonutRow[];
    notice: Notice;
  };
}

export interface EnergyViewModel {
  /** The pane's sub-line: "Grid supplying 2.30 kW · room heating 1.10 kW · Hilo low rate". */
  summary: string;
  water: {
    present: boolean;
    title: string;
    name: string;
    temperature: Reading;
    state: {heating: boolean; text: string};
    /** Null before the history loads, and when the day holds neither a line nor a bar. */
    chart: WaterChartGeometry | null;
    /** Empty before the history loads. */
    legend: {kind: 'line' | 'bars'; label: string}[];
    /** "Last 24 hours: 3.2 kWh over 2 heating cycles. 14-day average: 4.1 kWh a day."; null before the history loads. */
    line: string | null;
    /** What the sheet's Ask about names (spec 36): the heater's energy meter, else its power; null with neither. */
    ask: {entity: string; kind: AskAboutKind} | null;
    /** Yesterday's anomaly note, "Used 3.1 kWh more than usual yesterday."; null on a usual day and before the history loads. */
    note: string | null;
    /** The sheet's On and Off, for a water heater with a switch: its entity, whether it is on, and the row's words; null without one. */
    switch: {id: string; on: boolean; enabled: boolean; heading: string; line: string; label: string} | null;
  };
  hilo: {
    present: boolean;
    title: string;
    challenge: string;
    rate: Reading;
    tier: {text: string; ok: boolean};
    /** Medium, Reward, Rewards. */
    tiles: EnergyTile[];
  };
  /** The phone's tiles, for the sections the house has: the water heater, then Hilo. */
  tiles: PhoneTile[];
  detail: EnergyDetailView;
  rings: RingsView;
}

/** A ring's row: the use's word, its kWh so far, the sentence of its goal, and the short figure the tile shows (the percentage, or the kWh when there is none). */
export interface RingRow {
  key: RingKey;
  name: string;
  kwh: string;
  line: string;
  short: string;
}

/** The Today tile and its sheet (spec 38): the rings' geometry and their rows, worded. */
export interface RingsView {
  /** False for a house with none of the three uses: no tile and no sheet. */
  present: boolean;
  /** False before the history loads: the tracks alone and no row. */
  loaded: boolean;
  title: string;
  geometry: RingsGeometry | null;
  rows: RingRow[];
  /** The tile's line: "69% · 41% · 0%". */
  tile: string;
  /** The tile's accessible name: "Today, Room heating 69%, Water heating 41%, EV charging 0%". */
  label: string;
}

/** The sentence of each series' note, by direction: no word is glued to a figure in code. */
const NOTE_WORDS: Record<NoteSeries, {more: MessageKey; less: MessageKey}> = {
  water: {more: 'energy.note.water.more', less: 'energy.note.water.less'},
  heating: {more: 'energy.note.heating.more', less: 'energy.note.heating.less'},
  rest: {more: 'energy.note.rest.more', less: 'energy.note.rest.less'},
};

/** An anomaly note as the household reads it: the difference with one decimal under 10 kWh and none from 10 up (spec 37). */
export function noteText(note: AnomalyNote, {t, fmt}: Pick<EnergyModelDeps, 't' | 'fmt'>): string {
  const size = Math.abs(note.difference);
  const words = NOTE_WORDS[note.series];
  return t(note.difference > 0 ? words.more : words.less, {kwh: fmt.fixed(size, size < 10 ? 1 : 0)});
}

/** The sentence of one series' note in the loaded history; null when it has none or before the history loads. */
export function noteOf(
  history: EnergyHistoryData | null,
  series: NoteSeries,
  deps: Pick<EnergyModelDeps, 't' | 'fmt'>,
): string | null {
  const note = history?.notes.find(candidate => candidate.series === series);
  return note ? noteText(note, deps) : null;
}

/** What the challenge sensor says, in words: its phase when one is scheduled, else that none is (or that the sensor reads nothing). */
function challengeText(challenge: EnergyInputs['challenge'], t: Translate): string {
  if (!challenge) return t('energy.challenge.unknown');
  if (!challenge.active) return t('energy.challenge.none');
  const word = PHASE_WORDS.get(challenge.state);
  return t('energy.challenge.phase', {phase: word ? t(word) : challenge.state});
}

/** The water heater's last 24 hours and, when days are known, their average: two sentences, joined by a space. */
function waterLine(history: EnergyHistoryData, now: number, {t, fmt}: Pick<EnergyModelDeps, 't' | 'fmt'>): string {
  const {kwh24, cycles} = waterCycles(history.wh24.p, now);
  const days = history.wh14;
  const sentences = [t('energy.water.last24', {kwh: fmt.fixed(kwh24, 1), cycles})];
  if (days.length)
    sentences.push(
      t('energy.water.average', {
        days: days.length,
        kwh: fmt.fixed(sum(days.map(([, daily]) => daily)) / days.length, 1),
      }),
    );
  return sentences.join(' ');
}

type DetailDeps = Required<Pick<EnergyModelDeps, 'now' | 't' | 'fmt' | 'names' | 'language' | 'range'>>;

export const legendOf = (t: Translate): LegendItem[] => GROUPS.map(key => ({key, name: t(GROUP_WORDS[key])}));

/** The main chart's title, by the shape of the rows it draws. */
const MAIN_TITLES: Record<MainRows['range'], MessageKey> = {
  today: 'energy.detail.today',
  week: 'energy.detail.week',
  month: 'energy.detail.month',
  year: 'energy.detail.year',
};

/** The main chart's title and caption for a range: the busiest hour of the hours it draws, the 30 days' split, or the month the heating peaked in. */
function mainBlock(history: EnergyHistoryData | null, {now, t, fmt, range}: DetailDeps): EnergyDetailView['main'] {
  const legend = legendOf(t);
  if (!history) return {title: t('energy.detail.loading'), caption: '', legend, notice: null};
  const main = mainRows(range, history, {fmt, now});
  const title = t(MAIN_TITLES[main.range]);
  // no row to draw: the title and the one sentence, no caption, no legend and no axes
  if (!main.rows.length) return {title, caption: '', legend: [], notice: emptyChartText(t)};
  if (main.range === 'month') {
    const [heat, water, ev, rest] = history.g30.map(kwh => whole(fmt, kwh));
    const total = whole(fmt, sum(history.g30));
    return {
      title,
      caption: t('energy.detail.monthSum', {total, heat, water, ev, rest}),
      legend,
      notice: null,
    };
  }
  if (main.range === 'year') {
    const top = main.rows.reduce<[string, MonthSplit] | undefined>(
      (best, row) => (!best || row[1].heat > best[1].heat ? row : best),
      undefined,
    );
    return {
      title,
      caption:
        top && top[1].heat > HEATING_PEAK_KWH
          ? t('energy.detail.yearPeak', {month: fmt.month(middleOf(top[0]), 'long'), kwh: fmt.integer(top[1].heat)})
          : t('energy.detail.yearCaption'),
      legend,
      notice: null,
    };
  }
  const {rows} = main;
  // the bars stack each device's own column, so the tallest bar is the largest stack, not the grid's total (which the devices can outrun)
  const busiest = rows.reduce((best, row) => (stackOf(row) > stackOf(best) ? row : best), rows[0]);
  const day = main.range === 'week' ? `${fmt.weekday(busiest[0], 'short')} ` : '';
  const when = `${day}${fmt.time(busiest[0])}`;
  return {
    title,
    caption: t('energy.detail.busiest', {kwh: fmt.fixed(stackOf(busiest), 1), when}),
    legend,
    notice: null,
  };
}

/** What a period of the Sankey draws: the grid's total, the four uses in the order of `GROUPS`, the rooms' shares, the figure's format and the note. */
interface SankeyPeriod {
  total: number;
  uses: readonly number[];
  rooms: readonly number[];
  format: (kwh: number) => string;
  note: string;
}

/**
 * Today as the main chart draws it: the sum of today's hours (`hoursOfToday`), as one day's row; null when the chart has no hour today, and the
 * day's own row (a mean times the hours so far) or the meter's today answers as before. The hours are the finest reading of the same recorder
 * and the figure the bars show, so Where it went, the Sankey and the Totals' Today tile take them first and cannot contradict the chart.
 */
function todayFromHours(history: EnergyHistoryData, {now, fmt}: Pick<DetailDeps, 'now' | 'fmt'>): DailyRow | null {
  const rows = hoursOfToday(history, {fmt, now});
  if (!rows.length) return null;
  const [heat, wh, ev, rest] = [COLUMN.heat, COLUMN.wh, COLUMN.ev, COLUMN.rest].map(column =>
    sum(rows.map(row => row[column])),
  );
  // the rooms' own heating is only in the day's row, a mean times the hours so far: scaled to the hours' heating, so the rooms add up to the
  // heating they are drawn beside (the Sankey scales its rooms by the larger of the two)
  const day = fmt.isoDay(now);
  const own = history.daily.find(row => row.day === day)?.rooms ?? [];
  const ownSum = sum(own);
  const rooms = ownSum > 0 ? own.map(kwh => (kwh * heat) / ownSum) : own;
  return {day, heat, wh, ev, rest, total: heat + wh + ev + rest, rooms};
}

/** Devices summing over the meter's today by more than this many watt-hours are over it (the figures' own rounding, a tenth of a kWh). */
const METER_TOLERANCE_WH = 100;

/**
 * Whether today's devices (the hours the chart draws) sum to more than the meter read today, so the uses cards, whose figures are the devices',
 * and the Totals, whose are the meter's, are known to differ. A meter that read 0 today is under the devices too: the note explains the 0.0.
 */
function overMeterToday(history: EnergyHistoryData, deps: Pick<DetailDeps, 'now' | 'fmt'>): boolean {
  const hours = todayFromHours(history, deps);
  const meter = history.totals.today;
  return !!hours && Math.round((hours.total - meter) * 1000) > METER_TOLERANCE_WH;
}

/** The rows of the history's last `days` days; for a single day, today as the chart draws it, else the day's own row when it has one, else none. */
function daysOf(history: EnergyHistoryData, days: number, deps: Pick<DetailDeps, 'now' | 'fmt'>): DailyRow[] {
  const last = history.daily.slice(-days);
  if (days !== 1) return last;
  const hours = todayFromHours(history, deps);
  if (hours) return [hours];
  return last[0]?.day === deps.fmt.isoDay(deps.now) ? last : [];
}

/** The last `days` days' totals from the history; null when today is the period and has no row (the caller says "loading" before the history is in). */
function sankeyPeriod(days: number, history: EnergyHistoryData, rooms: number, deps: DetailDeps): SankeyPeriod | null {
  const {t, fmt} = deps;
  const rows = daysOf(history, days, deps);
  if (days === 1 && !rows.length) return null;
  const uses = groupTotals(rows, days);
  const total = sum(uses);
  const today = days === 1;
  return {
    total,
    uses,
    rooms: roomTotals(rows, rooms, days),
    format: kwh => (today ? `${fmt.fixed(kwh, 1)} kWh` : `${whole(fmt, kwh)} kWh`),
    note: today
      ? t('energy.sankey.noteToday', {kwh: fmt.fixed(total, 1)})
      : t('energy.sankey.noteDays', {days, kwh: whole(fmt, total)}),
  };
}

function sankeyBlock(
  inputs: EnergyInputs,
  history: EnergyHistoryData | null,
  flow: FlowGeometry,
  deps: DetailDeps,
): EnergyDetailView['sankey'] {
  const {t, names, language, range} = deps;
  const {power} = inputs;
  // an empty body says its one sentence and has no note: no reading from the grid (live), the history still loading, or no history yet
  const empty = (text: string) => block('', {kind: 'empty', text});
  const block = (note: string, body: SankeyBody) => ({title: t('energy.sankey.title'), note, body});
  const {sankey} = periodsOf(range);
  if (sankey === 'live') {
    // the live flow is the power flow's geometry; with no reading from the grid there is nothing to show
    return (power.grid ?? 0) > 0
      ? block(t('energy.sankey.noteNow'), {kind: 'flow', flow})
      : empty(t('common.noReading'));
  }
  if (!history) return empty(t('energy.detail.loading'));
  const period = sankeyPeriod(sankey, history, power.rooms.length, deps);
  if (!period || period.total <= 0) return empty(emptyChartText(t));
  const words = legendOf(t);
  const geometry = sankeyLayout(
    {
      total: period.total,
      groups: words.map(({key, name}, index) => ({
        key,
        name,
        color: `var(--c-${key})`,
        value: period.uses[index],
      })),
    },
    power.rooms.map((room, index) => ({
      name: roomName(room, {names, t, language}),
      value: period.rooms[index] ?? 0,
    })),
    {t, format: period.format},
  );
  return block(period.note, {kind: 'ribbons', geometry});
}

/** The range's period's split by use (today's for Now), as the donut's slices and its table's rows; none before the history. */
function donutBlock(history: EnergyHistoryData | null, deps: DetailDeps): EnergyDetailView['donut'] {
  const {t, fmt, range} = deps;
  const {donut: days} = periodsOf(range);
  const uses = history ? groupTotals(daysOf(history, days, deps), days) : [];
  const parts = history ? legendOf(t).map((use, index) => ({...use, kwh: uses[index]})) : [];
  const total = sum(parts.map(part => part.kwh));
  // a loaded history whose period holds nothing draws no donut of 0 kWh: the title and the one sentence
  if (history && total <= 0)
    return {title: t('energy.donut.title'), hint: '', note: '', parts: [], rows: [], notice: emptyChartText(t)};
  return {
    title: t('energy.donut.title'),
    hint: t('energy.donut.hint', {days}),
    note: history && days === 1 && overMeterToday(history, deps) ? t('energy.donut.overMeter') : '',
    notice: null,
    parts,
    rows: parts.map(({key, name, kwh}) => ({
      key,
      name,
      kwh: `${fmt.fixed(kwh, 1)} kWh`,
      share: t('energy.donut.percent', {n: total ? Math.round((kwh / total) * 100) : 0}),
    })),
  };
}

/** What a ring's goal says, by use: the car's goal is its typical charging day, and heating's absence of one is said as such. */
function goalLine(reading: RingReading, kwh: (n: number) => string, pct: string | null, t: Translate): string {
  const car = reading.key === 'ev';
  const {goal} = reading;
  switch (goal.kind) {
    case 'typical':
      return t(car ? 'energy.rings.charging' : 'energy.rings.typical', {pct: pct ?? '', kwh: kwh(goal.kwh)});
    case 'learning':
      return t(car ? 'energy.rings.learningCar' : 'energy.rings.learning', {needed: goal.needed});
    case 'none':
      return t(reading.key === 'heat' ? 'energy.rings.none.heat' : 'energy.rings.none');
  }
}

/**
 * The rings of the uses the house has (`has`: their sensors are in the states), worded: before the history (`readings` null) their tracks alone and no row; a house with none of the three, nothing.
 * The kWh have one decimal (none for 0), the percentage is whole and goes through the catalog's percent.
 */
export function ringsView(
  has: Record<RingKey, boolean>,
  readings: readonly RingReading[] | null,
  {t, fmt}: Pick<EnergyModelDeps, 't' | 'fmt'>,
): RingsView {
  const title = t('energy.rings.title');
  // the history reads every use the config names; the house shows those whose sensor it has
  const loaded = readings?.filter(reading => has[reading.key]) ?? null;
  const shown =
    loaded ?? RING_KEYS.filter(key => has[key]).map(key => ({key, today: 0, goal: {kind: 'none' as const}}));
  if (!shown.length) return {present: false, loaded: false, title, geometry: null, rows: [], tile: '', label: title};
  const figure = (n: number) => (n === 0 ? fmt.fixed(0, 0) : fmt.fixed(n, 1));
  const kwh = (n: number) => t('energy.rings.kwh', {kwh: figure(n)});
  const rows = (loaded ?? []).map((reading): RingRow => {
    const fraction = fractionOf(reading);
    const pct = fraction === null ? null : t('energy.rings.pct', {pct: Math.round(fraction * 100)});
    return {
      key: reading.key,
      name: t(GROUP_WORDS[reading.key]),
      kwh: kwh(reading.today),
      line: goalLine(reading, n => fmt.fixed(n, 1), pct, t),
      short: pct ?? kwh(reading.today),
    };
  });
  return {
    present: true,
    loaded: loaded !== null,
    title,
    geometry: ringsLayout(shown),
    rows,
    tile: rows.map(row => row.short).join(' · '),
    label: [title, ...rows.map(row => `${row.name} ${row.short}`)].join(', '),
  };
}

/** The range of Ask about for each of Energy's ranges (spec 36): Now has no period, Today is the day, and the others are the kit's own. */
export const ASK_RANGE: Readonly<Record<EnergyRange, AskAboutRange | undefined>> = {
  now: undefined,
  today: 'day',
  week: 'week',
  month: 'month',
  year: 'year',
};

export function energyModel(
  inputs: EnergyInputs,
  history: EnergyHistoryData | null,
  {now, t, fmt, names, language, error = null, range = 'now'}: EnergyModelDeps,
): EnergyViewModel {
  const {power: live, hilo, water} = inputs;
  const tier = TIER_WORDS[hilo.tier];
  const challenge = challengeText(inputs.challenge, t);
  // a water heater switched off is Off, whatever its power sensor still says
  const off = water.switch !== null && !water.switch.on;
  const heating = !off && (water.power ?? 0) > LIVE_KW;
  const cents = (rate: number | null): string | null => fixedOr(fmt, rate === null ? null : rate * 100, 2);
  const tank = temperatureFigure(fmt, water.temperature);
  const heatingText = t('energy.water.heating', {power: power(fmt, (water.power ?? 0) * 1000)});

  const flow = flowLayout(live, {
    t,
    fmt,
    waterTemperature: water.temperature,
    chargerStatus: inputs.wallbox.status,
  });
  const summary = t('energy.summary', {
    grid: power(fmt, live.grid === null ? null : live.grid * 1000),
    heat: power(fmt, live.heat * 1000),
    rate: t(tier.short),
  });
  const detail: DetailDeps = {now, t, fmt, names, language, range};

  const phone: PhoneTile[] = [
    ...(water.present
      ? [
          {
            key: 'water' as const,
            label: t('energy.water.title'),
            sub: off ? t('energy.water.off') : heating ? heatingText : t('energy.idle'),
            ...reading(t, tank, UNIT.degrees),
            on: heating,
          },
        ]
      : []),
    ...(inputs.hiloPresent
      ? [
          {
            key: 'hilo' as const,
            label: t('energy.hilo.title'),
            sub: t('energy.hiloTile', {tier: t(tier.name), challenge}),
            ...reading(t, cents(hilo.current), UNIT.cents),
            on: false,
          },
        ]
      : []),
  ];

  return {
    summary,
    water: {
      present: water.present,
      title: t('energy.water.title'),
      name: water.name,
      temperature: reading(t, tank, UNIT.degrees),
      state: {
        heating,
        text: off ? t('energy.water.off') : heating ? heatingText : t('energy.water.idle', {power: power(fmt, 0)}),
      },
      chart: history ? waterChartGeometry(history.wh24, now, {t, fmt}) : null,
      legend: history ? LEGEND.map(({kind, label}) => ({kind, label: t(label)})) : [],
      line: history ? waterLine(history, now, {t, fmt}) : null,
      ask: water.ask,
      note: noteOf(history, 'water', {t, fmt}),
      switch: water.switch
        ? {
            id: water.switch.id,
            on: water.switch.on,
            enabled: water.switch.available,
            heading: water.name || t('energy.water.title'),
            line: t(
              !water.switch.available
                ? 'energy.water.switchUnavailable'
                : water.switch.on
                  ? 'energy.water.switchOn'
                  : 'energy.water.switchOff',
            ),
            label: t('energy.water.switchLabel'),
          }
        : null,
    },
    hilo: {
      present: inputs.hiloPresent,
      title: t('energy.hilo.title'),
      challenge,
      rate: reading(t, cents(hilo.current), UNIT.centsPerKwh),
      tier: {text: t(tier.name), ok: hilo.tier === 'low'},
      tiles: [
        {label: t('energy.hilo.medium'), ...reading(t, cents(hilo.medium), UNIT.cents), sub: ''},
        {label: t('energy.hilo.reward'), ...reading(t, cents(hilo.reward), UNIT.cents), sub: ''},
        {
          label: t('energy.hilo.rewards'),
          ...reading(t, money(fmt, inputs.rewards, 'headline'), UNIT.dollars),
          sub: '',
        },
      ],
    },
    tiles: phone,
    detail: {
      title: t('energy.card.title'),
      sub: summary,
      error: error === null ? null : t('energy.historyFailed', {reason: error}),
      ranges: ENERGY_RANGES.map(key => ({range: key, label: t(RANGE_WORDS[key])})),
      ask: inputs.meter === null ? null : {entity: inputs.meter, range: ASK_RANGE[range]},
      live: range === 'now',
      main: mainBlock(history, detail),
      sankey: sankeyBlock(inputs, history, flow, detail),
      notes: history ? detailNotes(history.notes).map(note => noteText(note, {t, fmt})) : [],
      donut: donutBlock(history, detail),
    },
    rings: ringsView(inputs.rings, history?.rings ?? null, {t, fmt}),
  };
}
