// roomCardView (src/shell/room-card-view.ts): what a room card is told about one room: its name and icon, its picture and the chips its subjects give.
// Pure over literal inputs: a descriptor is a plain object with a room part, the registries a literal.
import {describe, expect, test} from 'vitest';
import type {FeatureDescriptor, FeatureEnv, RoomCapsuleFact, RoomPlaying} from '../../../src/ui/feature.ts';
import type {RoomIcon} from '../../../src/core/room-icons.ts';
import {createMessages} from '../../../src/core/i18n/messages.ts';
import {roomCardViews} from '../../../src/shell/room-card-view.ts';

const {t} = createMessages({language: 'en', tag: 'en-CA'});
const cover = (id: string, state: string, attributes: object): [string, object] => [
  `cover.${id}`,
  {entity_id: `cover.${id}`, state, attributes: {device_class: 'blind', ...attributes}},
];
const envOf = (...covers: [string, object][]) =>
  ({room: null, store: {t, hass: {states: Object.fromEntries(covers)}}}) as unknown as FeatureEnv;
const env = envOf();
const feature = (
  key: string,
  chip?: (areaId: string) => string | null,
  available?: boolean,
  areas: readonly string[] = ['living_room', 'bedroom'],
  capsule?: (areaId: string) => RoomCapsuleFact | null,
  asked?: string[][],
): FeatureDescriptor =>
  ({
    key,
    available: available === undefined ? undefined : () => available,
    room: {
      areas: () => areas,
      part: () => ({}) as never,
      chip: chip && ((_env: FeatureEnv, id: string) => chip(id)),
      capsules:
        capsule &&
        ((_env: FeatureEnv, ids: readonly string[]) => {
          asked?.push([...ids]);
          return new Map(ids.flatMap(id => (capsule(id) ? [[id, capsule(id)!] as const] : [])));
        }),
    },
  }) as unknown as FeatureDescriptor;
const registries = {
  entities: {
    'climate.living': {entity_id: 'climate.living', area_id: 'living_room'},
    ...Object.fromEntries(
      ['shade', 'a', 'b'].map(id => [`cover.${id}`, {entity_id: `cover.${id}`, area_id: 'living_room'}]),
    ),
  },
  areas: {
    living_room: {area_id: 'living_room', name: 'Living room', picture: '/api/image/serve/abc/512x512'},
    bedroom: {area_id: 'bedroom', name: 'Bedroom'},
  },
};
const view = (
  areaId: string,
  name: string,
  features: FeatureDescriptor[],
  rooms: {climate: string; image: string | null; explicitIcon?: RoomIcon | null}[] = [],
  on: FeatureEnv = env,
) => roomCardViews([{areaId, name}], features, on, rooms, registries)[0];

