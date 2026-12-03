// What the Weather sheets' models share in tests: the store's formats and `t` in a language, an instant and the test house's place.
// Pattern: a test helper at the pure-function seam (ADR 0005), as support.ts is; it builds them the way the store does.
// Must not: hold an expectation, or reach into a model.
import {createFormatters} from '../../../../src/core/i18n/format.ts';
import {panelLocale} from '../../../../src/core/i18n/locale.ts';
import {createMessages} from '../../../../src/core/i18n/messages.ts';
import type {ForecastEntry} from '../../../../src/providers/weather-source.ts';
import {REFERENCE_MS} from '../../../houses/clock.mjs';
import {fullHouse, type Language} from './support.ts';

export const HOUR = 36e5;
export const DAY = 864e5;
/** The test house's place (Toronto), where the reference instant is a Saturday at 2 pm. */
export const PLACE = {latitude: 43.65, longitude: -79.38};

/** The formats, the catalog and the place, at an instant, in a language. */
export function depsOf(language: Language = 'en', now: number = REFERENCE_MS) {
  const locale = panelLocale({...fullHouse, locale: {language}}, {timeZone: 'America/Toronto', browserLocale: 'en'});
  return {now, fmt: createFormatters(locale), t: createMessages(locale).t, ...PLACE};
}

/** The local midnight (Toronto, on standard time since 1 November) that began 2026-11-07. */
export const MIDNIGHT = Date.parse('2026-11-07T00:00:00-05:00');

/** Hourly forecast entries from `from`, one an hour for `count` hours, each made by `make(i)`. */
export const hourlyFrom = (from: number, count: number, make: (i: number) => Partial<ForecastEntry>): ForecastEntry[] =>
  Array.from({length: count}, (_, i) => ({datetime: from + i * HOUR, ...make(i)}));
