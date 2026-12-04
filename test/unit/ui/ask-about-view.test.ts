// What Ask about may offer (src/ui/ask-about-view.ts, spec 36): the button and the long press are drawn only for a house with Ask, an entity, and one the owner did not exclude; the event names what
// the surface shows, and the kind and the range only when it gives them.
import {describe, expect, test} from 'vitest';
import {TABS_BESIDE_ASK, askAboutDetail, canAskAbout} from '../../../src/ui/ask-about-view.ts';

describe('canAskAbout', () => {
  const on = {enabled: true, excluded: new Set(['sensor.garage_temperature'])};

  test('a house with Ask, an entity the owner did not exclude: yes', () => {
    expect(canAskAbout(on, 'sensor.office_temperature')).toBe(true);
  });

  test('an excluded entity, no entity, Ask switched off or no context yet: no', () => {
    expect(canAskAbout(on, 'sensor.garage_temperature')).toBe(false);
    expect(canAskAbout(on, null)).toBe(false);
    expect(canAskAbout(on, undefined)).toBe(false);
    expect(canAskAbout(on, '')).toBe(false);
    expect(canAskAbout({...on, enabled: false}, 'sensor.office_temperature')).toBe(false);
    expect(canAskAbout(undefined, 'sensor.office_temperature')).toBe(false);
  });
});

describe('askAboutDetail', () => {
  test('names the entity and its name, and the kind and the range when the surface gives them', () => {
    expect(askAboutDetail('sensor.charger_power', 'Car charging energy', 'meter', 'month')).toEqual({
      entity: 'sensor.charger_power',
      name: 'Car charging energy',
      kind: 'meter',
      range: 'month',
    });
    expect(askAboutDetail('binary_sensor.front_door', 'Front door', null, null)).toEqual({
      entity: 'binary_sensor.front_door',
      name: 'Front door',
    });
    expect(askAboutDetail('sensor.office_temperature', 'Office')).toEqual({
      entity: 'sensor.office_temperature',
      name: 'Office',
    });
  });
});

test("the tabs beside the button leave it the button's width and the head's gap", () => {
  expect(TABS_BESIDE_ASK).toBe('--hp-range-width: calc(100% - 60px)');
});
