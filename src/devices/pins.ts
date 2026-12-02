// The pinned sensors (spec 31, B14): what the config's `pins` read of the house, what each figure tile says, and the 24-hour sparkline a numeric sensor draws.
// Pattern: pure view functions over inputs (ADR 0044), table-tested in Node. A pin is a choice in the config, not a kind: it never goes through
// `entityKinds` and claims nothing, so a pinned battery is a battery tile too, by choice (spec 31, "A pinned sensor"). The tile says the name, the value
// and its unit (a word for a sensor that says words); the sparkline is the sensor's hourly means of the last day, joined by a monotone
// spline (`core/spline.ts`), and is none when the sensor is not a number or the recorder has no statistics for it.
// Must not: send a command, ask the recorder (the element's `PinHistory` does), read the clock or the DOM, or draw a pin of another subject's kind as that kind.
import type {PinSpec, ResolvedConfig} from '../core/config.ts';
import {HOUR_MS} from '../core/figures.ts';
import type {PanelHass} from '../core/hass.ts';
import type {StatisticRow} from '../core/ha.ts';
import type {Formatters} from '../core/i18n/format.ts';
import type {Translate} from '../core/i18n/messages.ts';
import type {Names} from '../core/i18n/names.ts';
import {monotonePath, type SplinePoint} from '../core/spline.ts';
import {attributeOf, isAvailable} from '../core/states.ts';
import {ICONS, type IconName} from '../ui/icons.ts';
import type {TileModel} from '../ui/device-tile-view.ts';

/** One pinned sensor as its tile reads it. */
export interface PinInputs {
  /** Unique among the pins, though two may name the same sensor: the entity id and the pin's place in the config. */
  key: string;
  /** The sensor's entity id. */
  id: string;
  name: string;
  /** The room the pin shows in: the config's `room` when the house has that area, else null, and the pin shows on Home. */
  areaId: string | null;
  icon: IconName;
  /** The state as Home Assistant says it; empty when the house has no such sensor. */
  state: string;
  /** The sensor is there and says something (not `unavailable` or `unknown`). */
  available: boolean;
  /** The state as a number, or null when it is not one (text, a date, a sensor that is out): only then is there a sparkline. */
  value: number | null;
  unit: string;
  /** The sensor's `device_class`, or empty: a `timestamp` or a `date` is written as the panel writes them, not as the ISO text Home Assistant gives. */
  deviceClass: string;
}

/** The window the sparkline draws, and so how far back the history is asked. */
export const SPARK_WINDOW_MS = 24 * HOUR_MS;

/** The box the sparkline is drawn in, in the units of its `viewBox`; `pad` keeps the line's stroke inside it. */
export const SPARK_BOX = {width: 64, height: 26, pad: 2} as const;

/** The icon a sensor wears when the config names none, by its device class; any other class has the flow's. */
const ICON_OF_CLASS: Readonly<Record<string, IconName>> = {
  temperature: 'therm',
  humidity: 'hum',
  moisture: 'drop',
  water: 'drop',
  illuminance: 'sun',
  power: 'bolt',
  apparent_power: 'bolt',
  energy: 'bolt',
  voltage: 'bolt',
  current: 'bolt',
  pm1: 'aq',
  pm25: 'aq',
  pm10: 'aq',
  aqi: 'aq',
  co2: 'aq',
  volatile_organic_compounds: 'aq',
  carbon_monoxide: 'aq',
  wind_speed: 'wind',
  atmospheric_pressure: 'wind',
  timestamp: 'clock',
  duration: 'clock',
};

const iconOf = (named: string | null, deviceClass: unknown): IconName => {
  if (named !== null && Object.hasOwn(ICONS, named)) return named as IconName;
  return (typeof deviceClass === 'string' && ICON_OF_CLASS[deviceClass]) || 'flow';
};

/** The state as a number when the whole of it is one (`21.4`, ` 3240 `); a date or a version that merely starts with digits is text. */
const numberOfState = (state: string): number | null => {
  if (!/^\s*-?\d+(\.\d+)?\s*$/.test(state)) return null;
  const n = Number(state);
  return Number.isFinite(n) ? n : null;
};

/** The pinned sensors, in the config's order, each with its name, its room, its icon and its reading; a pin whose sensor the house lacks is there, unavailable. */
export function readPins(
  hass: Pick<PanelHass, 'states' | 'areas'>,
  config: Pick<ResolvedConfig, 'pins'>,
  names: Names,
): PinInputs[] {
  const {states, areas} = hass;
  return config.pins.map((pin: PinSpec, index) => {
    const entity = states[pin.entity];
    const available = isAvailable(entity);
    const unit = attributeOf(states, pin.entity, 'unit_of_measurement');
    const deviceClass = attributeOf(states, pin.entity, 'device_class');
    return {
      key: `${index}:${pin.entity}`,
      id: pin.entity,
      name: pin.name ?? names.name(pin.entity),
      areaId: pin.room !== null && areas && Object.hasOwn(areas, pin.room) ? pin.room : null,
      icon: iconOf(pin.icon, deviceClass),
      state: entity?.state ?? '',
      available,
      value: available ? numberOfState(entity.state) : null,
      unit: typeof unit === 'string' ? unit : '',
      deviceClass: typeof deviceClass === 'string' ? deviceClass : '',
    };
  });
}

/** The pin a sensor item of a page draws (spec 40): the config's pin for the sensor, with its name and icon, the one with no room first (the page is Home's), else a plain one that takes the house's name and the class's icon and has no room. */
export const pinSpecOf = (pins: readonly PinSpec[], entity: string): PinSpec =>
  pins.find(pin => pin.entity === entity && pin.room === null) ??
  pins.find(pin => pin.entity === entity) ?? {entity, room: null, name: null, icon: null};

