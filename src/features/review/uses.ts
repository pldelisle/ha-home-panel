// "Where it went": the devices card's and sheet's words (spec 45, Review 8): the month's top uses as bars with their kWh and share, everything else as the rest, and the sheet's every use ranked with its cost and its change from
// last year, a device's children under it.
// Pattern: functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), as words.ts: the month's document in, worded view models out. The shares are rounded by the largest remainder (Hamilton's
// method), so the card's bars and the rest add to 100 %; when the devices report more than the meter (`overMeter`, the Energy tab's case) the card says so once and draws no rest.
// Must not: import Lit or the DOM, compute an energy the document does not hold (Review 5's `reviewEnergy` splits the month), read the clock, or word a string but through `t`.
import {compare} from './core.ts';
import type {ReviewUseEnergy} from './energy.ts';
import type {ReviewMonth} from './model.ts';
import {cash, kwhFigure, NONE, pctOf, thanWords, type WordDeps} from './words.ts';

/** How many uses the card draws before the rest. */
export const TOP_USES = 5;

/** A use's bar on the card: its name, its kWh, its whole share and its width beside the largest. */
export interface UseBar {
  key: string;
  name: string;
  kwh: string;
  pct: number;
  /** The share worded: "48%" ("48 %" in French). */
  share: string;
  /** The bar's length, 0 to 1, against the largest bar. */
  width: number;
  /** The bar in words: "Heating: 412 kWh, 48%". */
  spoken: string;
}

/** The card: its sentence, the top uses, everything else (none when the devices report more than the meter), and that case's one note. */
export interface WhereView {
  headline: string;
  bars: UseBar[];
  rest: UseBar | null;
  overMeter: boolean;
}

/** A row of the sheet: a use ranked, its share, what it cost and its change from last year; `depth` 1 for a device's child. */
export interface UseRow {
  key: string;
  name: string;
  depth: 0 | 1;
  kwh: string;
  share: string;
  cost: string;
  delta: string;
  direction: string;
  spoken: string;
}

/** A use's name: the energy dashboard's, or the panel's own words for heating, the water heater and the car. */
export const useName = (use: Pick<ReviewUseEnergy, 'key' | 'name'>, {t}: Pick<WordDeps, 't'>): string =>
  use.name ?? t('review.use', {key: use.key});

/** Whole percentages of `parts` that add to `total`'s 100 %: each rounded down, then the largest remainders rounded up. */
export function wholeShares(parts: readonly number[], total: number): number[] {
  if (total <= 0) return parts.map(() => 0);
  const exact = parts.map(part => (part / total) * 100);
  const shares = exact.map(Math.floor);
  const target = Math.min(100, Math.round(exact.reduce((a, b) => a + b, 0)));
  const order = exact.map((value, i) => [value - Math.floor(value), i] as const).sort((a, b) => b[0] - a[0]);
  for (let left = target - shares.reduce((a, b) => a + b, 0), k = 0; left > 0 && k < order.length; left--, k++)
    shares[order[k][1]] += 1;
  return shares;
}

const byKwh = (a: ReviewUseEnergy, b: ReviewUseEnergy) => b.kwh - a.kwh;

/** The uses a total adds (a child's energy is in its parent's), largest first, without the ones that used nothing. */
const counted = (month: ReviewMonth) => month.energy.uses.filter(use => use.parent === null && use.kwh > 0).sort(byKwh);

