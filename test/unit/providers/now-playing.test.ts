// readNowPlaying: which speaker plays, and what, read once for the smart stack's card and the idle screen's Now Playing scene (spec 47).
// Literal players in the order given; the hold after a pause is asked at an instant, so no timer is needed.
import {describe, expect, test} from 'vitest';
import {NOW_PLAYING_HOLD_MS, nowPlayingIds, readNowPlaying} from '../../../src/providers/now-playing.ts';
import type {FakeHass} from '../fake-hass.ts';
import {fullHouse, houseOf, readingOf, type Player} from '../features/media/support.ts';

const AREAS = {kitchen: 'Kitchen', den: 'Den'};
const NOW = Date.parse('2026-11-07T23:30:00-05:00');

const pod = (id: string, state: string, attributes: Record<string, unknown> = {}, area = 'kitchen'): Player => [
  id,
  state,
  {friendly_name: 'Pod', ...attributes},
  {platform: 'cast', area_id: area},
];

/** the house with each named player's `last_changed` set `ago` milliseconds before NOW */
function since(hass: FakeHass, changed: Record<string, number>): FakeHass {
  const states = {...hass.states};
  for (const [id, ago] of Object.entries(changed)) {
    states[id] = {...states[id], last_changed: new Date(NOW - ago).toISOString()};
  }
  return {...hass, states};
}

const read = (hass: FakeHass, at?: {now: number; holdMs: number}) => {
  const {states, registries, names} = readingOf(hass);
  return readNowPlaying(states, registries, names, at);
};
const HOLD = {now: NOW, holdMs: NOW_PLAYING_HOLD_MS};

describe('the speaker that plays', () => {
  test('nothing plays: null', () => {
    expect(read(houseOf([pod('media_player.a', 'idle'), pod('media_player.b', 'paused')], [], AREAS))).toBeNull();
  });

  test('one plays: its id, its room, its picture, title, artist and album, and no hold', () => {
    const house = houseOf(
      [
        pod('media_player.a', 'playing', {
          entity_picture: '/api/media_player_proxy/media_player.a?token=x',
          media_title: 'Song',
          media_artist: 'Band',
          media_album_name: 'Album',
        }),
      ],
      [],
      AREAS,
    );
    expect(read(house)).toEqual({
      id: 'media_player.a',
      place: 'Kitchen',
      picture: '/api/media_player_proxy/media_player.a?token=x',
      title: 'Song',
      artist: 'Band',
      album: 'Album',
      playing: true,
      until: null,
    });
  });

  test('two play: the first in the house order wins', () => {
    const house = houseOf(
      [pod('media_player.b', 'playing', {}, 'den'), pod('media_player.a', 'playing', {}, 'kitchen')],
      [],
      AREAS,
    );
    expect(read(house)?.id).toBe('media_player.b');
  });

  test('the television plays and is left out', () => {
    const house = houseOf(
      [
        [
          'media_player.set',
          'playing',
          {friendly_name: 'Set', device_class: 'tv'},
          {platform: 'samsungtv', area_id: 'den'},
        ],
        pod('media_player.a', 'playing', {media_title: 'Song'}),
      ],
      [],
      AREAS,
    );
    expect(read(house)?.id).toBe('media_player.a');
    const tvOnly = houseOf(
      [['media_player.set', 'playing', {friendly_name: 'Set'}, {platform: 'samsungtv', area_id: 'den'}]],
      [],
      AREAS,
    );
    expect(read(tvOnly)).toBeNull();
  });

  test("Home Assistant's local proxy path is preferred to the picture", () => {
    const house = houseOf(
      [pod('media_player.a', 'playing', {entity_picture: '/remote.png', entity_picture_local: '/local.png'})],
      [],
      AREAS,
    );
    expect(read(house)?.picture).toBe('/local.png');
  });

  test("no title, no artist (the app's name stands in), no picture, no album; a speaker in no named area is named itself", () => {
    const house = houseOf([pod('media_player.a', 'playing', {app_name: 'Radio'}, 'attic')], [], AREAS);
    expect(read(house)).toMatchObject({place: 'Pod', picture: null, title: null, artist: 'Radio', album: null});
    const silent = houseOf([pod('media_player.a', 'playing')], [], AREAS);
    expect(read(silent)?.artist).toBeNull();
  });

  test('the full test house: its living-room speaker plays "Test tone" by "Nobody"', () => {
    expect(read(fullHouse)).toMatchObject({
      id: 'media_player.living_room_speaker',
      place: 'Living room',
      title: 'Test tone',
      artist: 'Nobody',
    });
  });
});

describe('the hold after a pause', () => {
  const paused = (state: string, ago: number) =>
    since(houseOf([pod('media_player.a', state, {media_title: 'Song'})], [], AREAS), {'media_player.a': ago});

  test('paused 5 seconds ago, with the hold: it counts, not playing, until 15 seconds after the pause', () => {
    expect(read(paused('paused', 5_000), HOLD)).toMatchObject({
      id: 'media_player.a',
      title: 'Song',
      playing: false,
      until: NOW - 5_000 + 15_000,
    });
  });

  test('idle 5 seconds ago counts too; without the hold, neither does', () => {
    expect(read(paused('idle', 5_000), HOLD)?.until).toBe(NOW + 10_000);
    expect(read(paused('paused', 5_000))).toBeNull();
  });

  test('paused 20 seconds ago: null', () => {
    expect(read(paused('paused', 20_000), HOLD)).toBeNull();
  });

  test('off, standby, unavailable or unknown 2 seconds ago: never held', () => {
    for (const state of ['off', 'standby', 'unavailable', 'unknown'])
      expect(read(paused(state, 2_000), HOLD)).toBeNull();
  });

  test('a speaker that plays wins over one held; among those held, the most recent', () => {
    const house = since(
      houseOf(
        [pod('media_player.a', 'paused'), pod('media_player.b', 'paused'), pod('media_player.c', 'playing')],
        [],
        AREAS,
      ),
      {'media_player.a': 8_000, 'media_player.b': 3_000},
    );
    expect(read(house, HOLD)).toMatchObject({id: 'media_player.c', playing: true, until: null});
    const held = since(houseOf([pod('media_player.a', 'paused'), pod('media_player.b', 'paused')], [], AREAS), {
      'media_player.a': 8_000,
      'media_player.b': 3_000,
    });
    expect(read(held, HOLD)).toMatchObject({id: 'media_player.b', until: NOW + 12_000});
  });

  test('the television paused a moment ago is still left out', () => {
    const house = since(
      houseOf(
        [['media_player.set', 'paused', {friendly_name: 'Set'}, {platform: 'samsungtv', area_id: 'den'}]],
        [],
        AREAS,
      ),
      {'media_player.set': 1_000},
    );
    expect(read(house, HOLD)).toBeNull();
  });
});

describe('the ids the read needs', () => {
  test('every media player, the television among them, and nothing else', () => {
    const house = houseOf(
      [pod('media_player.a', 'idle'), ['media_player.set', 'on', {}, {platform: 'samsungtv', area_id: 'den'}]],
      [],
      AREAS,
    );
    expect(nowPlayingIds(house.states)).toEqual(['media_player.a', 'media_player.set']);
    expect(nowPlayingIds(fullHouse.states)).toEqual([
      'media_player.living_room_tv',
      'media_player.living_room_speaker',
    ]);
  });
});
