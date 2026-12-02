// climateTile: one of the Climate tiles as a room view draws it (the Climate page's own items draw theirs in `<hp-climate-item>`, spec 44): a `<hp-climate-tile>` (the kit's device tile in the heating tone, and the one that sets the setpoint), from `climateTileModel`.
// Pattern: one template function and the grid it sits in, `climate-tiles.css`, which the room view adopts through `forShadow` (as the Lights `renderUnit` is shared, ADR 0019's one-source rule);
// the words and the tone are `climateItems`'s and the model is `climateTileModel`'s, so the two never word a tile twice. A tile says `tile-tap`; the element that holds the grid reads which room from `tileKey`.
// Must not: read the store, ask for a sheet (the element that holds the grid listens for `tile-tap`), word a string, or style the tile (it passes an item).
import {html} from 'lit';
import './climate-tile.ts'; // defines <hp-climate-tile>
import type {ClimateItem} from './items.ts';
import type {HeaterPictures} from './tile-model.ts';

/** The class that sets a thermostat or the heat pump that is on (`act`) apart from one that is off (`rest`); the house is neither. */
export const activeClass = (active: boolean | null): string => (active === null ? '' : active ? ' act' : ' rest');

/** What a tile was made for: the item's id, which `tile-tap`'s target carries (`data-key`), the room a tap opens. */
export const tileKey = (e: Event): string => (e.target instanceof HTMLElement ? (e.target.dataset['key'] ?? '') : '');

/** `wide` is the house's tile across the top of the phone's grid; a room view has none. `pictures` are the heaters the house chose for its rooms. */
export function climateTile(item: ClimateItem, wide = false, pictures?: HeaterPictures) {
  return html`<hp-climate-tile
    class=${wide ? 'wide' : ''}
    data-key=${item.id}
    .item=${item}
    .pictures=${pictures}
  ></hp-climate-tile>`;
}
