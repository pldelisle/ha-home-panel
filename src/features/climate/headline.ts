// comfortLine: the Comfort headline, the Climate bar's sub-line (spec 48, ADR 0073): the room furthest outside its comfort ranges, why and its reading, with how many other rooms are out too, or that the house is comfortable.
// Pattern: a pure function at the language seam (ADR 0013; Bernhardt, functional core) over `comfortHeadline` (src/core/comfort.ts), which holds the judgement; this module only words it.
// Must not: read an entity (the inputs have it), read the clock, word a string but through `deps.t`, or say an anomaly note (ADR 0073: notes stay on their tiles).
import {comfortHeadline} from '../../core/comfort.ts';
import {temperatureFigure, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {roomName, type RoomNameDeps} from '../../core/i18n/room-name.ts';
import type {ClimateInputs} from './inputs.ts';

/** What the headline is worded with: the catalog, the formats and what names a room. */
export type HeadlineDeps = {t: Translate; fmt: Formatters} & RoomNameDeps;

/** The bar's sub-line: the room needing attention most, or that the house is comfortable; null when no room reads a temperature. */
export function comfortLine(
  inputs: Pick<ClimateInputs, 'rooms' | 'readings' | 'comfort' | 'unit'>,
  deps: HeadlineDeps,
): string | null {
  const {t, fmt} = deps;
  const found = comfortHeadline(
    inputs.rooms,
    room => ({temperature: room.temperature, humidity: inputs.readings.get(room.key)?.humidity ?? null}),
    inputs.comfort,
    inputs.unit,
  );
  if (!found) return null;
  if (!found.room) return t('climate.headline.comfortable');
  const {kind, value} = found.judgement;
  const reading =
    kind === 'cold' || kind === 'warm'
      ? `${temperatureFigure(fmt, value)}°`
      : t('climate.percent', {n: fmt.integer(Math.round(value))});
  return t('climate.headline.room', {room: roomName(found.room, deps), kind, value: reading, others: found.others});
}
