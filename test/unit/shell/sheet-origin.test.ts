// What a sheet grew out of (src/shell/sheet-host.ts, `originElement`), at the pure seam: the focused element, or the tile tapped after it in the last second, or nothing.
import {describe, expect, test} from 'vitest';
import {originElement, type Touched} from '../../../src/shell/sheet-host.ts';

const el = (name: string, isConnected = true) => ({name, isConnected}) as unknown as Element;
const button = el('button');
const tile = el('tile');
const gone = el('gone', false);
const at = (e: Element, t: number): Touched => ({el: e, at: t});

describe('originElement', () => {
  test.each([
    ['nothing focused, nothing tapped: a deep link or a key', null, null, 5000, undefined],
    ['focus alone', at(button, 100), null, 5000, button],
    ['a tap alone, a moment ago', null, at(tile, 4500), 5000, tile],
    ['a tap alone, over a second ago: stale', null, at(tile, 3900), 5000, undefined],
    ['a tap after the focus moved', at(button, 100), at(tile, 4800), 5000, tile],
    [
      'the focus moved after the tap (the tile took it, or a key moved it)',
      at(button, 4900),
      at(tile, 4800),
      5000,
      button,
    ],
    ['a stale tap leaves the focus', at(button, 100), at(tile, 3000), 5000, button],
    ['a tapped tile that has gone leaves the focus', at(button, 100), at(gone, 4900), 5000, button],
    ['a tapped tile that has gone, and nothing focused', null, at(gone, 4900), 5000, undefined],
  ])('%s', (_name, focus, tap, now, want) => {
    expect(originElement(focus, tap, now)).toBe(want);
  });
});
