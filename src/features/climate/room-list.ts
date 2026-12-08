// roomRows: the Climate list (a person's view of the page, the rooms as one list): a row for each room, with its comfort dot, its name, its temperature and humidity with their trends, and its setpoint.
// Pattern: pure function over plain data at the language seam (ADR 0013; Bernhardt, functional core), after `climateItems`: the house's inputs and the trends in, the rows' words, tones and the sentence a screen reader hears out, so the list is a table test.
// The dot is the comfort judgement's (spec 48): in the ranges, outside them, or a thermostat that does not answer; a reading outside its range wears the warning ink, and the setpoint is lit while the room heats (cool while it cools).
// Must not: import Lit or the DOM, read an entity (`readClimate` does), read the clock, load a trend (`trends-loader.ts` does), or word a string but through `deps.t`.
import {judgeRoom} from '../../core/comfort.ts';
import {roomName} from '../../core/i18n/room-name.ts';
import {OFF_AT_OR_BELOW} from '../../providers/power.ts';
import type {ClimateInputs} from './inputs.ts';
import {degreesOf, type ClimateItemsDeps} from './items.ts';
import type {RoomTrend, Trend} from './trends.ts';

/** A room's comfort at a glance: in its ranges, outside them, or its thermostat does not answer. */
export type RowDot = 'ok' | 'warn' | 'off';

/** One reading of a row: its figure, its trend, and whether it is outside the comfort range. */
export interface RowReading {
  text: string;
  trend: Trend;
  out: boolean;
}

export interface RoomRow {
  /** The room's key: what the detail sheet is asked to show. */
  id: string;
  name: string;
  dot: RowDot;
  /** Null when the room reads no temperature. */
  temperature: RowReading | null;
  /** Null when the room reads no humidity. */
  humidity: RowReading | null;
  /** The setpoint, "21°", or "Off" at the frost guard; null for a thermostat that does not answer or says none. */
  setpoint: string | null;
  /** The setpoint's light: `heat` while the room heats, `cool` while it cools, else none. */
  lit: 'heat' | 'cool' | null;
  /** The row as one sentence, for the button a screen reader reaches. */
  label: string;
}

const NO_TREND: RoomTrend = {temperature: null, humidity: null};

/** The rows, in the rooms' order. A room with no trend loaded has none. */
export function roomRows(
  inputs: Pick<ClimateInputs, 'rooms' | 'readings' | 'comfort' | 'unit'>,
  trends: ReadonlyMap<string, RoomTrend>,
  deps: Omit<ClimateItemsDeps, 'notes' | 'marks'>,
): RoomRow[] {
  const {rooms, readings, comfort, unit} = inputs;
  const {t, fmt} = deps;
  return rooms.map(room => {
    const humidity = readings.get(room.key)?.humidity ?? null;
    const trend = trends.get(room.key) ?? NO_TREND;
    const judged = judgeRoom({temperature: room.temperature, humidity}, comfort, unit);
    const degrees = degreesOf(fmt, room.temperature);
    const temperature: RowReading | null =
      degrees === null
        ? null
        : {
            text: degrees,
            trend: trend.temperature,
            // each reading is judged on its own range: the room's judgement keeps only the worse of the two
            out: room.temperature! < comfort.temperature[0] || room.temperature! > comfort.temperature[1],
          };
    const hum: RowReading | null =
      humidity === null
        ? null
        : {
            text: t('climate.percent', {n: fmt.integer(Math.round(humidity))}),
            trend: trend.humidity,
            out: humidity < comfort.humidity[0] || humidity > comfort.humidity[1],
          };
    const setpoint =
      !room.available || room.setpoint === null
        ? null
        : room.setpoint <= OFF_AT_OR_BELOW
          ? t('climate.off')
          : degreesOf(fmt, room.setpoint);
    const lit = !room.available ? null : room.cooling ? 'cool' : room.heating ? 'heat' : null;
    const dot: RowDot = !room.available ? 'off' : judged ? 'warn' : 'ok';
    const name = roomName(room, deps);
    const parts = [
      name,
      ...(temperature
        ? [t('climate.rooms.temperature', {n: temperature.text, trend: temperature.trend ?? 'none'})]
        : []),
      ...(hum ? [t('climate.rooms.humidity', {n: hum.text, trend: hum.trend ?? 'none'})] : []),
      ...(setpoint === null ? [] : [t('climate.rooms.setpoint', {n: setpoint})]),
      ...(lit ? [t(lit === 'heat' ? 'climate.rooms.heating' : 'climate.rooms.cooling')] : []),
      ...(dot === 'off' ? [t('climate.unavailable')] : dot === 'warn' ? [t('climate.rooms.outside')] : []),
    ];
    return {id: room.key, name, dot, temperature, humidity: hum, setpoint, lit, label: parts.join(', ')};
  });
}
