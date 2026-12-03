// barLayout: where a chart card's stacked bars go: one column per slot of a fixed run (the day's 24 hours), each part a height in percent of the tallest column, and the slots with no reading yet left as empty columns.
// Pattern: a pure layout function (Feathers, The Humble Dialog Box), the bars' twin of `curveLayout`: `<hp-chart-card>` draws what it returns and holds none of it, so the rules are a table test in Node (ADR 0005).
// Must not: read the DOM, a locale or the clock, colour a part (the owner names a colour per part's index), format a value, or fetch anything.

/** One slot's reading: its parts (the same parts in the same order for every slot, a stack drawn bottom up). */
export interface StackedBar {
  parts: readonly number[];
}

/** A column as drawn: its parts' heights in percent of the plot, bottom up; empty for a slot with no reading yet. */
export interface BarColumn {
  heights: number[];
  empty: boolean;
}

/** The columns of `slots` slots, the readings filling them from the first; the tallest stack reaches the top. */
export function barLayout(bars: readonly StackedBar[], slots: number): BarColumn[] {
  const totals = bars.map(bar => bar.parts.reduce((sum, part) => sum + Math.max(0, part), 0));
  const top = Math.max(0, ...totals);
  return Array.from({length: Math.max(slots, bars.length)}, (_, i): BarColumn => {
    const bar = bars[i];
    if (!bar) return {heights: [], empty: true};
    return {heights: bar.parts.map(part => (top > 0 ? (Math.max(0, part) / top) * 100 : 0)), empty: false};
  });
}
