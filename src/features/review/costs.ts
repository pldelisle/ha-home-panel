// The Costs card's and sheet's words (spec 45, Review 8): what the month's energy cost against last year, the average price of a kWh, where the prices come from, and the sheet's every amount (bought, sold, fixed, total, per day).
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as words.ts: the month's document and the formatters in, worded view models out; a comparison is the core's `compare`, so the card's
// sentence and its figure cannot disagree. A negative total is worded as what the house earned, never as a negative cost.
// Must not: import Lit or the DOM, compute a cost the document does not hold (Review 5's `reviewEnergy` prices the month), read the clock, or word a string but through `t`.
import {compare, type Comparison} from './core.ts';
import type {ReviewMonth} from './model.ts';
import {cash, figure, NONE, thanWords, type FigureView, type WordDeps} from './words.ts';

/** The month has a cost: the energy dashboard's prices or the settings' tariff priced it. */
export const hasCost = (month: ReviewMonth): boolean => month.energy.cost.total !== null;

/** The total against last year's, when both are known and the house paid in both (an earned month is not compared). */
function totalComparison(month: ReviewMonth): Comparison {
  const now = month.energy.cost.total;
  const then = month.lastYear?.cost.total ?? null;
  if (now === null || now < 0 || then === null || then < 0) return NONE;
  return compare(now, then, [], 'amount');
}

/** The card's sentence: "Energy cost $142, $18 more than October last year", "The house earned $20", or that the month has no price. */
export function costsHeadline(month: ReviewMonth, deps: WordDeps): string {
  const {t} = deps;
  const total = month.energy.cost.total;
  if (total === null) return t('review.costs.none');
  const comparison = totalComparison(month);
  const diff = comparison.ref === null ? 0 : Math.abs(total - comparison.ref);
  return t('review.costs.headline', {
    earned: total < 0 ? 'yes' : 'no',
    amount: cash(Math.abs(total), 'headline', deps),
    direction: comparison.direction ?? 'none',
    diff: cash(diff, 'headline', deps),
    than: thanWords(month, comparison, deps),
    as: thanWords(month, comparison, deps, 'as'),
  });
}

/** Where the prices come from: "From your energy dashboard's prices", "From the tariff in the settings"; empty without a price. */
export function costsSource(month: ReviewMonth, {t}: WordDeps): string {
  const {source} = month.energy.cost;
  return source === null ? '' : t('review.costs.source', {source});
}

const days = (month: ReviewMonth) => Math.max(1, month.window.days.length);

/** The card's figures: the total with its comparison, the average price of a kWh and the cost per day. */
export function costsFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const {t} = deps;
  const {cost} = month.energy;
  const {lastYear} = month;
  if (cost.total === null) return [];
  const amount = (n: number | null | undefined, kind: 'headline' | 'cents' = 'headline') =>
    n === null || n === undefined ? '' : cash(n, kind, deps);
  const perDay = cost.total / days(month);
  const lastPerDay = lastYear?.cost.total == null ? null : lastYear.cost.total / Math.max(1, lastYear.daily.length);
  const plain = (key: string, label: string, value: string, ref: string, now: number | null, then: number | null) =>
    figure(
      key,
      label,
      value,
      ref,
      now !== null && then !== null ? compare(now, then, [], 'amount') : NONE,
      month,
      deps,
    );
  return [
    figure(
      'total',
      t(cost.total < 0 ? 'review.fig.earned' : 'review.fig.cost'),
      amount(Math.abs(cost.total)),
      amount(lastYear?.cost.total),
      totalComparison(month),
      month,
      deps,
    ),
    plain(
      'perKwh',
      t('review.fig.perKwh'),
      amount(cost.perKwh, 'cents'),
      amount(lastYear?.cost.perKwh, 'cents'),
      cost.perKwh,
      lastYear?.cost.perKwh ?? null,
    ),
    plain('perDay', t('review.fig.perDay'), amount(perDay, 'cents'), amount(lastPerDay, 'cents'), perDay, lastPerDay),
  ];
}

/** Every amount of the Costs sheet: bought, sold, the fixed costs and the gas when the house has them, then the card's figures. */
export function costsSheetFigures(month: ReviewMonth, deps: WordDeps): FigureView[] {
  const {t} = deps;
  const {cost} = month.energy;
  const last = month.lastYear?.cost ?? null;
  if (cost.total === null) return [];
  const row = (key: 'bought' | 'sold' | 'fixed' | 'gas', label: string): FigureView[] => {
    const now = cost[key];
    if (now === null || (key === 'sold' && now === 0)) return [];
    const then = last?.[key] ?? null;
    return [
      figure(
        key,
        label,
        cash(now, 'cents', deps),
        then === null ? '' : cash(then, 'cents', deps),
        then === null ? NONE : compare(now, then, [], 'amount'),
        month,
        deps,
      ),
    ];
  };
  return [
    ...row('bought', t('review.fig.bought')),
    ...row('sold', t('review.fig.sold')),
    ...row('fixed', t('review.fig.fixed')),
    ...row('gas', t('review.fig.gasCost')),
    ...costsFigures(month, deps),
  ];
}
