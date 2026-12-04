// nightModeOn: is the house in Night mode (spec 46)? Only an entity the config names, available, whose state is `on`, says yes; an
// unavailable or unknown entity (a restart of Home Assistant at noon), a missing one, no key, or a scene (whose state is a timestamp) says no.
import {describe, expect, test} from 'vitest';
import {resolveConfig} from '../../../src/core/config.ts';
import {nightModeIds, nightModeOn} from '../../../src/providers/night-mode.ts';
import {entity} from '../fake-hass.ts';
import {fullHouse} from '../features/media/support.ts';

const ID = 'input_boolean.night_mode';
const named = (id: string) => resolveConfig({entities: {night_mode: id}}, {});
const config = named(ID);
const states = (state: string) => ({[ID]: entity(ID, state)});

describe('nightModeOn', () => {
  test.each([
    ['on', true],
    ['off', false],
    ['unavailable', false],
    ['unknown', false],
  ])('an entity that is %s says %s', (state, night) => {
    expect(nightModeOn(states(state), config)).toBe(night);
  });

  test('an entity the states do not hold is not night', () => {
    expect(nightModeOn({}, config)).toBe(false);
  });

  test('a house that names no Night mode is never in it, whatever an entity of that name says', () => {
    expect(nightModeOn(states('on'), resolveConfig({}, {}))).toBe(false);
  });

  test('a scene is never Night mode: its state is when it was last activated', () => {
    const scene = 'scene.good_night';
    expect(nightModeOn({[scene]: entity(scene, '2026-11-07T22:30:00+00:00')}, named(scene))).toBe(false);
  });

  test('a switch or a binary sensor serves as well as a toggle helper', () => {
    for (const id of ['switch.night', 'binary_sensor.night'])
      expect(nightModeOn({[id]: entity(id, 'on')}, named(id)), id).toBe(true);
  });

  test('the full test house has a Night mode, and it is off', () => {
    expect(fullHouse.states[ID]?.state).toBe('off');
    expect(nightModeOn(fullHouse.states, config)).toBe(false);
  });
});

describe('nightModeIds', () => {
  test('is the Night mode entity, or nothing when the config names none', () => {
    expect(nightModeIds(config)).toStrictEqual([ID]);
    expect(nightModeIds(resolveConfig({}, {}))).toStrictEqual([]);
  });

  test('the old spelling is the key itself', () => {
    expect(resolveConfig({entities: {night: ID}}, {}).entities.night).toBe(ID);
    expect(config.entities.night).toBe(ID);
  });
});
