// roomCardView (src/shell/room-card-view.ts): what a room card is told about one room: its name and icon, its picture and the chips its subjects give.
// Pure over literal inputs: a descriptor is a plain object with a room part, the registries a literal.
import {describe, expect, test} from 'vitest';
import type {FeatureDescriptor, FeatureEnv} from '../../../src/ui/feature.ts';
import type {RoomIcon} from '../../../src/core/room-icons.ts';
import {roomCardView} from '../../../src/shell/room-card-view.ts';

const env = {room: null} as unknown as FeatureEnv;
const feature = (
  key: string,
  chip?: (areaId: string) => string | null,
  available?: boolean,
  areas: readonly string[] = ['living_room', 'bedroom'],
): FeatureDescriptor =>
  ({
    key,
    available: available === undefined ? undefined : () => available,
    room: {areas: () => areas, part: () => ({}) as never, chip: chip && ((_env: FeatureEnv, id: string) => chip(id))},
  }) as unknown as FeatureDescriptor;
const registries = {
  entities: {'climate.living': {entity_id: 'climate.living', area_id: 'living_room'}},
  areas: {
    living_room: {area_id: 'living_room', name: 'Living room', picture: '/api/image/serve/abc/512x512'},
    bedroom: {area_id: 'bedroom', name: 'Bedroom'},
  },
};
const view = (
  areaId: string,
  name: string,
  features: FeatureDescriptor[],
  rooms: {climate: string; image: string | null; explicitIcon?: RoomIcon | null}[] = [],
) => roomCardView({areaId, name}, features, env, rooms, registries);

describe('roomCardView', () => {
  test('is the room’s name, its icon guessed from the name and its area', () => {
    expect(view('bedroom', 'Chambre', [])).toMatchObject({areaId: 'bedroom', name: 'Chambre', icon: 'bed'});
    expect(view('attic', 'Attic', [])).toMatchObject({icon: 'house'});
  });

  test('wears the icon the config gives the room, else the guess from its name', () => {
    const rooms = [{climate: 'climate.living', image: null, explicitIcon: 'desk' as const}];
    expect(view('living_room', 'Living room', [], rooms).icon).toBe('desk');
    expect(view('living_room', 'Living room', [], [{climate: 'climate.living', image: null}]).icon).toBe('sofa');
    expect(view('bedroom', 'Bedroom', [], rooms).icon).toBe('bed');
  });

  test('takes the picture in the order of the config, the area, none', () => {
    const rooms = [{climate: 'climate.living', image: '/local/living.webp'}];
    expect(view('living_room', 'Living room', [], rooms).image).toBe('/local/living.webp');
    expect(view('living_room', 'Living room', []).image).toBe('/api/image/serve/abc/512x512');
    expect(view('bedroom', 'Bedroom', []).image).toBeNull();
  });

  test('gathers the chips its subjects give for this area, in registry order, leaving out the silent and the hidden', () => {
    const features = [
      feature('lights'),
      feature('climate', id => (id === 'living_room' ? '21°' : null)),
      feature('air', id => (id === 'living_room' ? '45 %' : '40 %')),
      feature('security', () => '3', false),
    ];
    expect(view('living_room', 'Living room', features).figures).toEqual(['21°', '45 %']);
    expect(view('bedroom', 'Bedroom', features).figures).toEqual(['40 %']);
    expect(view('bedroom', 'Bedroom', []).figures).toEqual([]);
  });

  test('asks only the subjects that list the area, as the room view does', () => {
    const features = [feature('air', () => '45 %', undefined, ['bedroom']), feature('climate', () => '21°')];
    expect(view('living_room', 'Living room', features).figures).toEqual(['21°']);
    expect(view('bedroom', 'Bedroom', features).figures).toEqual(['45 %', '21°']);
  });
});
