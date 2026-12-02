// lightsBar, lightsLayout and the item keys: what Lights is as a dashboard (spec 44, ADR 0047): the header bar's properties and the default items of the page, from the house's tiles.
// Pattern: pure functions over plain data at the language seam (ADR 0013; Bernhardt, functional core), the shape Climate's `dashboard.ts` set: inputs in, the bar's chips and the ordered keys of the page out, every word through `deps.t`,
// so the pane is a table test in Node. The page is, for each room in the order the house keeps, its group tile (`l`) and its lamps (`s`) where it has more than one button, then the Adaptive Lighting card (`w`) and the Scenes row (`row`).
// Must not: import Lit or the DOM, read an entity (`readLights` does), read the clock, word a string but through `deps.t`, or know the shell: a feature never imports it (ADR 0017).
import type {Item} from '../../core/layout.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import type {HeaderBarView} from '../../ui/feature.ts';
import type {Chip} from '../../ui/card-parts.ts';
import type {AdaptiveReading, LightTile} from './inputs.ts';
import {lightKey} from './layout.ts';

/** The key of the card of Adaptive Lighting's day. */
export const AL_KEY = 'lights:al';
/** The key of the tile of the lights that have no room (the Other tile, whose own key is empty and so has none of the `light:` kind). */
export const OTHER_KEY = 'lights:other';
/** The prefix of a lamp's key: `lamp:<entity id of the button>`. */
export const LAMP_PREFIX = 'lamp:';
/** The shell's Scenes row, the one the Home page draws: a card of the item registry that any page may hold. */
export const SCENES_KEY = 'card:scenes';

/** The key of a lamp tile, and the button it names. */
export const lampKey = (unit: string): string => `${LAMP_PREFIX}${unit}`;
export const unitOfKey = (key: string): string => key.slice(LAMP_PREFIX.length);

/** The key of a room's group tile: the `light:` kind's, or the Other tile's own. */
export const groupKey = (tileKey: string): string => (tileKey === '' ? OTHER_KEY : lightKey(tileKey));

/** What the bar is worded with. */
export interface LightsBarDeps {
  t: Translate;
}

/** What the bar reads of the house: how many lights are on and the house's Adaptive Lighting (null when no room has a switch). */
export interface LightsBarInputs {
  lit: number;
  adaptive: Pick<AdaptiveReading, 'on' | 'switches'> | null;
}

/** The lights on, from the rooms' own readings. */
export const litCount = (tiles: readonly Pick<LightTile, 'state'>[]): number =>
  tiles.reduce((n, tile) => n + tile.state.on.length, 0);

/**
 * The bar of the page: the Lights badge and name and the chips "4 on" (or "All off") and, where a room has an Adaptive Lighting switch, "Adaptive everywhere", "Adaptive in 1 of 2" or "Adaptive off". It has no range: the
 * history a tap opens has its own tabs. The All off pill is drawn beside them by `<hp-lights-all-off>` (the descriptor's `pills`), which sends the command.
 */
export function lightsBar({lit, adaptive}: LightsBarInputs, {t}: LightsBarDeps): HeaderBarView {
  const chips: Chip[] = [
    {icon: 'bulb', text: lit ? t('lights.glance.on', {n: lit}) : t('lights.glance.allOff')},
    ...(adaptive
      ? [
          {
            icon: 'lsun' as const,
            text:
              adaptive.on === adaptive.switches
                ? t('lights.chip.adaptiveAll')
                : adaptive.on
                  ? t('lights.chip.adaptiveSome', {on: adaptive.on, total: adaptive.switches})
                  : t('lights.chip.adaptiveNone'),
          },
        ]
      : []),
  ];
  return {icon: 'bulb', color: 'var(--warn)', heading: t('lights.title'), chips};
}

const item = (key: string, size: Item['size']): Item => ({key, size});

/**
 * The items of the page with nothing saved, the same for a phone, a tablet and a wide screen (a `w` and an `l` are the phone's full width): each room's group tile (`l`) in the order the house keeps and its lamps (`s`) when it
 * has more than one button, the Adaptive Lighting card (`w`) when a room has a switch, and the Scenes row. A house with no light has none of them.
 */
export function lightsLayout(tiles: readonly Pick<LightTile, 'key' | 'units'>[], adaptive: boolean): Item[] {
  if (!tiles.length) return [];
  return [
    ...tiles.flatMap(tile => [
      item(groupKey(tile.key), 'l'),
      ...(tile.units.length > 1 ? tile.units.map(unit => item(lampKey(unit), 's')) : []),
    ]),
    ...(adaptive ? [item(AL_KEY, 'w')] : []),
    item(SCENES_KEY, 'row'),
  ];
}
