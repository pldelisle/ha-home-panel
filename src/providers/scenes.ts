// scenes: the house's visible scenes in the config's order, the icon a scene takes from its id and the command that runs one.
// Pattern: a read two features need lives in a provider (ADR 0025): Home's Scenes row and Media's tiles read it, and Lights' dock actions
// (spec 50) too, with neither importing the other. `sceneIcon` and the order rule are the legacy panel's, which #220 deleted.
// Must not: read the clock, `hass` or the DOM, hold or word a string for the household (`done` is a catalog key the runner words), or reach the store.
import type {Command} from '../core/commands.ts';
import type {HassEntities, Registries} from '../core/hass.ts';
import {isHidden} from '../core/registry.ts';

/** The names of the icons a scene or a routine can take, as the legacy panel's `ico` has them. */
export type SceneIcon = 'moon' | 'tv' | 'dinner' | 'exit' | 'house';

/** The icon a scene or a mode takes from its id (English and French words); the legacy `sceneIcon`. */
export const sceneIcon = (id: string): SceneIcon =>
  /night|nuit|sleep|bedtime|dodo/.test(id) && !/movie/.test(id)
    ? 'moon'
    : /movie|film|tv/.test(id)
      ? 'tv'
      : /dinner|souper|meal/.test(id)
        ? 'dinner'
        : /away|leav|depart/.test(id)
          ? 'exit'
          : 'house';

/** Where a scene sits in the config's order; the ones it does not list come after, alphabetically. */
const rankIn = (order: readonly string[], id: string): number => order.indexOf(id) + 1 || 99;

/** The visible scenes of the house in the config's `scenes:` order, then alphabetically. */
export const houseSceneIds = (states: HassEntities, registries: Registries, order: readonly string[]): string[] =>
  Object.keys(states)
    .filter(id => id.startsWith('scene.') && !isHidden(id, registries))
    .sort((a, b) => rankIn(order, a) - rankIn(order, b) || a.localeCompare(b));

/** Runs a scene; the toast says its name. */
export const sceneOn = (id: string, name: string): Command => ({
  domain: 'scene',
  service: 'turn_on',
  data: {entity_id: id},
  done: {key: 'media.sceneOn', values: {name}},
});
