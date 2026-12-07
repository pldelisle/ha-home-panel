// roomPlaying: in which rooms a speaker plays and the television is on, for the room cards (spec 52).
// Pure over literal inputs, as the model's tests are; the full test house's living room plays and has its TV on.
import {describe, expect, test} from 'vitest';
import {mediaFeature} from '../../../../src/features/media/index.ts';
import {type MediaInputs, type SpeakerInputs} from '../../../../src/features/media/inputs.ts';
import {roomPlaying} from '../../../../src/features/media/room-playing.ts';
import type {TvInputs} from '../../../../src/providers/tv-source.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {fullHouse, readingOf} from './support.ts';

const tv = (over: Partial<TvInputs> = {}): TvInputs =>
  ({id: 'media_player.tv', name: null, areaId: 'living_room', state: 'on', ...over}) as TvInputs;
const speaker = (over: Partial<SpeakerInputs> = {}): SpeakerInputs =>
  ({id: 'media_player.s', areaId: 'kitchen', state: 'playing', ...over}) as SpeakerInputs;
const of = (inputs: Partial<MediaInputs>, ...areas: string[]) =>
  roomPlaying({tv: null, speakers: [], ...inputs}, areas);

describe('roomPlaying', () => {
  test('a speaker that plays is music in its room', () => {
    expect(of({speakers: [speaker()]}, 'kitchen')).toEqual(new Map([['kitchen', {music: true, tv: false}]]));
  });

  test.each(['paused', 'idle', 'off', 'unavailable'])('a speaker that is %s is nothing', state => {
    expect(of({speakers: [speaker({state})]}, 'kitchen').size).toBe(0);
  });

  test('a television that is on is tv in its room; off and unavailable are nothing', () => {
    expect(of({tv: tv()}, 'living_room')).toEqual(new Map([['living_room', {music: false, tv: true}]]));
    expect(of({tv: tv({state: 'off'})}, 'living_room').size).toBe(0);
    expect(of({tv: tv({state: 'unavailable'})}, 'living_room').size).toBe(0);
  });

  test('a television with no area is in no room', () => {
    expect(of({tv: tv({areaId: null})}, 'living_room', 'kitchen').size).toBe(0);
  });

  test('two speakers in a room, one playing, is music; both facts can hold in one room', () => {
    const speakers = [speaker({state: 'paused'}), speaker({id: 'media_player.t'})];
    expect(of({speakers}, 'kitchen').get('kitchen')).toEqual({music: true, tv: false});
    expect(of({speakers: [speaker({areaId: 'living_room'})], tv: tv()}, 'living_room').get('living_room')).toEqual({
      music: true,
      tv: true,
    });
  });

  test('an area not asked has no entry', () => {
    expect(of({speakers: [speaker()], tv: tv()}, 'bedroom').size).toBe(0);
  });
});

describe('the full test house', () => {
  test('the living room has music and its TV on; no other room says anything', () => {
    const {store} = readingOf(fullHouse);
    const env = {store} as unknown as FeatureEnv;
    const answer = mediaFeature.room!.playing!(env, ['living_room', 'office', 'kitchen', 'bedroom']);
    expect(answer).toEqual(new Map([['living_room', {music: true, tv: true}]]));
  });
});
