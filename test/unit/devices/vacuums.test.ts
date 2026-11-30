// The vacuums' rules (spec 31, B7): which vacuums are read with their battery and error, what each tile says, and the sheet with only the
// controls the vacuum supports, in English and French.
import {describe, expect, test} from 'vitest';
import {
  readVacuums,
  shownState,
  stateWord,
  vacuumIds,
  vacuumSheet,
  vacuumTile,
  vacuumsInArea,
  type VacuumInputs,
} from '../../../src/devices/vacuums.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {entity, fakeHass} from '../fake-hass.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

const ALL = {start: true, pause: true, returnHome: true, locate: true, fanSpeed: true};
const vacuumOf = (state: string, more: Partial<VacuumInputs> = {}): VacuumInputs => ({
  id: 'vacuum.x',
  name: 'X',
  areaId: 'hall',
  state,
  available: state !== 'unavailable',
  battery: null,
  batteryId: null,
  error: null,
  fanSpeed: null,
  fanSpeeds: [],
  can: ALL,
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the kitchen’s vacuum cleaning, the office’s stopped on an error, with their battery, fan speeds and services', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const vacuums = readVacuums(fullHouse, store.config, store.names);
    expect(vacuums.map(v => [v.id, v.areaId, v.state, v.battery, v.error, v.fanSpeed])).toEqual([
      ['vacuum.kitchen_vacuum', 'kitchen', 'cleaning', 72, null, 'standard'],
      ['vacuum.office_vacuum', 'office', 'error', 31, 'Main brush stuck', 'standard'],
    ]);
    expect(vacuums[0].fanSpeeds).toEqual(['quiet', 'standard', 'max']);
    expect(vacuums[0].can).toEqual(ALL);
    expect(vacuumIds(vacuums)).toEqual(['vacuum.kitchen_vacuum', 'vacuum.office_vacuum']);
    expect(vacuumsInArea(vacuums, 'office').map(v => v.id)).toEqual(['vacuum.office_vacuum']);
  });

  test('with no battery_level, the device’s battery sensor; an old integration’s turn_on counts as Start', () => {
    const hass = fakeHass({
      states: {
        'vacuum.robo': entity('vacuum.robo', 'docked', {supported_features: 1, friendly_name: 'Robo'}),
        'sensor.robo_battery': entity('sensor.robo_battery', '55', {device_class: 'battery'}),
      },
      entities: {
        'vacuum.robo': {entity_id: 'vacuum.robo', device_id: 'd1'},
        'sensor.robo_battery': {entity_id: 'sensor.robo_battery', device_id: 'd1'},
      },
      devices: {d1: {id: 'd1', area_id: 'hall', name: 'Robo'}},
      areas: {hall: {area_id: 'hall', name: 'Hall'}},
    });
    const store = storeOf(hass, {});
    const [robo] = readVacuums(hass, store.config, store.names);
    expect([robo.battery, robo.batteryId, robo.can.start, robo.can.pause, robo.fanSpeeds]).toEqual([
      55,
      'sensor.robo_battery',
      true,
      false,
      [],
    ]);
    expect(vacuumIds([robo])).toEqual(['vacuum.robo', 'sensor.robo_battery']);
  });
});

