// Climate marks (spec 48): which small words each room's tile carries on the Climate page: Warmest, Coolest, Most humid, Driest and a low thermostat battery.
// Pattern: a pure function over the inputs through `extremes` (src/core/extremes.ts), the one rule the Review and the house's detail share (ADR 0073).
// Must not: word anything (items.ts does), read the clock or an entity, or give a pair of marks when the rooms read the same.
import {extremes} from '../../core/extremes.ts';
import type {ClimateInputs} from './inputs.ts';

export type MarkId = 'battery' | 'warmest' | 'coolest' | 'humid' | 'dry';

/** Each room's marks by its key, in this order: battery, warmest or coolest, humid or dry. A pair is given only when `extremes` finds both rooms and their readings differ. */
export function climateMarks(inputs: Pick<ClimateInputs, 'rooms' | 'readings'>): Map<string, MarkId[]> {
  const {rooms, readings} = inputs;
  const marks = new Map<string, MarkId[]>(rooms.map(room => [room.key, []]));
  const give = (key: string, mark: MarkId) => marks.get(key)!.push(mark);
  for (const room of rooms) if (readings.get(room.key)?.batteryLow) give(room.key, 'battery');
  const pair = (read: (room: (typeof rooms)[number]) => number | null, high: MarkId, low: MarkId) => {
    const {highest, lowest} = extremes(rooms, read);
    if (!highest || !lowest || read(highest) === read(lowest)) return;
    give(highest.key, high);
    give(lowest.key, low);
  };
  pair(room => room.temperature, 'warmest', 'coolest');
  pair(room => readings.get(room.key)?.humidity ?? null, 'humid', 'dry');
  return marks;
}
