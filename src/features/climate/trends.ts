// A room's trends for the Climate list (the rooms as one list, a person's view of the page): whether its temperature and its humidity rose or fell over the last hour.
// Pattern: pure functions over plain data (Bernhardt, functional core): the recorder's five-minute means of the room's sensors come in, the reading now beside them, and a rise, a fall or nothing goes out, each rule pinned by a table test.
// The window starts on a five-minute mark, so a second ask inside the same five minutes is the cache's; the reading an hour ago is the five-minute mean nearest the hour before the load, no further than ten minutes from it.
// Must not: read the clock (`now` and `at` come in), call the API or the cache (`trends-loader.ts` does), word anything, or touch the DOM.
import type {StatisticRow} from '../../core/ha.ts';
import type {TemperatureUnit} from '../../core/comfort.ts';
import type {WindowRequest} from '../../ui/controllers/windowed-history.ts';

const MINUTE_MS = 60_000;
/** How far back a trend looks: an hour. */
export const TREND_MS = 60 * MINUTE_MS;
/** How far from the hour before a five-minute mean may be and still stand for it. */
const NEAR_MS = 10 * MINUTE_MS;
const FIVE_MINUTES_MS = 5 * MINUTE_MS;

/** A reading's trend over the last hour: rising, falling, or neither (steady, or nothing to compare with). */
export type Trend = 'up' | 'down' | null;

/** The change that counts as a trend: three tenths of a degree (half a degree Fahrenheit), two points of humidity. */
export const TEMPERATURE_STEP: Record<TemperatureUnit, number> = {'°C': 0.3, '°F': 0.5};
export const HUMIDITY_STEP = 2;

/** A room's sensors a trend reads: its temperature sensor and the first sensor its humidity comes from, either null when it has none. */
export interface TrendSources {
  key: string;
  temperature: string | null;
  humidity: string | null;
}

/** The window of the trends: the five-minute means of every source over the last hour and a quarter, from a five-minute mark. */
export function trendWindow(now: number, sources: readonly TrendSources[]): WindowRequest {
  const start = Math.floor(now / FIVE_MINUTES_MS) * FIVE_MINUTES_MS - TREND_MS - 3 * FIVE_MINUTES_MS;
  const ids = [...new Set(sources.flatMap(source => [source.temperature, source.humidity]))];
  return {start: new Date(start), period: '5minute', ids, types: ['mean']};
}

/** The trend of a reading now against the five-minute mean nearest the hour before `at`; nothing when either is missing or the change is under `step`. */
export function trendOf(
  now: number | null,
  rows: readonly StatisticRow[] | undefined,
  at: number,
  step: number,
): Trend {
  if (now === null || !rows?.length) return null;
  const then = at - TREND_MS;
  let nearest: {gap: number; mean: number} | null = null;
  for (const row of rows) {
    if (typeof row.mean !== 'number') continue;
    const gap = Math.abs(row.start - then);
    if (gap <= NEAR_MS && (!nearest || gap < nearest.gap)) nearest = {gap, mean: row.mean};
  }
  if (!nearest) return null;
  const change = now - nearest.mean;
  // a hundredth of slack, so a change of exactly the step counts whatever the floating point made of it
  if (change >= step - 0.005) return 'up';
  if (change <= -step + 0.005) return 'down';
  return null;
}

/** A room's two trends. */
export interface RoomTrend {
  temperature: Trend;
  humidity: Trend;
}

/** Each room's trends from the window's reply, the readings now beside them; a room with no rows has none. */
export function roomTrends(
  rooms: readonly {source: TrendSources; temperature: number | null; humidity: number | null}[],
  rows: Readonly<Record<string, readonly StatisticRow[]>>,
  at: number,
  unit: TemperatureUnit,
): Map<string, RoomTrend> {
  return new Map(
    rooms.map(({source, temperature, humidity}) => [
      source.key,
      {
        temperature: source.temperature
          ? trendOf(temperature, rows[source.temperature], at, TEMPERATURE_STEP[unit])
          : null,
        humidity: source.humidity ? trendOf(humidity, rows[source.humidity], at, HUMIDITY_STEP) : null,
      },
    ]),
  );
}
