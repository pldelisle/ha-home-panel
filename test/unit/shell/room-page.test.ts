// What a room view's page shows (spec 40, C12): the shell's block kind for a subject with no items of its own, and the room's default items from the descriptors' `room.items` (the kinds a feature contributes), then
// the saved layout on top as every page has it. The descriptors and their kinds are the test's own, as a real feature's are contributed.
import {describe, expect, test} from 'vitest';
import type {SavedLayout} from '../../../src/core/layout.ts';
import {itemKeys, itemKind, itemKnown, itemName, libraryKinds} from '../../../src/shell/items.ts';
import {pageLayout, roomDefaults} from '../../../src/shell/page-layout.ts';
import type {FeatureDescriptor, FeatureEnv, ItemKind} from '../../../src/ui/feature.ts';

const GONE = new Set(['light:office.gone']);
// the lights' kind: a key is known unless the house lost it, whatever the room
const lightKind: ItemKind = {
  prefix: 'light:',
  group: 'devices',
  sizes: ['s', 'w'],
  default: 's',
  keys: () => ['light:office', 'light:office.lamp', 'light:kitchen'],
  known: key => !GONE.has(key),
  name: key => key,
  template: () => {
    throw new Error('not drawn here');
  },
};

const part = {part: () => ({}) as never};
const lights = {
  key: 'lights',
  title: 'lights.title',
  items: [lightKind],
  room: {
    ...part,
    areas: () => ['office', 'kitchen'],
    // `l` is more than a light tile allows, and the gone one is not the house's
    items: (_env: FeatureEnv, id: string) =>
      id === 'office'
        ? [
            {key: 'light:office', size: 'w'},
            {key: 'light:office.lamp', size: 'l'},
            {key: 'light:office.gone', size: 's'},
          ]
        : [{key: 'light:kitchen', size: 's'}],
  },
} as unknown as FeatureDescriptor;
const climate = {
  key: 'climate',
  title: 'climate.title',
  room: {...part, areas: () => ['office']},
} as unknown as FeatureDescriptor;
const air = {key: 'air', title: 'air.title', room: {...part, areas: () => ['kitchen']}} as unknown as FeatureDescriptor;

const envOf = (room: string | null): FeatureEnv =>
  ({
    store: {t: (key: string) => ({'climate.title': 'Climate', 'air.title': 'Air'})[key] ?? key},
    features: [lights, climate, air],
    rooms: [],
    roomCards: true,
    room,
  }) as unknown as FeatureEnv;

describe("a subject's block", () => {
  test('is an item of the room view only, a full row named by the subject', () => {
    const rules = itemKnown(envOf('office'), 'tablet')('card:part.climate');
    expect(rules).toEqual({sizes: ['row'], default: 'row'});
    expect(itemName('card:part.climate', envOf('office'))).toBe('Climate');
  });

  test('is not an item of Home, of a subject with no tile in the room, or of one that lists items of its own', () => {
    expect(itemKnown(envOf(null), 'tablet')('card:part.climate')).toBeNull();
    expect(itemKnown(envOf('office'), 'tablet')('card:part.air')).toBeNull();
    expect(itemKnown(envOf('office'), 'tablet')('card:part.lights')).toBeNull();
    expect(itemKnown(envOf('office'), 'tablet')('card:part.')).toBeNull();
    expect(itemName('card:part.air', envOf('office'))).toBe('card:part.air');
  });

  test('is offered by the library for the room shown, and by Home for none', () => {
    expect(itemKeys(envOf('office'), 'tablet')).toContain('card:part.climate');
    expect(itemKeys(envOf('office'), 'tablet')).not.toContain('card:part.air');
    expect(itemKeys(envOf(null), 'tablet').filter(k => k.startsWith('card:part.'))).toEqual([]);
    expect(libraryKinds(envOf('kitchen'), 'phone').find(k => k.keys.includes('card:part.air'))?.group).toBe('cards');
  });

  test('is drawn as a full row item holding the subject’s part', () => {
    const kind = itemKind('card:part.climate', envOf('office'))!;
    const result = kind.template('card:part.climate', 'row', envOf('office'), {} as never);
    expect(result.strings.join('')).toContain('data-fit');
    // a block the room view does not have draws no part
    const none = kind.template('card:part.climate', 'row', envOf(null), {} as never);
    expect(none.values).toContain('card:part.climate');
  });
});

describe('the room’s default items', () => {
  test("are its subjects' items in the registry's order, each in a size its kind allows, the house's own only", () => {
    expect(roomDefaults(envOf('office'), 'office', 'tablet')).toEqual([
      {key: 'light:office', size: 'w'},
      {key: 'light:office.lamp', size: 's'}, // `l` is not a light tile's size: the kind's default
      {key: 'card:part.climate', size: 'row'},
    ]);
    expect(roomDefaults(envOf('kitchen'), 'kitchen', 'phone')).toEqual([
      {key: 'light:kitchen', size: 's'},
      {key: 'card:part.air', size: 'row'},
    ]);
  });

  test('with nothing saved are what the page shows, and a saved layout comes first, then what it lacks', () => {
    const env = envOf('office');
    const none = pageLayout(roomDefaults(env, 'office', 'tablet'), undefined, env, 'tablet');
    expect(none.items.map(i => i.key)).toEqual(['light:office', 'light:office.lamp', 'card:part.climate']);
    const saved: SavedLayout = {items: [{key: 'light:office.lamp', size: 'w'}], hidden: ['light:office']};
    const arranged = pageLayout(roomDefaults(env, 'office', 'tablet'), {tablet: saved}, env, 'tablet');
    expect(arranged.items).toEqual([
      {key: 'light:office.lamp', size: 'w'},
      {key: 'card:part.climate', size: 'row'},
    ]);
  });
});
