// The Lights page as a layout (spec 40, C11): the tiles' keys as items, what the page shows from the default order and what the house saved, a linked pair kept together, and the order a room view follows.
// Keys and sizes are literals; the tiles carry only what the layout reads.
import {describe, expect, test} from 'vitest';
import type {PanelSystemData} from '../../../../src/core/ha.ts';
import {
  inLayoutOrder,
  lightKey,
  lightsDefaults,
  lightsKnown,
  lightsPage,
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

describe('pairsBeside', () => {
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
