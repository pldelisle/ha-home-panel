// library (src/shell/library.ts): what the library sheet lists, from the item registry, over the full and the bare test houses (spec 40, "The library"); and its search.
// The expected lists are written out from the spec and the houses' contents, not computed from the code.
import {describe, expect, test} from 'vitest';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import type {Item} from '../../../src/core/layout.ts';
import {mediaFeature} from '../../../src/features/media/index.ts';
import {homeDefaults} from '../../../src/shell/home-defaults.ts';
import {itemKnown, itemName, libraryKinds} from '../../../src/shell/items.ts';
import {filterLibrary, library, type LibraryGroup} from '../../../src/shell/library.ts';
import type {FeatureEnv} from '../../../src/ui/feature.ts';
import * as bare from '../../houses/bare.mjs';
import {FULL_CFG} from '../../e2e/houses.ts';
import {fakeHass} from '../fake-hass.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';

const rooms = [
  {areaId: 'living_room', name: 'Living room'},
  {areaId: 'kitchen', name: 'Kitchen'},
  {areaId: 'echo', name: 'Écho'},
  {areaId: 'zen', name: 'Zen'},
];
const envOf = (store: ReturnType<typeof storeOf>) =>
  ({store, rooms, roomCards: true, room: null, features: [mediaFeature]}) as unknown as FeatureEnv;
const fullEnv = () => envOf(storeOf(fullHouse.next({}), FULL_CFG));
const bareEnv = () => envOf(storeOf(fakeHass.fromHouse(bare), {}));
const english = createMessages({language: 'en', tag: 'en-CA'});
const french = createMessages({language: 'fr', tag: 'fr-CA'});

/** The library of a page showing `layout`, for a layout class, as the Home pane asks for it. */
function libraryOf(env: FeatureEnv, layout: readonly Item[] = [], cls: 'tablet' | 'phone' = 'tablet', lang = 'en') {
  return library(
    libraryKinds(env, cls),
    itemKnown(env, cls),
    layout,
    key => itemName(key, env),
    lang === 'fr' ? french.t : english.t,
    lang,
  );
}
const names = (groups: LibraryGroup[], group: string) =>
  groups.find(g => g.group === group)?.entries.map(e => e.name) ?? [];

describe('the library of the full house', () => {
  const groups = libraryOf(fullEnv());

  test('has the groups Cards, Rooms, Devices and Scenes, in that order, each with its heading', () => {
    expect(groups.map(g => [g.group, g.label])).toEqual([
      ['cards', 'Cards'],
      ['rooms', 'Rooms'],
      ['devices', 'Devices'],
      ['scenes', 'Scenes'],
    ]);
  });

  test('lists the cards the house has, by display name', () => {
    expect(names(groups, 'cards')).toEqual([
      'Air',
      'Car',
      'Climate',
      'Devices',
      'Energy',
      'Lights',
      'Scenes',
      'Security',
      'Smart stack',
      'Water heater',
      'Weather',
      "Who's home",
    ]);
  });

  test('lists the rooms with the locale’s collation: an accent does not put Écho after Zen', () => {
    expect(names(groups, 'rooms')).toEqual(['Écho', 'Kitchen', 'Living room', 'Zen']);
  });

  // Media's speaker and television cards (spec 44) are Devices, each under the room it sits in
  test('lists the television and the speaker as Devices, by their room (the test house gives them none)', () => {
    const devices = groups.find(g => g.group === 'devices')?.entries ?? [];
    expect(devices.map(e => [e.key, e.name, e.room])).toEqual([
      ['speaker:media_player.living_room_speaker', 'Living room speaker', 'No room'],
      ['media:tv', 'Samsung TV', 'No room'],
    ]);
  });

  test('lists the scenes by the name the house gives them', () => {
    // the dinner scene sits in the living room, which has a Scenes row of its own (spec 44)
    expect(names(groups, 'scenes')).toEqual(['Dinner', 'Living room scenes', 'Movie night']);
    expect(groups.find(g => g.group === 'scenes')?.entries.map(e => e.key)).toEqual([
      'scene:scene.dinner',
      'scenes.room:living_room',
      'scene:scene.movie_night',
    ]);
  });

  test('says what each is added as: the size it takes by default', () => {
    const entry = (key: string) => groups.flatMap(g => g.entries).find(e => e.key === key);
    expect(entry('card:weather')?.detail).toBe('Large');
    expect(entry('room:kitchen')?.detail).toBe('Wide');
    expect(entry('scene:scene.dinner')?.detail).toBe('Small');
    expect(entry('card:scenes')?.detail).toBe('Full row');
  });

  test('marks what is on the page and offers the rest', () => {
    const env = fullEnv();
    const onPage = homeDefaults(env, 'tablet');
    const marked = libraryOf(env, onPage).flatMap(g => g.entries);
    expect(marked.filter(e => e.onPage).map(e => e.key)).not.toContain('scene:scene.dinner');
    expect(marked.find(e => e.key === 'card:weather')?.onPage).toBe(true);
    expect(marked.find(e => e.key === 'room:kitchen')?.onPage).toBe(true);
    expect(marked.find(e => e.key === 'scene:scene.dinner')?.onPage).toBe(false);
    const withScene = libraryOf(env, [...onPage, {key: 'scene:scene.dinner', size: 's'}]).flatMap(g => g.entries);
    expect(withScene.find(e => e.key === 'scene:scene.dinner')?.onPage).toBe(true);
  });

  test('is worded in French, and sorted by the French names', () => {
    const fr = libraryOf(fullEnv(), [], 'tablet', 'fr');
    expect(fr.map(g => g.label)).toEqual(['Cartes', 'Pièces', 'Appareils', 'Scènes']);
    expect(fr.find(g => g.group === 'cards')?.entries.find(e => e.key === 'card:weather')?.detail).toBe('Grand');
  });

  test('is a phone’s with no room cards and no smart stack', () => {
    const phone = libraryOf(fullEnv(), [], 'phone');
    expect(phone.map(g => g.group)).toEqual(['cards', 'devices', 'scenes']);
    expect(names(phone, 'cards')).not.toContain('Smart stack');
  });
});

