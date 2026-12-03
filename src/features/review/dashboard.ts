// reviewBar, reviewLayout and the item keys: what the Review is as a dashboard (spec 44, spec 45 Review 7): the header bar with its period stepper and its Month choice, and the default items of the page.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape every dashboard copies from Climate's: `reviewBar(inputs, deps): HeaderBarView`, `reviewLayout(): LayoutItem[]` and the keys the
// item kinds (`kinds.ts`) are named by. The bar's steps are the hub's, passed in as functions, so this stays a table test in Node.
// Must not: import Lit or the DOM, read the clock (`now` is passed), read an entity or the recorder, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import {noonOf, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import {addMonths, firstDay, periodWindow, type ReviewPeriod} from './core.ts';

/** The cover: the month's name, "How the house did" and its key figures. */
export const COVER_KEY = 'review:cover';
/** The summary written by AI: "In short", a few sentences from the figures, and Write. */
export const SUMMARY_KEY = 'review:summary';
/** The electricity card: its sentence, the 13-month strip, used, from the grid and the base load. */
export const POWER_KEY = 'review:power';
/** The Costs card: what the month's energy cost against last year, the price of a kWh and where the prices come from. */
export const COSTS_KEY = 'review:costs';
/** Where it went: the top uses as bars and everything else. */
export const DEVICES_KEY = 'review:devices';
/** The day's rhythm: the month's average power for each hour of the day, the busiest hour marked. */
export const RHYTHM_KEY = 'review:rhythm';
/** The weather against normal: the month outside, its degree days and precipitation. */
export const WEATHER_KEY = 'review:weather';
/** Indoors: the house's median inside, the warmest and coolest room. */
export const INDOOR_KEY = 'review:indoor';

/** The heat pump: its electricity per degree day against last year, its heat and COP. */
export const HEAT_PUMP_KEY = 'review:heat-pump';
/** The car: km driven, kWh charged at home and per 100 km, what charging cost. */
export const CAR_KEY = 'review:car';
/** The solar panels: what they made, the share the house used, their highest power. */
export const SOLAR_KEY = 'review:solar';
/** The batteries: what they took and gave, their round trip, cycles and worth. */
export const BATTERY_KEY = 'review:battery';
/** The water: what the house used against last year. */
export const WATER_KEY = 'review:water';
/** The gas: what the house used, per degree day, and split into heating and hot water with cooking. */
export const GAS_KEY = 'review:gas';
/** The household's own figures: `review:figure:0`, `review:figure:1`… in the config's order. */
export const FIGURE_PREFIX = 'review:figure:';

/** The Review's colour, its badge's and its cards'. */
export const REVIEW_COLOR = 'var(--c-home)';

/** What the bar is worded with. */
export interface ReviewBarDeps {
  t: Translate;
  fmt: Pick<Formatters, 'month' | 'isoDay' | 'integer'>;
  now: number;
}

/** What the bar shows and steps: the period on screen, the steps to the one before and after (absent at an end), and the choice of a month or a year. */
export interface ReviewBarInputs {
  period: ReviewPeriod;
  previous?: () => void;
  next?: () => void;
  kind?: (kind: ReviewPeriod['kind']) => void;
}

/** "October 2026": a month's name and year, the month's from the formatter (never a list); a year's name: "2026", or "Sep 2025 – Aug 2026" for a year that starts in another month than January. */
export function monthName(period: ReviewPeriod, {t, fmt}: Pick<ReviewBarDeps, 't' | 'fmt'>): string {
  if (period.kind === 'year') {
    if (period.startMonth === 1) return String(period.startYear);
    const last = addMonths(period.startYear, period.startMonth, 11);
    const short = (year: number, month: number) =>
      t('review.monthYear', {month: fmt.month(noonOf(firstDay(year, month), fmt), 'short'), year: String(year)});
    return t('review.yearSpan', {
      first: short(period.startYear, period.startMonth),
      last: short(last.year, last.month),
    });
  }
  const day = firstDay(period.year, period.month);
  return t('review.monthYear', {month: fmt.month(noonOf(day, fmt), 'long'), year: String(period.year)});
}

/** The period's words: "October 2026", or "1 to 14 December" for the month that runs. */
export function periodWords(period: ReviewPeriod, {t, fmt, now}: ReviewBarDeps): string {
  const window = periodWindow(period, fmt, now);
  if (period.kind === 'year')
    return window.sofar ? t('review.yearSofar', {year: monthName(period, {t, fmt})}) : monthName(period, {t, fmt});
  if (!window.sofar) return monthName(period, {t, fmt});
  const last = window.days[window.days.length - 1];
  const month = fmt.month(noonOf(firstDay(period.year, period.month), fmt), 'long');
  if (!last) return monthName(period, {t, fmt});
  return t('review.sofar', {first: 1, last: Number(last.slice(8)), month});
}

/** The bar: the badge, "Review" with the period as its sub-line, the stepper (by a month or a year) and the Month or Year choice. */
export function reviewBar({period, previous, next, kind}: ReviewBarInputs, deps: ReviewBarDeps): HeaderBarView {
  const {t} = deps;
  const words = periodWords(period, deps);
  return {
    icon: 'calcheck',
    color: REVIEW_COLOR,
    heading: t('review.title'),
    sub: words,
    chips: [],
    ranges: [
      {range: 'month', label: t('range.month.tab')},
      {range: 'year', label: t('range.year.tab')},
    ],
    range: period.kind,
    onRange: range => {
      if (range === 'month' || range === 'year') kind?.(range);
    },
    period: {
      label: words,
      ...(previous ? {previous} : {}),
      ...(next ? {next} : {}),
      previousLabel: t(period.kind === 'year' ? 'review.previousYear' : 'review.previousMonth'),
      nextLabel: t(period.kind === 'year' ? 'review.nextYear' : 'review.nextMonth'),
    },
  };
}

const item = (key: string, size: Size): Item => ({key, size});

/** The items of the page with nothing saved, the same order on every shape (spec 45, "The cards"): the cover across the row, the summary written by AI under it, the electricity card, the costs, where it went, the day's rhythm, the weather, the rooms, the heat pump, the car, the solar panels, the batteries, the water and the gas, then the household's own figures (`figures` of them); a card the house has nothing for is left
 * out. */
export function reviewLayout(figures = 0): Item[] {
  return [
    item(COVER_KEY, 'row'),
    item(SUMMARY_KEY, 'row'),
    item(POWER_KEY, 'l'),
    item(COSTS_KEY, 'w'),
    item(DEVICES_KEY, 'l'),
    item(RHYTHM_KEY, 'w'),
    item(WEATHER_KEY, 'l'),
    item(INDOOR_KEY, 'l'),
    item(HEAT_PUMP_KEY, 'w'),
    item(CAR_KEY, 'w'),
    item(SOLAR_KEY, 'w'),
    item(BATTERY_KEY, 'w'),
    item(WATER_KEY, 's'),
    item(GAS_KEY, 'w'),
    ...Array.from({length: figures}, (_, i) => item(`${FIGURE_PREFIX}${i}`, 's')),
  ];
}
