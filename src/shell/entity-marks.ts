// House settings' marks on an entity field (spec 42, Install 10): an entity chosen that Home Assistant no longer has is marked "not found" and kept, and one of a kind the field does not take
// (a power sensor typed into the YAML for an energy key, then imported) is marked with the kind the field asks for. The picker never offers either; these say why the box shows a bare id.
// Pattern: a pure function over the form's view model (Meszaros' humble object, xUnit Test Patterns, keeps the sheet thin): the section `formModel` made, with each entity field's marks added to its problems.
// The marks are not the config's problems: `checkConfig` cannot see Home Assistant, and Save does not wait on them (the sheet asks `hasProblem` of the section before it is marked), so a sensor gone
// for a day never holds the rest of the section hostage.
// Must not: touch the DOM, read the store or `hass` itself (the states come in), change what the draft holds, or mark an empty field (the default applies, and its help says what that does).
import type {FieldModel, Section} from '../core/config-fields.ts';
import type {HassEntities} from '../core/hass.ts';
import type {Translate} from '../core/i18n/messages.ts';

/** The kinds a field takes, as the config's own words write them: `sensor · energy`, `climate`, `number, switch`. */
const kindOf = (domains: readonly string[], deviceClasses: readonly string[]): string =>
  `${domains.join(', ')}${deviceClasses.length ? ` · ${deviceClasses.join(', ')}` : ''}`;

/** The mark of one entity id under a field's domains and device classes, worded; null when Home Assistant has it and it is of a kind the field takes (or names no device class). */
export function entityMark(
  id: string,
  domains: readonly string[],
  deviceClasses: readonly string[],
  states: HassEntities,
  t: Translate,
): string | null {
  const state = states[id];
  if (!state) return t('houseSettings.entity.notFound');
  const domainOk = domains.length === 0 || domains.includes(id.split('.')[0]);
  // a sensor that names no device class may well be the right one (a template sensor often names none): only a class that is set and not one the field takes is wrong
  const deviceClass = String(state.attributes.device_class ?? '');
  const classOk = deviceClasses.length === 0 || deviceClass === '' || deviceClasses.includes(deviceClass);
  return domainOk && classOk ? null : t('houseSettings.entity.wrongKind', {kind: kindOf(domains, deviceClasses)});
}

function marked(f: FieldModel, states: HassEntities, t: Translate): FieldModel {
  const {field} = f;
  if (field.kind === 'list' && f.items)
    return {...f, items: f.items.map(item => ({...item, fields: item.fields.map(g => marked(g, states, t))}))};
  if (field.kind !== 'entity' || typeof f.value !== 'string' || f.value.trim() === '') return f;
  const text = entityMark(f.value.trim(), field.domains, field.deviceClasses ?? [], states, t);
  return text === null ? f : {...f, problems: [...f.problems, {path: f.path, text}]};
}

/** The section with a mark on each entity field whose entity Home Assistant lacks or is of another kind; the section itself is not changed. */
export function markEntities(section: Section, states: HassEntities, t: Translate): Section {
  return {...section, groups: section.groups.map(g => ({...g, fields: g.fields.map(f => marked(f, states, t))}))};
}
