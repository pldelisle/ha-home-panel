// readNowPlaying: the speaker that plays, and what (its room, its cover, its title, artist and album), with the hold that keeps a speaker
// that just paused counting for a few seconds; nowPlayingIds, what the read needs (spec 47).
// Pattern: a pure rule over states and registries (Bernhardt, functional core); a provider because the smart stack's card and the idle
// screen's Now Playing scene both read it (ADR 0025), so the rule that leaves the television out exists once.
// Must not: read the clock (`now` is given), the DOM or `hass` itself, or word anything.
import type {HassEntities, Registries} from '../core/hass.ts';
import type {Names} from '../core/i18n/names.ts';
import {textAttributeOf} from '../core/states.ts';
import {speakers} from './media-players.ts';
import {samsungTvSource} from './samsung-tv.ts';
import {tvEntitySource} from './tv-entity.ts';

/** How long a speaker that left `playing` still counts, so the gap between two tracks is not the end of the music. */
export const NOW_PLAYING_HOLD_MS = 15_000;

export interface NowPlaying {
  /** `media_player.*`. */
  id: string;
  /** The area's name, else the speaker's own. */
  place: string;
  /** Home Assistant's local proxy path when it gives one (`entity_picture_local`), else `entity_picture`; null when neither. */
  picture: string | null;
  title: string | null;
  /** The artist, else the app's name; null when neither says. */
  artist: string | null;
  album: string | null;
  /** The speaker is `playing` now; false while it is held after a pause. */
  playing: boolean;
  /** When the hold ends (ms); null while it plays. */
  until: number | null;
}

/** The states a speaker may be held in after it stops playing: a pause or the end of a track; never one that is off or gone. */
const HELD = ['paused', 'idle'];

/**
 * The television the speakers leave out: the first candidate of the TV sources, Samsung's platform first, the order Media's `TV_SOURCES`
 * tries them in. The sources are the providers' own rules; only their order is restated here.
 */
function findTvId(states: HassEntities, registries: Registries): string | null {
  return samsungTvSource.candidates(states, registries)[0] ?? tvEntitySource.candidates(states, registries)[0] ?? null;
}

/**
 * The first speaker that plays, in the house's order; with `at`, else the one that left `playing` most recently and less than
 * `at.holdMs` before `at.now`, with `until` the end of its hold. Without `at`, only a speaker that plays counts.
 */
export function readNowPlaying(
  states: HassEntities,
  registries: Registries,
  names: Names,
  at?: {now: number; holdMs: number},
): NowPlaying | null {
  const all = speakers(states, registries, names, findTvId(states, registries));
  let speaker = all.find(s => states[s.id]?.state === 'playing');
  let until: number | null = null;
  if (!speaker && at) {
    const held = all
      .filter(s => HELD.includes(states[s.id]?.state))
      .map(s => ({s, changed: Date.parse(states[s.id].last_changed)}))
      .filter(({changed}) => at.now - changed < at.holdMs)
      .sort((a, b) => b.changed - a.changed)[0];
    if (!held) return null;
    speaker = held.s;
    until = held.changed + at.holdMs;
  }
  if (!speaker) return null;
  const {id, areaId, name} = speaker;
  return {
    id,
    place: registries.areas?.[areaId]?.name ? names.name(areaId) : name,
    picture: textAttributeOf(states, id, 'entity_picture_local') ?? textAttributeOf(states, id, 'entity_picture'),
    title: textAttributeOf(states, id, 'media_title'),
    artist: textAttributeOf(states, id, 'media_artist') || textAttributeOf(states, id, 'app_name'),
    album: textAttributeOf(states, id, 'media_album_name'),
    playing: until === null,
    until,
  };
}

/** The ids the read needs: every `media_player.*` (a speaker may appear, and the television is found among them). */
export function nowPlayingIds(states: HassEntities): string[] {
  return Object.keys(states).filter(id => id.startsWith('media_player.'));
}
