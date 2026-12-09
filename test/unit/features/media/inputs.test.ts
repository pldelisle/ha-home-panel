// readMedia: the television and the speakers of a house, read into the inputs the model will take. The test house gives
// today's answer as literals; literal players give the readings it does not have; the recorded house is read when it exists.
import {describe, expect, test} from 'vitest';
import {TV_SOURCES, mediaOf as mediaOfStore, readMedia} from '../../../../src/features/media/inputs.ts';
import {SAMSUNG_APPS, SAMSUNG_KEYS} from '../../../../src/providers/samsung-tv.ts';
import type {TvSource} from '../../../../src/providers/tv-source.ts';
import {fakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, readingOf, recorded, storeOf, type Player} from './support.ts';

type House = ReturnType<typeof houseOf>;
const mediaOf = (house: House, sources?: readonly TvSource[]) => {
  const {states, registries, names} = readingOf(house);
  return readMedia(states, registries, names, sources);
};

describe('the test house', () => {
  test('a television that is on over Netflix, and one speaker that is playing a track at 35 percent', () => {
    expect(mediaOf(fullHouse)).toEqual({
      tv: {
        id: 'media_player.living_room_tv',
        name: null,
        defaultName: 'media.samsungTv',
        areaId: 'living_room',
        wakeButton: null,
        state: 'on',
        source: 'Netflix',
        summarySource: 'Netflix',
        muted: false,
        playback: 'unknown',
        volume: null,
        features: 16 | 32 | 4 | 1 | 8 | 128 | 256 | 1024 | 2048,
        title: null,
        picture: null,
        sources: ['TV', 'HDMI', 'Netflix', 'YouTube', 'Prime Video', 'Disney+'],
        rawSource: 'Netflix',
        remote: 'remote.living_room_tv',
        keys: SAMSUNG_KEYS,
        apps: SAMSUNG_APPS,
      },
      speakers: [
        {
          id: 'media_player.living_room_speaker',
          areaId: 'living_room',
          name: 'speaker',
          device: 'speaker',
          state: 'playing',
          available: true,
          features: 16 | 32 | 4 | 1 | 16384 | 32768 | 262144,
          title: 'Test tone',
          artist: 'Nobody',
          album: null,
          picture: null,
          volume: 0.35,
          shuffle: false,
          repeat: 'off',
          groupMembers: [],
          source: null,
          sources: [],
        },
      ],
    });
  });
});

describe('the recorded house', () => {
  if (!recorded) {
    test.skip('main.json is not recorded yet (the owner records it, #170): the inputs are tested on the test house', () => {});
    return;
  }

  test('reads without a hole: every speaker has a state, a feature number and a volume that is a fraction or null', () => {
    const {speakers} = mediaOf(fakeHass.fromFixture('main'));
    for (const speaker of speakers) {
      expect(typeof speaker.state).toBe('string');
      expect(Number.isInteger(speaker.features)).toBe(true);
      expect(speaker.volume === null || (speaker.volume >= 0 && speaker.volume <= 1)).toBe(true);
    }
  });
});

describe('what a speaker reads', () => {
  const pod = (state: string, attributes: Record<string, unknown> = {}): Player => [
    'media_player.pod',
    state,
    attributes,
    {platform: 'cast', area_id: 'den'},
  ];
  const speakerOf = (state: string, attributes?: Record<string, unknown>) =>
    mediaOf(houseOf([pod(state, attributes)], [], {den: 'Den'})).speakers[0];

  test('the track, the artist, the album, the cover and the volume come from the attributes, else null', () => {
    expect(
      speakerOf('paused', {
        media_title: 'Song',
        media_artist: 'Band',
        media_album_name: 'Record',
        entity_picture: '/cover.png',
        volume_level: 0,
        supported_features: 4,
      }),
    ).toMatchObject({title: 'Song', artist: 'Band', album: 'Record', picture: '/cover.png', volume: 0, features: 4});
    expect(speakerOf('idle')).toMatchObject({
      title: null,
      artist: null,
      album: null,
      picture: null,
      volume: null,
      features: 0,
    });
  });

  test('a speaker that is unavailable or unknown is not available; any other state is', () => {
    expect(speakerOf('unavailable')).toMatchObject({state: 'unavailable', available: false});
    expect(speakerOf('unknown')).toMatchObject({available: false});
    expect(speakerOf('off')).toMatchObject({state: 'off', available: true});
  });
});

describe('the television and the speakers do not overlap', () => {
  test('the player chosen as the television is not also a speaker, and with no television every player is a speaker', () => {
    const house = houseOf(
      [
        ['media_player.set', 'on', {device_class: 'tv'}, {platform: 'androidtv', area_id: 'den'}],
        ['media_player.pod', 'idle', {}, {platform: 'cast', area_id: 'den'}],
      ],
      [],
      {den: 'Den'},
    );
    expect(mediaOf(house).speakers.map(s => s.id)).toEqual(['media_player.pod']);
    const without = mediaOf(house, []);
    expect(without.tv).toBeNull();
    expect(without.speakers.map(s => s.id)).toEqual(['media_player.set', 'media_player.pod']);
  });

  test('the default sources are the shipped list', () => {
    const {states, registries, names} = readingOf(fullHouse);
    expect(readMedia(states, registries, names)).toEqual(readMedia(states, registries, names, TV_SOURCES));
  });
});

// the store's read, which every item of the page asks: once for each hass and names, null before Home Assistant has answered
describe('mediaOf, from the store', () => {
  test('reads the house once for the same hass and names, again for new names, and nothing before the house is heard', () => {
    const store = storeOf(fullHouse);
    const first = mediaOfStore(store);
    expect(first?.speakers.map(speaker => speaker.id)).toEqual(['media_player.living_room_speaker']);
    expect(mediaOfStore(store)).toBe(first);
    const renamed = mediaOfStore({hass: store.hass, names: {...store.names}});
    expect(renamed).not.toBe(first);
    expect(renamed).toEqual(first);
    expect(mediaOfStore({hass: undefined, names: store.names})).toBeNull();
  });
});
