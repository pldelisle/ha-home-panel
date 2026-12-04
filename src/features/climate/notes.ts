// Climate's anomaly notes (spec 37, ADR 0059): each room's mean temperature yesterday against its own thirty days, as a note or nothing, keyed by the room.
// Pattern: functional core (Bernhardt, Boundaries) over the providers' `dailyMeans` and `judgeDay`, the one rule Energy applies too; a temperature is never intermittent, so no such rule is passed.
// It runs where the notes are derived (`ClimateNotes`), once per load, never in a render.
// Must not: read the clock (the day keys are passed in), call the cache, word anything (items.ts does), convert a unit (the recorder's means are in the house's), or judge today.
import type {ResolvedConfig} from '../../core/config.ts';
import type {Limits} from '../../core/typical.ts';
import type {DayKeys, StatsReply} from '../../providers/power-history.ts';
import {dailyMeans, judgeDay} from '../../providers/reference-days.ts';

/** The limits of a room's temperature: 1.5° at least whatever the room's spread, no share of the typical day (a temperature's size says nothing of its spread), a MAD never under 0.2°. */
export const TEMPERATURE_LIMITS: Limits = {floor: 1.5, share: 0, madFloor: 0.2};

/** A room that stood out yesterday: by how many degrees (value − typical, signed) and its modified z-score. */
export interface RoomNote {
  difference: number;
  score: number;
}

/** Each room's note, by the room's key; a room with no temperature sensor, or that did not stand out, has none. A day of `challenge` is never judged nor a reference day. */
export function roomNotes(
  stats: StatsReply,
  config: Pick<ResolvedConfig, 'rooms'>,
  keys: Pick<DayKeys, 'yesterday'>,
  isoDay: (instant: number) => string,
  challenge: ReadonlySet<string> = new Set(),
): Map<string, RoomNote> {
  const notes = new Map<string, RoomNote>();
  for (const room of config.rooms) {
    if (!room.temp) continue;
    const judged = judgeDay(dailyMeans(stats, room.temp, isoDay), keys.yesterday, TEMPERATURE_LIMITS, {
      except: challenge,
    });
    if (judged) notes.set(room.k, judged);
  }
  return notes;
}
