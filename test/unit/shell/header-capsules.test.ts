// headerCapsules (src/shell/header-capsules-model.ts): the two capsules of the header bar, lights on and the house's power, said in the household's language from the
// test house's states; nothing before Home Assistant answers, and no power capsule while the grid reads nothing.
import {describe, expect, test} from 'vitest';
import {headerCapsules, headerCapsuleIds} from '../../../src/shell/header-capsules-model.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';
import {createStore} from '../../../src/core/store.ts';
import {resolveConfig} from '../../../src/core/config.ts';

const english = storeOf(fullHouse, FULL_CFG);
const french = storeOf({...fullHouse, locale: {language: 'fr'}}, FULL_CFG);

describe('headerCapsules', () => {
  test('say how many lights are on and the house’s power, each with the tab it leads to', () => {
    const capsules = headerCapsules(english);
    expect(capsules.map(c => c.key)).toEqual(['lights', 'energy']);
    expect(capsules[0]).toMatchObject({icon: 'bulb', tab: 'lights'});
    expect(capsules[0]?.label).toMatch(/^\d+ lights? on$/);
    expect(capsules[1]).toMatchObject({icon: 'bolt', tab: 'energy'});
    // the formatter's space before the unit is a no-break one
    expect(capsules[1].label.replace(/\s/g, ' ')).toBe('3.2 kW');
    // the power says what it is to a screen reader; the lights already do
    expect(capsules[1].name.replace(/\s/g, ' ')).toBe('House power, 3.2 kW');
    expect(capsules[0].name).toBe(capsules[0].label);
  });

  test('speak French with the decimal comma', () => {
    const [lights, energy] = headerCapsules(french);
    expect(lights.label).toMatch(/allumée/);
    expect(energy.label.replace(/\s/g, ' ')).toBe('3,2 kW');
    expect(energy.name.replace(/\s/g, ' ')).toBe('Puissance de la maison, 3,2 kW');
  });

  test('lights that are all off say so, and a grid that reads nothing leaves its capsule out', () => {
    const off = fullHouse.next({
      ...Object.fromEntries(
        Object.keys(fullHouse.states)
          .filter(id => id.startsWith('light.'))
          .map(id => [id, {state: 'off'}]),
      ),
    });
    const capsules = headerCapsules(storeOf(off, FULL_CFG));
    expect(capsules[0].label).toBe('Lights off');
    const noGrid = storeOf(fullHouse.next({[FULL_CFG.entities.grid_power]: {state: 'unavailable'}}), FULL_CFG);
    expect(headerCapsules(noGrid).map(c => c.key)).toEqual(['lights']);
  });

  test('nothing before Home Assistant answers', () => {
    const store = createStore({defaultTimeZone: 'America/Toronto', resolve: resolveConfig});
    expect(headerCapsules(store)).toEqual([]);
  });

  test('listen to the lights and the grid, and to nothing else of the house', () => {
    const ids = headerCapsuleIds(english);
    expect(ids).toContain('light.kitchen_island_1');
    expect(ids).not.toContain('climate.living_room');
  });
});
