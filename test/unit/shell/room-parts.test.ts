// The room view's pure rules (src/shell/room-parts.ts, spec 40, C12): the items a room opens with, the block a subject without items of its own is, when the page draws one grid and not the subjects,
// and the library's first group. Descriptors are plain objects; the expected lists are written out from the spec.
import {describe, expect, test} from 'vitest';
import {
  blocksOf,
  isPartKey,
  leadWithRoom,
  partKey,
  partSubject,
  roomItemKeys,
  roomItemsOf,
  roomUnitsOf,
} from '../../../src/shell/room-parts.ts';
import type {LibraryGroup} from '../../../src/shell/library.ts';
import type {FeatureDescriptor, FeatureEnv, RoomItem} from '../../../src/ui/feature.ts';

const env = {room: 'office'} as unknown as FeatureEnv;

/** A subject with a room part listing `areas`; `items` makes it one whose tiles are items of their own. */
const subject = (
  key: string,
  areas: readonly string[],
  items?: (areaId: string) => RoomItem[],
  shown = true,
): FeatureDescriptor =>
  ({
    key,
    available: () => shown,
    room: {
      areas: () => areas,
      part: () => ({}) as never,
      items: items && ((_env: FeatureEnv, id: string) => items(id)),
    },
  }) as unknown as FeatureDescriptor;

const lights = subject('lights', ['office', 'kitchen'], id => [
  {key: `light:${id}`, size: 's'},
  {key: `light:${id}.lamp`, size: 'w'},
]);
// the kitchen's two lights are one unit; the office's are two that stand alone
(lights.room as {units?: unknown}).units = (_env: FeatureEnv, id: string) =>
  id === 'kitchen' ? [['light:kitchen', 'light:kitchen.lamp']] : [];
const climate = subject('climate', ['office']);
const air = subject('air', ['kitchen']);
const devices = subject('devices', ['office'], () => [{key: 'device:fan.office', size: 's'}]);
const home = {key: 'home'} as unknown as FeatureDescriptor;

describe('a subject without items of its own', () => {
  test('is one block of the room, a key made of its own', () => {
    expect(partKey('climate')).toBe('card:part.climate');
    expect(isPartKey('card:part.climate')).toBe(true);
    expect(isPartKey('card:part.')).toBe(false);
    expect(isPartKey('card:weather')).toBe(false);
    expect(partSubject('card:part.climate')).toBe('climate');
    expect(partSubject('card:glance.energy')).toBeNull();
  });
});

describe('the blocks of a room', () => {
  test('are the subjects with tiles in it that list no items of their own, in registry order', () => {
    expect(blocksOf([home, lights, climate, air, devices], env, 'office').map(f => f.key)).toEqual(['climate']);
    expect(blocksOf([home, lights, climate, air, devices], env, 'kitchen').map(f => f.key)).toEqual(['air']);
  });
});

describe('the items a room opens with', () => {
  test('are its subjects in the registry order: the items a subject lists, else its one block, a full row', () => {
    expect(roomItemsOf([home, lights, climate, air, devices], env, 'office', 'tablet')).toEqual([
      {key: 'light:office', size: 's'},
      {key: 'light:office.lamp', size: 'w'},
      {key: 'card:part.climate', size: 'row'},
      {key: 'device:fan.office', size: 's'},
    ]);
  });

  test('leave out a subject with nothing in the room, and one the house does not show', () => {
    expect(roomItemsOf([lights, air, subject('car', ['office'], undefined, false)], env, 'office', 'phone')).toEqual([
      {key: 'light:office', size: 's'},
      {key: 'light:office.lamp', size: 'w'},
    ]);
  });

  test('give a key once, the first place kept', () => {
    const twice = subject('devices', ['office'], () => [
      {key: 'light:office', size: 'l'},
      {key: 'device:a', size: 's'},
    ]);
    expect(roomItemKeys([lights, twice], env, 'office', 'tablet')).toEqual([
      'light:office',
      'light:office.lamp',
      'device:a',
    ]);
  });
});

