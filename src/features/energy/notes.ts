// Energy's anomaly notes (spec 37, ADR 0059): yesterday's kWh of the water heater, the heating and the rest of the home, each against its own thirty days, as notes or nothing.
// Pattern: functional core (Bernhardt, Boundaries) over the providers' `judgeDay` and the core's typical day, and Strategy (Gamma et al.) for the series: each judged use is a record (its daily value, the days it was measured,
// the days it may be compared with), so adding a series is adding a record, not a branch. It runs where the history is derived (`deriveEnergyHistory`), once per load, never in a render.
// Not judged, by the spec's rule: the car's charger (every charging day would be "more than usual") and the whole-house total (the sum of the others, which would repeat heating's note).
// Must not: read the clock (the day keys are passed in), call the cache, word anything (the model does), or judge today.
import type {Limits} from '../../core/typical.ts';
import {NOON_MS, rowsOf, type DayKeys, type StatsReply} from '../../providers/power-history.ts';
import {judgeDay, likeWeatherDays, MIN_LIKE_DAYS, type JudgeOptions} from '../../providers/reference-days.ts';

/** What a judgement reads of one of history.ts's daily rows (a `DailyRow`; history.ts imports this module, so the type is restated here): the day and each use's kWh. */
export interface DayRow {
  day: string;
  wh: number;
  heat: number;
  rest: number;
}

/** The uses a note can be about. */
export type NoteSeries = 'water' | 'heating' | 'rest';

/** A use that stood out yesterday: by how much (value − typical, kWh, signed) and its modified z-score, whose size orders two notes. */
export interface AnomalyNote {
  series: NoteSeries;
  difference: number;
  score: number;
}

/** The limits of an energy series: 1 kWh, 20 % of the typical day, a MAD never under 0.1 kWh. */
export const ENERGY_LIMITS: Limits = {floor: 1, share: 0.2, madFloor: 0.1};
/** A typical day under this is an intermittent series, which is not judged: its median is zero and every use would stand out. */
export const INTERMITTENT_KWH = 0.5;
/** The history sheet shows this many notes at most, the furthest from usual first. */
export const DETAIL_NOTES = 2;

/** The day keys on which an id's daily rows have a mean: a day a sensor said nothing is neither judged nor a reference day (it would read as a saving). */
export function measuredDays(stats: StatsReply, id: string | null, isoDay: (instant: number) => string): Set<string> {
  return new Set(
    rowsOf(stats, id)
      .filter(row => row.mean != null)
      .map(row => isoDay(row.start + NOON_MS)),
  );
}

/** The days on which every one of a use's sensors measured (the heating's rooms, the rest's grid and loads); none for a use with no sensor. */
export function measuredByAll(days: readonly ReadonlySet<string>[]): Set<string> {
  const [first, ...others] = days;
  return new Set([...(first ?? [])].filter(day => others.every(set => set.has(day))));
}

/** What the house has of the judged uses. */
export interface NoteHas {
  water: boolean;
  /** Rooms with a power sensor: the heating. */
  heating: boolean;
  /** An outdoor temperature sensor: without one heating is never judged. */
  outdoor: boolean;
}

/** What the judgement reads besides the daily rows. */
export interface NoteContext {
  /** The days each use's sensors measured. */
  measured: {wh: ReadonlySet<string>; heat: ReadonlySet<string>; rest: ReadonlySet<string>};
  /** The outdoor temperature's daily means. */
  outdoor: readonly (readonly [string, number])[];
  /** Hilo's challenge days, set aside for every use; empty for a house without Hilo. */
  challenge: ReadonlySet<string>;
}

/** A judged use: its series, its daily value, the days it was measured and how it is judged. */
interface SeriesKind {
  series: NoteSeries;
  value: (row: DayRow) => number;
  measured: ReadonlySet<string>;
  options: JudgeOptions;
}

/** Yesterday's notes, in the order of the series: the water heater's, the rest of the home's, then the heating's. Today is never judged (only `keys.yesterday` is). */
export function energyNotes(
  daily: readonly DayRow[],
  keys: Pick<DayKeys, 'today' | 'yesterday'>,
  has: NoteHas,
  {measured, outdoor, challenge}: NoteContext,
): AnomalyNote[] {
  const base: JudgeOptions = {intermittentUnder: INTERMITTENT_KWH, except: challenge};
  // heating is compared with the days as cold as yesterday only, and not at all without the weather
  const like = has.heating && has.outdoor ? likeWeatherDays(outdoor, keys.yesterday) : null;
  const kinds: SeriesKind[] = [
    ...(has.water
      ? [{series: 'water' as const, value: (row: DayRow) => row.wh, measured: measured.wh, options: base}]
      : []),
    {series: 'rest', value: row => row.rest, measured: measured.rest, options: base},
    ...(like
      ? [
          {
            series: 'heating' as const,
            value: (row: DayRow) => row.heat,
            measured: measured.heat,
            options: {...base, only: like, min: MIN_LIKE_DAYS},
          },
        ]
      : []),
  ];
  return kinds.flatMap(({series, value, measured: days, options}) => {
    const values = daily.filter(row => days.has(row.day)).map((row): [string, number] => [row.day, value(row)]);
    const judged = judgeDay(values, keys.yesterday, ENERGY_LIMITS, options);
    return judged ? [{series, ...judged}] : [];
  });
}

/** The history sheet's notes: all but the water heater's (its own sheet says it), the furthest from usual first, two at most. */
export const detailNotes = (notes: readonly AnomalyNote[]): AnomalyNote[] =>
  notes
    .filter(note => note.series !== 'water')
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score))
    .slice(0, DETAIL_NOTES);
