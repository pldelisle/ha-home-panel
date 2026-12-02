// lampsOf, lampOf, lampTile and lampView (spec 44, Dashboards 5): the buttons of a room that has more than one, as the lamp tiles of the dashboard: what each switches, how it is worded and what a command acts on.
import {describe, expect, test} from 'vitest';
import {lampOf, lampTile, lampView, lampsOf} from '../../../../src/features/lights/lamp.ts';
import {readLights} from '../../../../src/features/lights/inputs.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {depsOf, fullHouse, readingOf, storeOf} from '../media/support.ts';

const {states, registries, names} = readingOf(fullHouse);
const {tiles} = readLights(states, registries, names, storeOf(fullHouse, FULL_CFG).config, null, 'tablet');
const {t} = depsOf(fullHouse, 'en');
const kitchen = tiles.find(tile => tile.key === 'kitchen')!;
const office = tiles.find(tile => tile.key === 'office')!;

describe('lampsOf', () => {
  test('a room of two buttons has a lamp for each, in the order of its buttons, with its short name', () => {
    const lamps = lampsOf(kitchen, states);
    expect(lamps.map(lamp => [lamp.id, lamp.tileKey, lamp.name])).toEqual([
      ['light.kitchen_island', 'kitchen', 'Island'],
      ['light.kitchen_sink', 'kitchen', 'Sink'],
    ]);
  });

  test('a group switches the members of its own that the room’s tile switches, and a loose light itself', () => {
    const lamps = lampsOf(kitchen, states);
    expect(lamps[0].ids.sort()).toEqual(['light.kitchen_island_1', 'light.kitchen_island_2']);
    expect(lamps[1].ids).toEqual(['light.kitchen_sink_1']);
  });

  test('a room of one button has no lamp: its tile is the room’s own', () => {
    expect(lampsOf(office, states)).toEqual([]);
  });

  test('a button without a short name is named by its id', () => {
    const [first] = lampsOf({...kitchen, labels: ['', 'Sink']}, states);
    expect(first.name).toBe('light.kitchen_island');
  });
});

describe('lampOf', () => {
  test('finds the lamp of a button in the room that has it, and none for a button no room has', () => {
    const found = lampOf(tiles, 'light.kitchen_sink', states);
    expect(found?.tile.key).toBe('kitchen');
    expect(found?.lamp.name).toBe('Sink');
    expect(lampOf(tiles, 'light.attic', states)).toBeUndefined();
    expect(lampOf(tiles, 'light.office_1', states)).toBeUndefined();
  });
});

describe('lampTile', () => {
  test('is the lamp’s own lights with the room’s switch and mode, and no partner', () => {
    const {lamp} = lampOf(tiles, 'light.kitchen_island', states)!;
    const command = lampTile(kitchen, lamp, states);
    expect(command).toMatchObject({
      key: 'light.kitchen_island',
      ids: lamp.ids,
      al: kitchen.al,
      mode: kitchen.mode,
      link: null,
    });
    expect(command.state.on).toEqual(lamp.ids.filter(id => states[id].state === 'on'));
  });
});

describe('lampView', () => {
  test('a lit lamp: its name over the room, its brightness and the bulb that switches it', () => {
    const {lamp} = lampOf(tiles, 'light.kitchen_island', states)!;
    expect(lampView(kitchen, lamp, states, t)).toMatchObject({
      key: 'light.kitchen_island',
      name: 'Island',
      kind: 'Lights · Kitchen',
      state: '59%',
      level: 0.59,
      object: 'lamp',
      bulbLabel: 'Island lights',
      on: true,
      available: true,
      linkedWith: null,
      pair: null,
    });
  });

  test('a lamp that is off says so, with no level', () => {
    const {lamp} = lampOf(tiles, 'light.kitchen_sink', states)!;
    expect(lampView(kitchen, lamp, states, t)).toMatchObject({state: 'Off', level: 0, on: false});
  });

  test('a lamp whose lights are unavailable says so', () => {
    const {lamp} = lampOf(tiles, 'light.kitchen_sink', states)!;
    const gone = {...states, 'light.kitchen_sink_1': {...states['light.kitchen_sink_1'], state: 'unavailable'}};
    expect(lampView(kitchen, lamp, gone, t)).toMatchObject({state: 'Unavailable', available: false, on: false});
  });
});
