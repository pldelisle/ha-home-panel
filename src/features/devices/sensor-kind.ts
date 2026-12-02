// sensorKind: the `sensor:<entity_id>` kind of item (spec 40, "The item registry"): one sensor or binary sensor as a figure tile, the tile spec 31's pins draw, so a household can put any sensor on a page without writing YAML for it.
// Small or wide; small to begin with. A pin written in the config (`pins:`, no room) is drawn by Home's Devices part under its heading and is no item: the library shows it as already on Home (`onHome`). An item for a sensor the config pins is drawn with the config's name and icon.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); the tile is `<hp-pin-tiles>` asked for one sensor.
// A sensor is known while the library offers it (`librarySensors`: not hidden, disabled, diagnostic or configuration) or the config pins it, as a pin the house lacks has always drawn unavailable.
// Must not: read an entity but through `inputs.ts`, send a command (a figure has nothing to open), import the shell or another feature, or hold state.
import {html} from 'lit';
import {areaOf, registriesOf} from '../../core/registry.ts';
import type {ItemKind} from '../../ui/feature.ts';
import {homePins, librarySensors, pinOf, sensorShown} from './inputs.ts';
import '../../devices/pin-tiles.ts'; // defines <hp-pin-tiles>

const PREFIX = 'sensor:';
const idOf = (key: string): string => key.slice(PREFIX.length);

export const sensorKind: ItemKind = {
  prefix: PREFIX,
  group: 'sensors',
  sizes: ['s', 'w'],
  default: 's',
  keys: ({store}) => librarySensors(store).map(id => `${PREFIX}${id}`),
  known: (key, {store}) => sensorShown(store, idOf(key)),
  onHome: ({store}) => homePins(store).map(id => `${PREFIX}${id}`),
  name: (key, {store}) => pinOf(store, idOf(key)).name ?? store.names.name(idOf(key)),
  area: (key, {store}) => (store.hass ? areaOf(idOf(key), registriesOf(store.hass)) || null : null),
  template: (key, size, _env, ctx) =>
    html`<hp-pin-tiles data-key=${key} data-size=${size} .sensor=${idOf(key)} .active=${ctx.active}></hp-pin-tiles>`,
};
