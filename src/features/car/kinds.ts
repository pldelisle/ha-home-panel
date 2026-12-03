// The Car item kinds (spec 44, spec 40, "The item registry"): the car's hero card, the charger, this charge, the car's numbers, the lock, the charging switch, the map, the tires, the departure, the odometer and the charging history, each as a kind a page of the page grid can hold.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); one element, `<hp-car-item>`, draws them all, told which by `which`.
// A kind is known while the house has what it shows (`hasPart`): a house with no FordPass car has none of them, one with no Wallbox no charger or charging tile, one with no departure switch no departure tile, a tracker with no coordinates no map, a car whose cable is out no "This charge". All eleven are Cards.
// Must not: read an entity but through `inputs.ts` (`carOf`), draw (the element does), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {Size} from '../../core/layout.ts';
import type {FeatureEnv, ItemContext, ItemKind} from '../../ui/feature.ts';
import './car-item.ts'; // defines <hp-car-item>
import {PARTS, hasPart, partKey, partOf, type CarPart} from './dashboard.ts';
import {carOf} from './inputs.ts';

/** The item as the grid's child: the one element, told which part of the page it is. */
const draw = (part: CarPart) =>
  function template(key: string, size: Size, _env: FeatureEnv, ctx: ItemContext) {
    return html`<hp-car-item data-key=${key} data-size=${size} .which=${part} .active=${ctx.active}></hp-car-item>`;
  };

const has = (part: CarPart, env: FeatureEnv): boolean => {
  const inputs = carOf(env.store);
  return inputs !== null && hasPart(part, inputs);
};

/** The words an item is called by in the library and to a screen reader: the car's own name for the hero, the tile's for the rest. */
const nameOf = (part: CarPart, env: FeatureEnv): string => {
  const {t} = env.store;
  switch (part) {
    case 'hero':
      return carOf(env.store)?.car?.name || t('car.title');
    case 'charger':
      return t('car.item.charger');
    case 'session':
      return t('car.item.session');
    case 'numbers':
      return t('car.item.numbers');
    case 'lock':
      return t('car.item.lock');
    case 'charging':
      return t('car.item.charging');
    case 'tires':
      return t('car.item.tires');
    case 'map':
      return t('car.item.map');
    case 'departure':
      return t('car.departure.title');
    case 'odometer':
      return t('car.odometer');
    case 'history':
      return t('car.sessions.title');
  }
};

/** What each part allows: its sizes and the one it takes by default (spec 44, "The panes, as dashboards"). */
const RULES: Record<CarPart, Pick<ItemKind, 'sizes' | 'default'>> = {
  hero: {sizes: ['w', 'l', 'row'], default: 'l'},
  charger: {sizes: ['s', 'w'], default: 'w'},
  session: {sizes: ['s', 'w'], default: 's'},
  numbers: {sizes: ['s', 'w'], default: 's'},
  lock: {sizes: ['s', 'w'], default: 's'},
  charging: {sizes: ['s', 'w'], default: 's'},
  map: {sizes: ['w', 'l', 'row'], default: 'w'},
  tires: {sizes: ['w', 'l'], default: 'w'},
  departure: {sizes: ['s', 'w'], default: 's'},
  odometer: {sizes: ['s', 'w'], default: 's'},
  history: {sizes: ['w', 'l', 'row'], default: 'w'},
};

const kindOf = (part: CarPart): ItemKind => ({
  prefix: partKey(part),
  group: 'cards',
  ...RULES[part],
  keys: env => (has(part, env) ? [partKey(part)] : []),
  known: (key, env) => partOf(key) === part && has(part, env),
  name: (_key, env) => nameOf(part, env),
  template: draw(part),
});

/** Every kind Car contributes, in the order the library and a layout meet them. */
export const carKinds: readonly ItemKind[] = PARTS.map(kindOf);