/** The card: the top five uses and everything else, their shares adding to 100 %, or, when the devices report more than the meter, the uses alone and the note. */
export function whereView(month: ReviewMonth, deps: WordDeps): WhereView {
  const {t, fmt} = deps;
  const {energy} = month;
  const uses = counted(month);
  const top = uses.slice(0, TOP_USES);
  const others = uses.slice(TOP_USES).reduce((sum, use) => sum + use.kwh, 0);
  const overMeter = energy.overMeter;
  const restKwh = overMeter ? 0 : energy.rest + others;
  const total = overMeter ? uses.reduce((sum, use) => sum + use.kwh, 0) : energy.used;
  const shares = wholeShares([...top.map(use => use.kwh), ...(overMeter ? [] : [restKwh])], total);
  const largest = Math.max(0, ...top.map(use => use.kwh), overMeter ? 0 : restKwh);
  const bar = (key: string, name: string, kwh: number, pct: number): UseBar => ({
    key,
    name,
    kwh: `${kwhFigure(fmt, kwh)} kWh`,
    pct,
    share: t('review.percent', {n: pct}),
    width: largest > 0 ? kwh / largest : 0,
    spoken: t('review.devices.row', {name, kwh: kwhFigure(fmt, kwh), pct}),
  });
  const bars = top.map((use, i) => bar(use.key, useName(use, deps), use.kwh, shares[i] ?? 0));
  const first = bars[0];
  return {
    headline: first ? t('review.devices.headline', {name: first.name, pct: first.pct}) : t('review.devices.none'),
    bars,
    rest:
      overMeter || bars.length === 0 ? null : bar('rest', t('review.devices.rest'), restKwh, shares[top.length] ?? 0),
    overMeter,
  };
}

/** The sheet's table: every use ranked, each device's children under it, then everything else, with the share of the month, the cost and the change from last year. */
export function useRows(month: ReviewMonth, deps: WordDeps): UseRow[] {
  const {t, fmt} = deps;
  const {energy, lastYear} = month;
  const used = energy.used;
  const row = (use: ReviewUseEnergy, depth: 0 | 1): UseRow => {
    const before = lastYear?.uses.find(other => other.key === use.key)?.kwh ?? null;
    const comparison = before === null || before <= 0 ? NONE : compare(use.kwh, before, [], 'amount');
    const name = useName(use, deps);
    const share = used > 0 ? Math.round((use.kwh / used) * 100) : 0;
    const said =
      comparison.direction === null
        ? ''
        : t('review.change', {
            direction: comparison.direction,
            pct: pctOf(comparison),
            than: thanWords(month, comparison, deps),
            as: thanWords(month, comparison, deps, 'as'),
          });
    return {
      key: use.key,
      name,
      depth,
      kwh: `${kwhFigure(fmt, use.kwh)} kWh`,
      share: t('review.percent', {n: share}),
      cost: use.cost === null ? '—' : cash(use.cost, 'cents', deps),
      delta:
        comparison.direction === null
          ? ''
          : t('review.delta', {direction: comparison.direction, pct: pctOf(comparison)}),
      direction: comparison.direction ?? '',
      spoken: [name, `${kwhFigure(fmt, use.kwh)} kWh`, t('review.percent', {n: share}), said]
        .filter(Boolean)
        .join(', '),
    };
  };
  const parents = energy.uses.filter(use => use.parent === null).sort(byKwh);
  const rows = parents.flatMap(parent => [
    row(parent, 0),
    ...energy.uses
      .filter(use => use.parent === parent.key)
      .sort(byKwh)
      .map(child => row(child, 1)),
  ]);
  // a child whose parent the month does not list is ranked with the parents
  const orphans = energy.uses
    .filter(use => use.parent !== null && !parents.some(parent => parent.key === use.parent))
    .sort(byKwh)
    .map(use => row(use, 0));
  const rest = energy.overMeter
    ? []
    : [
        {
          key: 'rest',
          name: t('review.devices.rest'),
          depth: 0 as const,
          kwh: `${kwhFigure(fmt, energy.rest)} kWh`,
          share: t('review.percent', {n: used > 0 ? Math.round((energy.rest / used) * 100) : 0}),
          cost: '—',
          delta: '',
          direction: '',
          spoken: [t('review.devices.rest'), `${kwhFigure(fmt, energy.rest)} kWh`].join(', '),
        },
      ];
  return [...rows, ...orphans, ...rest];
}

/** The sheet's chart: the top-level uses and everything else, as names and kWh, largest first. */
export function useBars(month: ReviewMonth, deps: WordDeps): {names: string[]; kwh: number[]} {
  const uses = counted(month);
  const rest = month.energy.overMeter ? [] : [{name: deps.t('review.devices.rest'), kwh: month.energy.rest}];
  const all = [...uses.map(use => ({name: useName(use, deps), kwh: use.kwh})), ...rest];
  return {names: all.map(item => item.name), kwh: all.map(item => +item.kwh.toFixed(1))};
}
