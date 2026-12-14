// The id of the one sheet the Québec grid asks the shell for: a card's chart at full size, with the range tabs.
// Pattern: a named constant for the `<owner>.<name>` id of ADR 0021, so a sheet is asked for by a name the compiler checks.
// Must not: hold anything but the id and the names of what it can show, or be imported by the shell for more than naming them.

/** The chart sheet: the Demand, Where it comes from, Neighbours or Exchanges card asks for it, saying which in `{sel}`. */
export const CHART_SHEET = 'quebec.chart';

/** What the chart sheet shows: the demand, the mix of the sources, or the exchanges (the Neighbours card's and the Exchanges card's). */
export type ChartSel = 'demand' | 'mix' | 'exchanges';

/** What a card asks for. The Neighbours card's chart is the exchanges: its sheet shows the neighbours over the range, as the Exchanges card's. */
export type CardSel = ChartSel | 'ties';

/** The chart a sheet was asked to show, from its detail (`{sel}`), the demand when it was asked for with none. */
export function chartOf(detail: unknown): ChartSel {
  const sel =
    typeof detail === 'object' && detail !== null && 'sel' in detail && typeof detail.sel === 'string'
      ? detail.sel
      : undefined;
  return sel === 'mix' ? 'mix' : sel === 'exchanges' || sel === 'ties' ? 'exchanges' : 'demand';
}
