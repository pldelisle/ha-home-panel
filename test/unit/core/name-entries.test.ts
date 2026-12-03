// The names option as House settings edits it (src/core/name-entries.ts, spec 42, Install 13): a table per language, a row per thing renamed in it; a row of one language never touches the
// thing's name in the other, a thing with no name left goes, and the things a row may rename are the house's areas, devices and entities under the names Home Assistant gives them.
import {describe, expect, test} from 'vitest';
import {checkConfig} from '../../../src/core/config.ts';
import {
  NAME_LANGUAGES,
  nameRows,
  nameTargets,
  removeName,
  renameThing,
  setName,
} from '../../../src/core/name-entries.ts';
import type {HassEntities} from '../../../src/core/hass.ts';

const NAMES = {
  'Lampe du salon': {en: 'Living room lamp'},
  'light.kitchen_island': {en: 'Island', fr: 'Îlot'},
  'climate.office': {fr: 'Bureau'},
};

describe('nameRows', () => {
  test('the languages are the panel’s, English first', () => {
    expect(NAME_LANGUAGES).toStrictEqual(['en', 'fr']);
  });

  test('a row for each thing named in the language, in the order the option holds them', () => {
    expect(nameRows(NAMES, 'en')).toStrictEqual([
      {key: 'Lampe du salon', name: 'Living room lamp'},
      {key: 'light.kitchen_island', name: 'Island'},
    ]);
    expect(nameRows(NAMES, 'fr')).toStrictEqual([
      {key: 'light.kitchen_island', name: 'Îlot'},
      {key: 'climate.office', name: 'Bureau'},
    ]);
  });

  test('nothing, a mistake or a name that is not a text is no row', () => {
    expect(nameRows(undefined, 'en')).toStrictEqual([]);
    expect(nameRows(['x'], 'en')).toStrictEqual([]);
    expect(nameRows({a: 'b', c: {en: 3}, d: {fr: 'D'}}, 'en')).toStrictEqual([]);
  });
});

describe('the edits', () => {
  test('a name set is set in its language alone, and a new thing goes at the end', () => {
    expect(setName(NAMES, 'fr', 'Lampe du salon', 'Lampe')).toStrictEqual({
      ...NAMES,
      'Lampe du salon': {en: 'Living room lamp', fr: 'Lampe'},
    });
    const added = setName(NAMES, 'en', 'office', 'Study');
    expect(Object.keys(added).at(-1)).toBe('office');
    expect(added.office).toStrictEqual({en: 'Study'});
    expect(setName(undefined, 'en', 'office', '')).toStrictEqual({office: {en: ''}});
    // the option given is never changed
    expect(NAMES['Lampe du salon']).toStrictEqual({en: 'Living room lamp'});
  });

  test('a name removed leaves the other language, and a thing with none left goes; the option with none left is nothing', () => {
    expect(removeName(NAMES, 'en', 'light.kitchen_island')).toStrictEqual({
      ...NAMES,
      'light.kitchen_island': {fr: 'Îlot'},
    });
    expect(removeName(NAMES, 'en', 'Lampe du salon')).toStrictEqual({
      'light.kitchen_island': {en: 'Island', fr: 'Îlot'},
      'climate.office': {fr: 'Bureau'},
    });
    expect(removeName({a: {en: 'A'}}, 'en', 'a')).toBeUndefined();
    // a thing that is not a block, or not there, has nothing to remove
    expect(removeName({a: 'A'}, 'en', 'a')).toBeUndefined();
    expect(removeName(NAMES, 'fr', 'nothing')).toStrictEqual(NAMES);
  });

  test('a row moved to another thing takes its name along and leaves the other language where it was', () => {
    expect(renameThing(NAMES, 'en', 'light.kitchen_island', 'light.kitchen_sink')).toStrictEqual({
      'Lampe du salon': {en: 'Living room lamp'},
      'light.kitchen_island': {fr: 'Îlot'},
      'climate.office': {fr: 'Bureau'},
      'light.kitchen_sink': {en: 'Island'},
    });
    // to a thing that already has a name in the language, to the same thing, to nothing, or from a thing with no name: nothing changes
    expect(renameThing(NAMES, 'en', 'light.kitchen_island', 'Lampe du salon')).toBe(NAMES);
    expect(renameThing(NAMES, 'en', 'light.kitchen_island', 'light.kitchen_island')).toBe(NAMES);
    expect(renameThing(NAMES, 'en', 'light.kitchen_island', '')).toBe(NAMES);
    expect(renameThing(NAMES, 'en', 'climate.office', 'office')).toBe(NAMES);
  });

  test('what the edits write is a names option the config reads with no problem', () => {
    const edited = renameThing(
      setName(removeName(NAMES, 'fr', 'climate.office'), 'fr', 'office', 'Bureau'),
      'en',
      'Lampe du salon',
      'light.lamp',
    );
    expect(checkConfig({names: edited})).toStrictEqual([]);
  });
});

describe('nameTargets', () => {
  const kinds = {area: 'Area', device: 'Device'};
  const states = {
    'light.lamp': {entity_id: 'light.lamp', state: 'on', attributes: {friendly_name: 'Lamp'}},
    'sensor.bare': {entity_id: 'sensor.bare', state: '1', attributes: {}},
    'light.attic': {entity_id: 'light.attic', state: 'off', attributes: {friendly_name: 'Attic light'}},
  } as unknown as HassEntities;
  const areas = {
    office: {area_id: 'office', name: 'Office'},
    attic: {area_id: 'attic', name: ''},
  };
  const devices = {
    d1: {id: 'd1', name: 'Hue bridge', name_by_user: 'Bridge'},
    d2: {id: 'd2', name: 'Air purifier'},
    d3: {id: 'd3', name: null},
  };
  const entityArea = (id: string) => ({'light.lamp': 'office', 'light.attic': 'nowhere'})[id] ?? '';

  test('the areas, then the devices, then the entities, each by the name Home Assistant gives it', () => {
    expect(nameTargets(states, areas, devices, entityArea, kinds)).toStrictEqual([
      {id: 'attic', name: 'attic', room: 'Area'},
      {id: 'office', name: 'Office', room: 'Area'},
      {id: 'd2', name: 'Air purifier', room: 'Device'},
      {id: 'd1', name: 'Bridge', room: 'Device'},
      {id: 'light.attic', name: 'Attic light', room: 'nowhere'},
      {id: 'light.lamp', name: 'Lamp', room: 'Office'},
      {id: 'sensor.bare', name: 'sensor.bare', room: ''},
    ]);
  });

  test('two things of the same name are in the order of their keys', () => {
    const twins = {
      'light.b': {entity_id: 'light.b', state: 'on', attributes: {friendly_name: 'Lamp'}},
      'light.a': {entity_id: 'light.a', state: 'on', attributes: {friendly_name: 'Lamp'}},
    } as unknown as HassEntities;
    expect(nameTargets(twins, undefined, undefined, () => '', kinds).map(t => t.id)).toStrictEqual([
      'light.a',
      'light.b',
    ]);
  });

  test('a house with no registries has its entities alone', () => {
    expect(nameTargets(states, undefined, undefined, () => '', kinds).map(t => t.id)).toStrictEqual([
      'light.attic',
      'light.lamp',
      'sensor.bare',
    ]);
  });
});
