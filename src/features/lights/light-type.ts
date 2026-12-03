// lightObject and typeMenu: what a Lights tile is drawn as (a suspended light, a recessed one, a lamp, a wall lamp), and the Type menu behind the gear of a room's sheet where an admin chooses.
// Pattern: pure functions over plain data (Bernhardt, functional core): the house's choices (`PanelSystemData.light_types`, by the tile's key) and the tile's bulbs in, an object key and a menu view out; every word is `t`'s.
// With no choice saved a tile is drawn as it always was, a suspended light for a room of several bulbs and a lamp for one.
// Must not: read the system data itself (the pane hands what it read), save a choice (the pane does), word a string but through `t`, or touch the DOM.
import type {LightType} from '../../core/ha.ts';
import type {MessageKey} from '../../core/i18n/en.ts';
import type {Translate} from '../../core/i18n/messages.ts';
import {LIGHT_TYPES} from '../../core/system-data.ts';
import type {GearMenu} from '../../ui/gear-menu.ts';
import type {ObjectKey} from '../../ui/object-keys.ts';

/** The types the house chose, by the tile's key (`PanelSystemData.light_types`, as `parseSystemData` reads it). */
export type LightTypes = Readonly<Record<string, LightType>>;

/** The drawn object of each type: the pendant is the panel's `ceilingLight`. */
const OBJECT_OF: Readonly<Record<LightType, ObjectKey>> = {
  suspended: 'ceilingLight',
  recessed: 'recessed',
  lamp: 'lamp',
  wall: 'wallLamp',
};

const WORDS: Readonly<Record<LightType, MessageKey>> = {
  suspended: 'lights.type.suspended',
  recessed: 'lights.type.recessed',
  lamp: 'lights.type.lamp',
  wall: 'lights.type.wall',
};

/** The type a tile has until an admin chooses: what the panel drew before there was a choice. */
export const defaultType = (bulbs: number): LightType => (bulbs > 1 ? 'suspended' : 'lamp');

/** The type of the tile `key`: the house's choice, else the default for its bulbs. */
export const typeOf = (types: LightTypes | undefined, key: string, bulbs: number): LightType =>
  (types && Object.hasOwn(types, key) ? types[key] : undefined) ?? defaultType(bulbs);

/** What the tile `key` is drawn as. */
export const lightObject = (types: LightTypes | undefined, key: string, bulbs: number): ObjectKey =>
  OBJECT_OF[typeOf(types, key, bulbs)];

/** The Type menu of the tile `key`: the three types in the core's order, the one in force checked. */
export function typeMenu(key: string, bulbs: number, types: LightTypes | undefined, t: Translate): GearMenu {
  const chosen = typeOf(types, key, bulbs);
  return {
    key,
    label: t('lights.type'),
    options: LIGHT_TYPES.map(value => ({value, label: t(WORDS[value]), checked: value === chosen})),
  };
}
