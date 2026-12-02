// mediaBar, mediaLayout and the kinds of the Media dashboard (spec 44, Dashboards 8): the bar's chips, the default items for a phone, a tablet and a wide screen, and the kinds that know what the house has.
// The house is the test house (a television that is on, one speaker that plays, two scenes) and literal houses for the cases it does not have; every word is the panel's own, through the store's `t`.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../../src/core/layout.ts';
import {
  SCENES_KEY,
  TV_KEY,
  mediaBar,
  mediaLayout,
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
    const all = mediaKinds.flatMap(kind => kind.keys(env, 'tablet'));
    expect(all).toEqual(['speaker:media_player.living_room_speaker', 'media:tv']);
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
    ]);
  });

  test('a speaker and the television name their area, so the library lists them by room', () => {
    const {env} = envOf(fullHouse);
    const [speakers, tv] = mediaKinds;
    expect(speakers.area?.('speaker:media_player.living_room_speaker', env)).toBe('living_room');
    expect(tv.area?.('media:tv', env)).toBe('living_room');
  });

  test('the descriptor lists the scene tile first, then these, so Home’s row and a custom page keep the scene tile', () => {
    expect(mediaFeature.items?.map(kind => kind.prefix)).toEqual(['scene:', 'speaker:', 'media:tv']);
  });

  // the page's Scenes row is the shell's, the one Home draws: Media adds no second Scenes card to the library
  test('the Scenes row is the shell’s `card:scenes`, and no kind of Media is a card', () => {
    expect(SCENES_KEY).toBe('card:scenes');
    expect(mediaKinds.filter(kind => kind.group === 'cards')).toEqual([]);
  });
});
