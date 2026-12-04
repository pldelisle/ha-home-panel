// nowPlayingModel: the provider's read of the speaker that plays in, what the Now Playing scene draws out: the cover's address, the
// title (a catalog message when the source gives none), the artist, the room, a key that changes with the track, and until when it holds.
// Pattern: a pure view-model function (Meszaros, humble object; Fowler, Presentation Model) under the scene's two elements (spec 47).
// Must not: read the clock, a setting or an entity, fetch the cover, or translate a value (the room and the artist are the house's words).
import type {Translate} from '../../core/i18n/messages.ts';
import type {NowPlaying} from '../../providers/now-playing.ts';

export interface NowPlayingViewModel {
  /** The cover's address on Home Assistant's own origin, used as is; null when the source gives none. */
  picture: string | null;
  title: string;
  artist: string | null;
  place: string;
  /** Changes with the speaker and the track (not with a pause or a new cover address): the cross-fade is keyed by it. */
  trackKey: string;
  /** When a speaker held after a pause stops counting (ms); null while it plays. */
  until: number | null;
}

export function nowPlayingModel(playing: NowPlaying | null, {t}: {t: Translate}): NowPlayingViewModel | null {
  if (!playing) return null;
  const {id, picture, title, artist, album, place, until} = playing;
  return {
    picture,
    title: title || t('nowPlaying.untitled'),
    artist,
    place,
    trackKey: JSON.stringify([id, title, artist, album]),
    until,
  };
}
