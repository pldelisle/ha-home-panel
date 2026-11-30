// roomPicture (src/core/room-picture.ts): a room's picture is the config's `rooms[].image`, else the area's picture in Home Assistant, else none.
import {describe, expect, test} from 'vitest';
import {roomPicture} from '../../../src/core/room-picture.ts';

const registries = {
  entities: {
    'climate.living': {entity_id: 'climate.living', area_id: 'living_room'},
    'climate.den': {entity_id: 'climate.den', device_id: 'd1'},
    'climate.nowhere': {entity_id: 'climate.nowhere'},
  },
  devices: {d1: {id: 'd1', area_id: 'den'}},
  areas: {
    living_room: {area_id: 'living_room', name: 'Living room', picture: '/api/image/serve/abc/512x512'},
    den: {area_id: 'den', name: 'Den', picture: null},
    bedroom: {area_id: 'bedroom', name: 'Bedroom'},
  },
};
const room = (climate: string, image: string | null) => ({climate, image});

describe('roomPicture', () => {
  test('the config’s image comes first, over the area’s own picture', () => {
    expect(roomPicture('living_room', [room('climate.living', '/local/rooms/living.webp')], registries)).toBe(
      '/local/rooms/living.webp',
    );
  });

  test('without a configured image the area’s picture is used, with no setting at all', () => {
    expect(roomPicture('living_room', [], registries)).toBe('/api/image/serve/abc/512x512');
    expect(roomPicture('living_room', [room('climate.living', null)], registries)).toBe('/api/image/serve/abc/512x512');
  });

  test('a configured room finds its area through its thermostat, even by the thermostat’s device', () => {
    expect(roomPicture('den', [room('climate.den', '/local/den.jpg')], registries)).toBe('/local/den.jpg');
  });

  test('a configured image belongs to the area of its thermostat and to no other', () => {
    expect(roomPicture('bedroom', [room('climate.living', '/local/rooms/living.webp')], registries)).toBeNull();
    expect(roomPicture('living_room', [room('climate.nowhere', '/local/x.webp')], registries)).toBe(
      '/api/image/serve/abc/512x512',
    );
  });

  test('no configured image and no area picture is none: the card then takes the glass surface', () => {
    expect(roomPicture('den', [room('climate.den', null)], registries)).toBeNull();
    expect(roomPicture('bedroom', [], registries)).toBeNull();
    expect(roomPicture('unknown_area', [], registries)).toBeNull();
    expect(roomPicture('living_room', [], {})).toBeNull();
  });

  test('a blank image or picture counts as none, and the first configured room of the area that has one wins', () => {
    expect(roomPicture('living_room', [room('climate.living', '  ')], {...registries, areas: {}})).toBeNull();
    expect(
      roomPicture(
        'living_room',
        [room('climate.living', null), room('climate.living', '/local/second.webp')],
        registries,
      ),
    ).toBe('/local/second.webp');
  });
});
