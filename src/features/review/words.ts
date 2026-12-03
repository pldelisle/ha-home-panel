// The Review's words: what the cover, the electricity card and its sheet say of a month's document, as plain view models the elements place (spec 45, Review 7; docs/design.md "Review": each card one sentence first).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core): the document and the formatters in, worded strings out, every word through `t`; a sentence is built from a Comparison
// with an ICU `select` on the direction and on what it is compared with, never by a model, so the card and the AI's observations (Review 17) cannot disagree.
// Must not: import Lit or the DOM, compute a figure the document does not hold, read the clock (`now` is passed), or word a string but through `t`.
import {money, noonOf, power, whole, type Formatters} from '../../core/i18n/format.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {compare, sameLastYear, type Comparison, type ReviewPeriod} from './core.ts';
import {monthName} from './dashboard.ts';
import type {MonthPeriod, ReviewMonth, StripBar} from './model.ts';

/** What the words need: the catalog and the formatters. */
export interface WordDeps {
  t: Translate;
  fmt: Formatters;
  /** The house's currency (`hass.config.currency`); a dollar, or none known, is written `$` as the rest of the panel does. */
  currency?: string | null;
}

/** What a figure is compared with, as the catalog's `select` names it. */
export type Against = 'lastYear' | 'sameDays' | 'twelve' | 'year';

/** A figure of a card or a sheet: its label, its value worded, its comparison worded short ("+21%") and in full for a screen reader. */
export interface FigureView {
  key: string;
  label: string;
  value: string;
  /** "+21%", "−4%", "≈"; empty when nothing is compared. */
  delta: string;
  direction: Comparison['direction'];
  /** What it was compared with, worded ("October 2025"), and its value there; empty when nothing is compared. */
  ref: string;
  refValue: string;
  /** The whole figure for a screen reader: "Used, 928 kWh, 21% more than October last year". */
  spoken: string;
}

/** A bar of a strip: its share of the tallest, its month's short name, and the month on screen marked. */
export interface StripView {
  /** `before`: last year's same month's height beside it, in a year's strip (null when it has no reading); undefined in a month's. */
  bars: {key: string; height: number; label: string; current: boolean; known: boolean; before?: number | null}[];
  /** The strip in words: each month and its figure. */
  spoken: string;
}

const KWH = 'kWh';

/** A quantity of energy: a whole number of kWh from 100, one decimal under it. */
export const kwhFigure = (fmt: Formatters, kwh: number): string => (kwh >= 100 ? whole(fmt, kwh) : fmt.fixed(kwh, 1));

/** What a comparison is against, for the period on screen: last year's same month (or last year, for a year), its same days while it runs, or the twelve months before. */
export function againstOf(
  comparison: Comparison,
  sofar: boolean,
  kind: ReviewPeriod['kind'] = 'month',
): Against | null {
  if (comparison.against === null) return null;
  if (comparison.against === 'twelve-months') return 'twelve';
  return sofar ? 'sameDays' : kind === 'year' ? 'year' : 'lastYear';
}

/** The cover's month: its name ("October") and its year, drawn as a large figure and its small unit. */
export const monthParts = (period: MonthPeriod, fmt: Formatters): [string, string] => [
  monthAlone(period, fmt).replace(/^./, first => first.toLocaleUpperCase()),
  String(period.year),
];

/** The month's name alone ("October"), which "than October last year" reads. */
const monthAlone = (period: ReviewPeriod, fmt: Formatters): string =>
  period.kind === 'year'
    ? String(period.startYear)
    : fmt.month(noonOf(`${period.year}-${String(period.month).padStart(2, '0')}-01`, fmt), 'long');

export const pctOf = (comparison: Comparison): number => Math.round(Math.abs(comparison.share ?? 0) * 100);

/** "+21%", "−4%", "≈", or empty. */
function deltaWords(comparison: Comparison, t: Translate): string {
  if (comparison.direction === null) return '';
  return t('review.delta', {direction: comparison.direction, pct: pctOf(comparison)});
}

/** "than October last year", "than the 12-month average" (French elides: "qu'en octobre l'an dernier"); `as` for "about as much as". */
export function thanWords(
  month: ReviewMonth,
  comparison: Comparison,
  {t, fmt}: WordDeps,
  word: 'than' | 'as' = 'than',
): string {
  const against = againstOf(comparison, month.window.sofar, month.period.kind);
  if (against === null) return '';
  return t(word === 'than' ? 'review.than' : 'review.as', {against, month: monthAlone(month.period, fmt)});
}

