// The comfort ranges, the judgement of a room against them, the dew point and the open time (spec 48, ADR 0073).
// Pattern: pure functions over numbers (Bernhardt, functional core); the dew point is the Magnus formula (Alduchov and Eskridge 1996 constants).
// Must not: read the clock, `hass`, the DOM or a config file, word anything, or convert a unit it is not given.
import type {ResolvedConfig} from './config.ts';
import type {PanelHass} from './hass.ts';

export type TemperatureUnit = '°C' | '°F';

/** The house's temperature unit from Home Assistant's config: `°F` when it says so, any other `°C`. */
export const unitOf = (config: PanelHass['config'] | undefined): TemperatureUnit =>
  config?.unit_system?.temperature === '°F' ? '°F' : '°C';

export const COMFORT_DEFAULTS = {temperature: {'°C': [19, 25], '°F': [66, 77]}, humidity: [35, 60]} as const;

export interface ComfortRanges {
  temperature: readonly [number, number];
  humidity: readonly [number, number];
}

const pair = (
  low: number | null,
  high: number | null,
  fallback: readonly [number, number],
): readonly [number, number] => {
  const ends: readonly [number, number] = [low ?? fallback[0], high ?? fallback[1]];
  return ends[0] < ends[1] ? ends : fallback;
};

/** The config's ends where written, else the unit's defaults; a pair whose low is not under its high is the default pair. */
export function comfortRanges(comfort: ResolvedConfig['comfort'], unit: TemperatureUnit): ComfortRanges {
  return {
    temperature: pair(comfort.temperatureLow, comfort.temperatureHigh, COMFORT_DEFAULTS.temperature[unit]),
    humidity: pair(comfort.humidityLow, comfort.humidityHigh, COMFORT_DEFAULTS.humidity),
  };
}

export type ComfortKind = 'cold' | 'warm' | 'humid' | 'dry';

export interface ComfortJudgement {
  kind: ComfortKind;
  value: number;
  /** How far outside: degrees over 1 (1.8 in °F), or humidity points over 5. */
  severity: number;
}

/** Null when every reading it can judge is inside its range (ends included); else the worse of the temperature's and the humidity's. */
export function judgeRoom(
  reading: {temperature: number | null; humidity: number | null},
  ranges: ComfortRanges,
  unit: TemperatureUnit,
): ComfortJudgement | null {
  const found: ComfortJudgement[] = [];
  const {temperature, humidity} = reading;
  const degree = unit === '°F' ? 1.8 : 1;
  if (temperature !== null) {
    if (temperature < ranges.temperature[0])
      found.push({kind: 'cold', value: temperature, severity: (ranges.temperature[0] - temperature) / degree});
    else if (temperature > ranges.temperature[1])
      found.push({kind: 'warm', value: temperature, severity: (temperature - ranges.temperature[1]) / degree});
  }
  if (humidity !== null) {
    if (humidity < ranges.humidity[0])
      found.push({kind: 'dry', value: humidity, severity: (ranges.humidity[0] - humidity) / 5});
    else if (humidity > ranges.humidity[1])
      found.push({kind: 'humid', value: humidity, severity: (humidity - ranges.humidity[1]) / 5});
  }
  return found.reduce<ComfortJudgement | null>(
    (worst, one) => (!worst || one.severity > worst.severity ? one : worst),
    null,
  );
}

/** The room furthest out (ties: the first), the others out; `room: null` when all that read are comfortable; null when no room reads a temperature. */
export function comfortHeadline<T>(
  rooms: readonly T[],
  read: (room: T) => {temperature: number | null; humidity: number | null},
  ranges: ComfortRanges,
  unit: TemperatureUnit,
): {room: T; judgement: ComfortJudgement; others: number} | {room: null} | null {
  let reads = false;
  let worst: {room: T; judgement: ComfortJudgement} | null = null;
  let out = 0;
  for (const room of rooms) {
    const reading = read(room);
    if (reading.temperature === null) continue;
    reads = true;
    const judgement = judgeRoom(reading, ranges, unit);
    if (!judgement) continue;
    out++;
    if (!worst || judgement.severity > worst.judgement.severity) worst = {room, judgement};
  }
  if (!reads) return null;
  return worst ? {...worst, others: out - 1} : {room: null};
}

const MAGNUS_A = 17.62;
const MAGNUS_B = 243.12;

/** The dew point in the house's unit, by the Magnus formula (a = 17.62, b = 243.12 °C); null for a missing reading or a humidity outside (0, 100]. */
export function dewPoint(temperature: number | null, humidity: number | null, unit: TemperatureUnit): number | null {
  if (temperature === null || humidity === null || !(humidity > 0 && humidity <= 100)) return null;
  const celsius = unit === '°F' ? ((temperature - 32) * 5) / 9 : temperature;
  const gamma = Math.log(humidity / 100) + (MAGNUS_A * celsius) / (MAGNUS_B + celsius);
  const dew = (MAGNUS_B * gamma) / (MAGNUS_A - gamma);
  return unit === '°F' ? (dew * 9) / 5 + 32 : dew;
}

/** How long an opening may stay open while its heating runs: the config's minutes, else by the outside (3 min at or under 0 °C / 32 °F, 5 at or under 10 °C / 50 °F, 10 above; 5 with no outside reading), in ms. */
export function openTimeMs(openMinutes: number | null, outside: number | null, unit: TemperatureUnit): number {
  if (openMinutes !== null) return openMinutes * 60_000;
  if (outside === null) return 5 * 60_000;
  const [freezing, cool] = unit === '°F' ? [32, 50] : [0, 10];
  return (outside <= freezing ? 3 : outside <= cool ? 5 : 10) * 60_000;
}
