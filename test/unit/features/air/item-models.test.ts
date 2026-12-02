// metricTileModel, pollenTileModel and outsideCardModel: what the Air dashboard's reading tiles, pollen tiles and outside card say to the kit's device tile and chart card. Table tests over the test house and literal rooms, no DOM.
import {describe, expect, test} from 'vitest';
import {readAir} from '../../../../src/features/air/inputs.ts';
import {
  metricTileModel,
  outsideCardModel,
  pollenTileModel,
  pollenTone,
} from '../../../../src/features/air/item-models.ts';
import {airModel, type AirViewModel} from '../../../../src/features/air/model.ts';
import {tileView} from '../../../../src/ui/device-tile-view.ts';
import {depsOf, fullHouse, readingOf, type Language} from '../media/support.ts';

const unheld = <T>(_key: string, current: T): T => current;

const detailOf = (language: Language = 'en') => {
  const {states, registries, names, store} = readingOf(fullHouse);
  const {t, fmt} = depsOf(fullHouse, language);
  const inputs = readAir(states, registries, names, store.config);
  return {inputs, t, vm: airModel(inputs, {now: 0, t, fmt, overlay: unheld})};
};
const {inputs, t, vm} = detailOf();
const office = vm.detail.rooms[0];
const tile = (metric: string) => office.tiles.find(candidate => candidate.metric === metric)!;

describe('a reading’s tile', () => {
  test('PM2.5 in the test house is high: the warning’s tone, lit, the room as the kind line, a button', () => {
    expect(metricTileModel(tile('pm2_5'), office)).toEqual({
      kind: 'Office',
      name: 'PM2.5',
      state: '20 µg/m³',
      tone: 'warn',
      active: true,
      icon: 'aq',
      acts: true,
      hint: 'Opens its history',
    });
  });

  test('a reading that is good wears the air tone and is at rest; humidity has its own icon and its percent sign has no space', () => {
    expect(metricTileModel(tile('co2'), office)).toMatchObject({state: '640 ppm', tone: 'air', active: false});
    expect(metricTileModel(tile('humidity'), office)).toMatchObject({state: '38%', icon: 'hum', tone: 'air'});
  });

  test('in a poor room a high reading is the alarm’s', () => {
    expect(metricTileModel(tile('pm2_5'), {...office, tone: 2})).toMatchObject({tone: 'bad', active: true});
  });

  test('a reading with no value says so, and has no unit to write', () => {
    const none = {...tile('co2'), value: 'No reading', unit: '', missing: true as const};
    expect(metricTileModel(none, office).state).toBe('No reading');
    expect(metricTileModel({...tile('co2'), unit: ''}, office).state).toBe('640');
  });

  test('the tile reads as a button named by the reading and its figure', () => {
    const view = tileView(metricTileModel(tile('co2'), office), t);
    expect(view).toMatchObject({tappable: true, label: 'CO₂, 640 ppm'});
  });
});

describe('a pollen report’s tile', () => {
  const pollen = vm.detail.outside!.pollen!;

  test('a low report is the air’s, at rest, and opens the outside air’s sheet', () => {
    expect(pollenTileModel(pollen[0], 'low', {t})).toEqual({
      kind: 'Outside',
      name: 'Trees pollen',
      state: 'Low',
      tone: 'air',
      active: false,
      icon: 'wind',
      acts: true,
      hint: 'Opens its history',
    });
  });

  test('the tone follows the report: none, low and one the panel does not know are the air’s, moderate the warning’s, high and very high the alarm’s', () => {
    expect(['none', 'low', 'strange', null].map(pollenTone)).toEqual(['air', 'air', 'air', 'air']);
    expect(pollenTone('moderate')).toBe('warn');
    expect(['high', 'very high', 'very_high'].map(pollenTone)).toEqual(['bad', 'bad', 'bad']);
    expect(pollenTileModel(pollen[1], 'high', {t})).toMatchObject({tone: 'bad', active: true});
  });
});

describe('the outside card', () => {
  test('the test house: the station’s index as the figure, its level and the AQHI as the line', () => {
    expect(outsideCardModel(inputs, vm.detail.outside, {t})).toEqual({
      tone: 'air',
      name: 'Outside',
      figure: '42',
      unit: 'AQI',
      sub: 'Good · AQHI 2 · PM2.5 9.0 µg/m³ · station 6 km away',
      hint: 'Opens its history',
    });
  });

  test('a moderate outside is the warning’s tone, a poor one the alarm’s', () => {
    const outside = (tone: 1 | 2) => ({...vm.detail.outside!, tone});
    expect(outsideCardModel(inputs, outside(1), {t}).tone).toBe('warn');
    expect(outsideCardModel(inputs, outside(2), {t}).tone).toBe('bad');
  });

  test('a station that reads nothing has the words for it and no unit', () => {
    const missing: AirViewModel['detail']['outside'] = {
      ...vm.detail.outside!,
      reading: {label: 'AQI', value: 'No reading', unit: '', missing: true},
    };
    expect(outsideCardModel(inputs, missing, {t})).toMatchObject({figure: 'No reading', unit: ''});
  });

  test('the AQHI with no station is the figure on its own, in French the CAS', () => {
    expect(outsideCardModel({aqhi: 3}, null, {t})).toEqual({
      tone: 'air',
      name: 'Outside',
      figure: '3',
      unit: 'AQHI',
      sub: '',
      hint: 'Opens its history',
    });
    expect(outsideCardModel({aqhi: null}, null, {t})).toMatchObject({figure: 'No reading', unit: ''});
    expect(outsideCardModel({aqhi: 3}, null, {t: detailOf('fr').t})).toMatchObject({unit: 'CAS'});
  });
});
