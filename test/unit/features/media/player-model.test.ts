// The player and the remote (src/features/media/player-model.ts, spec 53): what each draws, from what the player says it supports, and the group volume's rules.
import {describe, expect, test} from 'vitest';
import {readMedia} from '../../../../src/features/media/inputs.ts';
import {groupLevel, isInput, playerView, remoteView, shiftGroup} from '../../../../src/features/media/player-model.ts';
import {SAMSUNG_KEYS} from '../../../../src/providers/samsung-tv.ts';
import {entity} from '../../fake-hass.ts';
import {depsOf, fullHouse, houseOf, readingOf, type Player} from './support.ts';

const unheld = <T>(_key: string, current: T): T => current;

// Home Assistant's MediaPlayerEntityFeature bits
const PAUSE = 1;
const VOLUME_SET = 4;
const VOLUME_MUTE = 8;
const PREVIOUS = 16;
const NEXT = 32;
const TURN_OFF = 256;
const VOLUME_STEP = 1024;
const SELECT_SOURCE = 2048;
const PLAY = 16384;
const SHUFFLE = 32768;
const REPEAT = 262144;
const GROUPING = 524288;
const ALL = PAUSE | VOLUME_SET | PREVIOUS | NEXT | PLAY | SHUFFLE | REPEAT | GROUPING | SELECT_SOURCE | TURN_OFF;

const AREAS = {living_room: 'Living room', office: 'Office', kitchen: 'Kitchen'};

const speaker = (id: string, area: string, attributes: Record<string, unknown> = {}, state = 'playing'): Player => [
  `media_player.${id}`,
  state,
  {media_title: 'Paper Boats', media_artist: 'Lumen Fields', volume_level: 0.2, supported_features: ALL, ...attributes},
  {platform: 'cast', area_id: area},
];

function viewOf(players: Player[], id: string, overlay = unheld) {
  const hass = houseOf(players, [], AREAS);
  const {states, registries, names} = readingOf(hass);
  const {t} = depsOf(hass, 'en');
  return playerView(readMedia(states, registries, names), id, {t, names, overlay});
}

