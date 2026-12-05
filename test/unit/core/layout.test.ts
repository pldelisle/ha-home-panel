// The layout model: what a page shows from its defaults and what was saved, and the five edits. Table tests over plain data, no DOM.
import {describe, expect, test} from 'vitest';
import {
  add,
  columnsFor,
  layoutClass,
  layoutFor,
  materialise,
  move,
  nextSize,
  pickSaved,
  remove,
  resize,
  resolveLayout,
  type Item,
  type KindRules,
  type SavedLayout,
  type Size,
} from '../../../src/core/layout.ts';

const tile: KindRules = {sizes: ['s', 'w', 'l'], default: 's'};
const card: KindRules = {sizes: ['w', 'l'], default: 'w'};
const known = (key: string): KindRules | null =>
  key.startsWith('gone:') ? null : key.startsWith('card:') ? card : tile;
const item = (key: string, size: Size = 's'): Item => ({key, size});
const keys = (items: Item[]) => items.map(i => i.key);

describe('resolveLayout', () => {
  const defaults = [item('card:a', 'w'), item('d:1'), item('d:2')];

  test('no saved layout gives the defaults', () => {
    expect(resolveLayout(defaults, null, known)).toEqual(defaults);
  });

  test('a saved order is kept, and a default it does not name goes last', () => {
    const saved: SavedLayout = {items: [item('d:2'), item('card:a', 'l')], hidden: []};
    expect(resolveLayout(defaults, saved, known)).toEqual([item('d:2'), item('card:a', 'l'), item('d:1')]);
  });

  test('a device that is gone drops out', () => {
    const saved: SavedLayout = {items: [item('gone:x'), item('d:1')], hidden: []};
    expect(keys(resolveLayout(defaults, saved, known))).toEqual(['d:1', 'card:a', 'd:2']);
  });

  test('a new default item is appended in default order', () => {
    const saved: SavedLayout = {items: [item('d:1')], hidden: []};
    expect(keys(resolveLayout([...defaults, item('d:3')], saved, known))).toEqual(['d:1', 'card:a', 'd:2', 'd:3']);
  });

  test('a hidden default stays out', () => {
    const saved: SavedLayout = {items: [item('d:1')], hidden: ['d:2']};
    expect(keys(resolveLayout(defaults, saved, known))).toEqual(['d:1', 'card:a']);
  });

  test('a size the kind no longer allows becomes its default', () => {
    const saved: SavedLayout = {items: [item('card:a', 's'), item('d:1', 'row')], hidden: []};
    expect(resolveLayout(defaults, saved, known)).toEqual([item('card:a', 'w'), item('d:1', 's'), item('d:2')]);
  });

  test('a duplicate key keeps its first place', () => {
    const saved: SavedLayout = {items: [item('d:2'), item('d:1'), item('d:2', 'l')], hidden: []};
    expect(resolveLayout(defaults, saved, known)).toEqual([item('d:2'), item('d:1'), item('card:a', 'w')]);
  });

  test('a duplicate default is returned once', () => {
    expect(keys(resolveLayout([item('d:1'), item('d:1', 'l')], null, known))).toEqual(['d:1']);
  });

  test('a bad shape never throws', () => {
    const bad = {
      items: [null, 3, {key: 4}, {key: 'd:2', size: 'huge'}, 'd:1'],
      hidden: 'nope',
    } as unknown as SavedLayout;
    expect(resolveLayout(defaults, bad, known)).toEqual([item('d:2'), item('card:a', 'w'), item('d:1')]);
    expect(resolveLayout(defaults, {items: 'x', hidden: [1, 'd:1']} as unknown as SavedLayout, known)).toEqual([
      item('card:a', 'w'),
      item('d:2'),
    ]);
  });
});

describe('layoutClass', () => {
  test.each([
    [{compact: true, wide: false}, 'phone'],
    [{compact: false, wide: false}, 'tablet'],
    [{compact: false, wide: true}, 'wide'],
    // a panel under 600 px is never wide, but if both were said the phone's shape wins
    [{compact: true, wide: true}, 'phone'],
  ] as const)('%j is %s', (shape, expected) => {
    expect(layoutClass(shape)).toBe(expected);
  });
});

describe('pickSaved', () => {
  const phone: SavedLayout = {items: [item('p')], hidden: []};
  const tablet: SavedLayout = {items: [item('t')], hidden: []};
  const wide: SavedLayout = {items: [item('w')], hidden: []};
  test.each([
    ['the class itself', {phone, tablet, wide}, 'wide', wide],
    ['wide falls back to tablet', {phone, tablet}, 'wide', tablet],
    ['wide with neither', {phone}, 'wide', null],
    ['phone never falls back', {tablet, wide}, 'phone', null],
    ['tablet never falls back to wide', {wide}, 'tablet', null],
    ['nothing saved', undefined, 'tablet', null],
  ] as const)('%s', (_name, byClass, cls, expected) => {
    expect(pickSaved(byClass, cls)).toEqual(expected);
  });
});

