// sleepWindow: the span While you slept covers (spec 34): from the last `morning_brief.sleep_from` before the wake (22:00 the evening before, by default) to the wake, in the house's zone,
// and the hour its history request starts on, so every opening of the morning asks the statistics cache the same thing (ADR 0028).
// Pattern: a pure function of the instant (functional core); the house's wall clock is the formatters' (`zonedInstant`), so a day of a change of offset is still the house's evening.
// Must not: read the clock (`now` is passed in), round the window itself (the rules cut to it), or call the night anything but the sleep window.
import {HOUR_MS} from '../../core/figures.ts';
import {startOfDay, zonedInstant, type Formatters} from '../../core/i18n/format.ts';

export interface SleepWindow {
  /** From the last sleep start before the wake, in milliseconds. */
  start: number;
  /** To the wake. */
  end: number;
  /** `start` rounded down to the hour: the history request's start, the cache's key. */
  requestStart: Date;
}

type Fmt = Pick<Formatters, 'isoDay' | 'time24'>;

const two = (n: number): string => String(n).padStart(2, '0');

/** The instant the house's clock reads `hour` (a decimal hour) on the day `day`. */
function wallClock(day: string, hour: number, fmt: Fmt): number {
  const minutes = Math.round(hour * 60);
  return zonedInstant(`${day} ${two(Math.floor(minutes / 60))}:${two(minutes % 60)}:00`, fmt) ?? NaN;
}

/** The sleep window that ends at `now`: from the last `sleepFrom` (a decimal hour) before it, the evening before for a start after the wake's hour. */
export function sleepWindow(now: number, sleepFrom: number, fmt: Fmt): SleepWindow {
  const today = fmt.isoDay(now);
  const tonight = wallClock(today, sleepFrom, fmt);
  const start = tonight < now ? tonight : wallClock(fmt.isoDay(startOfDay(today, fmt) - 1), sleepFrom, fmt);
  return {start, end: now, requestStart: new Date(Math.floor(start / HOUR_MS) * HOUR_MS)};
}
