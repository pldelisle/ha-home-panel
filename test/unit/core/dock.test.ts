// The Navigation setting's three places and their parse at the edge (src/core/dock.ts).
import {describe, expect, test} from 'vitest';
import {DOCKS, parseDock} from '../../../src/core/dock.ts';

describe('parseDock', () => {
  test('the three places are read as stored', () => {
    expect(DOCKS).toEqual(['bottom', 'side', 'side-labels']);
    for (const dock of DOCKS) expect(parseDock(dock)).toBe(dock);
  });

  test('nothing stored, or anything else, is the bottom', () => {
    for (const junk of [null, undefined, '', 'Side', 'left', 'right', 'top', 'side labels'])
      expect(parseDock(junk)).toBe('bottom');
  });
});
