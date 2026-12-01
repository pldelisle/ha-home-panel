// homeDefaults: today's Home as a list of items (spec 40, "Home's default layout"), for a tablet and for a phone, with only the items this house has.
// Pattern: a pure function over the item registry's `known` (Bernhardt, functional core); it is the `defaults` argument of `resolveLayout` (`src/core/layout.ts`).
// The order is the status view's: on a tablet the weather hero, Who's home, the smart stack, the tiles, the Security card, the scenes row and the room cards; on a phone the scenes row
// comes first, there is no smart stack, and the cards take the full row.
// Must not: touch the DOM, read an entity but through the registry, or know how the items are drawn.
import type {Item, LayoutClass, Size} from '../core/layout.ts';
import type {FeatureEnv} from '../ui/feature.ts';
import {GLANCE_SOURCES} from './home-tiles.ts';
import {itemKnown} from './items.ts';

/** The items of Home with nothing saved: those the house has, in the order the status view draws them. */
export function homeDefaults(env: FeatureEnv, cls: LayoutClass): Item[] {
  const phone = cls === 'phone';
  const card = (name: string, size: Size): Item => ({key: `card:${name}`, size});
  const glances = GLANCE_SOURCES.map((s): Item => ({key: `card:glance.${s.key}`, size: 's'}));
  // the room cards are where the dock has no room list: the same flag as the chips row's
  const rooms = env.roomCards && !phone ? env.rooms.map((r): Item => ({key: `room:${r.areaId}`, size: 'w'})) : [];
  const list: Item[] = phone
    ? [card('scenes', 'row'), card('weather', 'row'), card('people', 'row'), ...glances, card('security', 'row')]
    : [
        card('weather', 'l'),
        card('people', 'w'),
        card('stack', 'w'),
        ...glances,
        card('security', 'l'),
        card('scenes', 'row'),
        ...rooms,
      ];
  const known = itemKnown(env, cls);
  return list.filter(item => known(item.key) !== null);
}
