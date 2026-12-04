// readScene: the store read at an instant and turned into the Now Playing scene's view model, the one path both of its elements take,
// so the words and the backdrop can never show two different tracks; a speaker that just paused is held for NOW_PLAYING_HOLD_MS.
// Pattern: a small composition of the provider's read and the pure model (ADR 0025, humble object): the elements only call it.
// Must not: read the clock (`now` is given), a setting, or the DOM; hold state; or word anything (the model does).
import {registriesOf} from '../../core/registry.ts';
import type {PanelStore} from '../../core/store.ts';
import {NOW_PLAYING_HOLD_MS, readNowPlaying} from '../../providers/now-playing.ts';
import {nowPlayingModel, type NowPlayingViewModel} from './model.ts';

/**
 * The scene's view model for the store's house at `now`; null before Home Assistant's first states and when nothing plays. A speaker
 * that paused or went idle less than fifteen seconds before still counts (the gap between two tracks), with `until` the end of its hold.
 */
export function readScene(
  {hass, names, t}: Pick<PanelStore, 'hass' | 'names' | 't'>,
  now: number,
): NowPlayingViewModel | null {
  if (!hass) return null;
  return nowPlayingModel(readNowPlaying(hass.states, registriesOf(hass), names, {now, holdMs: NOW_PLAYING_HOLD_MS}), {
    t,
  });
}
