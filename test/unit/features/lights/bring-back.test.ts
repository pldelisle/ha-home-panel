// What Back on brings back, over the full test house's tiles: the memory, the configured set, the adaptive rooms, and the scene in force by time of day.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../../src/core/config.ts';
import {bringBack, lightsKeyView, sceneFor} from '../../../../src/features/lights/bring-back.ts';
import {readLights} from '../../../../src/features/lights/inputs.ts';
import type {LastLit} from '../../../../src/providers/last-lit.ts';
import {fullHouse, readingOf, storeOf} from '../media/support.ts';

const key = (lights_key: unknown = {}) => resolveConfig({lights_key}).lightsKey;
const cfg = (lights_key: unknown = {}) => ({lights_key});

function house(config: unknown = {}) {
  const store = storeOf(fullHouse, config);
  const {states, registries, names} = readingOf(fullHouse);
  const {tiles} = readLights(states, registries, names, store.config, null);
  return {tiles, states, key: store.config.lightsKey};
}
const memory = (lights: string[]): LastLit => ({at: 1, lights});

describe('sceneFor', () => {
  const scenes = key({
    scenes: [
      {at: '18:00', scene: 'scene.evening'},
      {at: '06:00', scene: 'scene.morning'},
    ],
  }).scenes;
  test.each([
    ['05:59', 5 * 60 + 59, 'scene.evening'],
    ['06:00', 6 * 60, 'scene.morning'],
    ['17:59', 17 * 60 + 59, 'scene.morning'],
    ['18:00', 18 * 60, 'scene.evening'],
    ['23:30', 23 * 60 + 30, 'scene.evening'],
    ['03:00', 3 * 60, 'scene.evening'],
  ])('at %s the scene is %s', (_, minute, scene) => expect(sceneFor(scenes, minute)).toBe(scene));
  test('none for an empty list', () => expect(sceneFor([], 600)).toBeNull());
});

describe('bringBack', () => {
  test('the memory wins, kept to the lights the tiles have', () => {
    const {tiles, states, key} = house();
    const back = bringBack(tiles, key, memory(['light.office_1', 'light.nowhere']), states, 600);
    expect(back).toEqual({lights: ['light.office_1'], scene: null, from: 'memory'});
  });

  test('without a memory, the configured set; a group counts as its members', () => {
    const {tiles, states, key} = house(cfg({lights: ['light.kitchen_island', 'light.living_room_1', 'light.gone']}));
    const back = bringBack(tiles, key, null, states, 600);
    expect(back.from).toBe('set');
    expect(back.lights.sort()).toEqual(['light.kitchen_island_1', 'light.kitchen_island_2', 'light.living_room_1']);
  });

  test('bring_back: set ignores the memory', () => {
    const {tiles, states, key} = house(cfg({bring_back: 'set', lights: ['light.living_room_1']}));
    const back = bringBack(tiles, key, memory(['light.office_1']), states, 600);
    expect(back).toMatchObject({lights: ['light.living_room_1'], from: 'set'});
  });

  test('with no memory and no set, the rooms Adaptive Lighting runs; none when no switch is on', () => {
    const {tiles, states, key} = house();
    const back = bringBack(tiles, key, null, states, 600);
    expect(back).toEqual({lights: ['light.office_1'], scene: null, from: 'adaptive'});
    const off = tiles.map(t => ({...t, mode: {...t.mode, alOn: false}}));
    expect(bringBack(off, key, null, states, 600)).toEqual({lights: [], scene: null, from: 'none'});
  });

  test('a memory with no light of the house falls through to the next answer', () => {
    const {tiles, states, key} = house();
    expect(bringBack(tiles, key, memory(['light.nowhere']), states, 600).from).toBe('adaptive');
  });

  test('the scene in force comes with the lights it names; a scene the house lacks is none', () => {
    const {tiles, states, key} = house(cfg({scenes: [{at: '00:00', scene: 'scene.dinner'}]}));
    const withLights = {
      ...states,
      'scene.dinner': {...states['scene.dinner'], attributes: {entity_id: ['light.living_room_1', 'switch.fan']}},
    };
    expect(bringBack(tiles, key, null, withLights, 600).scene).toEqual({
      id: 'scene.dinner',
      lights: ['light.living_room_1'],
    });
    const gone = house(cfg({scenes: [{at: '00:00', scene: 'scene.nowhere'}]}));
    expect(bringBack(gone.tiles, gone.key, null, gone.states, 600).scene).toBeNull();
  });
});

describe('lightsKeyView', () => {
  const {tiles, states, key} = house();
  const dark = tiles.map(t => ({...t, state: {...t.state, on: [], any: false}}));
  test('All off with the lit count while any light is on', () => {
    const lit = tiles.reduce((n, t) => n + t.state.on.length, 0);
    expect(lit).toBeGreaterThan(0);
    expect(lightsKeyView(tiles, bringBack(tiles, key, null, states, 0))).toEqual({face: 'off', count: lit});
  });
  test('Back on with the count when every light is off and there is something to bring back', () => {
    expect(
      lightsKeyView(dark, bringBack(dark, key, memory(['light.office_1', 'light.living_room_1']), states, 0)),
    ).toEqual({
      face: 'on',
      count: 2,
    });
  });
  test('nothing when every light is off and nothing is to come back', () => {
    const none = dark.map(t => ({...t, mode: {...t.mode, alOn: false}}));
    expect(lightsKeyView(none, bringBack(none, key, null, states, 0))).toEqual({face: 'none', count: 0});
  });
});
