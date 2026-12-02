// cameraKind: the `camera:<entity_id>` kind of item (spec 40, "The item registry"): one camera as the snapshot tile the Security card draws, so a household can put the porch camera on Home. Wide or large; wide to begin with.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); the item is `<hp-camera-item>`, which draws the card's own tile for the camera,
// so a tap still opens the camera's sheet. A camera is known while a camera source gives it (a hidden one, or one the integration has dropped, is not).
// Must not: read an entity but through `inputs.ts`, open a stream (the sheet does), import the shell or another feature, or hold state.
import {html} from 'lit';
import {areaOf, registriesOf} from '../../core/registry.ts';
import type {ItemKind} from '../../ui/feature.ts';
import {cameraById, houseCameras} from './inputs.ts';
import './camera-item.ts'; // defines <hp-camera-item>

const PREFIX = 'camera:';
const idOf = (key: string): string => key.slice(PREFIX.length);

export const cameraKind: ItemKind = {
  prefix: PREFIX,
  group: 'cameras',
  sizes: ['w', 'l'],
  default: 'w',
  keys: ({store}) => houseCameras(store).map(({id}) => `${PREFIX}${id}`),
  known: (key, {store}) => cameraById(store, idOf(key)) !== undefined,
  name: (key, {store}) => cameraById(store, idOf(key))?.name ?? store.names.name(idOf(key)),
  area: (key, {store}) =>
    store.hass && cameraById(store, idOf(key)) ? areaOf(idOf(key), registriesOf(store.hass)) || null : null,
  template: (key, size, _env, ctx) =>
    html`<hp-camera-item
      data-key=${key}
      data-size=${size}
      .camera=${idOf(key)}
      .active=${ctx.active}
    ></hp-camera-item>`,
};
