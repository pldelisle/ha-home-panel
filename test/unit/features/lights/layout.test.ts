// The Lights page as a layout (spec 40, C11): the tiles' keys as items, what the page shows from the default order and what the house saved, a linked pair kept together, and the order a room view follows.
// Keys and sizes are literals; the tiles carry only what the layout reads.
import {describe, expect, test} from 'vitest';
import type {PanelSystemData} from '../../../../src/core/ha.ts';
import {
  inLayoutOrder,
  lightKey,
  lightsColumns,
  lightsDefaults,
  lightsKnown,
  lightsPage,
  lightsResetPlan,
  lightUnits,
  pairsBeside,
} from '../../../../src/features/lights/layout.ts';

const tile = (key: string, link: {other: string; first: boolean} | null = null) => ({key, link});
// the default order by area: attic, den, hall, office; the hall and the office are linked
const tiles = [
  tile('attic'),
  tile('den'),
  tile('hall', {other: 'office', first: true}),
  tile('office', {other: 'hall', first: false}),
];
const keys = (items: {key: string}[]) => items.map(i => i.key);

describe('the defaults', () => {
  test('are today’s order by area, each tile a small light item', () => {
    expect(lightsDefaults(tiles)).toEqual([
      {key: 'light:attic', size: 's'},
      {key: 'light:den', size: 's'},
      {key: 'light:hall', size: 's'},
      {key: 'light:office', size: 's'},
    ]);
  });

  test('a light tile may be small or wide, and nothing else is known', () => {
    const known = lightsKnown(tiles);
    expect(known('light:den')).toEqual({sizes: ['s', 'w'], default: 's'});
    expect(known('light:garage')).toBeNull();
    expect(known('card:weather')).toBeNull();
    expect(lightKey('den')).toBe('light:den');
  });

  test('a linked pair is a unit of its two light keys, the first tile’s first', () => {
    expect(lightUnits(tiles)).toEqual([['light:hall', 'light:office']]);
  });
});

describe('lightsColumns', () => {
  test.each([
    ['phone', 2],
    ['tablet', 4],
    ['wide', 6],
  ] as const)('a %s page has %i columns', (cls, columns) => {
    expect(lightsColumns(cls)).toBe(columns);
  });
});

describe('pairsBeside', () => {
  const item = (k: string) => ({key: k, size: 's' as const});
  test.each([
    ['the second listed before the first', ['b', 'x', 'a', 'y'], ['x', 'a', 'b', 'y']],
    ['the second listed after the first', ['a', 'x', 'y', 'b'], ['a', 'b', 'x', 'y']],
    ['the two already together', ['x', 'a', 'b', 'y'], ['x', 'a', 'b', 'y']],
    ['the second listed first of all', ['b', 'a'], ['a', 'b']],
  ])('%s', (_name, from, to) => {
    expect(keys(pairsBeside(from.map(item), [['a', 'b']]))).toEqual(to);
  });

  test('two pairs are each pulled beside their first', () => {
    const from = ['d', 'x', 'b', 'c', 'a'].map(item);
    expect(
      keys(
        pairsBeside(from, [
          ['a', 'b'],
          ['c', 'd'],
        ]),
      ),
    ).toEqual(['x', 'c', 'd', 'a', 'b']);
  });

  test('the second of a pair is pulled beside the first, whatever the layout put between them', () => {
    const items = [
      {key: 'light:hall', size: 's' as const},
      {key: 'light:den', size: 's' as const},
      {key: 'light:office', size: 's' as const},
    ];
    expect(keys(pairsBeside(items, [['light:hall', 'light:office']]))).toEqual([
      'light:hall',
      'light:office',
      'light:den',
    ]);
  });

  test('a pair with one of its tiles off the page is left as it is', () => {
    const items = [
      {key: 'light:office', size: 's' as const},
      {key: 'light:den', size: 's' as const},
    ];
    expect(keys(pairsBeside(items, [['light:hall', 'light:office']]))).toEqual(['light:office', 'light:den']);
  });
});

describe('the page', () => {
  const page = (data: PanelSystemData | null, cls: 'phone' | 'tablet' | 'wide' = 'tablet') =>
    lightsPage(tiles, data, cls);

  test('with nothing saved it is the defaults', () => {
    expect(keys(page(null).items)).toEqual(['light:attic', 'light:den', 'light:hall', 'light:office']);
  });

  test('a house with a saved light_order and no layout sees exactly its order, the pair together', () => {
    const {items} = page({light_order: ['hall', 'attic']});
    expect(keys(items)).toEqual(['light:hall', 'light:office', 'light:attic', 'light:den']);
  });

  test('a saved layout wins over light_order, drops what is gone, appends what is new and keeps what is hidden away', () => {
    const data: PanelSystemData = {
      light_order: ['attic'],
      layouts: {
        lights: {
          tablet: {
            items: [
              {key: 'light:den', size: 'w'},
              {key: 'light:garage', size: 's'},
              {key: 'light:hall', size: 's'},
            ],
            hidden: ['light:attic'],
          },
        },
      },
    };
    expect(page(data).items).toEqual([
      {key: 'light:den', size: 'w'},
      {key: 'light:hall', size: 's'},
      {key: 'light:office', size: 's'},
    ]);
  });

  test('the phone does not read the tablet’s layout', () => {
    const data: PanelSystemData = {layouts: {lights: {tablet: {items: [{key: 'light:den', size: 'w'}], hidden: []}}}};
    expect(keys(page(data, 'phone').items)).toEqual(['light:attic', 'light:den', 'light:hall', 'light:office']);
  });

  test('the units are the pairs still whole on the page', () => {
    expect(page(null).units).toEqual([['light:hall', 'light:office']]);
    const data: PanelSystemData = {layouts: {lights: {tablet: {items: [], hidden: ['light:office']}}}};
    expect(page(data).units).toEqual([]);
  });
});

