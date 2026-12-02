// pinSpecOf (src/devices/pins.ts): the pin a sensor item draws (spec 40): the config's pin for the sensor (Home's before a room's), else a plain one.
import {describe, expect, test} from 'vitest';
import {pinSpecOf} from '../../../src/devices/pins.ts';

const pins = [
  {entity: 'sensor.house_power', room: null, name: 'Grid', icon: null},
  {entity: 'sensor.tank', room: 'office', name: 'Tank', icon: 'bolt'},
  {entity: 'sensor.tank', room: null, name: 'Second', icon: null},
];

describe('pinSpecOf', () => {
  test('is the pin of the config for the sensor, with its name, its room and its icon', () => {
    expect(pinSpecOf(pins, 'sensor.house_power')).toEqual(pins[0]);
    expect(pinSpecOf([pins[1]], 'sensor.tank')).toEqual(pins[1]);
  });

  test('is the pin of Home when the sensor is pinned to a room and to Home: the page is Home’s', () => {
    expect(pinSpecOf(pins, 'sensor.tank')).toEqual(pins[2]);
    expect(pinSpecOf([...pins].reverse(), 'sensor.tank')).toEqual(pins[2]);
  });

  test('is a plain pin for a sensor the config does not pin: no name, no room, no icon', () => {
    expect(pinSpecOf(pins, 'sensor.other')).toEqual({entity: 'sensor.other', room: null, name: null, icon: null});
    expect(pinSpecOf([], 'sensor.other')).toEqual({entity: 'sensor.other', room: null, name: null, icon: null});
  });
});