describe('the player', () => {
  test('a speaker that can do everything: every control, its room, the other speakers to switch to and to group with', () => {
    const view = viewOf(
      [speaker('lr', 'living_room', {shuffle: true, repeat: 'all'}), speaker('of', 'office'), speaker('ki', 'kitchen')],
      'media_player.lr',
    )!;
    expect(view.room).toBe('Living room');
    expect(view.others.map(other => other.room)).toEqual(['Office', 'Kitchen']);
    expect(view.grouped).toBe(false);
    expect(view.groupChip).toBeNull();
    expect(view.joinable?.map(peer => [peer.room, peer.checked])).toEqual([
      ['Office', false],
      ['Kitchen', false],
    ]);
    expect(view.shuffle).toEqual({on: true, label: 'Shuffle'});
    expect(view.repeat).toEqual({mode: 'all', next: 'one', label: 'Repeat'});
    expect(view.volume).toEqual({level: 0.2, text: '20%', label: 'Living room volume'});
    expect(view.more).toEqual({sources: [], turnOff: true});
    expect(view.speaker.title).toBe('Paper Boats');
  });

  test('a speaker that can only play and pause: no shuffle, repeat, group, More or volume', () => {
    const view = viewOf([speaker('lr', 'living_room', {supported_features: PAUSE | PLAY})], 'media_player.lr')!;
    expect(view.shuffle).toBeNull();
    expect(view.repeat).toBeNull();
    expect(view.joinable).toBeNull();
    expect(view.more).toBeNull();
    expect(view.volume).toBeNull();
    expect(view.others).toEqual([]);
  });

  test('a grouped speaker: the chip names the others, the volume is the group average, and the menu checks the members', () => {
    const group = {group_members: ['media_player.lr', 'media_player.of', 'media_player.ki']};
    const view = viewOf(
      [
        speaker('lr', 'living_room', {...group, volume_level: 0.2}),
        speaker('of', 'office', {...group, volume_level: 0.4}),
        speaker('ki', 'kitchen', {...group, volume_level: 0.3}),
      ],
      'media_player.lr',
    )!;
    expect(view.grouped).toBe(true);
    expect(view.groupChip).toBe('Office + 1');
    expect(view.groupWith).toBe('Playing with Office, Kitchen');
    expect(view.members.map(member => [member.room, member.level])).toEqual([
      ['Living room', 0.2],
      ['Office', 0.4],
      ['Kitchen', 0.3],
    ]);
    expect(view.volume?.text).toBe('Group · 30%');
    expect(view.volume?.label).toBe('Group volume');
    expect(view.joinable?.every(peer => peer.checked)).toBe(true);
  });

  test('the leader is listed first whatever the order of group_members', () => {
    const group = {group_members: ['media_player.of', 'media_player.lr']};
    const view = viewOf([speaker('lr', 'living_room', group), speaker('of', 'office', group)], 'media_player.lr')!;
    expect(view.members.map(member => member.id)).toEqual(['media_player.lr', 'media_player.of']);
    expect(view.groupChip).toBe('Office');
  });

  test('a held group and shuffle show before the player agrees', () => {
    const held: Record<string, unknown> = {
      'media_player.lr:grp': ['media_player.lr', 'media_player.of'],
      'media_player.lr:shuf': true,
      'media_player.lr:rep': 'one',
    };
    const overlay = <T>(key: string, current: T): T => (key in held ? (held[key] as T) : current);
    const view = viewOf([speaker('lr', 'living_room'), speaker('of', 'office')], 'media_player.lr', overlay)!;
    expect(view.grouped).toBe(true);
    expect(view.shuffle?.on).toBe(true);
    expect(view.repeat).toEqual({mode: 'one', next: 'off', label: 'Repeat one'});
  });

  test('its sources, with the one it plays from chosen, in More', () => {
    const view = viewOf(
      [speaker('lr', 'living_room', {source_list: ['Radio', 'AirPlay'], source: 'AirPlay'})],
      'media_player.lr',
    )!;
    expect(view.more?.sources).toEqual([
      {name: 'Radio', chosen: false},
      {name: 'AirPlay', chosen: true},
    ]);
  });

  test('an unknown speaker has no player', () => {
    expect(viewOf([speaker('lr', 'living_room')], 'media_player.gone')).toBeNull();
  });

  test('says Nothing playing in French too', () => {
    const hass = houseOf([speaker('lr', 'living_room', {}, 'idle')], [], AREAS);
    const {states, registries, names} = readingOf(hass);
    const {t} = depsOf(hass, 'fr');
    const view = playerView(readMedia(states, registries, names), 'media_player.lr', {t, names, overlay: unheld})!;
    expect(view.labels.nothing).toBe('Rien en lecture');
    expect(view.labels.ungroup).toBe('Dégrouper');
  });
});

describe('the group volume', () => {
  test('is the average of the levels the members report', () => {
    expect(groupLevel([0.2, 0.4, null])).toBeCloseTo(0.3);
    expect(groupLevel([null])).toBeNull();
  });

  test('a move shifts every member by the same amount, kept between 0 and 1', () => {
    expect(
      shiftGroup(
        [
          {id: 'a', level: 0.2},
          {id: 'b', level: 0.6},
        ],
        0.6,
      ),
    ).toEqual([
      {id: 'a', level: 0.4},
      {id: 'b', level: 0.8},
    ]);
    expect(
      shiftGroup(
        [
          {id: 'a', level: 0.2},
          {id: 'b', level: 0.9},
        ],
        0.85,
      ),
    ).toEqual([
      {id: 'a', level: 0.5},
      {id: 'b', level: 1},
    ]);
  });

  test('a member that reports no level takes the target', () => {
    expect(
      shiftGroup(
        [
          {id: 'a', level: null},
          {id: 'b', level: 0.5},
        ],
        0.3,
      ),
    ).toEqual([
      {id: 'a', level: 0.3},
      {id: 'b', level: 0.3},
    ]);
  });
});

