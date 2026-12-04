// nowPlayingModel: what the Now Playing scene draws from the provider's read (spec 47), in English and French.
import {describe, expect, test} from 'vitest';
import {nowPlayingModel} from '../../../../src/features/now-playing/model.ts';
import type {NowPlaying} from '../../../../src/providers/now-playing.ts';
import {depsOf, fullHouse, type Language} from '../media/support.ts';

const SONG: NowPlaying = {
  id: 'media_player.kitchen',
  place: 'Kitchen',
  picture: '/api/media_player_proxy/media_player.kitchen?token=x',
  title: 'Song',
  artist: 'Band',
  album: 'Album',
  playing: true,
  until: null,
};

describe.each(['en', 'fr'] as Language[])('in %s', language => {
  const {t} = depsOf(fullHouse, language);

  test('nothing plays: nothing to draw', () => {
    expect(nowPlayingModel(null, {t})).toBeNull();
  });

  test('a song: the cover, the title, the artist and the room, as the source gives them', () => {
    expect(nowPlayingModel(SONG, {t})).toMatchObject({
      picture: '/api/media_player_proxy/media_player.kitchen?token=x',
      title: 'Song',
      artist: 'Band',
      place: 'Kitchen',
      until: null,
    });
  });

  test('no title, artist or cover: the fallback title in the language, and nothing else made up', () => {
    const view = nowPlayingModel({...SONG, title: null, artist: null, picture: null}, {t});
    expect(view).toMatchObject({title: language === 'fr' ? 'En lecture' : 'Playing', artist: null, picture: null});
  });

  test('a held speaker says until when', () => {
    expect(nowPlayingModel({...SONG, playing: false, until: 1_000}, {t})?.until).toBe(1_000);
  });
});

describe('the track key, which the cross-fade follows', () => {
  const {t} = depsOf(fullHouse, 'en');
  const key = (playing: NowPlaying) => nowPlayingModel(playing, {t})?.trackKey;

  test('it changes with the speaker, the title, the artist and the album', () => {
    const keys = new Set([
      key(SONG),
      key({...SONG, id: 'media_player.den'}),
      key({...SONG, title: 'Other'}),
      key({...SONG, artist: 'Other'}),
      key({...SONG, album: 'Other'}),
    ]);
    expect(keys.size).toBe(5);
  });

  test('it stays through a pause and a new cover address of the same track', () => {
    expect(key({...SONG, playing: false, until: 5})).toBe(key(SONG));
    expect(key({...SONG, picture: '/other'})).toBe(key(SONG));
  });
});
