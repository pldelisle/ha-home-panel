// heatPumpName: a house's only heat pump is "Heat pump"; one of several is the name the house gave it, its area's when no other sits there, else Home Assistant's own.
import {describe, expect, test} from 'vitest';
import {heatPumpName, type HeatPumpNameInputs} from '../../../src/core/i18n/heat-pump-name.ts';
import {houseOf, storeOf, type Player} from '../features/media/support.ts';

const unit = (id: string, friendlyName: string, areaId = ''): HeatPumpNameInputs => ({id, friendlyName, areaId});
const WALL = unit('climate.wall', 'Wall unit', 'living_room');
const ATTIC = unit('climate.attic', 'Attic unit', 'attic');

/** The names of these units, in a house that has them and the two areas. */
const namesOf = (units: HeatPumpNameInputs[], config: object = {}, language = 'en') => {
  const players = units.map((u): Player => [u.id, 'heat', u.friendlyName ? {friendly_name: u.friendlyName} : {}]);
  const hass = houseOf(players, [], {living_room: 'Living room', attic: 'Attic'});
  const {names, t} = storeOf({...hass, locale: {language}}, config);
  return units.map(u => heatPumpName(u, units, {names, t}));
};

describe('heatPumpName', () => {
  test('the only one is "Heat pump", in both languages', () => {
    expect(namesOf([WALL])).toEqual(['Heat pump']);
    expect(namesOf([WALL], {}, 'fr')).toEqual(['Thermopompe']);
  });

  test('of several, each is its area’s, whose name follows the language', () => {
    expect(namesOf([WALL, ATTIC])).toEqual(['Living room heat pump', 'Attic heat pump']);
    expect(namesOf([WALL, ATTIC], {}, 'fr')[0]).toBe('Thermopompe (Salon)');
  });

  test('two in one area, one with no area, and one with no name at all, are what Home Assistant calls them', () => {
    expect(namesOf([WALL, {...ATTIC, areaId: 'living_room'}])).toEqual(['Wall unit', 'Attic unit']);
    expect(namesOf([WALL, {...ATTIC, areaId: ''}])).toEqual(['Living room heat pump', 'Attic unit']);
    expect(namesOf([WALL, unit('climate.other', '')])[1]).toBe('climate.other');
  });

  test('the name the house gave a unit wins over its area', () => {
    const names = {'climate.attic': {en: 'Upstairs heat pump', fr: 'Thermopompe de l’étage'}};
    expect(namesOf([WALL, ATTIC], {names})).toEqual(['Living room heat pump', 'Upstairs heat pump']);
    expect(namesOf([WALL, ATTIC], {names}, 'fr')[1]).toBe('Thermopompe de l’étage');
  });
});
