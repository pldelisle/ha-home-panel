// blindsByArea and blindIds: the blinds (covers that shade a window) of every area at once, for a room card's capsule: how many, and how far open they are on average.
// The test house has a blind at 40 % in the living room and a closed one in the bedroom, and a garage door that is no blind; literal states give the rest.
import {describe, expect, test} from 'vitest';
import type {HassEntities} from '../../../src/core/hass.ts';
import {BLIND_CLASSES, blindIds, blindsByArea} from '../../../src/providers/blinds.ts';
import {fullHouse, readingOf} from '../features/media/support.ts';

const {states, registries} = readingOf(fullHouse);

describe('the test house', () => {
  test('the living room has one blind, forty percent open, and the bedroom one, closed', () => {
    const blinds = blindsByArea(states, registries);
    expect(blinds.get('living_room')).toEqual({count: 1, open: 40});
    expect(blinds.get('bedroom')).toEqual({count: 1, open: 0});
  });

  test('the garage door is no blind, and a room with none is not in the map', () => {
    const blinds = blindsByArea(states, registries);
    expect(blinds.has('garage')).toBe(false);
    expect(blinds.has('office')).toBe(false);
  });

  test('blindIds lists the blinds of the house, so a store tells the reader when one moves, and no other cover', () => {
    const ids = blindIds(states);
    expect(ids.length).toBeGreaterThanOrEqual(2);
    for (const id of ids) {
      expect(id.startsWith('cover.')).toBe(true);
      expect(BLIND_CLASSES as readonly unknown[]).toContain(states[id]?.attributes.device_class);
    }
    expect(ids.some(id => states[id]?.attributes.device_class === 'garage')).toBe(false);
  });
});

describe('literal houses', () => {
  const cover = (id: string, state: string, attributes: object = {}): HassEntities => ({
    [`cover.${id}`]: {entity_id: `cover.${id}`, state, attributes, last_changed: '', last_updated: ''},
  });
  const regs = (ids: string[], area = 'den') => ({
    entities: Object.fromEntries(ids.map(id => [`cover.${id}`, {entity_id: `cover.${id}`, area_id: area}])),
  });

  test('a blind with no position is open when open and closed when closed', () => {
    const s = {...cover('a', 'open', {device_class: 'blind'}), ...cover('b', 'closed', {device_class: 'shade'})};
    expect(blindsByArea(s, regs(['a', 'b'])).get('den')).toEqual({count: 2, open: 50});
  });

  test('shades, shutters, curtains and awnings count; windows, doors, gates and garage doors do not', () => {
    const kinds = ['blind', 'shade', 'shutter', 'curtain', 'awning', 'window', 'door', 'gate', 'garage', 'damper'];
    const s = Object.fromEntries(kinds.flatMap(k => Object.entries(cover(k, 'open', {device_class: k}))));
    expect(blindsByArea(s, regs(kinds)).get('den')?.count).toBe(5);
  });

  test('a cover with no class is no blind, and an unavailable blind is left out of the mean', () => {
    const s = {
      ...cover('x', 'open'),
      ...cover('a', 'open', {device_class: 'blind', current_position: 100}),
      ...cover('b', 'unavailable', {device_class: 'blind'}),
    };
    expect(blindsByArea(s, regs(['x', 'a', 'b'])).get('den')).toEqual({count: 1, open: 100});
  });

  test('a blind that is moving reads its position, and one with no area is in no room', () => {
    const s = cover('m', 'opening', {device_class: 'blind', current_position: 30});
    expect(blindsByArea(s, regs(['m'])).get('den')).toEqual({count: 1, open: 30});
    expect(blindsByArea(s, {entities: {}}).size).toBe(0);
  });

  test('the blinds of several rooms are told apart, in one walk', () => {
    const s = {
      ...cover('a', 'open', {device_class: 'blind', current_position: 20}),
      ...cover('b', 'open', {device_class: 'blind', current_position: 60}),
    };
    const both = {
      entities: {
        'cover.a': {entity_id: 'cover.a', area_id: 'den'},
        'cover.b': {entity_id: 'cover.b', area_id: 'hall'},
      },
    };
    const blinds = blindsByArea(s, both);
    expect(blinds.get('den')).toEqual({count: 1, open: 20});
    expect(blinds.get('hall')).toEqual({count: 1, open: 60});
  });
});
