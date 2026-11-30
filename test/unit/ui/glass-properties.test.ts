// The glass recipe's four knobs (src/ui/styles/glass.css, ADR 0042): the table the shell registers with `CSS.registerProperty` and the
// `@property` rules of the stylesheet say the same thing, and registering is safe to repeat.
import {describe, expect, test} from 'vitest';
import {readFileSync} from 'node:fs';
import {GLASS_PROPERTIES, registerGlassProperties} from '../../../src/ui/styles/glass-properties.ts';

const css = readFileSync(new URL('../../../src/ui/styles/glass.css', import.meta.url), 'utf8');

/** the `@property` rules of the stylesheet, as the same shape the table has */
const declared = [...css.matchAll(/@property\s+(--[\w-]+)\s*\{([^}]*)\}/g)].map(([, name, body]) => {
  const field = (key: string) => new RegExp(`${key}:\\s*([^;]+);`).exec(body)?.[1].trim().replace(/^'|'$/g, '');
  return {name, syntax: field('syntax'), inherits: field('inherits') === 'true', initialValue: field('initial-value')};
});

describe('the knobs', () => {
  test('are the four a surface can tune, none of them inherited', () => {
    expect(GLASS_PROPERTIES.map(p => p.name)).toEqual(['--hp-tone', '--hp-wash', '--hp-rim', '--hp-lift']);
    expect(GLASS_PROPERTIES.every(p => p.inherits === false)).toBe(true);
  });

  test('are the ones the stylesheet registers with @property, with the same syntax and resting value', () => {
    expect(declared).toEqual([...GLASS_PROPERTIES]);
  });
});

describe('registerGlassProperties', () => {
  test('registers each knob once with the document, and says how many it registered', () => {
    const seen: unknown[] = [];
    const n = registerGlassProperties({registerProperty: d => void seen.push(d)});
    expect(n).toBe(4);
    expect(seen).toEqual([...GLASS_PROPERTIES]);
  });

  test('skips a knob the document already holds (a second panel, a hot reload)', () => {
    let calls = 0;
    const n = registerGlassProperties({
      registerProperty: () => {
        if (calls++ === 0) throw new DOMException('already registered', 'InvalidModificationError');
      },
    });
    expect(calls).toBe(4);
    expect(n).toBe(3);
  });

  test('lets any other failure through', () => {
    expect(() =>
      registerGlassProperties({
        registerProperty: () => {
          throw new DOMException('bad syntax', 'SyntaxError');
        },
      }),
    ).toThrow('bad syntax');
  });

  test('does nothing where the browser has no registerProperty', () => {
    expect(registerGlassProperties({})).toBe(0);
    expect(registerGlassProperties(undefined)).toBe(0);
  });
});
