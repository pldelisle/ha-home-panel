// The scene item kind (src/features/media/scene-item.ts): a `scene:<entity_id>` key is the scene tile Home's scenes row draws, one small tile, for any scene the house shows.
import {describe, expect, test} from 'vitest';
import {mediaFeature} from '../../../../src/features/media/index.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import * as bare from '../../../houses/bare.mjs';
import {entity, fakeHass} from '../../fake-hass.ts';
import {fullHouse, houseOf, storeOf} from './support.ts';

const envOf = (hass: ReturnType<typeof houseOf>) =>
  ({store: storeOf(hass), rooms: [], roomCards: true, room: null, features: [mediaFeature]}) as unknown as FeatureEnv;
const kind = mediaFeature.items![0];

describe('the scene kind', () => {
  test('is the one small tile of a scene, whose key is the entity id', () => {
    expect(kind).toMatchObject({prefix: 'scene:', group: 'scenes', sizes: ['s'], default: 's'});
  });

  test('lists every scene of the house, by entity id', () => {
    expect(kind.keys(envOf(fullHouse), 'tablet')).toEqual(['scene:scene.dinner', 'scene:scene.movie_night']);
    expect(kind.keys(envOf(fakeHass.fromHouse(bare)), 'tablet')).toEqual([]);
  });

  test('knows a scene the house has, and not a hidden one, a missing one or another kind of entity', () => {
    const house = houseOf(
      [
        ['scene.dinner', 'unknown', {friendly_name: 'Dinner'}],
        ['scene.old', 'unknown', {friendly_name: 'Old'}, {hidden: true}],
        ['light.hall', 'off', {friendly_name: 'Hall'}],
      ],
      [entity('input_boolean.away', 'off', {})],
    );
    const env = envOf(house);
    expect(kind.known('scene:scene.dinner', env, 'tablet')).toBe(true);
    expect(kind.known('scene:scene.dinner', env, 'phone')).toBe(true);
    expect(kind.known('scene:scene.old', env, 'tablet')).toBe(false);
    expect(kind.known('scene:scene.gone', env, 'tablet')).toBe(false);
    expect(kind.known('scene:light.hall', env, 'tablet')).toBe(false);
    expect(kind.known('scene:input_boolean.away', env, 'tablet')).toBe(false);
    expect(kind.keys(env, 'tablet')).toEqual(['scene:scene.dinner']);
  });

  test('is named by the house’s name for the scene', () => {
    expect(kind.name('scene:scene.movie_night', envOf(fullHouse))).toBe('Movie night');
  });

  test('draws the scene as a tile of the scenes row, keyed and sized for the page grid', () => {
    const drawn = kind.template('scene:scene.dinner', 's', envOf(fullHouse), {} as never);
    // a template's static strings and values, the way the page's render reads them: the key, the size and the scene's entity id
    expect(drawn.strings.join('')).toContain('<hp-scene-tiles');
    expect(drawn.values).toEqual(['scene:scene.dinner', 's', 'scene.dinner']);
  });

  test('has no scene to list, and knows none, before the house has answered', () => {
    const env = {store: {hass: null}, rooms: [], roomCards: true, room: null, features: []} as unknown as FeatureEnv;
    expect(kind.keys(env, 'tablet')).toEqual([]);
    expect(kind.known('scene:scene.dinner', env, 'tablet')).toBe(false);
  });
});
