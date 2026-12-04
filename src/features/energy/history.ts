// Energy's history as pure functions: the windows it asks, the daily split, the totals of 30 days and 12 months, and the water heater's cycles.
// Pattern: functional core (Bernhardt, Boundaries), the data half of a humble object (Meszaros); each rule is a block of the legacy `derive`
// (deleted in #241), copied and named. What other readers need too (the hourly flow, the meter's totals, the water heater's day) is in
// src/providers/power-history.ts (ADR 0028); here is what only Energy reads. kWh; a day's key is the local day of the row's noon.
// Since spec 37 it also judges yesterday's anomaly notes (notes.ts), over two more windows (the outdoor temperature's and the rate's daily means, shared with Climate) and the challenge sensor's history.
// Must not: call the API client or the cache, word anything a person reads, or read the clock or the zone (`now` and the formats are passed in).
import type {ResolvedConfig} from '../../core/config.ts';
import {DAY_MS, MINUTE_MS} from '../../core/figures.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {challengeDays, challengeHistoryStart, challengeRateWindow} from '../../providers/hilo.ts';
import {
  dailyChanges,
  dailyPowerWindow,
  dayKeys,
  FLOW_GROUPS,
  flowIds,
  flowParts,
  hourlyFlow,
  hoursOfDay,
  meterTotals,
  NOON_MS,
  powerWindows,
  restOf,
  sum,
  waterDay,
  type DayKeys,
  type FlowIds,
  type FlowRow,
  type MeterTotals,
  type Point,
  type PowerWindows,
  type StatisticsWindow,
  type StatsReply,
} from '../../providers/power-history.ts';
import {dailyMeans, outdoorDailyWindow} from '../../providers/reference-days.ts';
import type {HistoryPoint} from '../../core/ha.ts';
import type {HassEntities} from '../../core/hass.ts';
import {energyNotes, measuredByAll, measuredDays, type AnomalyNote} from './notes.ts';

/**
 * The seven windows Energy asks: the four every reader of the power history shares, the 400 days of daily power its detail ranges over, and the anomaly notes' two
 * (spec 37): the outdoor temperature's daily means and the rate's daily maximum. Those two ask nothing (no id) when the notes are off or the house lacks the sensor.
 */
export interface EnergyWindows extends PowerWindows {
  day400: StatisticsWindow;
  outdoor33: StatisticsWindow;
  challenge33: StatisticsWindow;
}

/** Whether the house has an entity (the kit's `Present`); every named entity counts when left out. */
type Has = (id: string | null) => boolean;
const named: Has = id => !!id;

/** The ids of a window only when the notes are on and the house has them. */
const noted = (window: StatisticsWindow, on: boolean, present: Has): StatisticsWindow => ({
  ...window,
  ids: on ? window.ids.filter(id => present(id)) : [],
});

export function energyWindows(
  now: number,
  config: Pick<ResolvedConfig, 'entities' | 'rooms' | 'anomalyNotes'>,
  fmt: Pick<Formatters, 'hourNow'>,
  present: Has = named,
): EnergyWindows {
  return {
    ...powerWindows(now, config, fmt),
    day400: dailyPowerWindow(now, config),
    outdoor33: noted(outdoorDailyWindow(now, config), config.anomalyNotes, present),
    challenge33: noted(challengeRateWindow(now, config), config.anomalyNotes, present),
  };
}

/** The state history Energy reads: the challenge sensor's, for the anomaly notes' challenge days; nothing without notes or without Hilo. */
export function energyHistories(
  now: number,
  config: Pick<ResolvedConfig, 'entities' | 'anomalyNotes'>,
  _fmt: unknown,
  present: Has = named,
): {challenge: {start: Date; ids: string[]}} {
  const {defi} = config.entities;
  return {
    challenge: {start: challengeHistoryStart(now), ids: config.anomalyNotes && defi && present(defi) ? [defi] : []},
  };
}

/** One day's energy by use, in kWh: the heating, the water heater, the charger, the rest of the home, the grid, and each room's own heating. */
export interface DailyRow {
  day: string;
  heat: number;
  wh: number;
  ev: number;
  rest: number;
  total: number;
  rooms: number[];
}

/** The four uses a day splits into, in the order of `groupTotals`: the shared provider's, so the Review splits the same way. */
export const GROUPS = FLOW_GROUPS;

/** The months' totals by use. */
export type MonthSplit = Record<(typeof GROUPS)[number], number>;

/**
 * The daily kWh: each day's mean kW times its hours, and for today only the hours so far. The grid's days are the days (a day with no grid
 * mean is not one); a sensor with no row for a day counts for nothing, and the rest never goes below zero.
 */
export function dailyTotals(
  stats: StatsReply,
  ids: FlowIds,
  keys: Pick<DayKeys, 'today' | 'hoursToday'>,
  isoDay: Formatters['isoDay'],
): DailyRow[] {
  return flowParts(stats, ids).map(({start, grid, wh: whKw, ev: evKw, heat: heatKw, rooms}) => {
    const day = isoDay(start + NOON_MS);
    const hours = hoursOfDay(day, keys);
    const wh = whKw * hours;
    const ev = evKw * hours;
    const heat = heatKw * hours;
    const total = grid * hours;
    return {day, heat, wh, ev, rest: restOf(total, wh, ev, heat), total, rooms: rooms.map(kw => kw * hours)};
  });
}

/** The heating, the water heater, the charger and the rest over the last `days` days: `[heat, wh, ev, rest]`. */
export function groupTotals(daily: readonly DailyRow[], days = 30): number[] {
  const last = daily.slice(-days);
  return GROUPS.map(group => sum(last.map(row => row[group])));
}