describe('the remote', () => {
  test('the test house: a Samsung set on Netflix, with two inputs, four apps and its remote keys', () => {
    const {states, registries, names} = readingOf(fullHouse);
    const {t} = depsOf(fullHouse, 'en');
    const view = remoteView(readMedia(states, registries, names), {t, names, overlay: unheld})!;
    expect(view.tv.name).toBe('Samsung TV');
    expect(view.line).toBe('Netflix');
    expect(view.inputs).toEqual([
      {name: 'TV', chosen: false},
      {name: 'HDMI', chosen: false},
    ]);
    expect(view.apps.map(app => [app.name, app.chosen])).toEqual([
      ['Netflix', true],
      ['YouTube', false],
      ['Prime Video', false],
      ['Disney+', false],
    ]);
    expect(view.keys?.remote).toBe('remote.living_room_tv');
    expect(view.keys?.send).toEqual(SAMSUNG_KEYS);
    expect(view.keys?.names.ok).toBe('OK');
    // the set reports no level: no slider, and a Mute toggle between − and +
    expect(view.slider).toBeNull();
    expect(view.stepper?.text).toBeNull();
    expect(view.stepper?.muteShown).toBe(true);
  });

  const tvHouse = (
    attributes: Record<string, unknown>,
    others: ReturnType<typeof entity>[] = [],
    platform = 'samsungtv',
  ) =>
    houseOf(
      [
        [
          'media_player.tv',
          'on',
          {device_class: 'tv', ...attributes},
          {platform, area_id: 'living_room', device_id: 'd1'},
          {id: 'd1', area_id: 'living_room'},
        ],
      ],
      others,
      AREAS,
    );

  const remoteOf = (hass: ReturnType<typeof tvHouse>) => {
    const {states, registries, names} = readingOf(hass);
    const {t} = depsOf(hass, 'en');
    return remoteView(readMedia(states, registries, names), {t, names, overlay: unheld})!;
  };

  test('a Samsung set with no app in its list offers the four apps by their ids, and no arrows without a remote', () => {
    const view = remoteOf(tvHouse({supported_features: VOLUME_STEP, source_list: ['TV', 'HDMI']}));
    expect(view.apps.map(app => app.open)).toEqual([
      {kind: 'app', id: '3201907018807'},
      {kind: 'app', id: '111299001912'},
      {kind: 'app', id: '3201910019365'},
      {kind: 'app', id: '3201901017640'},
    ]);
    expect(view.keys).toBeNull();
    // the set does not say it can select a source: no input control
    expect(view.inputs).toEqual([]);
  });

  test('a set that reports its level has the slider and the percent between − and +', () => {
    const view = remoteOf(tvHouse({supported_features: VOLUME_SET | VOLUME_MUTE, volume_level: 0.18}));
    expect(view.slider).toEqual({level: 0.18, label: 'TV volume'});
    expect(view.stepper?.text).toBe('18%');
    expect(view.stepper?.muteShown).toBe(false);
  });

  test('a set that neither steps nor sets its volume has no stepper', () => {
    expect(remoteOf(tvHouse({supported_features: 0})).stepper).toBeNull();
  });

  test("an Android TV's remote, found on the same device, takes Android's key names", () => {
    const hass = tvHouse({}, [], 'androidtv');
    hass.states['remote.box'] = entity('remote.box', 'on', {});
    hass.entities['remote.box'] = {entity_id: 'remote.box', platform: 'androidtv_remote', device_id: 'd1'};
    const view = remoteOf(hass);
    expect(view.keys?.remote).toBe('remote.box');
    expect(view.keys?.send.ok).toBe('DPAD_CENTER');
  });

  test('a set that is off shows its status and no app as chosen', () => {
    const view = remoteOf(tvHouse({source_list: ['Netflix'], source: 'Netflix'}));
    expect(view.apps[0].chosen).toBe(true);
    const hass = tvHouse({source_list: ['Netflix'], source: 'Netflix'});
    hass.states['media_player.tv'] = entity('media_player.tv', 'off', {device_class: 'tv', source_list: ['Netflix']});
    const off = remoteOf(hass);
    expect(off.line).toBe('Off');
    expect(off.apps[0].chosen).toBe(false);
  });
});

describe('inputs and apps', () => {
  test.each([
    ['TV', true],
    ['HDMI', true],
    ['HDMI 2', true],
    ['Live TV', true],
    ['AV', true],
    ['Netflix', false],
    ['YouTube', false],
    ['Disney+', false],
    ['Avatar', false],
  ])('%s is an input: %s', (source, input) => {
    expect(isInput(source)).toBe(input);
  });
});
