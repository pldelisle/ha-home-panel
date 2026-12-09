// mediaDockActions: what a hold on the Media dock button offers, over literal inputs.
import {describe, expect, test} from 'vitest';
import {DOCK_MEDIA, mediaDockActions} from '../../../../src/features/media/dock-actions.ts';
import type {MediaInputs, SpeakerInputs} from '../../../../src/features/media/inputs.ts';
import type {TvInputs} from '../../../../src/providers/tv-source.ts';
import {fullHouse, storeOf} from './support.ts';

const {names, t} = storeOf(fullHouse);

const tv = (over: Partial<TvInputs> = {}): TvInputs => ({
  id: 'media_player.tv',
  name: 'Samsung TV',
  defaultName: 'media.samsungTv',
  areaId: 'living_room',
  wakeButton: null,
  state: 'on',
  source: null,
  summarySource: null,
  muted: false,
  playback: 'unknown',
  ...over,
});

const speaker = (id: string, state: string): SpeakerInputs => ({
  id: `media_player.${id}`,
  areaId: 'living_room',
  name: id,
  device: 'speaker',
  state,
  available: true,
  features: 0,
  title: null,
  artist: null,
  album: null,
  picture: null,
  volume: null,
});

const actions = (inputs: MediaInputs) => mediaDockActions(inputs, names, t);

describe('mediaDockActions', () => {
  test('offers Pause for a playing speaker, then Play for a paused one', () => {
    const list = actions({tv: null, speakers: [speaker('a', 'paused'), speaker('b', 'playing'), speaker('c', 'idle')]});
    expect(list.map(a => a.id)).toEqual(['media.pause.media_player.b', 'media.play.media_player.a']);
    expect(list.map(a => [a.label, a.icon])).toEqual([
      ['Pause Living room', 'pause'],
      ['Play Living room', 'play'],
    ]);
    expect(list[0].commands[0]).toMatchObject({service: 'media_pause', data: {entity_id: 'media_player.b'}});
    expect(list[1].commands[0]).toMatchObject({service: 'media_play', data: {entity_id: 'media_player.a'}});
  });

  test('offers nothing for a television that reports only on', () => {
    expect(actions({tv: tv(), speakers: []})).toEqual([]);
  });

  test('offers Pause TV with media_play_pause while the television plays, and Play when it is paused', () => {
    const [pause] = actions({tv: tv({playback: 'playing'}), speakers: []});
    expect(pause).toMatchObject({label: 'Pause Samsung TV', icon: 'pause'});
    expect(pause.commands).toEqual([
      {domain: 'media_player', service: 'media_play_pause', data: {entity_id: 'media_player.tv'}},
    ]);
    expect(actions({tv: tv({playback: 'paused'}), speakers: []})[0]).toMatchObject({
      label: 'Play Samsung TV',
      icon: 'play',
    });
  });

  test('keeps four entries, the ones that play first', () => {
    const speakers = ['a', 'b', 'c']
      .map(id => speaker(id, 'paused'))
      .concat(speaker('d', 'playing'), speaker('e', 'paused'));
    const list = actions({tv: tv({playback: 'playing'}), speakers});
    expect(DOCK_MEDIA).toBe(4);
    expect(list.map(a => a.id)).toEqual([
      'media.pause.media_player.d',
      'media.pause.media_player.tv',
      'media.play.media_player.a',
      'media.play.media_player.b',
    ]);
  });

  test('is empty when nothing plays or is paused', () => {
    expect(actions({tv: null, speakers: [speaker('a', 'idle')]})).toEqual([]);
  });
});
