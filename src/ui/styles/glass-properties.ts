// The glass recipe's four knobs as data, and the one function that registers them with the document (`CSS.registerProperty`).
// Pattern: a static table plus an idempotent registration (MDN, CSS Properties and Values API). `@property` is ignored inside a shadow
// root, and every sheet of the panel lives in one, so the rule in glass.css only registers in a document-level page (the kit's test
// page); the shell calls this once instead. A test keeps the table and the stylesheet's `@property` rules the same.
// Must not: hold a rule or a value of the recipe (glass.css and tokens.css do), run at import, or touch anything but `CSS`.

/** One registered custom property: what `CSS.registerProperty` takes. */
export interface GlassProperty {
  name: string;
  syntax: string;
  inherits: false;
  initialValue: string;
}

/**
 * The knobs a surface tunes, none of them inherited, so a surface inside a surface never takes its parent's tint (ADR 0042):
 * `--hp-tone` the colour of what the thing is, `--hp-wash` how much of it shows (0% at rest, 100% for the tone's own strength),
 * `--hp-rim` and `--hp-lift` 0 to 1, the strength of the light edge and of the shadow.
 */
export const GLASS_PROPERTIES: readonly GlassProperty[] = [
  {name: '--hp-tone', syntax: '<color>', inherits: false, initialValue: 'transparent'},
  {name: '--hp-wash', syntax: '<percentage>', inherits: false, initialValue: '0%'},
  {name: '--hp-rim', syntax: '<number>', inherits: false, initialValue: '1'},
  {name: '--hp-lift', syntax: '<number>', inherits: false, initialValue: '1'},
];

/** The part of `CSS` this needs, so a test can hand it a fake. */
export interface PropertyRegistry {
  registerProperty?: (definition: GlassProperty) => void;
}

/**
 * Registers the knobs with the document and says how many it registered. A knob the document already holds (a second panel on the
 * page, a hot reload) is skipped; any other failure is thrown. Where the browser has no `registerProperty`, nothing happens and the
 * recipe still draws, with its fallbacks, but a nested surface can then inherit its parent's tone.
 */
export function registerGlassProperties(registry: PropertyRegistry | undefined = globalThis.CSS): number {
  const register = registry?.registerProperty?.bind(registry);
  if (!register) return 0;
  let registered = 0;
  for (const definition of GLASS_PROPERTIES) {
    try {
      register(definition);
      registered++;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'InvalidModificationError')) throw error;
    }
  }
  return registered;
}
