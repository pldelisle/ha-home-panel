import {describe, expect, it} from 'vitest';
import {SEEDS, parseSeed, seedHex} from '../../../src/core/seeds.ts';

describe('the seeds', () => {
  it('parse the seven and custom, and anything else as House', () => {
    expect(parseSeed('lake')).toBe('lake');
    expect(parseSeed('custom')).toBe('custom');
    expect(parseSeed('purple')).toBe('house');
    expect(parseSeed(null)).toBe('house');
  });
  it('build from the named colour, or under custom from the accent (House while there is none)', () => {
    expect(seedHex('ember', '#123456')).toBe(SEEDS.ember);
    expect(seedHex('custom', '#123456')).toBe('#123456');
    expect(seedHex('custom', null)).toBe(SEEDS.house);
  });
});
