// The default layout of a room's dashboard (spec 44, Dashboards 13, "A room"): the room's lights as a group tile (`l`), its media (`w`), its thermostat (`w`) and its temperature chart (`w`), its blinds and other devices (`s`), its Scenes row and its sensors (`s`),
// in that order, whichever subject lists them, and only those the room has, with no hole. The registry is the panel's own and the houses are the test house and literal ones; every size is what the kinds allow.
import {describe, expect, test} from 'vitest';
import type {LayoutClass} from '../../../src/core/layout.ts';
import {FEATURES} from '../../../src/shell/features.ts';
import {roomDefaults} from '../../../src/shell/page-layout.ts';
import type {FeatureEnv} from '../../../src/ui/feature.ts';
import {fullHouse, houseOf, storeOf, type Player} from '../features/media/support.ts';

const envOf = (hass: ReturnType<typeof houseOf>, room: string, config: object = {}): FeatureEnv =>
  ({
    store: storeOf(hass, config),
    features: FEATURES,
    rooms: [],
    roomCards: true,
    room,
    systemData: null,
  }) as unknown as FeatureEnv;

const CLASSES: LayoutClass[] = ['phone', 'tablet', 'wide'];
const keys = (env: FeatureEnv, area: string, cls: LayoutClass = 'tablet') =>
  roomDefaults(env, area, cls).map(item => `${item.key} ${item.size}`);

describe('the default layout of a room', () => {
  test('a full room: lights, media, thermostat and chart, devices, scenes and sensors, then the blocks of the subjects with no items', () => {
    // the test house's living room, with a scene and a sensor pinned to it
    const hass = houseOf(
      [
        ['light.den', 'on', {friendly_name: 'Den', brightness: 120}, {area_id: 'den', platform: 'demo'}],
        [
          'media_player.den_pod',
          'playing',
          {friendly_name: 'Den pod', supported_features: 4 | 16384 | 1},
          {platform: 'cast', area_id: 'den'},
        ],
        [
          'cover.den_blind',
          'open',
          {friendly_name: 'Den blind', device_class: 'blind'},
          {area_id: 'den', platform: 'demo'},
        ],
        [
          'climate.den',
          'heat',
          {friendly_name: 'Den', current_temperature: 20, temperature: 21},
          {area_id: 'den', platform: 'demo'},
        ],
        ['scene.den_dinner', 'unknown', {friendly_name: 'Dinner'}, {area_id: 'den', platform: 'homeassistant'}],
        ['sensor.den_noise', 41, {friendly_name: 'Den noise', unit_of_measurement: 'dB'}],
      ],
      [],
      {den: 'Den'},
    );
    const config = {
      rooms: [{climate: 'climate.den', key: 'den', name: 'Den'}],
      pins: [{entity: 'sensor.den_noise', room: 'den'}],
    };
    expect(keys(envOf(hass, 'den', config), 'den')).toEqual([
      'light:den l',
      'speaker:media_player.den_pod l',
      'thermostat:den w',
      'climate:room-chart:den w',
      'device:cover.den_blind s',
      'scenes.room:den row',
      'sensor:sensor.den_noise s',
    ]);
  });

  test('the test house’s living room: the registry’s order does not decide, the room’s places do, and a subject with no items is a block at the end', () => {
    expect(keys(envOf(fullHouse, 'living_room'), 'living_room')).toEqual([
      'light:living_room l',
      'speaker:media_player.living_room_speaker l',
      'media:tv w',
      'thermostat:living_room w',
      'climate:room-chart:living_room w',
      'device:cover.living_room_blind s',
      'device:switch.reading_lamp_plug s',
      'device:input_boolean.guest_mode s',
      'scenes.room:living_room row',
      'card:part.cams row',
    ]);
  });

  test('a room has the same items, in the same order, on a phone, a tablet and a wide screen', () => {
    const env = envOf(fullHouse, 'living_room');
    const [phone, tablet, wide] = CLASSES.map(cls => keys(env, 'living_room', cls));
    expect(phone).toEqual(tablet);
    expect(wide).toEqual(tablet);
  });

  test('a lights-only room draws the lights and nothing else', () => {
    const attic: Player = [
      'light.attic',
      'on',
      {friendly_name: 'Attic', brightness: 120},
      {area_id: 'attic', platform: 'demo'},
    ];
    const env = envOf(houseOf([attic], [], {attic: 'Attic'}), 'attic');
    expect(keys(env, 'attic')).toEqual(['light:attic l']);
  });

  test('an empty room has no item', () => {
    const env = envOf(fullHouse, 'attic');
    expect(keys(env, 'attic')).toEqual([]);
    expect(roomDefaults(envOf(houseOf([]), 'attic'), 'attic', 'phone')).toEqual([]);
  });
});
