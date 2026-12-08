// The scenes provider: the visible scenes in the config's order, the icon an id takes and the command that runs a scene.
import {describe, expect, test} from 'vitest';
import {houseSceneIds, sceneIcon, sceneOn} from '../../../src/providers/scenes.ts';
import {registriesOf} from '../../../src/core/registry.ts';
import {entity, fakeHass} from '../fake-hass.ts';

const house = fakeHass({
  states: {
    'scene.relax': entity('scene.relax', 'unknown'),
    'scene.dinner': entity('scene.dinner', 'unknown'),
    'scene.away': entity('scene.away', 'unknown'),
    'scene.secret': entity('scene.secret', 'unknown'),
    'light.lamp': entity('light.lamp', 'on'),
  },
  entities: {'scene.secret': {entity_id: 'scene.secret', hidden: true}},
});

describe('houseSceneIds', () => {
  const ids = (order: string[]) => houseSceneIds(house.states, registriesOf(house), order);

  test('lists the visible scenes alphabetically when the config gives no order', () => {
    expect(ids([])).toEqual(['scene.away', 'scene.dinner', 'scene.relax']);
  });

  test("puts the config's scenes first, in its order, then the others alphabetically", () => {
    expect(ids(['scene.relax', 'scene.dinner'])).toEqual(['scene.relax', 'scene.dinner', 'scene.away']);
  });

  test('leaves a hidden scene and anything that is not a scene out', () => {
    expect(ids(['scene.secret'])).not.toContain('scene.secret');
    expect(ids([])).not.toContain('light.lamp');
  });
});

describe('sceneIcon', () => {
  test.each([
    ['scene.night_mode', 'moon'],
    ['scene.bedtime', 'moon'],
    ['scene.movie_night', 'tv'],
    ['scene.film', 'tv'],
    ['scene.dinner', 'dinner'],
    ['scene.souper', 'dinner'],
    ['scene.away', 'exit'],
    ['scene.leaving', 'exit'],
    ['scene.relax', 'house'],
  ])('%s is %s', (id, icon) => {
    expect(sceneIcon(id)).toBe(icon);
  });
});

describe('sceneOn', () => {
  test('is scene.turn_on with the scene and a toast that says its name', () => {
    expect(sceneOn('scene.dinner', 'Dinner')).toEqual({
      domain: 'scene',
      service: 'turn_on',
      data: {entity_id: 'scene.dinner'},
      done: {key: 'media.sceneOn', values: {name: 'Dinner'}},
    });
  });
});
