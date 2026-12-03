// House settings' house picture as one field (spec 42, Install 10): the shape `house_image` is written in (one address for day and night, or a pair), the addresses it holds, what a shape and its
// addresses write, and the section's model with one custom field at `house_image` in place of the day and night address fields the descriptors give, for `<hp-house-image-field>` to draw.
// Pattern: pure functions over plain data (Bernhardt, functional core) beside the humble element that draws them (Meszaros, xUnit Test Patterns); the edit stays `setAt`'s (ADR 0055), whole at `house_image`.
// Must not: touch the DOM, read Home Assistant or the store, change the section or the value it is given, or word anything itself (the `t` comes in).
import {isRecord, type ConfigProblem} from '../core/config.ts';
import type {Field, FieldModel, Section} from '../core/config-fields.ts';
import type {Translate} from '../core/i18n/messages.ts';

/** One picture for day and night, or one for each. */
export type Shape = 'one' | 'pair';

const PATH = 'house_image';
const textOf = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The day and night addresses the option holds: one address stands for both. */
export function picturesOf(value: unknown): {day: string; night: string} {
  if (typeof value === 'string') return {day: value, night: value};
  if (isRecord(value)) return {day: textOf(value.day), night: textOf(value.night)};
  return {day: '', night: ''};
}

/** The shape the option is written in: a pair when night differs from day (a night with no day included), else one. */
export function shapeOf(value: unknown): Shape {
  if (!isRecord(value)) return 'one';
  const {day, night} = picturesOf(value);
  return night !== '' && night !== day ? 'pair' : 'one';
}

/** What the option holds for a shape and its addresses: the address alone, the pair without its empty halves, or `''` (the key goes) when nothing is left. */
export function houseImageValue(shape: Shape, day: string, night: string): unknown {
  if (shape === 'one') return day;
  const pair = {...(day !== '' && {day}), ...(night !== '' && {night})};
  return Object.keys(pair).length ? pair : '';
}

/** The descriptor the field stands as in the model: a custom field at the option's own place. */
const FIELD: Field = {
  path: PATH,
  section: 'house',
  kind: 'custom',
  element: 'hp-house-image-field',
  label: 'houseSettings.house_image.label',
  help: 'houseSettings.house_image.help',
};

const covers = (path: string): boolean => path === PATH || path.startsWith(`${PATH}.`);

/**
 * The section with one house picture field in place of the day and night address fields, holding the option as the draft has it and every problem at it or under it
 * (a problem at `house_image` itself, a number say, has no address field to show at). A section without them comes back as it is.
 */
export function houseImageSection(
  section: Section,
  value: unknown,
  problems: readonly ConfigProblem[],
  t: Translate,
): Section {
  const own = (f: FieldModel) => f.field.path === `${PATH}.day` || f.field.path === `${PATH}.night`;
  if (!section.groups.some(g => g.fields.some(own))) return section;
  const field: FieldModel = {
    field: FIELD,
    path: PATH,
    label: t(FIELD.label),
    help: t(FIELD.help),
    value,
    problems: problems.filter(p => covers(p.path)).map(p => ({path: p.path, text: t(p.key, p.values)})),
  };
  return {
    ...section,
    groups: section.groups.map(g => ({
      ...g,
      fields: g.fields.flatMap(f => (f.field.path === `${PATH}.day` ? [field] : own(f) ? [] : [f])),
    })),
  };
}
