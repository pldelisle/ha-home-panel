// library (src/shell/library.ts), the groups that are drawn by room: Devices is split by room, Sensors says its room as the detail line, and a long group is folded (spec 40, "The library").
// The expected lists are written out from the spec, not computed from the code.
import {describe, expect, test} from 'vitest';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {FOLD_AT, filterLibrary, isFolded, library, type LibraryGroup} from '../../../src/shell/library.ts';

const english = createMessages({language: 'en', tag: 'en-CA'});
const french = createMessages({language: 'fr', tag: 'fr-CA'});
const rules = {sizes: ['s' as const, 'w' as const], default: 's' as const};
const houseRooms = [
  {areaId: 'kitchen', name: 'Kitchen'},
  {areaId: 'living_room', name: 'Living room'},
  {areaId: 'zen', name: 'Zen'},
];

describe('the Devices group, by room', () => {
  const areas: Record<string, string | null> = {
    'device:lock.a': 'zen',
    'device:fan.b': 'kitchen',
    'device:switch.c': null,
    'device:cover.d': 'kitchen',
    'light:living_room': 'living_room',
    'device:fan.gone_room': 'attic',
  };
  const deviceNames: Record<string, string> = {
    'device:lock.a': 'Back door',
    'device:fan.b': 'Fan',
    'device:cover.d': 'Blind',
  };
  const devices = library(
    [
      {group: 'devices', keys: Object.keys(areas).filter(k => k.startsWith('device:')), area: key => areas[key]},
      {group: 'devices', keys: ['light:living_room'], area: key => areas[key]},
    ],
    () => rules,
    [],
    key => deviceNames[key] ?? 'Plug',
    english.t,
    'en',
    houseRooms,
    {areaName: id => (id === 'attic' ? 'Attic' : '')},
  ).find(g => g.group === 'devices')!;

  test('lists the rooms in the house’s order, then an area no room card has by its own name, the devices with no room last, each entry saying its room', () => {
    expect(devices.entries.map(e => [e.room, e.name])).toEqual([
      ['Kitchen', 'Blind'],
      ['Kitchen', 'Fan'],
      ['Living room', 'Plug'],
      ['Zen', 'Back door'],
      ['Attic', 'Plug'],
      ['No room', 'Plug'],
    ]);
  });

  test('takes an area with no name as no room, and words it in French', () => {
    const unnamed = library(
      [{group: 'devices', keys: ['device:fan.gone_room', 'device:switch.c'], area: key => areas[key]}],
      () => rules,
      [],
      key => key,
      english.t,
      'en',
      houseRooms,
    )[0];
    expect(unnamed.entries.map(e => [e.key, e.room])).toEqual([
      ['device:fan.gone_room', 'No room'],
      ['device:switch.c', 'No room'],
    ]);
    const fr = library(
      [{group: 'devices', keys: ['device:fan.b', 'device:switch.c'], area: key => areas[key]}],
      () => rules,
      [],
      () => 'X',
      french.t,
      'fr',
      houseRooms,
    )[0];
    expect(fr.entries.map(e => e.room)).toEqual(['Kitchen', 'Sans pièce']);
  });

  test('a kind with no area puts its keys in no room, and a group that is not by room has no room on its entries', () => {
    const groups = library(
      [
        {group: 'devices', keys: ['light:x']},
        {group: 'cameras', keys: ['camera:camera.porch'], area: () => 'kitchen'},
      ],
      () => rules,
      [],
      key => key,
      english.t,
      'en',
      houseRooms,
    );
    expect(groups.find(g => g.group === 'devices')?.entries[0].room).toBe('No room');
    expect(groups.find(g => g.group === 'cameras')?.entries[0]).not.toHaveProperty('room');
  });

  test('knows no rooms unless it is given them: every device is then in no room', () => {
    const groups = library(
      [{group: 'devices', keys: ['device:fan.b'], area: () => 'kitchen'}],
      () => rules,
      [],
      k => k,
      english.t,
      'en',
    );
    expect(groups[0].entries[0].room).toBe('No room');
  });

  test('the search keeps the room of each entry it keeps', () => {
    expect(filterLibrary([devices], 'fan')[0].entries.map(e => e.room)).toEqual(['Kitchen']);
  });
});

describe('the Sensors group', () => {
  const sensors = library(
    [
      {
        group: 'sensors',
        keys: ['sensor:sensor.b', 'sensor:sensor.a', 'sensor:sensor.c'],
        area: key => (key.endsWith('.c') ? null : 'kitchen'),
      },
    ],
    () => rules,
    [],
    key => key.slice(-1).toUpperCase(),
    english.t,
    'en',
    [{areaId: 'kitchen', name: 'Kitchen'}],
  )[0];

  test('says the room as the detail line, "No room" for a sensor with none, and is not split by room', () => {
    expect(sensors.entries.map(e => [e.name, e.detail])).toEqual([
      ['A', 'Kitchen'],
      ['B', 'Kitchen'],
      ['C', 'No room'],
    ]);
    expect(sensors.entries[0]).not.toHaveProperty('room');
  });

  test('names an area no room card has from the house’s areas, and says "No room" only for none', () => {
    const named = library(
      [
        {
          group: 'sensors',
          keys: ['sensor:sensor.a', 'sensor:sensor.b'],
          area: key => (key.endsWith('.a') ? 'attic' : null),
        },
      ],
      () => rules,
      [],
      key => key.slice(-1).toUpperCase(),
      english.t,
      'en',
      [],
      {areaName: id => (id === 'attic' ? 'Attic' : '')},
    )[0];
    expect(named.entries.map(e => [e.name, e.detail])).toEqual([
      ['A', 'Attic'],
      ['B', 'No room'],
    ]);
  });
});

describe('what Home draws apart from its items', () => {
  test('has its check mark, as an item the page shows has', () => {
    const groups = library(
      [{group: 'sensors', keys: ['sensor:sensor.a', 'sensor:sensor.b']}],
      () => rules,
      [],
      key => key.slice(-1).toUpperCase(),
      english.t,
      'en',
      [],
      {drawn: new Set(['sensor:sensor.b'])},
    );
    expect(groups[0].entries.map(e => [e.name, e.onPage])).toEqual([
      ['A', false],
      ['B', true],
    ]);
  });
});

describe('a long group is folded', () => {
  const group = (n: number, which: LibraryGroup['group'] = 'sensors'): LibraryGroup => ({
    group: which,
    label: 'Sensors',
    entries: Array.from({length: n}, (_, i) => ({key: `sensor:s${i}`, name: `S${i}`, detail: '', onPage: false})),
  });
  const none = new Set<LibraryGroup['group']>();

  test('is closed past FOLD_AT entries until it is opened or searched', () => {
    expect(isFolded(group(FOLD_AT + 1), '', none)).toBe(true);
    expect(isFolded(group(FOLD_AT + 1), '', new Set(['sensors']))).toBe(false);
    expect(isFolded(group(FOLD_AT + 1), 'temp', none)).toBe(false);
    expect(isFolded(group(FOLD_AT + 1), '   ', none)).toBe(true);
  });

  test('is never closed at FOLD_AT entries or fewer', () => {
    expect(isFolded(group(FOLD_AT), '', none)).toBe(false);
    expect(isFolded(group(1), '', none)).toBe(false);
  });

  test('is the Sensors only: Devices, listed by room, is as long as the house and is never closed', () => {
    for (const other of ['devices', 'cards', 'rooms', 'scenes', 'cameras'] as const)
      expect(isFolded(group(500, other), '', none), other).toBe(false);
  });
});
