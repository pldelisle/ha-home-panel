// lightKind: the `light:<key>` kind of item (spec 40, "The item registry"): one tile of the Lights page, a room's lights or a split area's group, as the tile the Lights page draws, so a household can put the kitchen's lights on Home. Small, wide or, on the Lights dashboard, a large group tile; small to begin with.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); the item is `<hp-light-item>`, which draws the Lights tile and switches and dims it
// through the Lights commands, so the bulb, the slide and a tap that opens the room's sheet work as they do on the Lights page. A tile is known while the house has it; the Other tile (the lights with no area) has no key to be an item by.
// Must not: read an entity but through `inputs.ts`, send a command (the item does), import the shell or another feature, or hold state.
import {html} from 'lit';
import type {ItemKind} from '../../ui/feature.ts';
import {houseLightTiles, lightTileOf} from './inputs.ts';
import {tileView} from './model.ts';
import './light-item.ts'; // defines <hp-light-item>

const PREFIX = 'light:';
const keyOf = (key: string): string => key.slice(PREFIX.length);

export const lightKind: ItemKind = {
  prefix: PREFIX,
  group: 'devices',
  sizes: ['s', 'w', 'l'],
  default: 's',
  keys: ({store}) => houseLightTiles(store).flatMap(tile => (tile.key === '' ? [] : [`${PREFIX}${tile.key}`])),
  known: (key, {store}) => keyOf(key) !== '' && lightTileOf(store, keyOf(key)) !== undefined,
  name: (key, {store}) => {
    const tile = lightTileOf(store, keyOf(key));
    return tile
      ? tileView(tile, houseLightTiles(store), {t: store.t, compact: false}).bulbLabel
      : store.names.name(keyOf(key));
  },
  area: (key, {store}) => lightTileOf(store, keyOf(key))?.areaId ?? null,
  template: (key, size, _env, ctx) =>
    html`<hp-light-item
      data-key=${key}
      data-size=${size}
      .tileKey=${keyOf(key)}
      .active=${ctx.active}
      .systemData=${ctx.systemData}
      .lightTypes=${ctx.lightTypes}
    ></hp-light-item>`,
};
