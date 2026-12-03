// mediaBar, mediaLayout and the kinds of the Media dashboard (spec 44, Dashboards 8): the bar's chips, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (a television that is on, one speaker that plays, two scenes) and literal houses for the cases it does not have; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  SCENES_KEY,
  TV_KEY,
  areaOfScenesKey,
  mediaBar,
  mediaLayout,
  mediaRoomItems,
  roomScenesKey,
  speakerKey,
  speakerOfKey,
} from '../../../../src/features/media/dashboard.ts';
import {mediaFeature} from '../../../../src/features/media/index.ts';
import {mediaOf} from '../../../../src/features/media/inputs.ts';
import {mediaKinds} from '../../../../src/features/media/kinds.ts';
import {dashboardDefaults} from '../../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {entity} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf, type Player} from './support.ts';

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const envOf = (hass: ReturnType<typeof houseOf>, config: object = {}) => {
  const store = storeOf(hass, config);
  return {
    store,
    env: {store, features: [mediaFeature], rooms: [], roomCards: true, room: null} as unknown as FeatureEnv,
  };
};
const inputsOf = (hass: ReturnType<typeof houseOf>, config: object = {}) => {
  const {store} = envOf(hass, config);
  return {inputs: mediaOf(store)!, store};
};

const speaker = (id: string, state: string, area = 'living_room'): Player => [
  `media_player.${id}`,
  state,
  {friendly_name: id, volume_level: 0.4, supported_features: 4 | 16384 | 1},
  {platform: 'cast', area_id: area},
];
const set: Player = [
  'media_player.den_tv',
  'off',
  {device_class: 'tv', friendly_name: 'Den TV'},
  {platform: 'samsungtv', area_id: 'den'},
  {id: 'tv2', area_id: 'den', name: 'Den TV'},
];
const SCENE = entity('scene.movie', 'unknown', {friendly_name: 'Movie'});

describe('mediaBar', () => {
  test('the Media heading, the television and speaker chips, and the old pane’s line as the sub-line', () => {
    const {inputs, store} = inputsOf(fullHouse);
    const bar = mediaBar(inputs, store);
    expect(bar.heading).toBe('Media');
    expect(bar.chips.map(chip => chip.text)).toEqual(['TV on', '1 playing']);
    expect(bar.sub).toBe('TV on · Netflix · 1 speaker playing');
    // the page has no range of its own: the history is in the sheets
    expect(bar.ranges).toBeUndefined();
    expect(bar.covers).toBeUndefined();
  });

  test('a house whose speakers are idle says so, and the television that is off says so', () => {
    const {inputs, store} = inputsOf(houseOf([set, speaker('kitchen', 'idle')]));
    expect(mediaBar(inputs, store).chips.map(chip => chip.text)).toEqual(['TV off', 'Nothing playing']);
  });

  test('a house with speakers and no television has the speaker chip alone', () => {
    const {inputs, store} = inputsOf(houseOf([speaker('kitchen', 'playing'), speaker('den', 'playing', 'den')]));
    expect(mediaBar(inputs, store).chips.map(chip => chip.text)).toEqual(['2 playing']);
  });

  test('a house with no player says so as a chip, which a phone draws, and what shows them as the sub-line', () => {
    const {inputs, store} = inputsOf(houseOf([]));
    const bar = mediaBar(inputs, store);
    expect(bar.chips.map(chip => chip.text)).toEqual(['No TV or speakers found.']);
    expect(bar.sub).toBe('Media players that sit in an HA area show up here.');
  });
});

describe('mediaLayout', () => {
  test('the test house: the speaker that plays at `l`, the television at `w`, the Scenes row', () => {
    const {inputs} = inputsOf(fullHouse);
    expect(mediaLayout(inputs, true)).toEqual([
      {key: speakerKey('media_player.living_room_speaker'), size: 'l'},
      {key: TV_KEY, size: 'w'},
      {key: SCENES_KEY, size: 'row'},
    ]);
  });

  test('a speaker that does not play is `w`, in the house’s order, before the television', () => {
    const {inputs} = inputsOf(houseOf([speaker('kitchen', 'idle'), set, speaker('den', 'playing', 'den')]));
    expect(mediaLayout(inputs, false)).toEqual([
      {key: 'speaker:media_player.kitchen', size: 'w'},
      {key: 'speaker:media_player.den', size: 'l'},
      {key: TV_KEY, size: 'w'},
    ]);
  });

  test('a house with scenes and no player has the Scenes row alone, and a house with nothing has no item', () => {
    const {inputs} = inputsOf(houseOf([], [SCENE]));
    expect(mediaLayout(inputs, true)).toEqual([{key: SCENES_KEY, size: 'row'}]);
    expect(mediaLayout(inputsOf(houseOf([])).inputs, false)).toEqual([]);
  });

  test('a speaker’s key names the entity, and back', () => {
    expect(speakerKey('media_player.kitchen')).toBe('speaker:media_player.kitchen');
    expect(speakerOfKey(speakerKey('media_player.kitchen'))).toBe('media_player.kitchen');
  });
});

