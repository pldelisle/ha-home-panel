// The seam between the config module and the kit's form (src/ui/form-view.ts): `formModel`'s output is what `<hp-config-form>` takes, as it is.
// The kit must not import the config module, so the two meet by structure; the annotations below are what keeps them in step (this file is in
// tsconfig.check.json, so `npm run typecheck` fails when one side changes a field the other reads), and the run checks the kinds and lists it draws.
import {describe, expect, test} from 'vitest';
import {FIELDS, formModel, type Field, type FieldModel, type Section} from '../../../src/core/config-fields.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {FieldKind, FieldView, FormSection} from '../../../src/ui/form-view.ts';

const {t} = createMessages({language: 'en', tag: 'en-CA'});

const KINDS: readonly FieldKind[] = [
  'text',
  'number',
  'yesno',
  'choice',
  'entity',
  'entities',
  'color',
  'url',
  'time',
  'list',
  'custom',
];

const every = (fields: readonly FieldView[]): FieldView[] =>
  fields.flatMap(f => [f, ...every((f.items ?? []).flatMap(i => i.fields))]);

describe('formModel’s output is the form’s view', () => {
  // a made-up house: two light areas split, one pin with its entity and its name
  const draft = {split_light_areas: ['kitchen', 'office'], pins: [{entity: 'sensor.hall_temperature', name: 'Hall'}]};
  // the table draws the split areas with the shell's check list since Install 12; written as the list of values it was, it is the form's list of values
  const words = {label: 'houseSettings.split_light_areas.label', help: 'houseSettings.split_light_areas.help'} as const;
  const values: Field = {
    path: 'split_light_areas',
    section: 'lights',
    ...words,
    kind: 'list',
    of: {path: 'split_light_areas[]', section: 'lights', ...words, kind: 'text'},
  };
  const model: Section[] = formModel([...FIELDS.filter(f => f.path !== values.path), values], draft, [], t);
  const sections: readonly FormSection[] = model;

  test('every kind the descriptors name is one the form knows', () => {
    const kinds = new Set(sections.flatMap(s => s.groups.flatMap(g => every(g.fields))).map(f => f.field.kind));
    for (const kind of kinds) expect(KINDS).toContain(kind);
  });

  test('a list of values and a list of blocks carry their elements’ fields at the elements’ paths', () => {
    const fieldAt = (path: string): FieldView | undefined =>
      sections.flatMap(s => s.groups.flatMap(g => g.fields)).find(f => f.path === path);
    const areas = fieldAt('split_light_areas');
    expect(areas?.field.kind).toBe('list');
    expect(areas?.items?.map(i => i.fields.map(f => [f.path, f.value]))).toEqual([
      [['split_light_areas[0]', 'kitchen']],
      [['split_light_areas[1]', 'office']],
    ]);
    const pins = fieldAt('pins');
    expect(Array.isArray(pins?.field.of)).toBe(true);
    expect(pins?.items?.[0].fields.map(f => f.path)).toEqual([
      'pins[0].entity',
      'pins[0].room',
      'pins[0].name',
      'pins[0].icon',
    ]);
  });

  test('a field model is a field view', () => {
    const one: FieldView = {} as FieldModel;
    expect(one).toBeDefined();
  });
});
