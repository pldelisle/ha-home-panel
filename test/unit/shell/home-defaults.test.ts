// homeDefaults (src/shell/home-defaults.ts) and the item registry (src/shell/items.ts): today's Home as a list of items, for a tablet and for a phone,
// with only the items the house has and no hole in the grid; and the kinds the registry knows (spec 40, "The item registry and the page grid").
import {describe, expect, test} from 'vitest';
import {resolveLayout, type Item, type Size} from '../../../src/core/layout.ts';
import {homeColumns, homeDefaults, roomSizes, tileSizes} from '../../../src/shell/home-defaults.ts';
import {itemKeys, itemKind, itemKnown, itemName} from '../../../src/shell/items.ts';
import type {FeatureEnv, ItemKind} from '../../../src/ui/feature.ts';
import * as bare from '../../houses/bare.mjs';
import {FULL_CFG} from '../../e2e/houses.ts';
import {fakeHass} from '../fake-hass.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';

const roomsOf = (n: number) => Array.from({length: n}, (_, i) => ({areaId: `room_${i}`, name: `Room ${i}`}));
const envOf = (store: ReturnType<typeof storeOf>, roomCards: boolean, rooms = roomsOf(2), features: unknown[] = []) =>
  ({store, rooms, roomCards, room: null, features}) as unknown as FeatureEnv;
const full = (roomCards = true, rooms = roomsOf(2)) => envOf(storeOf(fullHouse.next({}), FULL_CFG), roomCards, rooms);
const empty = (roomCards = true, rooms = roomsOf(2)) => envOf(storeOf(fakeHass.fromHouse(bare), {}), roomCards, rooms);
const keys = (items: {key: string}[]) => items.map(i => i.key);

const SPAN: Record<Size, [number, number]> = {
  s: [1, 1],
  w: [2, 1],
  t: [1, 2],
  l: [2, 2],
  x: [3, 1],
  row: [Infinity, 1],
};

/** The cells a list leaves empty when the grid flows by row and never packs, as `<hp-page-grid>` does: a cursor that only moves forward. */
function holesOf(items: Item[], columns: number, taken = 0): number {
  const used = new Set<string>();
  for (let c = 0; c < taken; c++) used.add(`0,${c}`);
  const free = (r: number, c: number, w: number, h: number) => {
    if (c + w > columns) return false;
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (used.has(`${r + i},${c + j}`)) return false;
    return true;
  };
  let [row, col, last] = [0, 0, 0];
  for (const item of items) {
    const [rawW, h] = SPAN[item.size];
    const w = Math.min(rawW, columns);
    while (!free(row, col, w, h)) {
      col++;
      if (col >= columns) [row, col] = [row + 1, 0];
    }
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) used.add(`${row + i},${col + j}`);
    last = Math.max(last, row + h);
    col += w;
  }
  return last * columns - used.size;
}

describe('the full house on a tablet', () => {
  const items = homeDefaults(full(), 'tablet');

  test('is today’s status view, in its order, and fills its rows', () => {
    expect(items).toEqual([
      {key: 'card:weather', size: 't'},
      ...['lights', 'climate', 'car', 'energy', 'air', 'water'].map(s => ({key: `card:glance.${s}`, size: 's'})),
      {key: 'card:stack', size: 's'},
      {key: 'card:security', size: 'x'},
      {key: 'card:scenes', size: 'row'},
      {key: 'card:devices', size: 'row'},
      {key: 'room:room_0', size: 'w'},
      {key: 'room:room_1', size: 'w'},
    ]);
    expect(holesOf(items, 4)).toBe(0);
  });

  test('has no Who’s home card, since the header’s people say it', () => {
    expect(keys(items)).not.toContain('card:people');
  });

  test('gives the Security card the row when the smart stack has nothing to show', () => {
    const items = homeDefaults(full(), 'tablet', new Set(['card:stack']));
    expect(items.find(i => i.key === 'card:security')?.size).toBe('row');
  });

  test('keeps the large weather card, with Who’s home and the stack beside it, for fewer than four tiles', () => {
    const items = homeDefaults(empty(false), 'tablet');
    expect(items.slice(0, 3)).toEqual([
      {key: 'card:weather', size: 'l'},
      {key: 'card:people', size: 'w'},
      {key: 'card:stack', size: 'w'},
    ]);
  });

  test('has the Rooms row, and no room cards, where the rooms are chips', () => {
    const chips = homeDefaults(full(false), 'tablet');
    expect(keys(chips)).toContain('card:rooms');
    expect(keys(chips).filter(k => k.startsWith('room:'))).toEqual([]);
    expect(holesOf(chips, 4)).toBe(0);
  });

  test('fills the room left by a smart stack with nothing to show', () => {
    const items = homeDefaults(full(), 'tablet', new Set(['card:stack']));
    // the stack is in the list, but hidden: it takes no cell
    expect(
      holesOf(
        items.filter(i => i.key !== 'card:stack'),
        4,
      ),
    ).toBe(0);
    expect(keys(items)).toContain('card:stack');
  });
});

