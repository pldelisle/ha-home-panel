// The view `<hp-config-form>` draws: a section of fields, each with its value, its words and its problems.
// Pattern: view model as a plain structural type (Fowler, Presentation Model), the kit's half of a seam: the form takes this shape and knows nothing of where it comes from. #732's `formModel(...)` output
// (src/core/config-fields.ts, pure data) must satisfy it, section for section and field for field; the owner of the form (House settings, E9) hands that output in as it is. It is local on purpose: the kit
// must not import the config module's schema (ADR 0011), so the two meet by structure, and a field kind one side adds the other adopts here.
// Kinds drawn: text, url, number, yesno, choice, time, color, entity, entities and custom. The descriptors' `list` of a sub-descriptor has no kind here: the sections that need one have their own element.
// Must not: import the config schema, hold a value, or carry a function (the model is data).
import type {PickerFilter} from './picker-options.ts';

/** Where the field's value sits in the config, as the model gives it (`['people', 'name']` or `'people.name'`); the form echoes it back unchanged in `field-change`. */
export type FieldPath = readonly string[] | string;

/** What every field has: where it is, its label, its help line and the sentences that say what is wrong with its value, one each. */
interface FieldBase {
  path: FieldPath;
  label: string;
  help: string;
  problems: readonly string[];
}

export interface TextField extends FieldBase {
  kind: 'text' | 'url' | 'time' | 'color';
  value: string;
}

export interface NumberField extends FieldBase {
  kind: 'number';
  /** `null` is an empty box. */
  value: number | null;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
}

export interface YesNoField extends FieldBase {
  kind: 'yesno';
  value: boolean;
}

export interface ChoiceField extends FieldBase {
  kind: 'choice';
  value: string;
  options: readonly {value: string; label: string}[];
}

export interface EntityField extends FieldBase, PickerFilter {
  kind: 'entity';
  value: string;
}

export interface EntitiesField extends FieldBase, PickerFilter {
  kind: 'entities';
  value: readonly string[];
}

/** A field the generic form cannot draw: the owner puts its own element in the slot named by the path (the path's parts joined with `.`). */
export interface CustomField extends FieldBase {
  kind: 'custom';
}

export type FormField = TextField | NumberField | YesNoField | ChoiceField | EntityField | EntitiesField | CustomField;

/** One section of the form: what the left list names it, and its fields in order. */
export interface FormSection {
  id: string;
  label: string;
  fields: readonly FormField[];
}

/** The slot name of a custom field, and the key of a field in the form: the path's parts joined with `.`. */
export const fieldKey = (path: FieldPath): string => (typeof path === 'string' ? path : path.join('.'));
