// A scene's look and the scene used last: dots from literal recorder rows, and the latest of two or more scenes with a time.
import {describe, expect, test} from 'vitest';
import {kelvinRGB} from '../../../../src/core/color.ts';
import type {HistoryPoint} from '../../../../src/core/ha.ts';
import type {HassEntities} from '../../../../src/core/hass.ts';
import {MAX_SWATCHES, sceneLights, sceneLook, usedLast} from '../../../../src/features/media/scene-look.ts';
import {entity} from '../../fake-hass.ts';
import {houseOf, readingOf} from './support.ts';

const point = (state: string, at: number, attributes?: Record<string, unknown>): HistoryPoint => ({
  state,
  lastChanged: at,
  lastUpdated: at,
  ...(attributes && {attributes}),
});
const statesOf = (house: ReturnType<typeof houseOf>) => readingOf(house);

describe('sceneLights', () => {
  const house = houseOf(
    [],
    [
      entity('scene.a', 'unknown', {entity_id: ['light.x', 'switch.fan', 'light.y', 7]}),
      entity('scene.b', 'unknown', {}),
    ],
  );
  const {states} = statesOf(house);
  test('the lights of the entity_id attribute, in order, the rest dropped', () => {
    expect(sceneLights(states, 'scene.a')).toEqual(['light.x', 'light.y']);
  });
  test('none without the attribute, or for a scene the house lacks', () => {
    expect(sceneLights(states, 'scene.b')).toEqual([]);
    expect(sceneLights(states, 'scene.gone')).toEqual([]);
  });
});

describe('sceneLook', () => {
  const T = 1_000_000;
  test('rgb_color wins, as a colour; the level is brightness over 255', () => {
    const history = {
      'light.a': [point('on', T, {rgb_color: [255, 167, 87], brightness: 255, color_temp_kelvin: 4000})],
    };
    expect(sceneLook(history, ['light.a'], T + 10)).toEqual([{color: 'rgb(255 167 87)', level: 1, on: true}]);
  });
  test('else the colour temperature as its white; else the warm white', () => {
    const history = {
      'light.a': [point('on', T, {color_temp_kelvin: 4000, brightness: 51})],
      'light.b': [point('on', T, {})],
    };
    const [a, b] = sceneLook(history, ['light.a', 'light.b'], T + 10);
    expect(a).toEqual({color: kelvinRGB(4000), level: 0.2, on: true});
    expect(b).toEqual({color: kelvinRGB(2700), level: 1, on: true});
  });
  test('a light that was off is a hollow dot', () => {
    const [swatch] = sceneLook({'light.a': [point('off', T)]}, ['light.a'], T + 10);
    expect(swatch).toMatchObject({on: false, level: 0});
  });
  test('a light with no point, or one that is unavailable, has no dot', () => {
    const history = {'light.a': [point('unavailable', T)], 'light.b': [point('on', T + 100)]};
    expect(sceneLook(history, ['light.a', 'light.b', 'light.c'], T + 10)).toEqual([]);
  });
  test('the last point at or before the end of the span wins', () => {
    const history = {
      'light.a': [point('on', T, {brightness: 255}), point('on', T + 5, {brightness: 51}), point('off', T + 50)],
    };
    expect(sceneLook(history, ['light.a'], T + 10)[0]).toMatchObject({level: 0.2, on: true});
  });
  test('five dots at most', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(k => `light.${k}`);
    const history = Object.fromEntries(ids.map(id => [id, [point('on', T)]]));
    expect(MAX_SWATCHES).toBe(5);
    expect(sceneLook(history, ids, T + 10)).toHaveLength(5);
  });
});

describe('usedLast', () => {
  const ran = (...scenes: [string, string][]): [HassEntities, ReturnType<typeof readingOf>['registries']] => {
    const house = houseOf(
      [],
      scenes.map(([id, state]) => entity(id, state, {friendly_name: id})),
    );
    const {states, registries} = readingOf(house);
    return [states, registries];
  };
  test('none without a scene, and none with one that has run', () => {
    expect(usedLast(...ran())).toBeNull();
    expect(usedLast(...ran(['scene.a', '2026-11-07T18:00:00+00:00'], ['scene.b', 'unknown']))).toBeNull();
  });
  test('the later of two', () => {
    expect(usedLast(...ran(['scene.a', '2026-11-07T18:00:00+00:00'], ['scene.b', '2026-11-07T19:00:00+00:00']))).toBe(
      'scene.b',
    );
  });
  test('an unknown or unavailable scene is no time', () => {
    const states = ran(['scene.a', '2026-11-07T18:00:00+00:00'], ['scene.b', 'unavailable'], ['scene.c', 'unknown']);
    expect(usedLast(...states)).toBeNull();
  });
  test('a hidden scene is ignored', () => {
    const house = houseOf(
      [],
      [
        entity('scene.a', '2026-11-07T18:00:00+00:00'),
        entity('scene.b', '2026-11-07T19:00:00+00:00'),
        entity('scene.c', '2026-11-07T20:00:00+00:00'),
      ],
    );
    house.entities = {'scene.c': {entity_id: 'scene.c', hidden: true}};
    const {states, registries} = readingOf(house);
    expect(usedLast(states, registries)).toBe('scene.b');
  });
});