describe('roomCardViews', () => {
  test('is the room’s name, its icon guessed from the name and its area', () => {
    expect(view('bedroom', 'Chambre', [])).toMatchObject({areaId: 'bedroom', name: 'Chambre', icon: 'bed'});
    expect(view('attic', 'Attic', [])).toMatchObject({icon: 'house'});
  });

  test('wears the icon the config gives the room, else the guess from its name', () => {
    const rooms = [{climate: 'climate.living', image: null, explicitIcon: 'desk' as const}];
    expect(view('living_room', 'Living room', [], rooms).icon).toBe('desk');
    expect(view('living_room', 'Living room', [], [{climate: 'climate.living', image: null}]).icon).toBe('sofa');
    expect(view('bedroom', 'Bedroom', [], rooms).icon).toBe('bed');
  });

  test('takes the picture in the order of the config, the area, none', () => {
    const rooms = [{climate: 'climate.living', image: '/local/living.webp'}];
    expect(view('living_room', 'Living room', [], rooms).image).toBe('/local/living.webp');
    expect(view('living_room', 'Living room', []).image).toBe('/api/image/serve/abc/512x512');
    expect(view('bedroom', 'Bedroom', []).image).toBeNull();
  });

  test('gathers the chips its subjects give for this area, in registry order, leaving out the silent and the hidden', () => {
    const features = [
      feature('lights'),
      feature('climate', id => (id === 'living_room' ? '21°' : null)),
      feature('air', id => (id === 'living_room' ? '45 %' : '40 %')),
      feature('security', () => '3', false),
    ];
    expect(view('living_room', 'Living room', features).figures).toEqual(['21°', '45 %']);
    expect(view('bedroom', 'Bedroom', features).figures).toEqual(['40 %']);
    expect(view('bedroom', 'Bedroom', []).figures).toEqual([]);
  });

  test('asks only the subjects that list the area, as the room view does', () => {
    const features = [feature('air', () => '45 %', undefined, ['bedroom']), feature('climate', () => '21°')];
    expect(view('living_room', 'Living room', features).figures).toEqual(['21°']);
    expect(view('bedroom', 'Bedroom', features).figures).toEqual(['45 %', '21°']);
  });

  test('gives capsules in the order lights, blinds, heating, whichever order the registry lists the subjects in', () => {
    const features = [
      feature('climate', undefined, undefined, undefined, () => ({kind: 'heating', label: 'Heating to 21°'})),
      feature('lights', undefined, undefined, undefined, () => ({kind: 'lights', label: '2 lights on'})),
    ];
    const withBlind = envOf(cover('shade', 'open', {current_position: 40}));
    expect(view('living_room', 'Living room', features, [], withBlind).capsules).toEqual([
      {icon: 'bulb', label: '2 lights on'},
      {icon: 'sun', label: 'Blind 40 % open'},
      {icon: 'therm', label: 'Heating to 21°'},
    ]);
  });

  test('words the blinds by how far open they are: all closed, all open, or the mean', () => {
    const blinds = (...covers: unknown[][]) => view('living_room', 'Living room', [], [], envOf(...covers)).capsules;
    expect(blinds(cover('a', 'closed', {current_position: 0}))).toEqual([{icon: 'sun', label: 'Blind closed'}]);
    expect(blinds(cover('a', 'open', {current_position: 100}), cover('b', 'open', {}))).toEqual([
      {icon: 'sun', label: 'Blinds open'},
    ]);
    expect(blinds(cover('a', 'open', {current_position: 100}), cover('b', 'closed', {current_position: 0}))).toEqual([
      {icon: 'sun', label: 'Blinds 50 % open'},
    ]);
    expect(blinds()).toEqual([]);
  });

  test('a store before its first states has no blinds, and a subject with no capsule adds none', () => {
    const early = {room: null, store: {t, hass: undefined}} as unknown as FeatureEnv;
    expect(view('living_room', 'Living room', [feature('lights')], [], early).capsules).toEqual([]);
  });

  test('asks each subject once for the whole render, with the areas it lists, and reads no room twice', () => {
    const asked: string[][] = [];
    const features = [
      feature(
        'lights',
        undefined,
        undefined,
        ['living_room', 'bedroom'],
        () => ({kind: 'lights', label: '1 light on'}),
        asked,
      ),
      feature('air', undefined, undefined, ['bedroom']),
    ];
    const rooms = [
      {areaId: 'living_room', name: 'Living room'},
      {areaId: 'bedroom', name: 'Bedroom'},
      {areaId: 'attic', name: 'Attic'},
    ];
    const views = roomCardViews(rooms, features, env, [], registries);
    expect(asked).toEqual([['living_room', 'bedroom']]);
    expect(views.map(v => v.capsules.length)).toEqual([1, 1, 0]);
  });

  describe('what plays (spec 52)', () => {
    const player = (answer: Record<string, RoomPlaying>, asked?: string[][]): FeatureDescriptor =>
      ({
        key: 'media',
        room: {
          areas: () => ['living_room', 'bedroom'],
          part: () => ({}) as never,
          playing: (_env: FeatureEnv, ids: readonly string[]) => {
            asked?.push([...ids]);
            return new Map(Object.entries(answer));
          },
        },
      }) as unknown as FeatureDescriptor;

    test('sets the room’s playing and its words, music first then the TV', () => {
      const both = view('living_room', 'Living room', [player({living_room: {music: true, tv: true}})]);
      expect(both.playing).toEqual({music: true, tv: true});
      expect(both.playingWords).toEqual(['Music playing', 'TV on']);
      expect(
        view('living_room', 'Living room', [player({living_room: {music: false, tv: true}})]).playingWords,
      ).toEqual(['TV on']);
    });

    test('a room nothing answers for, or no subject at all, plays nothing', () => {
      const quiet = view('bedroom', 'Bedroom', [player({living_room: {music: true, tv: true}})]);
      expect(quiet.playing).toEqual({music: false, tv: false});
      expect(quiet.playingWords).toEqual([]);
      expect(view('bedroom', 'Bedroom', []).playing).toEqual({music: false, tv: false});
    });

    test('two subjects answering are or-ed', () => {
      const features = [
        player({living_room: {music: true, tv: false}}),
        player({living_room: {music: false, tv: true}}),
      ];
      expect(view('living_room', 'Living room', features).playing).toEqual({music: true, tv: true});
    });

    test('is asked once for the whole render', () => {
      const asked: string[][] = [];
      const rooms = [
        {areaId: 'living_room', name: 'Living room'},
        {areaId: 'bedroom', name: 'Bedroom'},
      ];
      roomCardViews(rooms, [player({}, asked)], env, [], registries);
      expect(asked).toEqual([['living_room', 'bedroom']]);
    });
  });
});
