// The camera item kind (src/features/security/camera-kind.ts): a `camera:<entity_id>` key is one camera's snapshot tile, wide or large, for any camera the house has (spec 40, ticket C10).
import {describe, expect, test} from 'vitest';
import {securityFeature} from '../../../../src/features/security/index.ts';
import type {FeatureEnv} from '../../../../src/ui/feature.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {fakeHass} from '../../fake-hass.ts';
import * as bare from '../../../houses/bare.mjs';
import {fullHouse, houseOf, storeOf} from '../media/support.ts';

const envOf = (store: ReturnType<typeof storeOf>) =>
  ({store, rooms: [], roomCards: true, room: null, features: [securityFeature]}) as unknown as FeatureEnv;
const kind = securityFeature.items![0];

const PROTECT = {platform: 'unifiprotect'};
/** two Protect cameras, the porch's in an area and the driveway's in none */
const protectHouse = () =>
  houseOf(
    [
      [
        'camera.porch',
        'idle',
        {friendly_name: 'Porch'},
        {...PROTECT, device_id: 'c1'},
        {id: 'c1', name: 'Porch', area_id: 'porch'},
      ],
      [
        'camera.driveway',
        'streaming',
        {friendly_name: 'Driveway'},
        {...PROTECT, device_id: 'c2'},
        {id: 'c2', name: 'Driveway'},
      ],
      ['light.hall', 'off', {friendly_name: 'Hall'}],
    ],
    [],
    {porch: 'Porch'},
  );

describe('the camera kind', () => {
  const env = envOf(storeOf(protectHouse(), {}));

  test('is a snapshot tile, wide or large, wide to begin with, in the library’s Cameras group', () => {
    expect(kind).toMatchObject({prefix: 'camera:', group: 'cameras', sizes: ['w', 'l'], default: 'w'});
  });

  test('lists every camera the house has, by entity id', () => {
    expect(kind.keys(env, 'tablet')).toEqual(['camera:camera.driveway', 'camera:camera.porch']);
  });

  test('knows a camera the house has, and not one that is gone or another kind of entity', () => {
    expect(kind.known('camera:camera.porch', env, 'tablet')).toBe(true);
    expect(kind.known('camera:camera.porch', env, 'phone')).toBe(true);
    expect(kind.known('camera:camera.gone', env, 'tablet')).toBe(false);
    expect(kind.known('camera:light.hall', env, 'tablet')).toBe(false);
  });

  test('is named as the camera’s tile is: its device’s name', () => {
    expect(kind.name('camera:camera.porch', env)).toBe('Porch');
    expect(kind.name('camera:camera.driveway', env)).toBe('Driveway');
    expect(kind.name('camera:camera.gone', env)).toBe(env.store.names.name('camera.gone'));
  });

  test('sits in the area of the camera, and in none when it has none', () => {
    expect(kind.area!('camera:camera.porch', env)).toBe('porch');
    expect(kind.area!('camera:camera.driveway', env)).toBeNull();
    expect(kind.area!('camera:camera.gone', env)).toBeNull();
  });

  test('draws the camera’s own element, keyed and sized for the page grid, handed the camera and whether the page is on screen', () => {
    const drawn = kind.template('camera:camera.porch', 'l', env, {active: false} as never);
    expect(drawn.strings.join('')).toContain('<hp-camera-item');
    expect(drawn.values).toEqual(['camera:camera.porch', 'l', 'camera.porch', false]);
  });

  test('is none for a house with no camera, and before the house has answered', () => {
    expect(kind.keys(envOf(storeOf(fakeHass.fromHouse(bare), {})), 'tablet')).toEqual([]);
    expect(kind.keys(envOf(storeOf(fullHouse, FULL_CFG)), 'tablet')).toEqual([]);
    const early = {store: {hass: null}, rooms: [], features: []} as unknown as FeatureEnv;
    expect(kind.keys(early, 'tablet')).toEqual([]);
    expect(kind.known('camera:camera.porch', early, 'tablet')).toBe(false);
    expect(kind.area!('camera:camera.porch', early)).toBeNull();
    expect(houseOf([], []).states).toEqual({});
  });
});