describe('the wide layout', () => {
  test('is the large weather card with Who’s home and the stack beside it, then the tiles, and fills six columns, in the full house and the bare one', () => {
    const wide = homeDefaults(full(), 'wide');
    expect(keys(wide).slice(0, 4)).toEqual(['card:weather', 'card:people', 'card:stack', 'card:glance.lights']);
    expect(holesOf(wide, 6)).toBe(0);
    for (const roomCards of [true, false]) {
      for (const n of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const rooms = roomsOf(n);
        for (const absent of [new Set<string>(), new Set(['card:stack'])]) {
          for (const env of [full(roomCards, rooms), empty(roomCards, rooms)]) {
            const items = homeDefaults(env, 'wide', absent).filter(i => !absent.has(i.key));
            expect(holesOf(items, 6), `${roomCards} ${n} ${[...absent].join()}`).toBe(0);
          }
        }
      }
    }
  });
});

describe('the full house on a phone', () => {
  const items = homeDefaults(full(false), 'phone');

  test('puts the scenes first, has no smart stack and no room cards, and takes the full row for the cards', () => {
    expect(items).toEqual([
      {key: 'card:scenes', size: 'row'},
      {key: 'card:weather', size: 'row'},
      {key: 'card:people', size: 'row'},
      ...['lights', 'climate', 'car', 'energy', 'air', 'water'].map(s => ({key: `card:glance.${s}`, size: 's'})),
      {key: 'card:rooms', size: 'row'},
      {key: 'card:security', size: 'row'},
      {key: 'card:devices', size: 'row'},
    ]);
    expect(holesOf(items, 2)).toBe(0);
  });
});

describe('the bare house', () => {
  const glance = (cls: 'tablet' | 'phone') =>
    keys(homeDefaults(empty(false), cls)).filter(k => k.startsWith('card:glance.'));

  test('has the tiles it has: no car, no air, and the water heater only on a tablet', () => {
    expect(glance('tablet')).toEqual(['card:glance.lights', 'card:glance.energy', 'card:glance.water']);
    expect(glance('phone')).toEqual(['card:glance.lights', 'card:glance.energy']);
  });

  test('leaves no hole, on a tablet or a phone, with the stack or without it', () => {
    for (const roomCards of [true, false]) {
      expect(holesOf(homeDefaults(empty(roomCards), 'tablet'), 4)).toBe(0);
      expect(
        holesOf(
          homeDefaults(empty(roomCards), 'tablet', new Set(['card:stack'])).filter(i => i.key !== 'card:stack'),
          4,
        ),
      ).toBe(0);
      expect(holesOf(homeDefaults(empty(roomCards), 'phone'), 2)).toBe(0);
    }
  });
});

