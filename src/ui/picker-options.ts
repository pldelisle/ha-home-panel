// pickerOptions: what the entity picker lists, prepared by its owner: the entities of some domains that the household has not hidden or disabled, each with its display name and its room, sorted by room then name.
// Pattern: pure function over plain data (Bernhardt, functional core), the owner's half of a controlled component (Meszaros, xUnit Test Patterns): `<hp-entity-picker>` takes the list as `options` and reads nothing of Home Assistant.
// An entity with no room sorts after the rooms. An empty `domains` offers every domain, an empty `deviceClasses` every device class.
// Must not: touch the DOM, a global or a message catalog, read the clock, or know which field asks (the descriptor's domains and device classes arrive as arguments).
import type {HassEntities, Registries} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {areaOf, isHidden} from '../core/registry.ts';

/** One row of the picker: the entity id it chooses, its display name and the name of its room (`''` for none). */
export interface PickerOption {
  id: string;
  name: string;
  room: string;
}

/** What a field allows: the domains (`light`, `sensor`) and, within them, the device classes (`temperature`). */
export interface PickerFilter {
  domains: readonly string[];
  deviceClasses?: readonly string[];
}

const collator = new Intl.Collator('en', {sensitivity: 'base', numeric: true});

/** The picker's options for `filter`: hidden and disabled entities left out, each named as the panel names it, in room order then name order. */
export function pickerOptions(
  states: HassEntities,
  registries: Registries,
  names: Pick<Names, 'name'>,
  {domains, deviceClasses = []}: PickerFilter,
): PickerOption[] {
  const options: PickerOption[] = [];
  for (const [id, state] of Object.entries(states)) {
    if (domains.length > 0 && !domains.includes(id.split('.')[0])) continue;
    if (deviceClasses.length > 0 && !deviceClasses.includes(String(state.attributes.device_class ?? ''))) continue;
    if (isHidden(id, registries) || registries.entities?.[id]?.disabled_by) continue;
    const area = areaOf(id, registries);
    options.push({id, name: names.name(id), room: area ? names.name(area) : ''});
  }
  return options.sort(
    (a, b) =>
      Number(a.room === '') - Number(b.room === '') ||
      collator.compare(a.room, b.room) ||
      collator.compare(a.name, b.name) ||
      collator.compare(a.id, b.id),
  );
}