describe('a tile', () => {
  // state, error, English, French, active, attention
  const TABLE: [string, string | null, string, string, boolean, boolean][] = [
    ['docked', null, 'Docked', 'À la base', false, false],
    ['cleaning', null, 'Cleaning', 'Nettoie', true, false],
    ['returning', null, 'Returning', 'Retourne à la base', true, false],
    ['paused', null, 'Paused', 'En pause', false, false],
    ['idle', null, 'Idle', 'Inactif', false, false],
    ['error', null, 'Error', 'Erreur', false, true],
    ['error', 'Main brush stuck', 'Error: Main brush stuck', 'Erreur : Main brush stuck', false, true],
    ['spot_cleaning', null, 'Spot cleaning', 'Spot cleaning', false, false],
  ];
  test.each(TABLE)('%s %s: %s / %s', (state, error, english, french, active, attention) => {
    const vacuum = vacuumOf(state, {error});
    const tile = vacuumTile(vacuum, none, en);
    expect(tile.model.state).toBe(english);
    expect(vacuumTile(vacuum, none, fr).model.state).toBe(french);
    expect([tile.model.active, tile.model.attention, tile.model.acts, tile.model.object]).toEqual([
      active,
      attention,
      true,
      'vacuum',
    ]);
  });

  test('the battery on the kind line; none without one; a tap opens the controls; unavailable does nothing', () => {
    expect(vacuumTile(vacuumOf('docked', {battery: 71.6}), none, fr).model.kind).toBe('Batterie 72 %');
    expect(vacuumTile(vacuumOf('docked'), none, en).model.kind).toBeUndefined();
    expect(vacuumTile(vacuumOf('docked'), none, en).model.hint).toBe('Opens the controls');
    const gone = vacuumTile(vacuumOf('unavailable'), none, en).model;
    expect([gone.acts, gone.unavailable]).toEqual([false, true]);
  });

  test('a held command shows at once', () => {
    const vacuum = vacuumOf('docked');
    const held = holding(deviceKeys.state(vacuum.id), 'cleaning');
    expect(shownState(vacuum, held)).toBe('cleaning');
    expect(vacuumTile(vacuum, held, en).model.state).toBe('Cleaning');
    expect(stateWord(vacuum, 'returning', en)).toBe('Returning');
  });
});

describe('the sheet', () => {
  const enabled = (state: string) =>
    vacuumSheet(vacuumOf(state), none, en).actions.map(a => [a.action, a.enabled] as [string, boolean]);

  test('Start, Pause, Return to the dock and Locate, each enabled when it would do something', () => {
    expect(vacuumSheet(vacuumOf('docked'), none, fr).actions.map(a => a.label)).toEqual([
      'Démarrer',
      'Pause',
      'Retour à la base',
      'Localiser',
    ]);
    expect(enabled('docked')).toEqual([
      ['start', true],
      ['pause', false],
      ['returnHome', false],
      ['locate', true],
    ]);
    expect(enabled('cleaning')).toEqual([
      ['start', false],
      ['pause', true],
      ['returnHome', true],
      ['locate', true],
    ]);
    expect(enabled('returning')).toEqual([
      ['start', true],
      ['pause', true],
      ['returnHome', false],
      ['locate', true],
    ]);
    expect(enabled('error')).toEqual([
      ['start', true],
      ['pause', false],
      ['returnHome', true],
      ['locate', true],
    ]);
  });

  test('the fan speeds in Home Assistant’s words, the held one chosen, and the battery line', () => {
    const vacuum = vacuumOf('cleaning', {fanSpeed: 'standard', fanSpeeds: ['quiet', 'max_plus'], battery: 72});
    const sheet = vacuumSheet(vacuum, holding(deviceKeys.fanSpeed(vacuum.id), 'max_plus'), en);
    expect(sheet.fanSpeed).toEqual({
      label: 'Suction',
      value: 'max_plus',
      options: [
        {value: 'quiet', label: 'Quiet'},
        {value: 'max_plus', label: 'Max plus'},
      ],
    });
    expect([sheet.heading, sheet.state, sheet.battery]).toEqual(['X', 'Cleaning', 'Battery 72%']);
  });

  test('only what it supports: no service, no button; no list, no fan speed; unavailable says so and offers nothing', () => {
    const bare = vacuumOf('docked', {
      fanSpeeds: ['quiet'],
      can: {start: true, pause: false, returnHome: false, locate: false, fanSpeed: false},
    });
    const sheet = vacuumSheet(bare, none, en);
    expect([sheet.actions.map(a => a.action), sheet.fanSpeed, sheet.battery]).toEqual([['start'], null, null]);
    expect(vacuumSheet(vacuumOf('docked'), none, en).fanSpeed).toBeNull();
    const gone = vacuumSheet(vacuumOf('unavailable'), none, en);
    expect([gone.state, gone.actions.every(a => !a.enabled)]).toEqual(['Unavailable', true]);
  });
});
