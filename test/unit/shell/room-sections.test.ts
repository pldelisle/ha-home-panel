// The category headings of a room view (ADR 0075): which category each item of the room is in, titled and summed up by the subjects, and where a heading row goes among the items as they are laid out.
// The registry is the panel's own and the house the test house's living room (its lights, speaker and television, thermostat and chart, blind and plugs, scenes, and Security's block); the headings over literal key lists.
import {describe, expect, test} from 'vitest';
import {FEATURES} from '../../../src/shell/features.ts';
import {roomDefaults} from '../../../src/shell/page-layout.ts';
import {roomHeadings, roomSections, type RoomSection} from '../../../src/shell/room-sections.ts';
import type {FeatureEnv} from '../../../src/ui/feature.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';

const env = {
  store: storeOf(fullHouse, {}),
  features: FEATURES,
  rooms: [],
  roomCards: true,
  room: 'living_room',
  systemData: null,
} as unknown as FeatureEnv;

describe('the categories of a room', () => {
  const sections = roomSections(FEATURES, env, 'living_room', 'tablet');
  const ids = roomDefaults(env, 'living_room', 'tablet').map(item => [item.key, sections.get(item.key)?.id ?? null]);

  test('are the slots of its items, the chart under Climate, and Security draws its own', () => {
    expect(ids).toEqual([
      ['light:living_room', 'lights'],
      ['speaker:media_player.living_room_speaker', 'media'],
      ['media:tv', 'media'],
      ['thermostat:living_room', 'climate'],
      ['climate:room-chart:living_room', 'climate'],
      ['device:cover.living_room_blind', 'devices'],
      ['device:switch.reading_lamp_plug', 'devices'],
      ['device:input_boolean.guest_mode', 'devices'],
      ['scenes.room:living_room', 'scenes'],
      ['card:part.cams', null],
    ]);
    expect(sections.get('card:part.cams')).toBeNull();
  });

  test('are titled by the catalog and summed up by their subjects', () => {
    expect(sections.get('light:living_room')).toEqual({id: 'lights', title: 'Lights', summary: '1 of 1 on'});
    expect(sections.get('thermostat:living_room')?.title).toBe('Climate');
    expect(sections.get('thermostat:living_room')?.summary).toMatch(/^20\.0°/);
    expect(sections.get('media:tv')).toEqual({id: 'media', title: 'Media', summary: null});
  });
});

describe('the headings among the items', () => {
  const s = (id: string): RoomSection => ({id, title: id, summary: null});
  const lights = s('lights');
  const media = s('media');
  const air = s('part.air');
  const sections = new Map<string, RoomSection | null>([
    ['light:a', lights],
    ['light:b', lights],
    ['speaker:a', media],
    ['card:part.air', air],
    ['card:part.cams', null],
  ]);
  const heads = (keys: string[]) => roomHeadings(keys, sections).map(h => `${h.key} > ${h.before}`);

  test('stand before the first item of each category', () => {
    expect(heads(['light:a', 'light:b', 'speaker:a', 'card:part.air'])).toEqual([
      'heading:lights > light:a',
      'heading:media > speaker:a',
      'heading:part.air > card:part.air',
    ]);
  });

  test('head a category again where the arrangement splits it, with a key of its own', () => {
    expect(heads(['light:a', 'speaker:a', 'light:b'])).toEqual([
      'heading:lights > light:a',
      'heading:media > speaker:a',
      'heading:lights#2 > light:b',
    ]);
  });

  test('let an item no subject has join the category before it, and a part with its own headings end the run', () => {
    expect(heads(['light:a', 'lock:front', 'light:b', 'card:part.cams', 'light:b'])).toEqual([
      'heading:lights > light:a',
      'heading:lights#2 > light:b',
    ]);
  });
});
