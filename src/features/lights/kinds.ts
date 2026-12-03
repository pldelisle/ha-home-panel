// The Lights item kinds beside `light:<key>` (spec 44, spec 40, "The item registry"): the lights with no room as a group tile of their own, a lamp tile for each button of a room that has more than one, and the Adaptive Lighting card.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) for each, contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); `<hp-light-item>` draws the tiles (the room's as `light:` does, a lamp
// by its `unitId`) and `<hp-al-card>` the card. A kind is known while the house has what it shows: no lamp for a button the room no longer has, no card for a house with no Adaptive Lighting switch.
// Must not: read an entity but through `inputs.ts` and `lamp.ts`, draw (the elements do), send a command, or import the shell or another feature.
import {html} from 'lit';
import type {FeatureEnv, ItemKind} from '../../ui/feature.ts';
import {AL_KEY, LAMP_PREFIX, OTHER_KEY, lampKey, unitOfKey} from './dashboard.ts';
import {houseLightTiles, lightTileOf} from './inputs.ts';
import {lampOf, lampsOf} from './lamp.ts';
import {lightKind} from './light-kind.ts';
import './al-card.ts'; // defines <hp-al-card>
import './light-item.ts'; // defines <hp-light-item>

const hasAdaptive = ({store}: FeatureEnv): boolean => houseLightTiles(store).some(tile => tile.al !== null);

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

/** `lights:al`: today's Adaptive Lighting colour temperature as a curve with now marked, a chart card that opens the day's sheet. Known while a room has a switch. */
export const alKind: ItemKind = {
  prefix: AL_KEY,
  group: 'cards',
  sizes: ['w', 'l', 'row'],
  default: 'w',
  keys: env => (hasAdaptive(env) ? [AL_KEY] : []),
  known: (_key, env) => hasAdaptive(env),
  name: (_key, env) => env.store.t('lights.adaptiveLighting'),
  template: (key, size, _env, ctx) =>
    html`<hp-al-card data-key=${key} data-size=${size} .active=${ctx.active}></hp-al-card>`,
};

/** Every kind Lights contributes, in the order the library and a layout meet them. */
export const lightsKinds: readonly ItemKind[] = [lightKind, otherKind, lampKind, alKind];