describe('the order of a room', () => {
  // each subject lists its items with the slot they take, as the features do: the order is the slots', not the registry's
  const slotted = (key: string, areas: readonly string[], items: RoomItem[]) => subject(key, areas, () => items);
  const media = slotted('media', ['office'], [{key: 'speaker:a', size: 'w', slot: 'media'}]);
  const scenes = slotted('scenes', ['office'], [{key: 'scenes.room:office', size: 'row', slot: 'scenes'}]);
  const tstat = slotted(
    'climate',
    ['office'],
    [
      {key: 'thermostat:office', size: 'w', slot: 'climate'},
      {key: 'climate:room-chart:office', size: 'w', slot: 'chart'},
    ],
  );
  const devs = slotted(
    'devices',
    ['office'],
    [
      {key: 'device:cover.a', size: 's', slot: 'devices'},
      {key: 'sensor:sensor.a', size: 's', slot: 'sensors'},
      {key: 'device:fan.a', size: 's', slot: 'devices'},
    ],
  );
  const lamps = slotted('lights', ['office'], [{key: 'light:office', size: 'l', slot: 'lights'}]);

  test('is the lights, the media, the thermostat and its chart, the blinds and other devices, the scenes and the sensors, whoever lists them', () => {
    // the registry's order puts Climate before the others and Devices before Media, which the slots overrule
    expect(roomItemKeys([tstat, devs, media, scenes, lamps], env, 'office', 'tablet')).toEqual([
      'light:office',
      'speaker:a',
      'thermostat:office',
      'climate:room-chart:office',
      'device:cover.a',
      'device:fan.a',
      'scenes.room:office',
      'sensor:sensor.a',
    ]);
  });

  test('leaves out what the room does not have, with no hole', () => {
    expect(roomItemKeys([tstat, lamps], env, 'office', 'tablet')).toEqual([
      'light:office',
      'thermostat:office',
      'climate:room-chart:office',
    ]);
    expect(roomItemKeys([lamps], env, 'office', 'tablet')).toEqual(['light:office']);
    expect(roomItemKeys([tstat, devs, media, scenes, lamps], env, 'garage', 'tablet')).toEqual([]);
  });

  test('puts the blocks of the subjects that list no items after the slots, in the registry order', () => {
    const block = subject('security', ['office']);
    const air = subject('air', ['office']);
    expect(roomItemKeys([block, tstat, air, lamps], env, 'office', 'tablet')).toEqual([
      'light:office',
      'thermostat:office',
      'climate:room-chart:office',
      'card:part.security',
      'card:part.air',
    ]);
  });
});

describe("the library of a room's page", () => {
  const entry = (key: string, name: string, onPage = false) => ({key, name, detail: 'Small', onPage});
  const groups: LibraryGroup[] = [
    {
      group: 'cards',
      label: 'Cards',
      entries: [entry('card:part.climate', 'Climate'), entry('card:weather', 'Weather')],
    },
    {group: 'rooms', label: 'Rooms', entries: [entry('room:kitchen', 'Kitchen')]},
    {
      group: 'devices',
      label: 'Devices',
      entries: [
        {...entry('device:fan.office', 'Office fan', true), room: 'Office'},
        {...entry('device:fan.den', 'Den fan'), room: 'Den'},
      ],
    },
  ];

  test("lists the room's items first, under its name, in the room's order, and everything else after", () => {
    const out = leadWithRoom(groups, ['device:fan.office', 'card:part.climate', 'light:gone'], 'Office');
    expect(out.map(g => [g.group, g.label, g.entries.map(e => e.key)])).toEqual([
      ['room', 'Office', ['device:fan.office', 'card:part.climate']],
      ['cards', 'Cards', ['card:weather']],
      ['rooms', 'Rooms', ['room:kitchen']],
      ['devices', 'Devices', ['device:fan.den']],
    ]);
    // the first group is the room's, so its entries carry no room of their own, and the other rooms of Devices keep theirs
    expect(out[0].entries.some(e => 'room' in e)).toBe(false);
    expect(out[3].entries[0].room).toBe('Den');
    // what the page shows keeps its check mark in the first group
    expect(out[0].entries[0].onPage).toBe(true);
  });

  test('has no first group when the room has nothing the house lists, and leaves the groups as they were', () => {
    expect(leadWithRoom(groups, ['light:gone'], 'Office')).toEqual(groups);
    expect(leadWithRoom(groups, [], 'Office')).toEqual(groups);
  });

  test('does not change what it was given', () => {
    const before = JSON.stringify(groups);
    leadWithRoom(groups, ['card:part.climate'], 'Office');
    expect(JSON.stringify(groups)).toBe(before);
  });
});

describe('the units of a room', () => {
  test('are what its subjects say are one block, each as its keys, in registry order', () => {
    expect(roomUnitsOf([home, lights, climate, devices], env, 'kitchen', 'tablet')).toEqual([
      ['light:kitchen', 'light:kitchen.lamp'],
    ]);
  });

  test('are none for a room whose subjects list none, and for a subject that has no units at all', () => {
    expect(roomUnitsOf([home, lights, climate, devices], env, 'office', 'tablet')).toEqual([]);
    expect(roomUnitsOf([home, climate, air], env, 'kitchen', 'tablet')).toEqual([]);
  });
});
