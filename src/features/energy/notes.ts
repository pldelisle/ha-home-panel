// Energy's anomaly notes (spec 37, ADR 0059): yesterday's kWh of a use against its own thirty days, as a note or nothing.
// Pattern: functional core (Bernhardt, Boundaries) over the typical day of `src/core/typical.ts`, and Strategy (Gamma et al.) for the series: each judged use is a record (its daily value, whether the
// house has it), so adding a series is adding a record, not a branch. It runs where the history is derived (`deriveEnergyHistory`), once per load, never in a render.
// Must not: read the clock (the day keys are passed in), call the cache, word anything (the model does), or judge today, the car's charger or the whole-house total.
import {REFERENCE_DAYS, standsOut, typicalDay, score as scoreOf, type Limits} from '../../core/typical.ts';
import {NOON_MS, rowsOf, type DayKeys, type StatsReply} from '../../providers/power-history.ts';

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

/** What a judgement may be told besides the limits. */
export interface JudgeOptions {
  /** A typical day under this is not judged (energy's `INTERMITTENT_KWH`); a temperature passes none. */
  intermittentUnder?: number;
}

const DAY_MS = 864e5;

/** The day key `days` calendar days before `day`, by the calendar and not the clock. */
const daysBefore = (day: string, days: number): string =>
  new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - days * DAY_MS)
    .toISOString()
    .slice(0, 10);

/**
 * Yesterday's value against the thirty complete days before it; null when it does not stand out or cannot be judged. The reference days are the entries before
 * yesterday on or after the calendar day thirty days before it, the last thirty of them: a missing day shrinks the sample and never shifts the window.
 */
export function judgeDay(
  days: readonly (readonly [day: string, value: number])[],
  yesterday: string,
  limits: Limits,
  {intermittentUnder}: JudgeOptions = {},
): {difference: number; score: number} | null {
  const judged = days.find(([day]) => day === yesterday);
  if (!judged) return null;
  const from = daysBefore(yesterday, REFERENCE_DAYS);
  const reference = days
    .filter(([day]) => day < yesterday && day >= from)
    .slice(-REFERENCE_DAYS)
    .map(([, value]) => value);
  const typical = typicalDay(reference);
  if (!typical) return null;
  if (intermittentUnder !== undefined && typical.median < intermittentUnder) return null;
  const difference = standsOut(judged[1], typical, limits);
  return difference === null ? null : {difference, score: scoreOf(judged[1], typical, limits.madFloor)};
}

/** The day keys on which an id's daily rows have a mean: a day a sensor said nothing is neither judged nor a reference day (it would read as a saving). */
export function measuredDays(stats: StatsReply, id: string | null, isoDay: (instant: number) => string): Set<string> {
  return new Set(
    rowsOf(stats, id)
      .filter(row => row.mean != null)
      .map(row => isoDay(row.start + NOON_MS)),
  );
}

/** What the house has of the judged uses. */
export interface NoteHas {
  water: boolean;
}

/** What the judgement reads besides the daily rows: the days each use's sensors measured. */
export interface NoteContext {
  measured: {wh: ReadonlySet<string>};
}

/** A judged use: its series, its daily value and the days it was measured, when the house has it. */
interface SeriesKind {
  series: NoteSeries;
  value: (row: DayRow) => number;
  measured: ReadonlySet<string>;
}

/** Yesterday's notes, in the order of the series: the water heater's. Today is never judged (only `keys.yesterday` is). */
export function energyNotes(
  daily: readonly DayRow[],
  keys: Pick<DayKeys, 'today' | 'yesterday'>,
  has: NoteHas,
  {measured}: NoteContext,
): AnomalyNote[] {
  const kinds: SeriesKind[] = has.water ? [{series: 'water', value: row => row.wh, measured: measured.wh}] : [];
  return kinds.flatMap(({series, value, measured: days}) => {
    const values = daily.filter(row => days.has(row.day)).map((row): [string, number] => [row.day, value(row)]);
    const judged = judgeDay(values, keys.yesterday, ENERGY_LIMITS, {intermittentUnder: INTERMITTENT_KWH});
    return judged ? [{series, ...judged}] : [];
  });
}
