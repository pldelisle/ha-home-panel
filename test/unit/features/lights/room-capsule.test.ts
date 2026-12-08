// lightsCapsule: the lights capsule of a room card: how many of the area's lights are on, or that they are off, and nothing for an area with no lights; lightsSummary: the same count, of how many, at the end of a room view's Lights heading.
// The test house's kitchen has three lights (two on, the sink's off by the house's own states); literal states give the rest.
import {describe, expect, test} from 'vitest';
import {lightsCapsule, lightsSummary} from '../../../../src/features/lights/room-capsule.ts';
import {lightAreas} from '../../../../src/providers/light-areas.ts';
import {fullHouse, depsOf, readingOf} from '../media/support.ts';

const {states, registries, names} = readingOf(fullHouse);
const tiles = lightAreas(states, registries, names, {splitLightAreas: []});

describe('the test house', () => {
  test('a room says how many of its lights are on, in each language', () => {
    const on = (area: string) =>
      tiles
        .filter(tile => tile.areaId === area)
        .flatMap(tile => tile.ids)
        .filter(id => states[id]?.state === 'on').length;
    expect(on('kitchen')).toBeGreaterThan(0);
    const n = on('kitchen');
    expect(lightsCapsule(tiles, states, 'kitchen', depsOf(fullHouse, 'en').t)).toEqual({
      kind: 'lights',
      label: n === 1 ? '1 light on' : `${n} lights on`,
    });
    expect(lightsCapsule(tiles, states, 'kitchen', depsOf(fullHouse, 'fr').t)?.label).toMatch(/allumée/);
  });

  test('an area with no lights has no capsule', () => {
    expect(lightsCapsule(tiles, states, 'garage', depsOf(fullHouse, 'en').t)).toBeNull();
  });
});

describe('literal states', () => {
  const t = depsOf(fullHouse, 'en').t;
  const lamp = (id: string, state: string) => ({entity_id: `light.${id}`, state, attributes: {}});
  const area = (ids: string[]) => ({areaId: 'den', ids: ids.map(id => `light.${id}`)}) as (typeof tiles)[number];

  test('lights that are all off say so', () => {
    const s = {'light.a': lamp('a', 'off'), 'light.b': lamp('b', 'unavailable')} as never;
    expect(lightsCapsule([area(['a', 'b'])], s, 'den', t)).toEqual({kind: 'lights', label: 'Lights off'});
  });

  test('one light on is singular, and the tiles of an area add up', () => {
    const s = {'light.a': lamp('a', 'on'), 'light.b': lamp('b', 'on'), 'light.c': lamp('c', 'off')} as never;
    expect(lightsCapsule([area(['a', 'c'])], s, 'den', t)?.label).toBe('1 light on');
    expect(lightsCapsule([area(['a', 'c']), area(['b'])], s, 'den', t)?.label).toBe('2 lights on');
  });
});

describe('the Lights heading of a room view', () => {
  const lamp = (id: string, state: string) => ({entity_id: `light.${id}`, state, attributes: {}});
  const area = (ids: string[]) => ({areaId: 'den', ids: ids.map(id => `light.${id}`)}) as (typeof tiles)[number];
  const s = {'light.a': lamp('a', 'on'), 'light.b': lamp('b', 'off'), 'light.c': lamp('c', 'off')} as never;

  test('says how many are on, of how many, counting a light in two tiles once', () => {
    expect(lightsSummary([area(['a', 'b']), area(['a', 'c'])], s, 'den', depsOf(fullHouse, 'en').t)).toBe('1 of 3 on');
    expect(lightsSummary([area(['a', 'b', 'c'])], s, 'den', depsOf(fullHouse, 'fr').t)).toBe('1 sur 3 allumée');
  });

  test('says all off when none is, and nothing for an area with no lights', () => {
    const t = depsOf(fullHouse, 'en').t;
    expect(lightsSummary([area(['b', 'c'])], s, 'den', t)).toBe('All off');
    expect(lightsSummary([area(['b'])], s, 'attic', t)).toBeNull();
  });
});
