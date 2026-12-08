// lightsDockActions: what a hold on the Lights dock button offers (spec 50, ADR 0071): All off while a light is on, then the house's first scenes.
// Pattern: a pure function over the store's reads, returning `DockAction` data built from the feature's own commands (ADR 0023) and the scenes provider (ADR 0025);
// the shell's menu runs them. Scenes come from the provider and not from Media's folder: a feature never imports another.
// Must not: send a command, read the clock or the DOM, or draw.
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {houseSceneIds, sceneIcon, sceneOn} from '../../providers/scenes.ts';
import type {DockAction} from '../../ui/feature.ts';
import {allOff} from './commands.ts';
import {houseLightTiles} from './inputs.ts';

/** How many of the house's scenes the menu lists, in the config's `scenes:` order. */
export const DOCK_SCENES = 4;

/** All off (only while a light is on), then up to four scenes; empty before Home Assistant has answered. */
export function lightsDockActions(store: Pick<PanelStore, 'hass' | 'config' | 'names' | 't'>): DockAction[] {
  const {hass, config, names, t} = store;
  if (!hass) return [];
  const off = allOff(houseLightTiles(store));
  const actions: DockAction[] = off.length
    ? [{id: 'lights.allOff', label: t('lights.allOff'), icon: 'lpow', commands: off}]
    : [];
  for (const id of houseSceneIds(hass.states, registriesOf(hass), config.scenes).slice(0, DOCK_SCENES)) {
    const name = names.name(id);
    actions.push({id: `scene.${id}`, label: name, icon: sceneIcon(id), commands: [sceneOn(id, name)]});
  }
  return actions;
}
