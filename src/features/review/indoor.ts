// The rooms indoors over a month (spec 45, Review 11): which statistics a room's comfort is read from (its temperature from the config's room, its humidity and CO₂ from the air purifier in the same area, as the Air tab finds
// them through the Mila provider), the one hourly read they make, and what the replies give: each room's median, low and high, its humidity and CO₂ medians, its hours above 1000 ppm, its daily means; the house's median
// (each hour's mean over the rooms that read, then the median of those hours) and its warmest and coolest room.
// Pattern: a pure model over plain data (Bernhardt, functional core): the sources from the config and the registries, the replies in, a document out; the read is a plain description the hub asks the cache for.
// Must not: import Lit or the DOM, read the clock (`now` is passed), call Home Assistant (the hub reads), or word anything (inside.ts does).
import type {StatisticRow} from '../../core/ha.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Registries} from '../../core/hass.ts';
import {areaOf} from '../../core/registry.ts';
import type {RoomSpec} from '../../core/config.ts';
import type {AirRoomInputs} from '../../providers/mila.ts';
import type {PeriodWindow} from './core.ts';
import type {StatisticsRead} from './model.ts';

/** CO₂ above this many ppm is an hour the room wanted air (the Air tab's poor band starts here). */
export const CO2_HIGH = 1000;

/** A room's comfort statistics: its temperature always, its humidity and CO₂ when a purifier in its area reads them. */
export interface IndoorSource {
  key: string;
  /** The config's name, null when the thermostat names the room. */
  configuredName: string | null;
  /** The thermostat's id, whose friendly name names the room otherwise. */
  climate: string;
  temp: string;
  humidity: string | null;
  co2: string | null;
}

/** The rooms of the config, each with the humidity and CO₂ sensors of the purifier in its area. */
export function indoorSources(
  rooms: readonly RoomSpec[],
  air: readonly AirRoomInputs[],
  registries: Registries,
): IndoorSource[] {
  return rooms
    .filter(room => room.temp)
    .map(room => {
      const area = areaOf(room.climate, registries);
      const purifier = area ? air.find(other => other.areaId === area) : undefined;
      return {
        key: room.k,
        configuredName: room.n,
        climate: room.climate,
        temp: room.temp,
        humidity: purifier?.sensors.humidity ?? null,
        co2: purifier?.sensors.co2 ?? null,
      };
    });
}

/** The one read the rooms make for a window: every sensor's hourly means. */
export function indoorRead(
  sources: readonly IndoorSource[],
  window: Pick<PeriodWindow, 'start' | 'end'>,
): StatisticsRead | null {
  const ids = [
    ...new Set(
      sources.flatMap(source => [source.temp, source.humidity, source.co2].filter((id): id is string => !!id)),
    ),
  ];
  if (ids.length === 0) return null;
  return {ids, period: 'hour', start: window.start, end: window.end, types: ['mean']};
}

/** A room's month; `known` false when its temperature has no row in the window ("No readings"), and it is left out of the house's figures. */
export interface IndoorRoom {
  key: string;
  configuredName: string | null;
  climate: string;
  known: boolean;
  median: number | null;
  low: number | null;
  high: number | null;
  humidity: number | null;
  co2: number | null;
  /** Hours whose CO₂ mean was above `CO2_HIGH`; null without a CO₂ sensor. */
  co2High: number | null;
  /** Each day of the window and its mean temperature, null for a day with no row. */
  daily: {day: string; mean: number | null}[];
}

/** The house's month indoors. */
export interface ReviewIndoor {
  rooms: IndoorRoom[];
  /** The median over the hours of the rooms' mean that hour; null when no room read. */
  median: number | null;
  humidity: number | null;
  warmest: IndoorRoom | null;
  coolest: IndoorRoom | null;
}

/** The middle value (the mean of the two middle ones for an even count); null for none. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

type Reply = Readonly<Record<string, readonly StatisticRow[]>>;

/** A sensor's hourly means within the window, by hour. */
function hourly(reply: Reply, id: string | null, window: Pick<PeriodWindow, 'start' | 'end'>): Map<number, number> {
  const out = new Map<number, number>();
  for (const row of id ? (reply[id] ?? []) : [])
    if (
      row.start >= window.start &&
      row.start < window.end &&
      typeof row.mean === 'number' &&
      Number.isFinite(row.mean)
    )
      out.set(row.start, row.mean);
  return out;
}

const mean = (values: readonly number[]): number | null =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

/** The rooms' month from the hourly reply: each room's figures, then the house's. */
export function reviewIndoor(
  sources: readonly IndoorSource[],
  reply: Reply,
  window: Pick<PeriodWindow, 'start' | 'end' | 'days'>,
  zone: Pick<Formatters, 'isoDay'>,
): ReviewIndoor {
  const temps = sources.map(source => hourly(reply, source.temp, window));
  const humidities = sources.map(source => hourly(reply, source.humidity, window));
  const rooms = sources.map((source, i): IndoorRoom => {
    const temp = temps[i];
    const values = [...temp.values()];
    const co2 = source.co2 ? [...hourly(reply, source.co2, window).values()] : null;
    const byDay = new Map<string, number[]>();
    for (const [at, value] of temp) {
      const day = zone.isoDay(at);
      byDay.set(day, [...(byDay.get(day) ?? []), value]);
    }
    return {
      key: source.key,
      configuredName: source.configuredName,
      climate: source.climate,
      known: values.length > 0,
      median: median(values),
      low: values.length ? Math.min(...values) : null,
      high: values.length ? Math.max(...values) : null,
      humidity: median([...humidities[i].values()]),
      co2: co2 ? median(co2) : null,
      co2High: co2 ? co2.filter(value => value > CO2_HIGH).length : null,
      daily: window.days.map(day => ({day, mean: mean(byDay.get(day) ?? [])})),
    };
  });
  const each = (maps: Map<number, number>[]) => {
    const hours = new Map<number, number[]>();
    for (const map of maps) for (const [at, value] of map) hours.set(at, [...(hours.get(at) ?? []), value]);
    return median([...hours.values()].map(values => mean(values)!));
  };
  const known = rooms.filter(room => room.known);
  const byMedian = [...known].sort((a, b) => b.median! - a.median!);
  return {
    rooms,
    median: each(temps.filter((_, i) => rooms[i].known)),
    humidity: each(humidities),
    warmest: byMedian[0] ?? null,
    coolest: byMedian.length > 1 ? byMedian[byMedian.length - 1] : null,
  };
}