/** The reference's own name for a table: "October 2025", "The same days of October 2025", "12-month average". */
function refName(month: ReviewMonth, comparison: Comparison, {t, fmt}: WordDeps): string {
  const against = againstOf(comparison, month.window.sofar, month.period.kind);
  if (against === null) return '';
  return t('review.ref', {against, month: monthName(sameLastYear(month.period), {t, fmt})});
}

/** One figure with its comparison. */
export function figure(
  key: string,
  label: string,
  value: string,
  refValue: string,
  comparison: Comparison,
  month: ReviewMonth,
  deps: WordDeps,
): FigureView {
  const delta = deltaWords(comparison, deps.t);
  const than = thanWords(month, comparison, deps);
  const said =
    comparison.direction === null
      ? ''
      : deps.t('review.change', {
          direction: comparison.direction,
          pct: pctOf(comparison),
          than,
          as: thanWords(month, comparison, deps, 'as'),
        });
  return {
    key,
    label,
    value,
    delta,
    direction: comparison.direction,
    ref: refName(month, comparison, deps),
    refValue: comparison.ref === null ? '' : refValue,
    spoken: [label, value, said].filter(Boolean).join(', '),
  };
}

export const NONE: Comparison = {against: null, ref: null, delta: null, share: null, direction: null};

/** The electricity card's sentence: "The house used 21% more electricity than October last year", or what it used when nothing is compared. */
export function powerHeadline(month: ReviewMonth, deps: WordDeps): string {
  const comparison = month.compare.used;
  const {t, fmt} = deps;
  return t('review.power.headline', {
    direction: comparison.direction ?? 'none',
    pct: pctOf(comparison),
    than: thanWords(month, comparison, deps),
    as: thanWords(month, comparison, deps, 'as'),
    kwh: kwhFigure(fmt, month.energy.used),
  });
}

const watts = (fmt: Formatters, w: number | null): string => (w === null ? '' : power(fmt, w));

/** The electricity card's three figures: used, from the grid, the base load. */
export function powerFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const {t, fmt} = deps;
  const {energy, compare, lastYear} = month;
  const kwh = (n: number | null | undefined) => (n === null || n === undefined ? '' : `${kwhFigure(fmt, n)} ${KWH}`);
  return [
    figure('used', t('review.fig.used'), kwh(energy.used), kwh(compare.used.ref), compare.used, month, deps),
    figure(
      'imported',
      t('review.fig.imported'),
      kwh(energy.imported),
      kwh(lastYear?.imported),
      compare.imported,
      month,
      deps,
    ),
    ...(energy.baseLoadW === null
      ? []
      : [
          figure(
            'baseLoad',
            t('review.fig.baseLoad'),
            watts(fmt, energy.baseLoadW),
            watts(fmt, lastYear?.baseLoadW ?? null),
            compare.baseLoad,
            month,
            deps,
          ),
        ]),
  ];
}