describe('the library of the bare house', () => {
  test('leaves out a group with nothing in it: no scene, no room card', () => {
    const groups = libraryOf({...bareEnv(), rooms: []});
    expect(groups.map(g => g.group)).toEqual(['cards']);
    expect(names(groups, 'cards')).toEqual(expect.arrayContaining(['Weather', "Who's home", 'Security']));
    expect(names(groups, 'cards')).not.toContain('Car');
  });

  test('has nothing at all when nothing is known', () => {
    expect(
      library(
        [{group: 'cards', keys: ['card:weather']}],
        () => null,
        [],
        k => k,
        english.t,
        'en',
      ),
    ).toEqual([]);
  });
});

describe('what it takes of the kinds', () => {
  const rules = {sizes: ['s' as const], default: 's' as const};
  test('drops a key the house does not know and a key given twice, and the group order is the spec’s whatever the kinds’ order', () => {
    const groups = library(
      [
        {group: 'scenes', keys: ['scene:a', 'scene:b', 'scene:a']},
        {group: 'cards', keys: ['card:x', 'card:gone']},
      ],
      key => (key === 'card:gone' ? null : rules),
      [],
      key => key.toUpperCase(),
      english.t,
      'en',
    );
    expect(groups.map(g => [g.group, g.entries.map(e => e.key)])).toEqual([
      ['cards', ['card:x']],
      ['scenes', ['scene:a', 'scene:b']],
    ]);
  });

  test('puts two items of one name in a stable order, by key', () => {
    const groups = library(
      [{group: 'scenes', keys: ['scene:z', 'scene:a']}],
      () => rules,
      [],
      () => 'Movie',
      english.t,
      'en',
    );
    expect(groups[0].entries.map(e => e.key)).toEqual(['scene:a', 'scene:z']);
  });

  test('does not change the layout it is given', () => {
    const layout: Item[] = [{key: 'card:x', size: 's'}];
    const copy = structuredClone(layout);
    library(
      [{group: 'cards', keys: ['card:x']}],
      () => rules,
      layout,
      k => k,
      english.t,
      'en',
    );
    expect(layout).toEqual(copy);
  });
});

describe('the search', () => {
  const groups = libraryOf(fullEnv());

  test('is case and accent insensitive: "echo" finds Écho and "ÉCHO" does too', () => {
    for (const query of ['echo', 'ÉCHO', 'écho'])
      expect(names(filterLibrary(groups, query), 'rooms')).toEqual(['Écho']);
  });

  test('keeps only the groups that match, and every entry whose name contains the words', () => {
    const found = filterLibrary(groups, 'ch');
    expect(names(found, 'rooms')).toEqual(['Écho', 'Kitchen']);
    for (const group of found) expect(group.entries.length).toBeGreaterThan(0);
    for (const entry of found.flatMap(g => g.entries))
      expect(entry.name.normalize('NFD').toLowerCase()).toContain('ch');
  });

  test('ignores the spaces around the query and treats an empty one as no filter', () => {
    expect(filterLibrary(groups, '   ')).toEqual(groups);
    expect(filterLibrary(groups, '')).toEqual(groups);
    expect(names(filterLibrary(groups, '  kitchen '), 'rooms')).toEqual(['Kitchen']);
  });

  test('has no group at all when nothing matches', () => {
    expect(filterLibrary(groups, 'zzzz')).toEqual([]);
  });

  test('does not match the key or the detail, only the name', () => {
    expect(filterLibrary(groups, 'scene.dinner')).toEqual([]);
    expect(filterLibrary(groups, 'Full row')).toEqual([]);
  });
});
