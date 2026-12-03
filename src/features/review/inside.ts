// The Indoor card's and sheet's words (spec 45, Review 11): the house's median inside with its warmest and coolest room, the card's figures, the sheet's rows of rooms (a room with no row "No readings") and their order by
// any column, and the cover's "average inside".
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as words.ts: the month's rooms (indoor.ts) in, worded view models out; a room's name comes from the caller (`name`), which
// applies the panel's one room-name rule over the thermostat's name.
// Must not: import Lit or the DOM, compute a figure the rooms do not hold, read the clock, or word a string but through `t`.
import type {IndoorRoom, ReviewIndoor} from './indoor.ts';
import type {ReviewMonth} from './model.ts';
import {tempWords} from './outside.ts';
import {figure, NONE, type FigureView, type WordDeps} from './words.ts';

/** What the indoor words need: the catalog, the formatters and a room's name. */
export interface InsideDeps extends WordDeps {
  name: (room: IndoorRoom) => string;
}

/** The card's sentence: the house's median, the warmest and the coolest room. */
export function indoorHeadline(indoor: ReviewIndoor | null, deps: InsideDeps): string {
  const {t} = deps;
  const known = indoor?.median ?? null;
  if (!indoor || known === null) return t('review.indoor.headline', {rooms: 'none', temp: '', warm: '', cool: ''});
  return t('review.indoor.headline', {
    rooms: indoor.coolest ? 'many' : 'one',
    temp: tempWords(known, deps),
    warm: deps.name(indoor.warmest!),
    cool: indoor.coolest ? deps.name(indoor.coolest) : '',
  });
}

const percent = (value: number, {t}: Pick<WordDeps, 't'>) => t('review.percent', {n: Math.round(value)});

/** The card's figures: the median inside, the humidity, and the warmest and coolest rooms with theirs. */
export function indoorFigures(month: ReviewMonth, indoor: ReviewIndoor, deps: InsideDeps): FigureView[] {
  const {t} = deps;
  const plain = (key: string, label: string, value: string) => figure(key, label, value, '', NONE, month, deps);
  const room = (key: string, label: string, of: IndoorRoom | null) =>
    of ? [plain(key, label, `${deps.name(of)} · ${tempWords(of.median!, deps)}`)] : [];
  return [
    ...(indoor.median === null ? [] : [plain('median', t('review.fig.inside'), tempWords(indoor.median, deps))]),
    ...(indoor.humidity === null ? [] : [plain('humidity', t('review.fig.humidity'), percent(indoor.humidity, deps))]),
    ...room('warmest', t('review.fig.warmest'), indoor.warmest),
    ...room('coolest', t('review.fig.coolest'), indoor.coolest),
  ];
}

/** A column the rooms' table sorts by. */
export type RoomColumn = 'name' | 'median' | 'low' | 'high' | 'humidity' | 'co2' | 'co2High';

/** A row of the sheet's table: every cell worded, and the values it sorts by. */
export interface RoomRow {
  key: string;
  known: boolean;
  cells: Record<RoomColumn, string>;
  values: Record<RoomColumn, number | string | null>;
  /** The room's daily means as bar heights, 0 to 1 over the month's range, null for a day with no row. */
  bars: (number | null)[];
}

const DASH = '—';

/** The rooms' rows, in the order the sheet sorts them by `column` (rooms with no reading last, whatever the order). */
export function roomRows(
  indoor: ReviewIndoor,
  deps: InsideDeps,
  column: RoomColumn = 'median',
  descending = true,
): RoomRow[] {
  const {t, fmt} = deps;
  const all = indoor.rooms.flatMap(room => room.daily.map(day => day.mean)).filter((v): v is number => v !== null);
  const [floor, top] = [Math.min(...all), Math.max(...all)];
  const span = top - floor || 1;
  const temp = (value: number | null) => (value === null ? DASH : tempWords(value, deps));
  const rows = indoor.rooms.map((room): RoomRow => {
    const name = deps.name(room);
    return {
      key: room.key,
      known: room.known,
      cells: {
        name,
        median: room.known ? temp(room.median) : t('review.indoor.noReadings'),
        low: temp(room.low),
        high: temp(room.high),
        humidity: room.humidity === null ? DASH : percent(room.humidity, deps),
        co2: room.co2 === null ? DASH : `${fmt.integer(Math.round(room.co2))} ppm`,
        co2High: room.co2High === null ? DASH : t('review.hours', {n: room.co2High}),
      },
      values: {
        name,
        median: room.median,
        low: room.low,
        high: room.high,
        humidity: room.humidity,
        co2: room.co2,
        co2High: room.co2High,
      },
      bars: room.daily.map(day => (day.mean === null ? null : 0.15 + (0.85 * (day.mean - floor)) / span)),
    };
  });
  const sign = descending ? -1 : 1;
  return rows.sort((a, b) => {
    if (a.known !== b.known) return a.known ? -1 : 1;
    const [x, y] = [a.values[column], b.values[column]];
    if (x === y) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return sign * (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number));
  });
}

/** The cover's chip: the house's median inside; null without one. */
export function insideChip(indoor: ReviewIndoor | null, deps: WordDeps): string | null {
  const value = indoor?.median ?? null;
  return value === null ? null : deps.t('review.cover.inside', {temp: tempWords(value, deps)});
}