/** Every figure of the electricity sheet: the card's, then what the house has of solar and batteries, the peaks, and the mean per day. */
export function powerSheetFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const {t, fmt} = deps;
  const {energy, lastYear} = month;
  const kwh = (n: number | null | undefined) => (n === null || n === undefined ? '' : `${kwhFigure(fmt, n)} ${KWH}`);
  const plain = (key: string, label: string, value: string, ref: string, now: number | null, then: number | null) =>
    figure(key, label, value, ref, lastYear && now !== null ? compare(now, then, [], 'amount') : NONE, month, deps);
  const days = Math.max(1, month.window.days.length);
  const rows: FigureView[] = [...powerFigures(month, deps)];
  if (energy.exported > 0 || month.lastYear?.exported)
    rows.push(
      plain(
        'exported',
        t('review.fig.exported'),
        kwh(energy.exported),
        kwh(lastYear?.exported),
        energy.exported,
        lastYear?.exported ?? null,
      ),
    );
  if (energy.solar !== null)
    rows.push(
      plain(
        'solar',
        t('review.fig.solar'),
        kwh(energy.solar),
        kwh(lastYear?.solar),
        energy.solar,
        lastYear?.solar ?? null,
      ),
    );
  if (energy.fromBattery !== null)
    rows.push(
      plain(
        'fromBattery',
        t('review.fig.fromBattery'),
        kwh(energy.fromBattery),
        kwh(lastYear?.fromBattery),
        energy.fromBattery,
        lastYear?.fromBattery ?? null,
      ),
      plain(
        'toBattery',
        t('review.fig.toBattery'),
        kwh(energy.toBattery),
        kwh(lastYear?.toBattery),
        energy.toBattery,
        lastYear?.toBattery ?? null,
      ),
    );
  if (energy.selfSufficiency !== null)
    rows.push(
      plain(
        'selfSufficiency',
        t('review.fig.selfSufficiency'),
        t('review.percent', {n: Math.round(energy.selfSufficiency * 100)}),
        '',
        null,
        null,
      ),
    );
  const perDay = energy.used / days;
  const lastPerDay = lastYear ? lastYear.used / Math.max(1, lastYear.daily.length) : null;
  rows.push(plain('perDay', t('review.fig.perDay'), kwh(perDay), kwh(lastPerDay), perDay, lastPerDay));
  if (energy.peakImport)
    rows.push(
      plain(
        'peakImport',
        t('review.fig.peakImport'),
        t('review.peakAt', {
          power: watts(fmt, energy.peakImport.kw * 1000),
          date: fmt.dateWeekday(energy.peakImport.at),
          hour: fmt.hour(energy.peakImport.at),
        }),
        '',
        null,
        null,
      ),
    );
  if (energy.peakExport)
    rows.push(
      plain(
        'peakExport',
        t('review.fig.peakExport'),
        t('review.peakAt', {
          power: watts(fmt, energy.peakExport.kw * 1000),
          date: fmt.dateWeekday(energy.peakExport.at),
          hour: fmt.hour(energy.peakExport.at),
        }),
        '',
        null,
        null,
      ),
    );
  return rows;
}

/** The 13-month strip: each bar's height as a share of the tallest, the months' short names, and the strip in words. */
export function stripView(strip: readonly StripBar[], {t, fmt}: WordDeps): StripView {
  const top = Math.max(0, ...strip.map(bar => Math.max(bar.value ?? 0, bar.before ?? 0)));
  const name = (bar: StripBar) => fmt.month(noonOf(`${bar.key}-01`, fmt), 'short');
  const share = (value: number | null) => (top > 0 && value !== null ? value / top : 0);
  const bars = strip.map(bar => ({
    key: bar.key,
    height: share(bar.value),
    label: name(bar),
    current: bar.current,
    known: bar.value !== null,
    ...(bar.before === undefined ? {} : {before: bar.before === null ? null : share(bar.before)}),
  }));
  const spoken = strip
    .filter(bar => bar.value !== null || (bar.before ?? null) !== null)
    .map(bar =>
      [
        ...(bar.value === null
          ? []
          : [t('review.stripMonth', {month: `${name(bar)} ${bar.year}`, kwh: kwhFigure(fmt, bar.value)})]),
        ...(bar.before === undefined || bar.before === null
          ? []
          : [t('review.stripMonth', {month: `${name(bar)} ${bar.year - 1}`, kwh: kwhFigure(fmt, bar.before)})]),
      ].join(', '),
    )
    .join(', ');
  return {bars, spoken};
}

/** The currencies written with the panel's `$`: the dollars, and a house whose currency is not known. */
const DOLLARS = new Set(['USD', 'CAD', 'AUD', 'NZD']);

/** A sum of money in the house's currency: `$142` (`142 $` in French), or `142 EUR` for a currency the panel has no sign for; whole in a headline, cents in a table. */
export function cash(amount: number, kind: 'headline' | 'cents', {t, fmt, currency}: WordDeps): string {
  const figure = money(fmt, amount, kind);
  return currency && !DOLLARS.has(currency)
    ? t('review.moneyIn', {amount: figure, currency})
    : t('review.money', {amount: figure});
}

/** The cover's figures, as the hero card's chips: what the house used and what its energy cost, or, once, that the house has no price. */
export function coverFigures(month: ReviewMonth, deps: WordDeps): {icon: 'bolt' | 'coin'; text: string}[] {
  const {t, fmt} = deps;
  const {energy} = month;
  const cost = energy.cost.total;
  return [
    {icon: 'bolt', text: t('review.cover.used', {kwh: kwhFigure(fmt, energy.used)})},
    {
      icon: 'coin',
      text:
        cost === null
          ? t('review.cover.noCost')
          : t(cost < 0 ? 'review.cover.earned' : 'review.cover.cost', {amount: cash(Math.abs(cost), 'headline', deps)}),
    },
  ];
}
