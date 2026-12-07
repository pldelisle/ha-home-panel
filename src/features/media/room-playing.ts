// roomPlaying: in which rooms a speaker plays and the television is on, for the room cards (spec 52).
// Pattern: a pure function over Media's inputs (Bernhardt, functional core), as `mediaRoomAreas`.
// Must not: read `hass`, the clock or the DOM, or word anything.
import type {RoomPlaying} from '../../ui/feature.ts';
import type {MediaInputs} from './inputs.ts';

/** For each area asked, whether a speaker there is `playing` and whether the television there is `on`; an entry only for an area where one is true. */
export function roomPlaying({tv, speakers}: MediaInputs, areaIds: readonly string[]): Map<string, RoomPlaying> {
  const playing = new Map<string, RoomPlaying>();
  for (const areaId of areaIds) {
    const music = speakers.some(speaker => speaker.areaId === areaId && speaker.state === 'playing');
    const tvOn = tv?.areaId === areaId && tv.state === 'on';
    if (music || tvOn) playing.set(areaId, {music, tv: tvOn});
  }
  return playing;
}