describe('layoutFor (spec 41, D10)', () => {
  const mine: SavedLayout = {items: [item('b'), item('a')], hidden: []};
  const ours: SavedLayout = {items: [item('a'), item('c')], hidden: ['b']};
  const wideOurs: SavedLayout = {items: [item('c')], hidden: []};
  test.each([
    [
      'the person saved one for the page and class',
      {home: {tablet: mine}},
      {home: {tablet: ours}},
      'tablet',
      'person',
      mine,
    ],
    ['the person saved none: the house’s', {}, {home: {tablet: ours}}, 'tablet', 'house', ours],
    [
      'the person saved one for another page: the house’s',
      {lights: {tablet: mine}},
      {home: {tablet: ours}},
      'tablet',
      'house',
      ours,
    ],
    [
      'the person saved one for another class: the house’s',
      {home: {phone: mine}},
      {home: {tablet: ours}},
      'tablet',
      'house',
      ours,
    ],
    ['nobody saved one', null, null, 'tablet', 'house', null],
    // the wide fallback is within each owner first: the person's tablet wins over the house's own wide
    ['wide, the person’s tablet lent', {home: {tablet: mine}}, {home: {wide: wideOurs}}, 'wide', 'person', mine],
    ['wide, the house’s tablet lent', {}, {home: {tablet: ours}}, 'wide', 'house', ours],
    ['phone never falls back', {home: {tablet: mine}}, {home: {tablet: ours}}, 'phone', 'house', null],
  ] as const)('%s', (_name, person, house, cls, owner, saved) => {
    expect(layoutFor('home', cls, person, house)).toEqual({owner, saved});
  });
});

describe('pickSaved on a wide screen with only a tablet layout', () => {
  const tabletSaved: SavedLayout = {
    items: [item('card:b', 'l'), item('d:custom', 'w'), item('card:a', 'l'), item('d:1', 'w')],
    hidden: ['d:2'],
  };
  const wideDefaults = [item('card:a', 'w'), item('card:b', 'row'), item('d:1', 's'), item('d:2', 's')];

  test('keeps the tablet’s order and hidden keys, with the wide defaults’ sizes for the defaults', () => {
    expect(pickSaved({tablet: tabletSaved}, 'wide', wideDefaults)).toEqual({
      items: [item('card:b', 'row'), item('d:custom', 'w'), item('card:a', 'w'), item('d:1', 's')],
      hidden: ['d:2'],
    });
  });
  test('is the tablet’s layout as it was without the defaults', () => {
    expect(pickSaved({tablet: tabletSaved}, 'wide')).toEqual(tabletSaved);
  });
  test('leaves a layout of its own, the tablet’s own, and a phone’s nothing alone', () => {
    const wide: SavedLayout = {items: [item('card:a', 'l')], hidden: []};
    expect(pickSaved({tablet: tabletSaved, wide}, 'wide', wideDefaults)).toBe(wide);
    expect(pickSaved({tablet: tabletSaved}, 'tablet', wideDefaults)).toBe(tabletSaved);
    expect(pickSaved({tablet: tabletSaved}, 'phone', wideDefaults)).toBeNull();
    expect(pickSaved({}, 'wide', wideDefaults)).toBeNull();
  });
  test('does not change what was saved', () => {
    const before = structuredClone(tabletSaved);
    pickSaved({tablet: tabletSaved}, 'wide', wideDefaults);
    expect(tabletSaved).toEqual(before);
  });
});

