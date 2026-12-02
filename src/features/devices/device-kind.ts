// deviceKind: the `device:<entity_id>` kind of item (spec 40, "The item registry"): any device the entity-kinds provider counts (spec 31's fourteen kinds), drawn as its own kind's tile, so a household can put the front door's lock or the garage
// door on a page. Small, wide or large; small to begin with.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); the item is `<hp-device-item>`, which draws the subject's own element for the
// device, so a lock still asks before it unlocks and a garage door before it opens. A device is known while the house counts it: one removed from Home Assistant is no longer known, and a page drops it.
// Must not: read an entity but through `inputs.ts` (the one rule of what counts), send a command (the tile does), import the shell or another feature, or hold state.
import {html} from 'lit';
import type {FeatureEnv, ItemKind} from '../../ui/feature.ts';
import {countedDevice, devicesCounted} from './inputs.ts';
import './device-item.ts'; // defines <hp-device-item>

const PREFIX = 'device:';
const idOf = (key: string): string => key.slice(PREFIX.length);

export const deviceKind: ItemKind = {
  prefix: PREFIX,
  group: 'devices',
  sizes: ['s', 'w', 'l'],
  default: 's',
  keys: ({store}: FeatureEnv) => devicesCounted(store).map(({id}) => `${PREFIX}${id}`),
  known: (key, {store}) => countedDevice(store, idOf(key)) !== undefined,
  name: (key, {store}) => store.names.name(countedDevice(store, idOf(key))?.nameOwner ?? idOf(key)),
  area: (key, {store}) => countedDevice(store, idOf(key))?.areaId ?? null,
  template: (key, size, _env, ctx) =>
    html`<hp-device-item
      data-key=${key}
      data-size=${size}
      .entity=${idOf(key)}
      .active=${ctx.active}
    ></hp-device-item>`,
};
