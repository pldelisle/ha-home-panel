// What a drop on Home asks of the layout (src/core/arrange.ts): which item moved and before which, and the layout the drop saves. Orders are literals.
import {describe, expect, test} from 'vitest';
import {movedItem, removedLayout, reorderedLayout, resetPlan, unitsBeside} from '../../../src/core/arrange.ts';
import {keepingSaved, materialise, resolveLayout} from '../../../src/core/layout.ts';
import type {SavedLayout} from '../../../src/core/layout.ts';

describe('movedItem', () => {
  test('an item dragged earlier is before the one that now follows it', () => {
    expect(movedItem(['a', 'b', 'c', 'd'], ['a', 'd', 'b', 'c'])).toEqual({key: 'd', beforeKey: 'b'});
  });

  test('an item dragged later is before the one that now follows it', () => {
    expect(movedItem(['a', 'b', 'c', 'd'], ['b', 'c', 'a', 'd'])).toEqual({key: 'a', beforeKey: 'd'});
  });

  test('an item dragged to the end has nothing after it', () => {
    expect(movedItem(['a', 'b', 'c'], ['b', 'c', 'a'])).toEqual({key: 'a', beforeKey: null});
  });

  test('two neighbours that swapped are one move: the first of them goes after the second', () => {
    expect(movedItem(['a', 'b', 'c'], ['b', 'a', 'c'])).toEqual({key: 'a', beforeKey: 'c'});
  });

  test('two neighbours that swapped are named for the one the hand was on', () => {
    expect(movedItem(['a', 'b', 'c'], ['b', 'a', 'c'], 'b')).toEqual({key: 'b', beforeKey: 'a'});
    expect(movedItem(['a', 'b', 'c'], ['b', 'a', 'c'], 'a')).toEqual({key: 'a', beforeKey: 'c'});
    // a key that did not move is not the one: the move is found as before
    expect(movedItem(['a', 'b', 'c'], ['a', 'c', 'b'], 'a')?.key).toBe('b');
  });

  test('the same order, or lists that are not one move apart, move nothing', () => {
    expect(movedItem(['a', 'b'], ['a', 'b'])).toBeNull();
    expect(movedItem(['a', 'b', 'c'], ['c', 'a', 'x'])).toBeNull();
    expect(movedItem(['a', 'b', 'c'], ['b', 'a'])).toBeNull();
  });
});

describe('reorderedLayout', () => {
  const layout: SavedLayout = {
    items: [
      {key: 'card:weather', size: 'l'},
      {key: 'card:people', size: 'w'},
      {key: 'card:stack', size: 'w'},
      {key: 'card:security', size: 'row'},
    ],
    hidden: ['card:scenes'],
  };

  test('the dragged item takes its new place and keeps its size, and the hidden keys stay hidden', () => {
    const next = reorderedLayout(
      layout,
      ['card:weather', 'card:people', 'card:stack', 'card:security'],
      ['card:security', 'card:weather', 'card:people', 'card:stack'],
    );
    expect(next?.items.map(i => `${i.key}:${i.size}`)).toEqual([
      'card:security:row',
      'card:weather:l',
      'card:people:w',
      'card:stack:w',
    ]);
    expect(next?.hidden).toEqual(['card:scenes']);
  });

  test('an item that is on the page but not drawn (a card with nothing to say) keeps its place among the rest', () => {
    // the stack is saved but not drawn: three are shown, and the weather goes to just before the Security card
    const next = reorderedLayout(
      layout,
      ['card:weather', 'card:people', 'card:security'],
      ['card:people', 'card:weather', 'card:security'],
    );
    expect(next?.items.map(i => i.key)).toEqual(['card:people', 'card:stack', 'card:weather', 'card:security']);
  });

  test('a drop that moved nothing saves nothing', () => {
    expect(reorderedLayout(layout, ['card:weather'], ['card:weather'])).toBeNull();
  });

  test('a unit that is two items moves as one, and a place inside a unit is the place before it', () => {
    const pairs: SavedLayout = {
      items: ['a', 'b', 'c', 'd', 'e'].map(key => ({key, size: 's' as const})),
      hidden: [],
    };
    const units = [['b', 'c']];
    // the drag speaks of what is drawn: b stands for the pair (b, c), and it is dropped after d
    const later = reorderedLayout(pairs, ['a', 'b', 'd', 'e'], ['a', 'd', 'b', 'e'], 'b', units);
    expect(later?.items.map(i => i.key)).toEqual(['a', 'd', 'b', 'c', 'e']);
    // e dropped onto the pair goes before the pair, never between its two
    const onto = reorderedLayout(pairs, ['a', 'b', 'd', 'e'], ['a', 'e', 'b', 'd'], 'e', units);
    expect(onto?.items.map(i => i.key)).toEqual(['a', 'e', 'b', 'c', 'd']);
  });
});

