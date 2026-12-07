// sceneTiles: the Home scenes row, from the house's scenes and the config's modes, each with its icon and the line under it.
// Pattern: a pure view-model function (a humble object's other half); the held values come in through `overlay`, the words
// through `deps.t`, the time through `deps.fmt.ago` at an instant it is given. `sceneIcon` and the order rule are the legacy
// panel's `sceneIcon` and `sceneTiles`, which #220 deleted.
// Must not: send a command, read `hass` or the clock, hold text for the household, or import the DOM, the kit or the shell.
import type {ResolvedConfig} from '../../core/config.ts';
import type {HassEntities, Registries} from '../../core/hass.ts';
import type {Formatters} from '../../core/i18n/format.ts';
import type {Messages} from '../../core/i18n/messages.ts';
import type {Names} from '../../core/i18n/names.ts';
import {areaOf, isHidden} from '../../core/registry.ts';
import {isAvailable} from '../../core/states.ts';
import type {Overlay} from '../../ui/overlay-store.ts';
import {K} from './commands.ts';
import {usedLast, type Swatch} from './scene-look.ts';

export interface SceneTilesDeps {
  t: Messages['t'];
  fmt: Formatters;
  names: Names;
  /** The instant the lines are read at, in milliseconds: passed in, never read. */
  now: number;
  /** What each scene's lights did when it last ran, by scene id (`SceneLooks`); a scene with none draws no dots. */
  looks?: Readonly<Record<string, Swatch[]>>;
}

/** The names of the icons a scene or a routine can take, as the legacy panel's `ico` has them. */
export type SceneIcon = 'moon' | 'tv' | 'dinner' | 'exit' | 'house';

export interface SceneTileView {
  id: string;
  kind: 'scene' | 'mode';
  name: string;
  icon: SceneIcon;
  /** "Never run", "Last 2 h ago" and "Done" for a scene; "On" or "Off" for a mode. */
  subLine: string;
  /** A scene that was just run, or a mode that is on. */
  active: boolean;
  /** A mode's `aria-pressed`, as the attribute is written; a scene is no toggle and has none. */
  pressed: 'true' | 'false' | undefined;
  /** A mode that is unavailable; a scene can always be tapped. */
  disabled: boolean;
  /** One dot per light of the scene, as it was when the scene last ran (five at most); none for a mode, or a scene with no look. */
  swatches: Swatch[];
  /** The scene used last (spec 51): the latest of two or more that have run. */
  last: boolean;
}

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

/** Whether the house has a scene or a mode to show: whether the Media page places the Scenes row. */
export function hasScenes(
  states: HassEntities,
  registries: Registries,
  config: Pick<ResolvedConfig, 'modes'>,
): boolean {
  return (
    Object.keys(states).some(id => id.startsWith('scene.') && !isHidden(id, registries)) ||
    config.modes.some(id => states[id] !== undefined)
  );
}

/** The scenes the house shows that sit in the area (the scene entity's own, else its device's), in the tile row's order: what a room's Scenes row runs. */
export const roomSceneIds = (states: HassEntities, registries: Registries, areaId: string): string[] =>
  Object.keys(states)
    .filter(id => id.startsWith('scene.') && !isHidden(id, registries) && areaOf(id, registries) === areaId)
    .sort();

/** The areas the shown scenes sit in, once each: a scene in an area makes a Scenes row of that room. */
export const sceneAreas = (states: HassEntities, registries: Registries): string[] => [
  ...new Set(
    Object.keys(states)
      .filter(id => id.startsWith('scene.') && !isHidden(id, registries))
      .map(id => areaOf(id, registries))
      .filter(Boolean),
  ),
];

/** The visible scenes in the config's order, then the config's modes that exist. */
export function sceneTiles(
  states: HassEntities,
  registries: Registries,
  config: Pick<ResolvedConfig, 'scenes' | 'modes'>,
  overlay: Overlay,
  {t, fmt, names, now, looks = {}}: SceneTilesDeps,
): SceneTileView[] {
  const lastId = usedLast(states, registries);
  const scenes = Object.keys(states)
    .filter(id => id.startsWith('scene.') && !isHidden(id, registries))
    .sort((a, b) => rankIn(config.scenes, a) - rankIn(config.scenes, b) || a.localeCompare(b))
    .map((id): SceneTileView => {
      const ran = overlay<boolean>(K.ran(id), false);
      const state = states[id].state;
      const date = Date.parse(state);
      const ago = isAvailable(states[id]) && !isNaN(date) ? fmt.ago(date, now) : null;
      const last = id === lastId;
      return {
        id,
        kind: 'scene',
        name: names.name(id),
        icon: sceneIcon(id),
        subLine: ran
          ? t('media.done')
          : ago === null
            ? t('media.tapToRun')
            : t(last ? 'media.usedLast' : 'media.last', ago),
        active: ran,
        pressed: undefined,
        disabled: false,
        swatches: looks[id] ?? [],
        last,
      };
    });
  const modes = config.modes
    .filter(id => states[id] !== undefined)
    .map((id): SceneTileView => {
      const on = overlay(K.on(id), states[id].state === 'on') === true;
      return {
        id,
        kind: 'mode',
        name: names.name(id),
        icon: sceneIcon(id),
        subLine: t(on ? 'media.on' : 'media.modeIsOff'),
        active: on,
        pressed: on ? 'true' : 'false',
        disabled: !isAvailable(states[id]),
        swatches: [],
        last: false,
      };
    });
  return [...scenes, ...modes];
}
