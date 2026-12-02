// pinSpecOf (src/devices/pins.ts): the pin a sensor item draws (spec 40): the config's pin for the sensor, else a plain one.
import {describe, expect, test} from 'vitest';
import {pinSpecOf} from '../../../src/devices/pins.ts';

const pins = [
  {entity: 'sensor.house_power', room: null, name: 'Grid', icon: null},
  {entity: 'sensor.tank', room: 'office', name: 'Tank', icon: 'bolt'},
  {entity: 'sensor.tank', room: null, name: 'Second', icon: null},
];

describe('pinSpecOf', () => {
  test('is the first pin of the config for the sensor, with its name, its room and its icon', () => {
    expect(pinSpecOf(pins, 'sensor.house_power')).toEqual(pins[0]);
    expect(pinSpecOf(pins, 'sensor.tank')).toEqual(pins[1]);
  });

  test('is a plain pin for a sensor the config does not pin: no name, no room, no icon', () => {
    expect(pinSpecOf(pins, 'sensor.other')).toEqual({entity: 'sensor.other', room: null, name: null, icon: null});
    expect(pinSpecOf([], 'sensor.other')).toEqual({entity: 'sensor.other', room: null, name: null, icon: null});
  });
});
