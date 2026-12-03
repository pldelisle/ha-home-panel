// historyView (spec 44, Dashboards 5): what the history sheet of a lamp says, from the test house: the lamp's name, room, state and level, and nothing for what the house no longer has.
import {describe, expect, test} from 'vitest';
import {historyView} from '../../../../src/features/lights/history-view.ts';
import {readLights} from '../../../../src/features/lights/inputs.ts';
import type {LightsDeps} from '../../../../src/features/lights/model.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {depsOf, fullHouse, readingOf, storeOf, type Language} from '../media/support.ts';

const {states, registries, names} = readingOf(fullHouse);
const inputs = readLights(states, registries, names, storeOf(fullHouse, FULL_CFG).config, null, 'tablet');
const deps = (language: Language = 'en'): Pick<LightsDeps, 't'> => ({t: depsOf(fullHouse, language).t});

describe('a lamp’s sheet', () => {
  test('is its name over its room, the lights its chart is of, and its power and level', () => {
    const view = historyView({kind: 'lamp', unit: 'light.kitchen_island'}, inputs, states, deps());
    expect(view).toMatchObject({
      kind: 'lamp',
      title: 'Island',
      sub: 'Kitchen',
      power: {on: true, available: true, label: 'Island lights', line: '59%', id: 'light.kitchen_island'},
      brightness: {value: 59, label: 'Brightness', text: '59%', disabled: false},
    });
    expect(view?.kind === 'lamp' && view.ids.sort()).toEqual(['light.kitchen_island_1', 'light.kitchen_island_2']);
  });

  test('a lamp that is off is at nothing', () => {
    const view = historyView({kind: 'lamp', unit: 'light.kitchen_sink'}, inputs, states, deps());
    expect(view).toMatchObject({power: {on: false, line: 'Off'}, brightness: {value: 0, text: 'Off'}});
  });

  test('is in the language of the household', () => {
    const view = historyView({kind: 'lamp', unit: 'light.kitchen_sink'}, inputs, states, deps('fr'));
    expect(view).toMatchObject({power: {line: 'Éteint'}});
  });

  test('a command acts on the lamp’s lights, with the room’s mode', () => {
    const view = historyView({kind: 'lamp', unit: 'light.kitchen_sink'}, inputs, states, deps());
    expect(view?.kind === 'lamp' && view.tile).toMatchObject({
      key: 'light.kitchen_sink',
      ids: ['light.kitchen_sink_1'],
      link: null,
    });
  });

  test('a lamp the house does not have is no sheet', () => {
    expect(historyView({kind: 'lamp', unit: 'light.attic'}, inputs, states, deps())).toBeNull();
  });
});