/** The pins that show on Home: those with no room, or a room the house does not have. */
export const pinsOnHome = (pins: readonly PinInputs[]): PinInputs[] => pins.filter(pin => pin.areaId === null);

/** The pins of one room. */
export const pinsInArea = (pins: readonly PinInputs[], areaId: string): PinInputs[] =>
  pins.filter(pin => pin.areaId === areaId);

/** The rooms that have a pin, once each, in the order of the pins: a room part lists them as its `areas`. */
export const pinAreas = (pins: readonly PinInputs[]): string[] => [
  ...new Set(pins.flatMap(pin => (pin.areaId === null ? [] : [pin.areaId]))),
];

/** The sensors the pins read, once each. */
export const pinIds = (pins: readonly PinInputs[]): string[] => [...new Set(pins.map(pin => pin.id))];

/** The pins that may have a sparkline: the numeric ones, whose history the element asks for. */
export const numericPins = (pins: readonly PinInputs[]): PinInputs[] => pins.filter(pin => pin.value !== null);

/** A number and its unit as the tile writes them: `3,240 W`, `21.4°C`, `45%` in English, and a thin space before the unit in French. */
export function figureText(value: number, unit: string, fmt: Pick<Formatters, 'number'>, t: Translate): string {
  const figure = fmt.number(value, 2);
  if (unit === '') return figure;
  // a degree or a percent sign is written against the number in English, any other unit after a space
  const message = /^(%|°.?)$/.test(unit) ? 'devices.pin.valueTight' : 'devices.pin.value';
  return t(message, {value: figure, unit});
}

/** A date sensor's `2026-11-07` as a day at noon UTC, so no zone moves it; a timestamp's ISO text as its instant; null when it is neither. */
const instantOf = (state: string, deviceClass: string): number | null => {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(state.trim());
  const at = deviceClass === 'date' && day ? Date.UTC(+day[1], +day[2] - 1, +day[3], 12) : Date.parse(state);
  return Number.isNaN(at) ? null : at;
};

/** What a pin says when it is no number: a timestamp as its date and time and a date as its day, in the panel's formats; any other text as it is. */
function textOf(pin: PinInputs, fmt: Pick<Formatters, 'date' | 'time'>, t: Translate): string {
  if (!pin.available || (pin.deviceClass !== 'timestamp' && pin.deviceClass !== 'date')) return pin.state;
  const at = instantOf(pin.state, pin.deviceClass);
  if (at === null) return pin.state;
  return pin.deviceClass === 'date'
    ? fmt.date(at)
    : t('devices.pin.timestamp', {date: fmt.date(at), time: fmt.time(at)});
}

export interface PinTile {
  key: string;
  model: TileModel;
}

/** A pin's tile: the sensor's reading as the state, large; the name; "Sensor" on the kind line. It is no button: it has nothing to open. */
export function pinTile(pin: PinInputs, fmt: Pick<Formatters, 'number' | 'date' | 'time'>, t: Translate): PinTile {
  return {
    key: pin.key,
    model: {
      kind: t('devices.pin.kind'),
      name: pin.name,
      state: pin.value === null ? textOf(pin, fmt, t) : figureText(pin.value, pin.unit, fmt, t),
      tone: 'neutral',
      icon: pin.icon,
      unavailable: !pin.available,
    },
  };
}

/** What a sparkline draws: its line, the same line closed down to the baseline for a soft fill, and what a screen reader hears. */
export interface PinSpark {
  line: string;
  area: string;
  label: string;
}

/**
 * The sparkline of a numeric pin from the hourly rows the recorder gave (`mean`, else `state`, which a counting sensor has): the last 24 hours across the box,
 * each row at the middle of its hour, so a sensor that began an hour ago draws its line at the right and not stretched. The line is the shape of the day:
 * the recorder gives power, energy and temperature in kW, kWh and °C whatever the sensor says, so its rows are not in the tile's unit and no figure is
 * read off them (the label says only what the line is). None for a pin that is not a number, and for one with fewer than two rows in the window: a
 * sensor with no statistics has a reading and no line.
 */
export function pinSpark(
  pin: PinInputs,
  rows: readonly StatisticRow[] | undefined,
  now: number,
  t: Translate,
): PinSpark | null {
  if (pin.value === null) return null;
  const from = now - SPARK_WINDOW_MS;
  const series = (rows ?? [])
    .flatMap((row): [number, number][] => {
      const value = row.mean ?? row.state;
      const at = row.start + (row.end - row.start) / 2;
      return typeof value === 'number' && Number.isFinite(value) && at >= from && at <= now ? [[at, value]] : [];
    })
    .sort((a, b) => a[0] - b[0])
    .filter(([at], i, all) => i === 0 || at > all[i - 1][0]);
  if (series.length < 2) return null;
  const values = series.map(([, value]) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const {width, height, pad} = SPARK_BOX;
  const x = (at: number) => pad + ((at - from) / SPARK_WINDOW_MS) * (width - 2 * pad);
  const y = (value: number) => (high === low ? height / 2 : pad + ((high - value) / (high - low)) * (height - 2 * pad));
  const points: SplinePoint[] = series.map(([at, value]) => [x(at), y(value)]);
  const line = monotonePath(points);
  const edge = (n: number) => Math.round(n * 10) / 10;
  return {
    line,
    area: `${line}L${edge(points[points.length - 1][0])},${height}L${edge(points[0][0])},${height}Z`,
    label: t('devices.pin.spark'),
  };
}
