// `discovery(env)`: what the panel found by itself and what it has no source for, from the feature registry, on the full and the bare test house, in English and French.
import {describe, expect, test} from 'vitest';
import * as bare from '../../houses/bare.mjs';
import {FULL_CFG} from '../../e2e/houses.ts';
import {fakeHass, type FakeHass} from '../fake-hass.ts';
import {fullHouse, storeOf} from '../features/media/support.ts';
import {discovery} from '../../../src/shell/discovery.ts';
import {FEATURES} from '../../../src/shell/features.ts';
import type {FeatureDescriptor, FeatureEnv} from '../../../src/ui/feature.ts';

const inLanguage = (hass: FakeHass, language: string) => ({...hass, locale: {...hass.locale, language}}) as FakeHass;
const envOf = (hass: FakeHass, config: object = {}, features: readonly FeatureDescriptor[] = FEATURES): FeatureEnv => ({
  store: storeOf(hass, config),
  sheetOpen: () => false,
  sheetDetail: () => undefined,
  room: null,
  rooms: [],
  roomCards: false,
  features,
});
const words = (lines: readonly {text: string}[]) => lines.map(line => line.text);
const bareHouse = fakeHass.fromHouse(bare);

describe('discovery on the full house', () => {
  test('says what it found, with a count where one makes sense', () => {
    const {found} = discovery(envOf(fullHouse, FULL_CFG));
    expect(words(found)).toEqual([
      '5 lights in 3 rooms',
      '4 thermostats',
      'The weather',
      'A car',
      'The grid power sensor',
      'A monthly review of your electricity',
      '1 air purifier',
      '2 media players',
      '8 security devices',
      'A network with 3 access points',
      '3 automations',
    ]);
  });

  test('has nothing missing that has a place to be set up', () => {
    expect(discovery(envOf(fullHouse, FULL_CFG)).missing).toEqual([]);
  });

  test('says it in French', () => {
    const {found} = discovery(envOf(inLanguage(fullHouse, 'fr'), FULL_CFG));
    expect(words(found).slice(0, 4)).toEqual(['5 lumières dans 3 pièces', '4 thermostats', 'La météo', 'Une voiture']);
  });
});

describe('discovery on the bare house', () => {
  test('finds the light and the weather, and no more', () => {
    expect(words(discovery(envOf(bareHouse)).found)).toEqual(['1 light in 1 room', 'The weather']);
  });

  test('names each subject it has no source for, with the field that would enable it', () => {
    const {missing} = discovery(envOf(bareHouse));
    expect(missing.map(line => [line.key, line.at])).toEqual([
      ['climate', 'rooms'],
      ['car', null],
      ['energy', 'entities.grid_power'],
      ['review', null],
      ['air', null],
      ['media', null],
      ['cams', null],
      ['auto', null],
    ]);
    expect(words(missing).slice(0, 4)).toEqual([
      'Climate: no thermostat set up yet',
      'Car: needs the FordPass integration',
      'Energy: needs the grid power sensor',
      'Review: needs the grid in the Energy dashboard of Home Assistant',
    ]);
  });

  test('says it in French', () => {
    const {found, missing} = discovery(envOf(inLanguage(bareHouse, 'fr')));
    expect(words(found)).toEqual(['1 lumière dans 1 pièce', 'La météo']);
    expect(words(missing).slice(0, 3)).toEqual([
      'Climat : aucun thermostat configuré pour l’instant',
      'Voiture : nécessite l’intégration FordPass',
      'Énergie : nécessite le capteur de puissance du réseau',
    ]);
  });
});

describe('discovery from the registry', () => {
  const some = (patch: Partial<FeatureDescriptor>): FeatureDescriptor => ({
    ...FEATURES.find(f => f.key === 'weather')!,
    ...patch,
  });

  test('words a subject with no reader of its own, whose tab is shown, as its title', () => {
    const plain = some({found: undefined, available: undefined});
    expect(words(discovery(envOf(bareHouse, {}, [plain])).found)).toEqual(['Weather']);
  });

  test('puts a subject whose tab is hidden among the missing', () => {
    const hidden = some({found: undefined, available: () => false});
    expect(discovery(envOf(bareHouse, {}, [hidden])).missing.map(line => line.key)).toEqual(['weather']);
  });

  test('leaves Home and Devices out: they have no source to find', () => {
    const home = FEATURES.find(f => f.key === 'home')!;
    const devices = FEATURES.find(f => f.key === 'devices')!;
    expect(discovery(envOf(bareHouse, {}, [home, devices]))).toEqual({found: [], missing: []});
  });

  test('says nothing before Home Assistant has answered', () => {
    const env = {...envOf(bareHouse), store: {...envOf(bareHouse).store, hass: null}} as FeatureEnv;
    expect(discovery(env)).toEqual({found: [], missing: []});
  });
});
