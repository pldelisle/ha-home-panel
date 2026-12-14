// The Québec grid item kinds (spec 55, spec 44, spec 40, "The item registry"): the demand right now, the demand chart, where the electricity comes from, the neighbours, the exchanges, the shape of the day and the energy used each day, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-quebec-item>`, draws them all, told which by `which`. A kind is known while the house has the grid (its demand
// sensor), and all seven are Cards. Each is as tall as its content (`data-fit`), the charts and the latest hour's rows being what sets the height; a card is a tablet's two columns wide (`w`), or a phone's width, and the mix a row across the page.
// Must not: read an entity but through `inputs.ts` (`gridOf`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './quebec-item.ts'; // defines <hp-quebec-item>
import {PARTS, keyOf, partOf, type Part} from './dashboard.ts';
import {gridOf} from './inputs.ts';
import type {MessageKey} from '../../core/i18n/en.ts';

/** The words of each card, for the library and a screen reader. */
const NAMES: Record<Part, MessageKey> = {
  now: 'quebec.now.title',
  demand: 'quebec.demand.title',
  mix: 'quebec.mix.title',
  ties: 'quebec.ties.title',
  exchanges: 'quebec.exchanges.title',
  day: 'quebec.day.title',
  daily: 'quebec.daily.title',
};

/** The sizes of a card: the width of two columns of a tablet (a phone's whole), a square of two by two, or a row across the page. */
const SIZES: ItemKind['sizes'] = ['w', 'l', 'row'];

const hasGrid = (env: FeatureEnv): boolean => gridOf(env.store) !== null;

/** The item as the grid's child: the one element, told which card it is. */
const draw = (part: Part) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-quebec-item
      data-key=${key}
      data-size=${size}
      data-fit
      .which=${part}
      .active=${ctx.active}
    ></hp-quebec-item>`;
  };

const kindOf = (part: Part): ItemKind => ({
  prefix: keyOf(part),
  group: 'cards',
  sizes: SIZES,
  default: part === 'mix' ? 'row' : 'w',
  keys: env => (hasGrid(env) ? [keyOf(part)] : []),
  known: (key, env) => partOf(key) === part && hasGrid(env),
  name: (_key, env) => env.store.t(NAMES[part]),
  template: draw(part),
});

/** Every kind the Québec grid contributes, in the order the library and a layout meet them. */
export const quebecKinds: readonly ItemKind[] = PARTS.map(kindOf);
