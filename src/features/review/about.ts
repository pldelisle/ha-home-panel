// About this review (spec 45, Review 18), the cover's sheet in words: where the figures come from (the energy dashboard or the panel's settings, the prices, the weather, the AI Task), what was left out and why
// (a setup issue, a meter that starts after the period began, the rooms with no readings, the hours a meter jumped and was skipped) and what leaves the house (the rounded location to Open-Meteo, the figures to the AI Task).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as words.ts: the period's documents and the house's sources in, worded lines out, so a fixture test reads every case.
// Must not: import Lit or the DOM, compute a figure the documents do not hold, read the clock, storage or an entity, or word a string but through `t`.
import {noonOf} from '../../core/i18n/format.ts';
import {WATER_CAP, type ReviewSources} from './core.ts';
import type {IndoorRoom, ReviewIndoor} from './indoor.ts';
import type {ReviewMonth} from './model.ts';
import {weatherSource} from './outside.ts';
import type {MonthWeather} from './weather.ts';
import type {WordDeps} from './words.ts';

/** What the About sheet reads: the period's document, the house's sources, the weather and the rooms as read (null when not), and the settings that change what leaves the house. */
export interface AboutInputs {
  month: ReviewMonth;
  sources: Pick<ReviewSources, 'origin' | 'issues'>;
  weather: MonthWeather | null;
  indoor: ReviewIndoor | null;
  /** `review.max_hour_kwh`. */
  maxHourKwh: number;
  /** `review.open_meteo`, and whether the house has a location to send. */
  openMeteo: boolean;
  /** The summary's AI Task is set (`review.summary.entity` or `ask.entity`). */
  summary: boolean;
  /** The household has figures of its own (`review.figures`). */
  figures: boolean;
}

/** The sheet's three lists. */
export interface AboutView {
  sources: string[];
  leftOut: string[];
  privacy: string[];
}

/** What the About words need: the catalog, the formatters and a room's name (the panel's room-name rule, as the Indoors sheet's). */
export interface AboutDeps extends WordDeps {
  name: (room: IndoorRoom) => string;
}

/** An ICU select key has no hyphen: `energy-dashboard` is selected as `energyDashboard`. */
const selector = (key: string): string => key.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

/** Where the figures come from, what was left out (or that nothing was), and what leaves the house. */
export function aboutView(inputs: AboutInputs, deps: AboutDeps): AboutView {
  const {month, sources, weather, indoor, maxHourKwh, openMeteo, summary, figures} = inputs;
  const {t, fmt} = deps;
  const {energy} = month;
  const where = weather ? weatherSource(weather, deps) : '';
  const silent = (indoor?.rooms ?? []).filter(room => !room.known);
  const water = energy.utilities.water;
  const leftOut = [
    ...sources.issues.map(issue => t('review.about.issue', {issue: selector(issue)})),
    ...(energy.partialFrom === null
      ? []
      : [
          t('review.about.partialFrom', {
            day: Number(fmt.isoDay(energy.partialFrom).slice(8)),
            month: fmt.month(noonOf(fmt.isoDay(energy.partialFrom), fmt), 'long'),
          }),
        ]),
    ...(silent.length ? [t('review.about.silentRooms', {rooms: silent.map(deps.name).join(', ')})] : []),
    ...(energy.glitches > 0 ? [t('review.about.glitches', {n: energy.glitches, cap: fmt.integer(maxHourKwh)})] : []),
    ...(water && water.glitches > 0
      ? [
          t('review.about.waterGlitches', {
            n: water.glitches,
            cap: `${fmt.integer(WATER_CAP[water.unit])} ${water.unit}`,
          }),
        ]
      : []),
  ];
  return {
    sources: [
      t('review.about.origin', {origin: selector(sources.origin ?? 'none')}),
      t('review.about.prices', {source: energy.cost.source ?? 'none'}),
      ...(where ? [where] : []),
      ...(figures ? [t('review.about.figures')] : []),
      ...(summary ? [t('review.about.summary')] : []),
    ],
    leftOut: leftOut.length ? leftOut : [t('review.about.nothingLeftOut')],
    privacy: [
      t(openMeteo ? 'review.about.openMeteo' : 'review.about.noOpenMeteo'),
      ...(summary ? [t('review.about.aiTask')] : []),
      t('review.about.local'),
    ],
  };
}