describe('the sizes that fill the rows', () => {
  test('tiles: the fewest wide ones, the last, and none when the rows are full', () => {
    expect(tileSizes(4, 4).join('')).toBe('ssss');
    expect(tileSizes(6, 4).join('')).toBe('ssssww');
    expect(tileSizes(3, 4).join('')).toBe('ssw');
    expect(tileSizes(5, 4).join('')).toBe('sswww');
    expect(tileSizes(5, 2).join('')).toBe('ssssw');
    expect(tileSizes(2, 4, [2]).join('')).toBe('ss');
    // beside a large card on six columns: two free cells in the first row, four in the second
    expect(tileSizes(4, 6, [2, 4]).join('')).toBe('ssww');
  });

  test('every count of tiles fills a grid of four, or of two, with nothing beside a large card or in the row of one', () => {
    for (const columns of [2, 4, 6]) {
      // two tiles cannot fill six columns: their widest is four
      for (let n = columns === 6 ? 3 : 2; n <= 9; n++) {
        const sizes = tileSizes(n, columns);
        expect(
          holesOf(
            sizes.map((size): Item => ({key: 'k', size})),
            columns,
          ),
          `${n} in ${columns}`,
        ).toBe(0);
      }
    }
  });

  /** The answer by trying every combination of small and wide, as the sizes were first found: the reference the fast search must agree with. */
  const everyCombination = (n: number, columns: number, lead: number[]): string => {
    const emptyOf = (widths: number[]): number => {
      let [row, free, empty] = [0, lead[0] ?? columns, 0];
      const room = (r: number) => lead[r] ?? columns;
      for (const raw of widths) {
        const width = Math.min(raw, columns);
        while (width > free) {
          empty += free;
          row++;
          free = room(row);
        }
        free -= width;
        if (free === 0) {
          row++;
          free = room(row);
        }
      }
      return empty + (free === room(row) ? 0 : free);
    };
    let best: {sizes: string; empty: number; wide: number} | null = null;
    for (let mask = 0; mask < 1 << n; mask++) {
      const sizes = Array.from({length: n}, (_, i) => (mask & (1 << i) ? 'w' : 's'));
      const empty = emptyOf(sizes.map(size => (size === 'w' ? 2 : 1)));
      const wide = sizes.filter(size => size === 'w').length;
      const text = sizes.join('');
      if (
        !best ||
        empty < best.empty ||
        (empty === best.empty && (wide < best.wide || (wide === best.wide && text < best.sizes)))
      )
        best = {sizes: text, empty, wide};
    }
    return best?.sizes ?? '';
  };

  test('are the same as trying every combination gives, for any count the reference can search', () => {
    for (const [columns, leads] of [
      [2, [[]]],
      [4, [[], [2]]],
      [6, [[], [4], [2, 4]]],
    ] as const)
      for (const lead of leads)
        for (let n = 0; n <= 15; n++)
          expect(tileSizes(n, columns, [...lead]).join(''), `${n} in ${columns} after ${lead.join(',')}`).toBe(
            everyCombination(n, columns, [...lead]),
          );
  });

  test('forty tiles, or a hundred, take no time: only the last rows are searched', () => {
    const started = Date.now();
    for (const columns of [2, 4, 6]) {
      for (const n of [40, 100]) {
        const sizes = tileSizes(n, columns);
        expect(sizes).toHaveLength(n);
        expect(sizes.slice(0, n - 2 * columns).every(size => size === 's')).toBe(true);
        expect(
          holesOf(
            sizes.map((size): Item => ({key: 'k', size})),
            columns,
          ),
        ).toBe(0);
      }
    }
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test('rooms pair up, and an odd count starts with a large card', () => {
    expect(roomSizes(4).join('')).toBe('wwww');
    expect(roomSizes(5).join('')).toBe('lwwww');
    expect(roomSizes(3).join('')).toBe('lww');
    expect(roomSizes(1)).toEqual(['row']);
    for (let n = 1; n <= 12; n++) {
      expect(
        holesOf(
          roomSizes(n).map((size): Item => ({key: 'k', size})),
          4,
        ),
        `${n} rooms`,
      ).toBe(0);
    }
  });

  test('on six columns rooms come three to a row, a large card beside four, and a card alone takes the row', () => {
    expect(roomSizes(3, 6).join('')).toBe('www');
    expect(roomSizes(4, 6).join('')).toBe('rowwww');
    expect(roomSizes(2, 6).join('')).toBe('rowrow');
    expect(roomSizes(5, 6).join('')).toBe('lwwww');
    for (let n = 1; n <= 14; n++) {
      expect(
        holesOf(
          roomSizes(n, 6).map((size): Item => ({key: 'k', size})),
          6,
        ),
        `${n} rooms`,
      ).toBe(0);
    }
  });

  test('a grid has four columns on a tablet, two on a phone and six on a wide screen', () => {
    expect([homeColumns('tablet'), homeColumns('phone'), homeColumns('wide')]).toEqual([4, 2, 6]);
  });
});

describe('the registry', () => {
  test('knows the defaults, and not a car the house does not have', () => {
    const env = empty(true, roomsOf(3));
    const known = itemKnown(env, 'tablet');
    expect(known('card:glance.lights')).toEqual({sizes: ['s', 'w'], default: 's'});
    expect(known('card:glance.car')).toBeNull();
    expect(known('card:security')?.sizes).toEqual(['l', 'x', 'row']);
    expect(known('room:room_1')?.sizes).toEqual(['w', 'l', 'row']);
    expect(known('room:garage')).toBeNull();
    expect(known('device:light.hall')).toBeNull();
  });

  test('matches a key to its kind exactly, and a prefix only with something after it', () => {
    const env = full();
    expect(itemKind('card:weather', env)?.prefix).toBe('card:weather');
    expect(itemKind('card:weatherX', env)).toBeUndefined();
    expect(itemKind('card:weather.', env)).toBeUndefined();
    expect(itemKind('card:glance.', env)).toBeUndefined();
    expect(itemKind('card:glance.lights', env)?.prefix).toBe('card:glance.');
    expect(itemKind('room:', env)).toBeUndefined();
    expect(itemKind('room:room_0', env)?.group).toBe('rooms');
    expect(itemKind('card:glance', env)).toBeUndefined();
  });

  test('lists every key the house has, with a group for the library', () => {
    const env = full(true, roomsOf(2));
    expect(itemKeys(env, 'tablet')).toEqual([
      'card:weather',
      'card:people',
      'card:stack',
      'card:security',
      'card:scenes',
      'card:devices',
      'card:rooms',
      ...['lights', 'climate', 'car', 'energy', 'air', 'water'].map(s => `card:glance.${s}`),
      'room:room_0',
      'room:room_1',
    ]);
    expect(itemKind('card:weather', env)?.group).toBe('cards');
  });

  test('takes the kinds a subject contributes through its descriptor', () => {
    const kind: ItemKind = {
      prefix: 'device:',
      group: 'devices',
      sizes: ['s'],
      default: 's',
      keys: () => ['device:light.hall'],
      known: () => true,
      name: key => key,
      template: () => ({}) as never,
    };
    const env = envOf(storeOf(fullHouse.next({}), FULL_CFG), true, [], [{key: 'lights', items: [kind]}]);
    expect(itemKind('device:light.hall', env)).toBe(kind);
    expect(itemKeys(env, 'tablet')).toContain('device:light.hall');
    expect(itemKind('device:', env)).toBeUndefined();
  });

  test('lays the defaults out as they are when nothing is saved', () => {
    const env = full();
    const defaults = homeDefaults(env, 'tablet');
    expect(resolveLayout(defaults, null, itemKnown(env, 'tablet'))).toEqual(defaults);
  });

  test('names an item for the library', () => {
    const env = full();
    expect(itemName('card:weather', env)).toBe('Weather');
    expect(itemName('card:glance.lights', env)).toBe('Lights');
    expect(itemName('room:room_1', env)).toBe('Room 1');
    expect(itemName('card:rooms', env)).toBe('Rooms');
  });
});

describe('the room cards and the Rooms row are each known only where they are drawn', () => {
  test('room cards need the dock on a screen that is not a phone; the Rooms row is the reverse', () => {
    expect(itemKnown(full(true), 'tablet')('room:room_0')).not.toBeNull();
    expect(itemKnown(full(false), 'tablet')('room:room_0')).toBeNull();
    expect(itemKnown(full(true), 'phone')('room:room_0')).toBeNull();
    expect(itemKnown(full(true), 'tablet')('card:rooms')).toBeNull();
    expect(itemKnown(full(false), 'tablet')('card:rooms')).not.toBeNull();
  });
});