describe('the descriptor’s default layout, for each class', () => {
  test.each(CLASSES)('the test house, on a %s, is the same page', cls => {
    const {env} = envOf(fullHouse);
    expect(dashboardDefaults(mediaFeature, env, cls)).toEqual([
      {key: 'speaker:media_player.living_room_speaker', size: 'l'},
      {key: 'media:tv', size: 'w'},
      {key: 'card:scenes', size: 'row'},
    ]);
  });

  test.each(CLASSES)('an empty house, on a %s, has no item', cls => {
    const {env} = envOf(houseOf([]));
    expect(dashboardDefaults(mediaFeature, env, cls)).toEqual([]);
  });

  test.each(CLASSES)('a house with scenes and no player, on a %s, has only the Scenes row', cls => {
    const {env} = envOf(houseOf([], [SCENE]));
    expect(dashboardDefaults(mediaFeature, env, cls)).toEqual([{key: 'card:scenes', size: 'row'}]);
  });
});

describe('the kinds', () => {
  test('each key the test house has is known by exactly the kind its prefix names, and has a name', () => {
    const {env} = envOf(fullHouse);
    for (const kind of mediaKinds) {
      for (const key of kind.keys(env, 'tablet')) {
        expect(kind.known(key, env, 'tablet'), key).toBe(true);
        expect(kind.name(key, env), key).not.toBe('');
      }
    }
    // a room's Scenes row is offered in its own room only
    expect(mediaKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([
      'speaker:media_player.living_room_speaker',
      'media:tv',
    ]);
    const inRoom = {...env, room: 'living_room'} as FeatureEnv;
    for (const kind of mediaKinds)
      for (const key of kind.keys(inRoom, 'tablet')) expect(kind.known(key, inRoom, 'tablet'), key).toBe(true);
    expect(mediaKinds.flatMap(kind => kind.keys(inRoom, 'tablet'))).toEqual([
      'speaker:media_player.living_room_speaker',
      'media:tv',
      'scenes.room:living_room',
    ]);
  });

  test('a house with no player and no scene has none of them', () => {
    const {env} = envOf(houseOf([]));
    expect(mediaKinds.flatMap(kind => kind.keys(env, 'tablet'))).toEqual([]);
  });

  test('a speaker or a television the house does not have is not known', () => {
    const {env} = envOf(houseOf([speaker('kitchen', 'idle')]));
    const [speakers, tv] = mediaKinds;
    expect(speakers.known('speaker:media_player.kitchen', env, 'tablet')).toBe(true);
    expect(speakers.known('speaker:media_player.attic', env, 'tablet')).toBe(false);
    expect(tv.known('media:tv', env, 'tablet')).toBe(false);
  });

  test('the speakers and the television are Devices by their room, each with the sizes the page names', () => {
    expect(mediaKinds.map(kind => [kind.prefix, kind.group, kind.sizes, kind.default])).toEqual([
      ['speaker:', 'devices', ['s', 'w', 'l'], 'w'],
      ['media:tv', 'devices', ['s', 'w'], 'w'],
      ['scenes.room:', 'scenes', ['row'], 'row'],
    ]);
  });

  test('a speaker and the television name their area, so the library lists them by room', () => {
    const {env} = envOf(fullHouse);
    const [speakers, tv] = mediaKinds;
    expect(speakers.area?.('speaker:media_player.living_room_speaker', env)).toBe('living_room');
    expect(tv.area?.('media:tv', env)).toBe('living_room');
  });

  test('the descriptor lists the scene tile first, then these, so Home’s row and a custom page keep the scene tile', () => {
    expect(mediaFeature.items?.map(kind => kind.prefix)).toEqual(['scene:', 'speaker:', 'media:tv', 'scenes.room:']);
  });

  // the page's Scenes row is the shell's, the one Home draws: Media adds no second Scenes card to the library (a room's row, `scenes.room:`, is the Scenes group's, by its room)
  test('the Scenes row is the shell’s `card:scenes`, and no kind of Media is a card', () => {
    expect(SCENES_KEY).toBe('card:scenes');
    expect(mediaKinds.filter(kind => kind.group === 'cards')).toEqual([]);
  });
});

describe('a room of the Media dashboard (spec 44, "A room")', () => {
  const dinner: Player = [
    'scene.dinner',
    'unknown',
    {friendly_name: 'Dinner'},
    {area_id: 'den', platform: 'homeassistant'},
  ];
  const hidden: Player = [
    'scene.hidden',
    'unknown',
    {friendly_name: 'Hidden'},
    {area_id: 'den', platform: 'homeassistant', hidden_by: 'user'},
  ];

  test('a card for each speaker of the area, `l` while it plays, the television’s `w`, all in the media place', () => {
    const {inputs} = inputsOf(fullHouse);
    expect(mediaRoomItems(inputs, 'living_room', false)).toEqual([
      {key: speakerKey('media_player.living_room_speaker'), size: 'l', slot: 'media'},
      {key: TV_KEY, size: 'w', slot: 'media'},
    ]);
    expect(mediaRoomItems(inputs, 'kitchen', false)).toEqual([]);
  });

  test('a speaker that does not play is `w`, and the room’s Scenes row follows in the scenes place', () => {
    const {inputs} = inputsOf(houseOf([speaker('den_pod', 'idle', 'den'), dinner]));
    expect(mediaRoomItems(inputs, 'den', true)).toEqual([
      {key: speakerKey('media_player.den_pod'), size: 'w', slot: 'media'},
      {key: roomScenesKey('den'), size: 'row', slot: 'scenes'},
    ]);
    expect(areaOfScenesKey(roomScenesKey('den'))).toBe('den');
  });

  test('the descriptor lists the room’s items, and a scene in an area makes that area a room of Media', () => {
    const {env} = envOf(houseOf([speaker('den_pod', 'idle', 'den'), dinner, hidden], [], {den: 'Den', attic: 'Attic'}));
    const attic: Player = [
      'scene.attic',
      'unknown',
      {friendly_name: 'Attic'},
      {area_id: 'attic', platform: 'homeassistant'},
    ];
    expect(mediaFeature.room!.items!(env, 'den', 'tablet').map(item => item.key)).toEqual([
      'speaker:media_player.den_pod',
      'scenes.room:den',
    ]);
    expect(mediaFeature.room!.areas(env)).toEqual(['den']);
    const withAttic = envOf(houseOf([speaker('den_pod', 'idle', 'den'), dinner, attic]));
    expect(mediaFeature.room!.areas(withAttic.env)).toEqual(['den', 'attic']);
    expect(mediaFeature.room!.items!(withAttic.env, 'attic', 'phone')).toEqual([
      {key: 'scenes.room:attic', size: 'row', slot: 'scenes'},
    ]);
    // before Home Assistant has answered there is nothing
    const none = {...env, store: {...env.store, hass: null}} as unknown as FeatureEnv;
    expect(mediaFeature.room!.areas(none)).toEqual([]);
    expect(mediaFeature.room!.items!(none, 'den', 'tablet')).toEqual([]);
  });

  test('the Scenes row of a room is known while a shown scene sits in it, named by the room, and listed in that room only', () => {
    const {env, store} = envOf(houseOf([dinner, hidden]));
    const kind = mediaKinds.find(candidate => candidate.prefix === 'scenes.room:')!;
    expect(kind.keys(env, 'tablet')).toEqual([]);
    expect(kind.keys({...env, room: 'den'}, 'tablet')).toEqual(['scenes.room:den']);
    expect(kind.keys({...env, room: 'attic'}, 'tablet')).toEqual([]);
    expect(kind.known('scenes.room:den', env, 'tablet')).toBe(true);
    expect(kind.known('scenes.room:attic', env, 'tablet')).toBe(false);
    expect(kind.area!('scenes.room:den', env)).toBe('den');
    expect(kind.name('scenes.room:den', env)).toBe(store.t('media.roomScenes', {name: store.names.name('den')}));
    const before = {...env, store: {...env.store, hass: null}} as unknown as FeatureEnv;
    expect(kind.keys({...before, room: 'den'}, 'tablet')).toEqual([]);
    expect(kind.known('scenes.room:den', before, 'tablet')).toBe(false);
  });
});
