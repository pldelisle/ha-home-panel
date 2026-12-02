// sceneKind: the `scene:<entity_id>` kind of item (spec 40, "The item registry"): one scene, as the small tile Home's scenes row draws for it, so a household can put the one scene it uses on its page.
// Pattern: a plug-in kind (Fowler, PoEAA, Plugin) contributed through the descriptor's `items` (ADR 0017: the shell asks, the feature never imports the shell); the tile is `<hp-scene-tiles>` asked for one scene.
// A scene is known while Home Assistant has it and the registry has not hidden it; a disabled entity has no state, so it is not known either.
// Must not: read an entity but through `hass.states` and the registries, send a command (the tile does), import the shell or another feature, or hold state.
import {html} from 'lit';
import {isHidden, registriesOf} from '../../core/registry.ts';
import type {FeatureEnv, ItemKind} from '../../ui/feature.ts';
import './scene-tiles.ts'; // defines <hp-scene-tiles>

const PREFIX = 'scene:';
const idOf = (key: string): string => key.slice(PREFIX.length);

/** Whether the house shows the scene: a `scene` entity that exists and is not hidden. */
function hasScene(id: string, {store}: FeatureEnv): boolean {
  const {hass} = store;
  return !!hass && id.startsWith('scene.') && hass.states[id] !== undefined && !isHidden(id, registriesOf(hass));
}

export const sceneKind: ItemKind = {
  prefix: PREFIX,
  group: 'scenes',
  sizes: ['s'],
  default: 's',
  keys: env =>
    Object.keys(env.store.hass?.states ?? {})
      .filter(id => hasScene(id, env))
      .sort()
      .map(id => `${PREFIX}${id}`),
  known: (key, env) => hasScene(idOf(key), env),
  name: (key, env) => env.store.names.name(idOf(key)),
  template: (key, size) =>
    html`<hp-scene-tiles data-key=${key} data-size=${size} .scene=${idOf(key)}></hp-scene-tiles>`,
};
