// alDayPoints: today's Adaptive Lighting colour temperature as the points of a curve, one for each half hour of the local day.
// Pattern: pure geometry over the provider's curve (`curveKelvin`, the strip's rule), after `alStripLayout`: the card draws the same day as a line where the strip draws it as a gradient, so a number each, not a colour.
// Must not: read the clock (`now` is given), the DOM or `hass`, or word anything.
import {DAY_MS, HOUR_MS} from '../../core/figures.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import {curveKelvin, type AlCurve} from '../../providers/adaptive-lighting.ts';
import type {CurvePoint} from '../../ui/curve-layout.ts';

const HALF_HOUR_MS = HOUR_MS / 2;

/** The readings from the local midnight before `now` to the one after: the colour temperature in kelvin at every half hour, 49 of them. */
export function alDayPoints(curve: AlCurve, now: number, fmt: Pick<Formatters, 'hourNow'>): CurvePoint[] {
  const midnight = now - fmt.hourNow(now) * HOUR_MS;
  return Array.from({length: DAY_MS / HALF_HOUR_MS + 1}, (_, i) => {
    const t = midnight + i * HALF_HOUR_MS;
    return {t, v: Math.round(curveKelvin(curve, t))};
  });
}
