// quebecBar, quebecLayout and the item keys: what the Québec grid is as a dashboard (spec 44, ADR 0047, spec 55): the header bar's properties and the default items of the page, from the house's inputs.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Energy's and Climate's `dashboard.ts` set: `quebecBar(inputs, deps): HeaderBarView`, `quebecLayout(): LayoutItem[]` and the keys the item kinds (`kinds.ts`) are named by;
// every word goes through `deps.t`. The bar has the range tabs (2 days, Week, Month, Year) that the dashboard pane holds and gives to the items and the sheet (`dashboardRangeContext`), as Climate's does.
// The page is seven cards (the demand now, the demand chart, where the electricity comes from, the neighbours, the exchanges, the shape of the day and the energy used each day), each as tall as its content (`data-fit`); the source line at the foot is the pane's, not an item.
// Must not: import Lit or the DOM, read an entity (the provider does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Formatters} from '../../core/i18n/format.ts';
import type {Item, Size} from '../../core/layout.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import {RANGES, type Range} from '../../ui/ranges.ts';
import type {GridInputs} from './inputs.ts';
import {subOf} from './model.ts';

/** What a key is, as the item element is told: the part of the page it draws; the key of each is `quebec:<part>`, one of its kind. */
export const PARTS = ['now', 'demand', 'mix', 'ties', 'exchanges', 'day', 'daily'] as const;
export type Part = (typeof PARTS)[number];

export const keyOf = (part: Part): string => `quebec:${part}`;
/** The part a key names, or undefined for a key that names none. */
export const partOf = (key: string): Part | undefined => PARTS.find(part => keyOf(part) === key);

/** The tab of each range: the page's "2 days" for the feeds' range, the kit's words for the others. */
const TAB_KEYS = {
  day: 'quebec.range.day',
  week: RANGES.week.tabKey,
  month: RANGES.month.tabKey,
  year: RANGES.year.tabKey,
} as const satisfies Record<Range, string>;

/** What the bar is worded with. */
export interface QuebecBarDeps {
  t: Translate;
  fmt: Formatters;
  now: number;
}

/**
 * The bar of the page: the tower badge and the name, who publishes the data and when its demand was last updated, and the range tabs. The page holds the range the tabs choose; there are no chips, as the figures are the page's.
 */
export function quebecBar(inputs: GridInputs | null, deps: QuebecBarDeps): HeaderBarView {
  const {t} = deps;
  return {
    icon: 'tower',
    color: 'var(--c-home)',
    heading: t('quebec.title'),
    ...(inputs ? {sub: subOf(inputs, deps)} : {}),
    chips: [],
    ranges: (Object.keys(TAB_KEYS) as Range[]).map(range => ({range, label: t(TAB_KEYS[range])})),
  };
}

const item = (part: Part, size: Size): Item => ({key: keyOf(part), size});

/** The items of the page with nothing saved: the hero and the demand chart side by side on a tablet (a column each; a phone's one), the mix across the page, the neighbours and the exchanges, the shape of the day and the energy used each day. */
export function quebecLayout(): Item[] {
  return [
    item('now', 'w'),
    item('demand', 'w'),
    item('mix', 'row'),
    item('ties', 'w'),
    item('exchanges', 'w'),
    item('day', 'w'),
    item('daily', 'w'),
  ];
}
