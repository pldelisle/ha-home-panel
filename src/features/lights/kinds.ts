// The Lights item kinds beside `light:<key>` (spec 44, spec 40, "The item registry"): the lights with no room as a group tile of their own, and a lamp tile for each button of a room that has more than one.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); `<hp-light-item>` draws the tiles (the room's as `light:` does, a lamp
// by its `unitId`). A kind is known while the house has what it shows: no lamp for a button the room no longer has.
// Must not: read an entity but through `inputs.ts` and `lamp.ts`, draw (the elements do), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {ItemKind} from '../../ui/feature.ts';
import {LAMP_PREFIX, OTHER_KEY, lampKey, unitOfKey} from './dashboard.ts';
import {houseLightTiles, lightTileOf} from './inputs.ts';
import {lampOf, lampsOf} from './lamp.ts';
import {lightKind} from './light-kind.ts';
import './light-item.ts'; // defines <hp-light-item>

/** `lights:other`: the lights that sit in no room, as the group tile of a room, since their tile has no key for the `light:` kind. */
export const otherKind: ItemKind = {
  prefix: OTHER_KEY,
  group: 'devices',
  sizes: ['s', 'w', 'l'],
  default: 'l',
  keys: env => (lightTileOf(env.store, '') ? [OTHER_KEY] : []),
  known: (_key, env) => lightTileOf(env.store, '') !== undefined,
  name: (_key, env) => env.store.t('lights.otherLights'),
  area: () => null,
  template: (key, size, _env, ctx) =>
    html`<hp-light-item
      data-key=${key}
      data-size=${size}
      .tileKey=${''}
      .active=${ctx.active}
      .systemData=${ctx.systemData}
      .lightTypes=${ctx.lightTypes}
    ></hp-light-item>`,
};

/** `lamp:<entity id>`: one button of a room that has more than one (a light group, or a loose light) as a small tile: its bulb toggles it, a slide dims it, a tap opens its history. */
export const lampKind: ItemKind = {
  prefix: LAMP_PREFIX,
  group: 'devices',
  sizes: ['s', 'w'],
  default: 's',
  keys: ({store}) => {
    const states = store.hass?.states;
    return states ? houseLightTiles(store).flatMap(tile => lampsOf(tile, states).map(lamp => lampKey(lamp.id))) : [];
  },
  known: (key, {store}) => {
    const states = store.hass?.states;
    return states ? lampOf(houseLightTiles(store), unitOfKey(key), states) !== undefined : false;
  },
  name: (key, {store}) => {
    const states = store.hass?.states;
    const found = states ? lampOf(houseLightTiles(store), unitOfKey(key), states) : undefined;
    return found ? store.t('lights.areaLights', {name: found.lamp.name}) : unitOfKey(key);
  },
  area: (key, {store}) => {
    const states = store.hass?.states;
    return (states ? lampOf(houseLightTiles(store), unitOfKey(key), states) : undefined)?.tile.areaId ?? null;
  },
  template: (key, size, {store}, ctx) => {
    const states = store.hass?.states;
    const found = states ? lampOf(houseLightTiles(store), unitOfKey(key), states) : undefined;
    return html`<hp-light-item
      data-key=${key}
      data-size=${size}
      .tileKey=${found?.tile.key ?? ''}
      .unitId=${unitOfKey(key)}
      .active=${ctx.active}
      .systemData=${ctx.systemData}
    ></hp-light-item>`;
  },
};

/** Every kind Lights contributes, in the order the library and a layout meet them. */
export const lightsKinds: readonly ItemKind[] = [lightKind, otherKind, lampKind];
