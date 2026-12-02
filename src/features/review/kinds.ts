// The Review's item kinds (spec 45, spec 40 "The item registry"): the cover and the electricity card, each a kind the Review page's grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-review-item>`, draws them, told which by `which`.
// A kind is known while the house has an electricity source (`reviewHubFor(store).sources()`), as the tab is.
// Must not: read the recorder, draw (the element does), or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import {COVER_KEY, POWER_KEY} from './dashboard.ts';
import {reviewHubFor} from './hub.ts';
import './review-item.ts'; // defines <hp-review-item>
import type {ReviewPart} from './review-item.ts';

/**
 * Whether the house has anything to review: the energy dashboard's grid, or a meter or grid power of the panel's config that the house has (the config names a default meter every house is given). Until the first states arrive
 * the tab is shown, as Climate's is.
 */
export function hasReview({store}: Pick<FeatureEnv, 'store'>): boolean {
  if (!store.hass) return true;
  const sources = reviewHubFor(store).sources();
  if (sources.origin === 'energy-dashboard') return true;
  const {states} = store.hass;
  return sources.origin === 'panel-config' && sources.imports.some(source => source.stat in states);
}

const single = (
  key: string,
  part: ReviewPart,
  spec: Pick<ItemKind, 'sizes' | 'default'>,
  name: (env: FeatureEnv) => string,
): ItemKind => ({
  prefix: key,
  group: 'cards',
  ...spec,
  keys: env => (hasReview(env) ? [key] : []),
  known: (_key, env) => hasReview(env),
  name: (_key, env) => name(env),
  template: (itemKey: string, size: Size, _env: FeatureEnv, ctx: ItemContext) =>
    html`<hp-review-item data-key=${itemKey} data-size=${size} .which=${part} .active=${ctx.active}></hp-review-item>`,
});

export const coverKind = single(COVER_KEY, 'cover', {sizes: ['w', 'l', 'row'], default: 'row'}, env =>
  env.store.t('review.title'),
);

export const powerKind = single(POWER_KEY, 'power', {sizes: ['w', 'l', 'row'], default: 'l'}, env =>
  env.store.t('review.power.name'),
);

/** Every kind the Review contributes, in the order the library and a layout meet them. */
export const reviewKinds: readonly ItemKind[] = [coverKind, powerKind];
