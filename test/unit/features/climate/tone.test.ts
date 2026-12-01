// climateTone: the colour a unit's dial and controls wear, from its mode and what it is doing (the owner's rule of 2026-12-01: cooling is blue, heating is orange).
import {describe, expect, test} from 'vitest';
import {climateTone} from '../../../../src/features/climate/tone.ts';

describe('climateTone', () => {
  test('a mode that names a side decides, whatever the unit is doing', () => {
    expect(climateTone('cool', 'idle')).toBe('cool');
    expect(climateTone('cool', null)).toBe('cool');
    expect(climateTone('cool', 'heating')).toBe('cool');
    expect(climateTone('heat', 'idle')).toBe('heat');
    expect(climateTone('heat', 'cooling')).toBe('heat');
  });

  test('an automatic unit follows its action, and shows both ends while it idles', () => {
    expect(climateTone('heat_cool', 'cooling')).toBe('cool');
    expect(climateTone('auto', 'heating')).toBe('heat');
    expect(climateTone('heat_cool', 'idle')).toBe('both');
    expect(climateTone('auto', null)).toBe('both');
  });

  test('a mode with no side (dry, fan only, off, unknown) is heat’s unless the action says cooling', () => {
    expect(climateTone('dry', null)).toBe('heat');
    expect(climateTone('fan_only', 'cooling')).toBe('cool');
    expect(climateTone(null, null)).toBe('heat');
    expect(climateTone('off', null)).toBe('heat');
  });
});
