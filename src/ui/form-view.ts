// The view `<hp-config-form>` draws: a section of House settings, its subjects, and each field with its descriptor, its value, its words and its problems.
// Pattern: view model as a plain structural type (Fowler, Presentation Model), the kit's half of a seam: the form takes this shape and knows nothing of where it comes from. `formModel(...)`'s output
// (`Section`, `Group`, `FieldModel` and `ItemModel` in src/core/config-fields.ts) is assignable to it as it is, section for section and field for field; the owner of the form (House settings, E9) hands
// it in unchanged. It is local on purpose: the kit must not import the config module (ADR 0011), so the two meet by structure (test/unit/ui/form-view.test.ts, typechecked, fails when they part), and a field kind or a key one side adds the other adopts here.
// Kinds: text, url, number, yesno, choice, time, color, entity, entities, list (of a value or of a block, its elements' fields in `items`) and custom (a slot for the owner's element).
// Must not: import the config module, hold a value, or carry a function (the model is data).

/** The kinds of field a descriptor names (ADR 0055). */
export type FieldKind =
  'text' | 'number' | 'yesno' | 'choice' | 'entity' | 'entities' | 'color' | 'url' | 'time' | 'list' | 'custom';

/** What the form reads of a field's descriptor: its kind and what that kind takes. The descriptor carries more (its section, its message keys); the form leaves it. */
export interface FieldDescriptor {
  readonly kind: FieldKind;
  /** A number's unit, drawn after the box, and its bounds and step; a list's `min` and `max` count its elements. */
  readonly unit?: string;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** The entity domains an entity field may pick from (none listed: any), and the device classes within them. */
  readonly domains?: readonly string[];
  readonly deviceClasses?: readonly string[];
  /** A custom field's element name, which its owner maps to the element it slots in. */
  readonly element?: string;
  /** A list's element: one descriptor for a list of values, several for a list of blocks. The form draws `items`, not this. */
  readonly of?: unknown;
}

/** A sentence that says what is wrong, and the place it is about (the field's own path, or one under it). */
export interface FieldProblem {
  path: string;
  text: string;
}

/** One field as the form draws it. */
export interface FieldView {
  field: FieldDescriptor;
  /** Where the value is in the draft (`car.name`, `pins[1].entity`); the form echoes it back unchanged in `field-change`, and a custom field's slot is named by it. */
  path: string;
  label: string;
  help: string;
  /** What the draft holds there: undefined when it says nothing and the default applies; a number, a boolean, a text, a list of ids or of elements by kind. */
  value: unknown;
  /** What applies while the draft says nothing there (a default, a sensor found by itself): a switch and a choice draw it, a box shows it as its placeholder. */
  inForce?: unknown;
  /** The problems at this path or under it. */
  problems: readonly FieldProblem[];
  /** A choice's options, each with its words. */
  options?: readonly {value: string; label: string}[];
  /** A list's elements as the draft has them, each with its own fields. */
  items?: readonly ItemView[];
}

/** One element of a list: its place and its fields (one for a list of values, one per key for a list of blocks). */
export interface ItemView {
  index: number;
  path: string;
  fields: readonly FieldView[];
}

/** A subject within a section; `title` is null for a section that has none. */
export interface GroupView {
  id: string | null;
  title: string | null;
  fields: readonly FieldView[];
}

/** One section of House settings: what the left list names it, and its subjects in order. */
export interface FormSection {
  id: string;
  title: string;
  groups: readonly GroupView[];
}