describe('edits', () => {
  const base = (): SavedLayout => ({items: [item('a'), item('b', 'w'), item('c')], hidden: ['z']});

  test('move puts a key before another, or at the end', () => {
    expect(keys(move(base(), 'c', 'a').items)).toEqual(['c', 'a', 'b']);
    expect(keys(move(base(), 'a', null).items)).toEqual(['b', 'c', 'a']);
    expect(keys(move(base(), 'a', 'c').items)).toEqual(['b', 'a', 'c']);
    expect(move(base(), 'c', 'a').hidden).toEqual(['z']);
  });

  test('move keeps sizes, and a no-op or unknown key changes nothing', () => {
    expect(move(base(), 'b', null).items).toEqual([item('a'), item('c'), item('b', 'w')]);
    expect(move(base(), 'a', 'a')).toEqual(base());
    expect(move(base(), 'q', 'a')).toEqual(base());
    expect(keys(move(base(), 'a', 'q').items)).toEqual(['b', 'c', 'a']);
  });

  test('resize changes one size', () => {
    expect(resize(base(), 'a', 'l').items).toEqual([item('a', 'l'), item('b', 'w'), item('c')]);
    expect(resize(base(), 'q', 'l')).toEqual(base());
  });

  test('remove hides a default item and only takes another out', () => {
    expect(remove(base(), 'b', true)).toEqual({items: [item('a'), item('c')], hidden: ['z', 'b']});
    expect(remove(base(), 'b', false)).toEqual({items: [item('a'), item('c')], hidden: ['z']});
    expect(remove({items: [item('a')], hidden: ['a']}, 'a', true).hidden).toEqual(['a']);
  });

  test('add appends and un-hides', () => {
    expect(add(base(), 'z', 'w')).toEqual({items: [item('a'), item('b', 'w'), item('c'), item('z', 'w')], hidden: []});
    expect(add(base(), 'a', 'l').items).toEqual(base().items);
  });

  test('edits never mutate their input', () => {
    const input = base();
    const frozen = JSON.stringify(input);
    move(input, 'c', 'a');
    resize(input, 'a', 'l');
    remove(input, 'a', true);
    add(input, 'n', 's');
    expect(JSON.stringify(input)).toBe(frozen);
  });

  test('materialise starts an edit from what is shown', () => {
    const defaults = [item('a'), item('b')];
    expect(materialise(defaults, null, known)).toEqual({items: defaults, hidden: []});
    expect(materialise(defaults, {items: [item('b')], hidden: ['a']}, known)).toEqual({
      items: [item('b')],
      hidden: ['a'],
    });
  });
});

describe('a linked pair moves as one', () => {
  const units = [['b', 'c']];
  const base = (): SavedLayout => ({items: [item('a'), item('b'), item('c'), item('d')], hidden: []});

  test.each([
    ['from its first key', 'b', 'a', ['b', 'c', 'a', 'd']],
    ['from its second key', 'c', 'a', ['b', 'c', 'a', 'd']],
    ['to the end', 'b', null, ['a', 'd', 'b', 'c']],
    ['another key moved before its second key lands before the pair', 'd', 'c', ['a', 'd', 'b', 'c']],
    ['before its own second key is no move', 'b', 'c', ['a', 'b', 'c', 'd']],
  ])('%s', (_name, key, before, expected) => {
    expect(keys(move(base(), key, before, units).items)).toEqual(expected);
  });

  test('a pair keeps its order and sizes, and a pair with one key absent moves the one present', () => {
    const l: SavedLayout = {items: [item('c', 'w'), item('a'), item('b')], hidden: []};
    expect(move(l, 'a', 'c', units).items).toEqual([item('a'), item('c', 'w'), item('b')]);
    expect(move(l, 'b', null, units).items).toEqual([item('a'), item('c', 'w'), item('b')]);
  });
});

describe('nextSize', () => {
  test('goes to the next allowed size in the order s, w, l, row', () => {
    expect(nextSize(['s', 'w', 'l', 'row'], 's')).toBe('w');
    expect(nextSize(['s', 'w', 'l', 'row'], 'w')).toBe('l');
    expect(nextSize(['s', 'w', 'l', 'row'], 'l')).toBe('row');
  });

  test('passes over a size the kind does not allow', () => {
    expect(nextSize(['s', 'w'], 's')).toBe('w');
    expect(nextSize(['w', 'row'], 'w')).toBe('row');
    expect(nextSize(['l', 'row'], 'l')).toBe('row');
  });

  test('wraps from the last allowed size to the first', () => {
    expect(nextSize(['s', 'w'], 'w')).toBe('s');
    expect(nextSize(['w', 'l'], 'l')).toBe('w');
    expect(nextSize(['s', 'w', 'l', 'row'], 'row')).toBe('s');
  });

  test('reads the allowed sizes in the canonical order whatever order the kind lists them', () => {
    expect(nextSize(['row', 'w', 's'], 's')).toBe('w');
    expect(nextSize(['row', 'w', 's'], 'row')).toBe('s');
  });

  test('a size the kind no longer allows goes to the next one allowed after it, else the first', () => {
    expect(nextSize(['s', 'l'], 'w')).toBe('l');
    expect(nextSize(['s', 'w'], 'row')).toBe('s');
  });

  test('a kind with one size, or none, keeps what it has', () => {
    expect(nextSize(['row'], 'row')).toBe('row');
    expect(nextSize(['row'], 's')).toBe('row');
    expect(nextSize([], 'w')).toBe('w');
  });
});

describe('columnsFor', () => {
  test.each([
    ['phone', 2],
    ['tablet', 4],
    ['wide', 6],
  ] as const)('a %s page has %i columns', (cls, columns) => {
    expect(columnsFor(cls)).toBe(columns);
  });
});
