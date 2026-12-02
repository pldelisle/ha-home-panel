// The side dock's sizes are tokens (src/ui/styles/tokens.css) and `dockInset` (src/shell/appearance-rules.ts) says how much of the page's width they take, for the wide layout, without a browser:
// the two must agree, or the wide layout would measure a pane that is not the one on screen (ADR 0048).
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, test} from 'vitest';
import {dockInset} from '../../src/shell/appearance-rules.ts';

const tokens = readFileSync(fileURLToPath(new URL('../../src/ui/styles/tokens.css', import.meta.url)), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const token = name => {
  const match = tokens.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`${name} is not a token`);
  return match[1].trim();
};
/** the pixels of `Npx` or of `calc(Npx * var(--dock-scale))`, at a dock scale of 1 */
const px = value => Number(value.match(/(\d+(?:\.\d+)?)px/)?.[1]);

describe('the side dock tokens', () => {
  test('the icon column is as wide as the pill is high, 64 px', () => {
    expect(token('--dock-side-w')).toBe('var(--dock-h)');
    expect(px(token('--dock-h'))).toBe(64);
  });

  test('the named column runs from 188 to 264 px, and grows with the dock scale', () => {
    expect(px(token('--dock-side-w-labels-min'))).toBe(188);
    expect(px(token('--dock-side-w-labels-max'))).toBe(264);
    expect(token('--dock-side-w-labels-max')).toContain('var(--dock-scale)');
  });

  test('the dock scale stops at one and a half times the text size, as dockInset counts it', () => {
    const cap = Number(token('--dock-scale').match(/min\(var\(--tx, 1\), (\d+(?:\.\d+)?)\)/)?.[1]);
    expect(cap).toBe(1.5);
    expect(dockInset('side', 10)).toBe(
      px(token('--dock-h')) * cap + px(token('--dock-side-edge')) + px(token('--dock-side-air')),
    );
  });

  test('dockInset is the column, the gap at the edge and the air beside it', () => {
    const edge = px(token('--dock-side-edge'));
    const air = px(token('--dock-side-air'));
    expect(dockInset('side', 1)).toBe(px(token('--dock-h')) + edge + air);
    expect(dockInset('side-labels', 1)).toBe(px(token('--dock-side-w-labels-max')) + edge + air);
  });
});
