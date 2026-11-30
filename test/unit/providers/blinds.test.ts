// blindsIn: the blinds (covers that shade a window) in one area, for a room card's capsule: how many, and how far open they are on average.
// The test house has a blind at 40 % in the living room and a closed one in the bedroom, and a garage door that is no blind; literal states give the rest.
import {describe, expect, test} from 'vitest';
import {blindsIn} from '../../../src/providers/blinds.ts';
import {fullHouse, readingOf} from '../features/media/support.ts';

const {states, registries} = readingOf(fullHouse);

describe('the test house', () => {
  test('the living room has one blind, forty percent open', () => {
    expect(blindsIn(states, registries, 'living_room')).toEqual({count: 1, open: 40});
  });

  test('the bedroom has one blind, closed', () => {
    expect(blindsIn(states, registries, 'bedroom')).toEqual({count: 1, open: 0});
  });

  test('the garage door is no blind, and a room with none has none', () => {
    expect(blindsIn(states, registries, 'garage')).toBeNull();
    expect(blindsIn(states, registries, 'office')).toBeNull();
  });
});

describe('literal houses', () => {
  const cover = (id: string, state: string, attributes: object = {}) => ({
    [`cover.${id}`]: {entity_id: `cover.${id}`, state, attributes, last_changed: '', last_updated: ''},
  });
  const regs = (ids: string[], area = 'den') => ({
    entities: Object.fromEntries(ids.map(id => [`cover.${id}`, {entity_id: `cover.${id}`, area_id: area}])),
  });

  test('a blind with no position is open when open and closed when closed', () => {
    const s = {...cover('a', 'open', {device_class: 'blind'}), ...cover('b', 'closed', {device_class: 'shade'})};
    expect(blindsIn(s, regs(['a', 'b']), 'den')).toEqual({count: 2, open: 50});
  });

  test('shades, shutters, curtains and awnings count; windows, doors, gates and garage doors do not', () => {
    const kinds = ['blind', 'shade', 'shutter', 'curtain', 'awning', 'window', 'door', 'gate', 'garage', 'damper'];
    const s = Object.fromEntries(kinds.flatMap(k => Object.entries(cover(k, 'open', {device_class: k}))));
    expect(blindsIn(s, regs(kinds), 'den')?.count).toBe(5);
  });

  test('a cover with no class is no blind, and an unavailable blind is left out of the mean', () => {
    const s = {
      ...cover('x', 'open'),
      ...cover('a', 'open', {device_class: 'blind', current_position: 100}),
      ...cover('b', 'unavailable', {device_class: 'blind'}),
    };
    expect(blindsIn(s, regs(['x', 'a', 'b']), 'den')).toEqual({count: 1, open: 100});
  });

  test('a blind that is moving reads its position, and one with no area is in no room', () => {
    const s = cover('m', 'opening', {device_class: 'blind', current_position: 30});
    expect(blindsIn(s, regs(['m']), 'den')).toEqual({count: 1, open: 30});
    expect(blindsIn(s, {entities: {}}, 'den')).toBeNull();
  });
});