describe('a layout shared by two designs', () => {
  // the Glass tablet draws room cards and no Rooms row; Material's tablet the reverse; both save the tablet's layout
  const rules = {sizes: ['w'] as const, default: 'w' as const};
  const glassKnown = (key: string) =>
    key === 'card:weather' || key === 'card:people' || key.startsWith('room:') ? rules : null;
  const materialKnown = (key: string) =>
    key === 'card:weather' || key === 'card:people' || key === 'card:rooms' ? rules : null;
  const saved: SavedLayout = {
    items: [
      {key: 'card:weather', size: 'w'},
      {key: 'room:kitchen', size: 'w'},
      {key: 'card:people', size: 'w'},
      {key: 'room:office', size: 'w'},
    ],
    hidden: [],
  };

  test('an edit on the other design keeps the first design’s items where they were', () => {
    const defaults = [
      {key: 'card:weather', size: 'w' as const},
      {key: 'card:people', size: 'w' as const},
      {key: 'card:rooms', size: 'w' as const},
    ];
    const next = reorderedLayout(
      materialise(defaults, saved, keepingSaved(materialKnown, saved)),
      ['card:weather', 'card:people', 'card:rooms'],
      ['card:people', 'card:weather', 'card:rooms'],
      'card:people',
    );
    expect(next?.items.map(i => i.key)).toEqual([
      'card:people',
      'card:weather',
      'room:kitchen',
      'room:office',
      'card:rooms',
    ]);
    // back on Glass, its room cards are still in the order
    expect(materialise([], next, glassKnown).items.map(i => i.key)).toEqual([
      'card:people',
      'card:weather',
      'room:kitchen',
      'room:office',
    ]);
  });

  test('without it a key the screen does not know is dropped by the save', () => {
    expect(materialise([], saved, materialKnown).items.map(i => i.key)).toEqual(['card:weather', 'card:people']);
  });
});

describe('removedLayout', () => {
  const defaults = [
    {key: 'card:weather', size: 'l'},
    {key: 'card:people', size: 'w'},
    {key: 'card:scenes', size: 'row'},
  ] as const;
  const known = () => ({sizes: ['s', 'w', 'l', 'row'] as const, default: 'w' as const});
  const shown = (layout: SavedLayout) => ({items: [...layout.items], hidden: [...layout.hidden]});

  test('a default item leaves the items and is hidden, so it stays removed', () => {
    const layout = materialise([...defaults], null, known);
    expect(shown(removedLayout(layout, 'card:people', [...defaults]))).toEqual({
      items: [
        {key: 'card:weather', size: 'l'},
        {key: 'card:scenes', size: 'row'},
      ],
      hidden: ['card:people'],
    });
  });

  test('an item that is not a default is only taken out of the items', () => {
    const layout: SavedLayout = {
      items: [{key: 'device:light.hall', size: 's'}, ...defaults.map(d => ({...d}))],
      hidden: [],
    };
    expect(removedLayout(layout, 'device:light.hall', [...defaults]).hidden).toEqual([]);
  });

  test('a unit of several items goes whole, each hidden: a linked pair of Lights is one block', () => {
    const lights = [
      {key: 'light:a', size: 's'},
      {key: 'light:b', size: 's'},
      {key: 'light:c', size: 's'},
    ] as const;
    const layout = materialise([...lights], null, () => ({sizes: ['s', 'w'], default: 's'}));
    // asked by either key of the unit
    for (const key of ['light:a', 'light:b']) {
      expect(shown(removedLayout(layout, key, [...lights], [['light:a', 'light:b']]))).toEqual({
        items: [{key: 'light:c', size: 's'}],
        hidden: ['light:a', 'light:b'],
      });
    }
    // an item in no unit goes alone
    expect(removedLayout(layout, 'light:c', [...lights], [['light:a', 'light:b']]).items.map(i => i.key)).toEqual([
      'light:a',
      'light:b',
    ]);
  });

  test('it stays removed when the house gets a new item: the new one shows, the removed one does not', () => {
    const removed = removedLayout(materialise([...defaults], null, known), 'card:people', [...defaults]);
    const later = [...defaults, {key: 'card:glance.new', size: 's'} as const];
    expect(resolveLayout(later, removed, known).map(i => i.key)).toEqual([
      'card:weather',
      'card:scenes',
      'card:glance.new',
    ]);
  });
});

describe('resetPlan', () => {
  const some: SavedLayout = {items: [{key: 'card:weather', size: 'l'}], hidden: []};

  test('nothing saved, nothing to reset, whatever the class', () => {
    for (const cls of ['phone', 'tablet', 'wide'] as const) {
      expect(resetPlan(undefined, cls)).toBe('none');
      expect(resetPlan({}, cls)).toBe('none');
    }
  });

  test('a class with its own layout loses the key', () => {
    expect(resetPlan({phone: some}, 'phone')).toBe('remove');
    expect(resetPlan({tablet: some, wide: some}, 'wide')).toBe('remove');
  });

  test('another class saved does not count: a phone has nothing to reset beside a tablet layout', () => {
    expect(resetPlan({tablet: some}, 'phone')).toBe('none');
    expect(resetPlan({phone: some}, 'tablet')).toBe('none');
    expect(resetPlan({phone: some}, 'wide')).toBe('none');
  });

  test('a wide screen showing the tablet’s layout shadows it with one of its own, and leaves the tablet’s', () => {
    expect(resetPlan({tablet: some}, 'wide')).toBe('shadow');
  });
});

describe('unitsBeside', () => {
  const items = (...keys: string[]) => keys.map(key => ({key, size: 's' as const}));
  const keys = (list: readonly {key: string}[]) => list.map(item => item.key);

  test('the other items of a unit are pulled right after its first, in the unit’s order', () => {
    expect(keys(unitsBeside(items('c', 'x', 'a', 'y', 'b'), [['a', 'b', 'c']]))).toEqual(['x', 'a', 'b', 'c', 'y']);
  });

  test('a unit with an item off the list is left as it is, and so is a list with no unit', () => {
    expect(keys(unitsBeside(items('b', 'x', 'a'), [['a', 'b', 'z']]))).toEqual(['b', 'x', 'a']);
    expect(keys(unitsBeside(items('b', 'x', 'a'), [['q', 'b']]))).toEqual(['b', 'x', 'a']);
    expect(keys(unitsBeside(items('b', 'x', 'a'), []))).toEqual(['b', 'x', 'a']);
  });
});
