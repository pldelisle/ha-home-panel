// The `pins` setting (spec 31, B14): read like the other keys, one block or a list, resolved to a typed shape; a bad entry is dropped and reported, the good ones stay.
// Expected values are literals, and every message is read in English and in French.
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {describe, expect, test} from 'vitest';
import {checkConfig, resolveConfig} from '../../src/core/config.ts';
import {createMessages} from '../../src/core/i18n/messages.ts';

const say = (language: string, key: Parameters<ReturnType<typeof createMessages>['t']>[0], values = {}) =>
  createMessages({language, tag: language}).t(key, values);

describe('what resolveConfig gives', () => {
  test('no pins without the block', () => {
    expect(resolveConfig({}).pins).toEqual([]);
    expect(resolveConfig(null).pins).toEqual([]);
  });

  test('each pin with the room, the name and the icon it gave, null for what it left out', () => {
    expect(
      resolveConfig({
        pins: [
          {entity: 'sensor.office_co2', room: 'office', name: 'Office air', icon: 'aq'},
          {entity: 'sensor.freezer'},
        ],
      }).pins,
    ).toEqual([
      {entity: 'sensor.office_co2', room: 'office', name: 'Office air', icon: 'aq'},
      {entity: 'sensor.freezer', room: null, name: null, icon: null},
    ]);
  });

  test('one block is a list of one, as the other lists are', () => {
    expect(resolveConfig({pins: {entity: 'sensor.a'}}).pins).toEqual([
      {entity: 'sensor.a', room: null, name: null, icon: null},
    ]);
  });

  test('a room, a name and an icon of spaces or nothing are left out, and the others are trimmed', () => {
    expect(
      resolveConfig({
        pins: [
          {entity: 'sensor.a', room: '  ', name: '', icon: ' '},
          {entity: 'sensor.b', room: ' hall ', name: ' B '},
        ],
      }).pins,
    ).toEqual([
      {entity: 'sensor.a', room: null, name: null, icon: null},
      {entity: 'sensor.b', room: 'hall', name: 'B', icon: null},
    ]);
  });
});

describe('what is wrong with a pin', () => {
  test('a good config has no problem, and the example’s pins are good', () => {
    expect(checkConfig({pins: [{entity: 'sensor.a', room: 'hall', name: 'A', icon: 'bolt'}]})).toEqual([]);
    const example = parse(readFileSync('examples/configuration.yaml', 'utf8')) as {
      panel_custom: {config: {pins: unknown[]}}[];
    };
    const {pins} = resolveConfig(example.panel_custom[0].config);
    expect(pins.map(pin => pin.entity)).toEqual([
      'sensor.office_co2',
      'sensor.garage_freezer_temperature',
      'sensor.house_power',
    ]);
  });

  test('an entity that is not a sensor is named where it is written, in a list and in one block', () => {
    expect(checkConfig({pins: [{entity: 'sensor.a'}, {entity: 'light.kitchen'}]})).toEqual([
      {path: 'pins[1].entity', key: 'config.pinNotSensor', values: {path: 'pins[1].entity', got: 'light.kitchen'}},
    ]);
    expect(checkConfig({pins: {entity: 'sensor.'}})).toEqual([
      {path: 'pins.entity', key: 'config.pinNotSensor', values: {path: 'pins.entity', got: 'sensor.'}},
    ]);
  });

  test('a pin with no entity, a misspelled key and values of the wrong type are reported', () => {
    expect(checkConfig({pins: [{room: 'hall'}]})).toEqual([
      {path: 'pins[0]', key: 'config.missingKey', values: {path: 'pins[0]', missing: 'entity'}},
    ]);
    expect(checkConfig({pins: [{entity: 'sensor.a', rooms: 'hall'}]})).toEqual([
      {path: 'pins[0].rooms', key: 'config.unknownKeyHint', values: {path: 'pins[0].rooms', hint: 'room'}},
    ]);
    expect(
      checkConfig({pins: [{entity: 'sensor.a', name: 5, icon: true}]}).map(p => [p.path, p.key, p.values.got]),
    ).toEqual([
      ['pins[0].name', 'config.wrongType', 'number'],
      ['pins[0].icon', 'config.wrongType', 'yesno'],
    ]);
    expect(checkConfig({pins: ['sensor.a']}).map(p => [p.path, p.key, p.values.got])).toEqual([
      ['pins[0]', 'config.wrongType', 'text'],
    ]);
    expect(checkConfig({pins: 'sensor.a'}).map(p => [p.path, p.key])).toEqual([['pins', 'config.wrongType']]);
  });

  test('a bad entry is dropped and the others stay; a bad value costs only itself', () => {
    const {pins} = resolveConfig({
      pins: [
        {entity: 'sensor.a', name: 'A'},
        {entity: 'switch.b'},
        {name: 'no entity'},
        'sensor.c',
        {entity: 'sensor.d', name: 4},
      ],
    });
    expect(pins.map(pin => [pin.entity, pin.name])).toEqual([
      ['sensor.a', 'A'],
      ['sensor.d', null],
    ]);
  });

  test('the message names the place and the id, in both languages', () => {
    const [problem] = checkConfig({pins: [{entity: 'light.kitchen'}]});
    expect(say('en', problem.key, problem.values)).toBe(
      'pins[0].entity: light.kitchen is not a sensor. The id of a pinned sensor starts with sensor.',
    );
    expect(say('fr', problem.key, problem.values)).toBe(
      "pins[0].entity : light.kitchen n'est pas un capteur. L'identifiant d'une entité épinglée commence par sensor.",
    );
  });
});