describe('inLayoutOrder', () => {
  test('puts the tiles in the page’s order and the tiles it hides after them, in their own order: a room view still shows them', () => {
    const data: PanelSystemData = {
      layouts: {lights: {tablet: {items: [{key: 'light:den', size: 's'}], hidden: ['light:attic']}}},
    };
    const {items} = lightsPage(tiles, data, 'tablet');
    expect(inLayoutOrder(tiles, items).map(t => t.key)).toEqual(['den', 'hall', 'office', 'attic']);
  });

  test('keeps a pair side by side when only its first tile is hidden', () => {
    const data: PanelSystemData = {
      layouts: {
        lights: {
          tablet: {
            items: [
              {key: 'light:den', size: 's'},
              {key: 'light:office', size: 's'},
            ],
            hidden: ['light:hall'],
          },
        },
      },
    };
    const {items} = lightsPage(tiles, data, 'tablet');
    expect(inLayoutOrder(tiles, items).map(t => t.key)).toEqual(['den', 'attic', 'hall', 'office']);
  });
});

describe('inLayoutOrder, the pair kept side by side', () => {
  const t = (key: string, link: {other: string; first: boolean} | null = null) => ({key, link});
  const pair = [t('a', {other: 'b', first: true}), t('b', {other: 'a', first: false})];
  const it = (...ks: string[]) => ks.map(k => ({key: `light:${k}`, size: 's' as const}));

  test.each([
    ['the second shown before the first', [pair[0], t('x'), pair[1]], it('b', 'x', 'a'), ['x', 'a', 'b']],
    [
      'the second shown, the first hidden among others',
      [pair[0], t('c'), pair[1], t('x')],
      it('x', 'b'),
      ['x', 'a', 'b', 'c'],
    ],
    [
      'only the second shown, the first and another hidden',
      [t('a', {other: 'b', first: true}), t('c'), pair[1], t('x')],
      it('x', 'b'),
      ['x', 'a', 'b', 'c'],
    ],
    ['nothing shown', [pair[0], t('x'), pair[1]], [], ['a', 'b', 'x']],
  ])('%s', (_name, tilesIn, items, order) => {
    expect(inLayoutOrder(tilesIn, items).map(x => x.key)).toEqual(order);
  });

  test('b shown with a and c hidden: the pair is side by side, c after', () => {
    const tilesIn = [t('a', {other: 'b', first: true}), t('c'), t('b', {other: 'a', first: false}), t('x')];
    expect(inLayoutOrder(tilesIn, it('x', 'b')).map(x => x.key)).toEqual(['x', 'a', 'b', 'c']);
  });
});

describe('inLayoutOrder, a pair whose partner is not among the tiles', () => {
  test('is left where it stands', () => {
    const tilesIn = [
      {key: 'a', link: {other: 'gone', first: true}},
      {key: 'x', link: null},
    ];
    expect(
      inLayoutOrder(tilesIn, [
        {key: 'light:x', size: 's'},
        {key: 'light:a', size: 's'},
      ]).map(t => t.key),
    ).toEqual(['x', 'a']);
  });
});

describe('lightsResetPlan', () => {
  const own: PanelSystemData = {layouts: {lights: {tablet: {items: [{key: 'light:den', size: 'w'}], hidden: []}}}};
  const legacy = {light_order: ['hall', 'attic']};
  test.each([
    ['nothing saved: nothing to reset', {}, 'tablet', 'none'],
    ['a layout of the class: its key goes', own, 'tablet', 'remove'],
    ['a layout of another class: nothing to reset', own, 'phone', 'none'],
    ['a wide screen lent the tablet’s layout: its own empty layout shadows it', own, 'wide', 'shadow'],
    ['only the old order: an empty layout of its own puts the page by area', legacy, 'tablet', 'shadow'],
    [
      'a layout over the old order: an empty layout, or the old order would come back',
      {...own, ...legacy},
      'tablet',
      'shadow',
    ],
    [
      'the empty layout a reset over the old order saved: the page shows the default already',
      {...legacy, layouts: {lights: {tablet: {items: [], hidden: []}}}},
      'tablet',
      'none',
    ],
    [
      'a wide screen with its own empty layout over the old order shows the default already',
      {...legacy, layouts: {lights: {tablet: own.layouts!.lights.tablet, wide: {items: [], hidden: []}}}},
      'wide',
      'none',
    ],
    ['an old order with nothing in it is no order', {light_order: []}, 'tablet', 'none'],
    ['an old order that is not a list is no order', {light_order: 'x' as unknown as string[]}, 'tablet', 'none'],
  ] as [string, PanelSystemData, 'phone' | 'tablet' | 'wide', string][])('%s', (_name, data, cls, plan) => {
    expect(lightsResetPlan(data, cls)).toBe(plan);
  });
});