/** Each of the `rooms` rooms' own heating over the last `days` days, in the rooms' order. */
export function roomTotals(daily: readonly DailyRow[], rooms: number, days = 30): number[] {
  const last = daily.slice(-days);
  return Array.from({length: rooms}, (_, index) => sum(last.map(row => row.rooms[index])));
}

/** The last twelve months the days reach, by use, as `[2026-11, split]` in order. */
export function monthlyTotals(daily: readonly DailyRow[]): [string, MonthSplit][] {
  const months: Record<string, MonthSplit> = {};
  for (const row of daily) {
    const month = (months[row.day.slice(0, 7)] ??= {heat: 0, wh: 0, ev: 0, rest: 0});
    for (const group of GROUPS) month[group] += row[group];
  }
  return Object.entries(months).sort().slice(-12);
}

/** The power a water heater reads when it heats: the legacy `renderWater`'s threshold, in kW. */
export const HEATING_KW = 0.2;
/** Two readings this close, both heating, are one cycle: the gap between five-minute means. */
export const CYCLE_GAP_MS = 5 * MINUTE_MS;
/** Five-minute means of kW: twelve to the hour, so their sum over twelve is kWh. */
const MEANS_PER_HOUR = 12;

/** Of the last 24 hours of the water heater's power in five-minute means: its kWh, and its heating cycles (a run above `HEATING_KW`, joined across gaps up to `CYCLE_GAP_MS`). */
export function waterCycles(power: readonly Point[], now: number): {kwh24: number; cycles: number} {
  const points = power.filter(([t]) => t >= now - DAY_MS);
  let cycles = 0;
  points.forEach(([t, kw], index) => {
    const before = points[index - 1];
    if (kw > HEATING_KW && !(before && before[1] > HEATING_KW && t - before[0] <= CYCLE_GAP_MS)) cycles++;
  });
  return {kwh24: sum(points.map(([, kw]) => kw)) / MEANS_PER_HOUR, cycles};
}

/** The water heater's daily kWh as `[day key, kWh]` for the last 14 days before today. */
export function waterDaily(
  meter: StatsReply,
  id: string | null,
  todayKey: string,
  isoDay: Formatters['isoDay'],
): [string, number][] {
  return dailyChanges(meter, id, isoDay)
    .filter(([key]) => key !== todayKey)
    .slice(-14);
}

/** The recorder's reply to each window. */
export type EnergyReplies = Record<keyof EnergyWindows, StatsReply>;

/** What the energy card and its detail read: nothing else is kept of the replies. */
export interface EnergyHistoryData {
  /** When the replies were derived, in milliseconds. */
  at: number;
  flow: FlowRow[];
  daily: DailyRow[];
  g30: number[];
  room30: number[];
  monthly: [string, MonthSplit][];
  totals: MeterTotals;
  wh24: {t: Point[]; p: Point[]};
  wh14: [string, number][];
  /** Yesterday's anomaly notes (spec 37), judged once per load; none on a usual day. */
  notes: AnomalyNote[];
}

/** What a derivation reads besides the replies (the kit's `LoadContext`): the challenge sensor's history and the states, for the reward rate. */
export interface EnergyContext {
  histories: Readonly<Record<string, Readonly<Record<string, readonly HistoryPoint[]>>>>;
  states: HassEntities;
}

/** Yesterday's anomaly notes from the replies: none when the notes are off. */
function notesOf(
  replies: EnergyReplies,
  config: ResolvedConfig,
  daily: readonly DailyRow[],
  keys: DayKeys,
  isoDay: Formatters['isoDay'],
  {histories, states}: EnergyContext,
): AnomalyNote[] {
  if (!config.anomalyNotes) return [];
  const ids = flowIds(config);
  const measured = (id: string | null) => measuredDays(replies.day400, id, isoDay);
  const rooms = ids.rooms.map(measured);
  return energyNotes(
    daily,
    keys,
    {water: !!ids.waterHeater, heating: ids.rooms.length > 0, outdoor: !!config.entities.outT},
    {
      measured: {
        wh: measured(ids.waterHeater),
        heat: measuredByAll(rooms),
        // the rest is the grid less every metered load, so a day is measured when each of them was
        rest: measuredByAll(
          [ids.grid, ids.waterHeater, ids.ev]
            .filter(id => !!id)
            .map(measured)
            .concat(rooms),
        ),
      },
      outdoor: dailyMeans(replies.outdoor33, config.entities.outT, isoDay),
      challenge: challengeDays(replies.challenge33, histories.challenge ?? {}, states, config, isoDay),
    },
  );
}

/** The slices of the windows' replies, as the legacy `derive` made them. */
export function deriveEnergyHistory(
  replies: EnergyReplies,
  config: ResolvedConfig,
  now: number,
  fmt: Pick<Formatters, 'isoDay' | 'hourNow'>,
  context: EnergyContext = {histories: {}, states: {}},
): EnergyHistoryData {
  const {energy, whE, whT, whP} = config.entities;
  const ids = flowIds(config);
  const keys = dayKeys(now, fmt);
  const daily = dailyTotals(replies.day400, ids, keys, fmt.isoDay);
  return {
    at: now,
    flow: hourlyFlow(replies.hour7, ids),
    daily,
    g30: groupTotals(daily),
    room30: roomTotals(daily, ids.rooms.length),
    monthly: monthlyTotals(daily),
    totals: meterTotals(replies.meter33, replies.today, {energy}, keys, fmt.isoDay),
    wh24: waterDay(replies.fiveMin25h, {temperature: whT, power: whP}),
    wh14: waterDaily(replies.meter33, whE, keys.today, fmt.isoDay),
    notes: notesOf(replies, config, daily, keys, fmt.isoDay, context),
  };
}
