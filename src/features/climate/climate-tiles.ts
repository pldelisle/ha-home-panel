// climateTile: one of the Climate tiles as the phone's grid and a room view both draw it: a `<hp-device-tile>` in the heating tone, from `climateTileModel`.
// Pattern: one template function two elements share (as the Lights `renderUnit` is, ADR 0019's one-source rule), over the kit's one device tile (ADR 0044): the
// grid it sits in is `climate-tiles.css`, which both elements adopt through `forShadow`; the words and the tone are `climateItems`'s and the model is
// `climateTileModel`'s, so the two never word a tile twice. A tile says `tile-tap`; the element that holds the grid reads which room from `tileKey`.
// Must not: read the store, ask for a sheet (the element that holds the grid listens for `tile-tap`), word a string, or style the tile (it passes a model).
import {html} from 'lit';
import type {ClimateItem} from './items.ts';
import {climateTileModel, type HeaterPictures} from './tile-model.ts';
import '../../ui/device-tile.ts'; // defines <hp-device-tile>

/** The class that sets a thermostat or the heat pump that is on (`act`) apart from one that is off (`rest`); the house is neither. */
export const activeClass = (active: boolean | null): string => (active === null ? '' : active ? ' act' : ' rest');

/** What a tile was made for: the item's id, which `tile-tap`'s target carries (`data-key`), the room a tap opens. */
export const tileKey = (e: Event): string => (e.target instanceof HTMLElement ? (e.target.dataset['key'] ?? '') : '');

/** `wide` is the house's tile across the top of the phone's grid; a room view has none. `pictures` are the heaters the house chose for its rooms. */
export function climateTile(item: ClimateItem, wide = false, pictures?: HeaterPictures) {
  const {kind, name, state, tone, active, attention, object, icon, acts} = climateTileModel(item, pictures);
  return html`<hp-device-tile
    class=${wide ? 'wide' : ''}
    data-key=${item.id}
    .kind=${kind}
    .name=${name}
    .state=${state}
    .tone=${tone ?? 'neutral'}
    .active=${active ?? false}
    .attention=${attention ?? false}
    .object=${object}
    .icon=${icon}
    .acts=${acts ?? false}
  ></hp-device-tile>`;
}
