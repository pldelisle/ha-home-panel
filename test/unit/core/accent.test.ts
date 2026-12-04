import {describe, expect, it} from 'vitest';
import {ACCENT_CARD, safeAccent} from '../../../src/core/accent.ts';
import {contrastRatio} from '../../../src/core/color.ts';

describe('safeAccent', () => {
  const cases: [string, string][] = [
    ['pure yellow', '#ffff00'],
    ['pure blue', '#0000ff'],
    ['near white', '#f4f4f4'],
    ['near black', '#0b0b0b'],
    ['the house blue', '#4a7dba'],
  ];
  for (const dark of [false, true]) {
    const card = dark ? ACCENT_CARD.dark : ACCENT_CARD.light;
    for (const [name, hex] of cases) {
      it(`${name} in ${dark ? 'dark' : 'light'} holds 3:1 on the card and 4.5:1 for the text on it`, () => {
        const {color, on} = safeAccent(hex, dark);
        expect(contrastRatio(color, card)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(color, on)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('leaves a colour that already reads as it is', () => {
    expect(safeAccent('#1A4F8B', false)).toEqual({color: '#1a4f8b', on: '#ffffff', adjusted: false});
  });

  it('moves pure yellow darker on the light card, and keeps its hue warm', () => {
    const {color, adjusted, on} = safeAccent('#ffff00', false);
    expect(adjusted).toBe(true);
    expect(on).toBe('#000000');
    const [r, g, b] = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16));
    expect(b).toBeLessThan(r);
    expect(b).toBeLessThan(g);
  });

  it('moves pure blue lighter on the dark card', () => {
    const {color, adjusted} = safeAccent('#0000ff', true);
    expect(adjusted).toBe(true);
    expect(color).not.toBe('#0000ff');
    expect(safeAccent('#0000ff', false).adjusted).toBe(false);
  });

  it('near white is moved on the light card, and stands in the dark', () => {
    expect(safeAccent('#f4f4f4', false).adjusted).toBe(true);
    expect(safeAccent('#f4f4f4', true)).toEqual({color: '#f4f4f4', on: '#000000', adjusted: false});
  });
});
