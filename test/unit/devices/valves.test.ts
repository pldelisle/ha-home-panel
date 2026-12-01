// The valves' rules (spec 31, B9): which valves are read, what each tile says, what a tap does (close at once, ask before opening), the question,
// and the sheet with only the controls the valve supports, in English and French.
import {describe, expect, test} from 'vitest';
import {
  asks,
  asksPosition,
  readValves,
  shownPosition,
  shownState,
  stateWord,
  valveIds,
  valveQuestion,
  valveSheet,
  valveTile,
  valvesInArea,
  type ValveInputs,
} from '../../../src/devices/valves.ts';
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

const valveOf = (state: string, more: Partial<ValveInputs> = {}): ValveInputs => ({
  id: 'valve.x',
  name: 'X',
  areaId: 'garage',
  state,
  available: state !== 'unavailable',
  position: null,
  can: {open: true, close: true, position: false},
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the garden valve, closed, with open and close and no position', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const valves = readValves(fullHouse, store.config, store.names);
    expect(valves.map(v => [v.id, v.areaId, v.state, v.position, v.can])).toEqual([
      ['valve.garden_valve', 'garage', 'closed', null, {open: true, close: true, position: false}],
    ]);
    expect(valveIds(valves)).toEqual(['valve.garden_valve']);
    expect(valvesInArea(valves, 'garage')).toHaveLength(1);
    expect(valvesInArea(valves, 'office')).toEqual([]);
  });

  test('a valve that reports a position and sets it', () => {
    const hass = fakeHass({
      states: {'valve.main': entity('valve.main', 'open', {current_position: 60, supported_features: 1 | 2 | 4})},
    });
    const store = storeOf(hass, {});
    const [main] = readValves(hass, store.config, store.names);
    expect([main.position, main.can]).toEqual([60, {open: true, close: true, position: true}]);
  });
});

describe('a tile', () => {
  // state, English, French, active, tap
  const TABLE: [string, string, string, boolean, string | null][] = [
    ['open', 'Open', 'Ouverte', true, 'close'],
    ['closed', 'Closed', 'Fermée', false, 'open'],
    ['opening', 'Opening', 'Ouverture', true, null],
    ['closing', 'Closing', 'Fermeture', false, null],
    ['stuck', 'Stuck', 'Stuck', false, null],
  ];
  test.each(TABLE)('%s: %s / %s', (state, english, french, active, tap) => {
    const valve = valveOf(state);
    const tile = valveTile(valve, none, en);
    expect(tile.model.state).toBe(english);
    expect(valveTile(valve, none, fr).model.state).toBe(french);
    expect([tile.model.active, tile.tap, tile.model.acts, tile.model.icon]).toEqual([
      active,
      tap,
      tap !== null,
      'drop',
    ]);
  });

  test('the kind line; the position as the level when the valve reports one', () => {
    expect(valveTile(valveOf('open'), none, en).model.kind).toBe('Valve');
    expect(valveTile(valveOf('open'), none, fr).model.kind).toBe('Vanne');
    expect(valveTile(valveOf('open'), none, en).model.level).toBeUndefined();
    expect(valveTile(valveOf('open', {position: 60}), none, en).model.level).toBe(0.6);
  });

  test('a tap does only what the valve has a service for; unavailable does nothing', () => {
    expect(valveTile(valveOf('closed', {can: {open: false, close: true, position: false}}), none, en).tap).toBeNull();
    expect(valveTile(valveOf('open', {can: {open: true, close: false, position: false}}), none, en).tap).toBeNull();
    const gone = valveTile(valveOf('unavailable'), none, en);
    expect([gone.tap, gone.model.acts, gone.model.unavailable]).toEqual([null, false, true]);
  });

  test('a held command shows as Opening or Closing until the valve agrees', () => {
    const closed = valveOf('closed', {position: 0});
    const held = holding(deviceKeys.state(closed.id), 'open');
    expect([shownState(closed, held), valveTile(closed, held, en).model.state]).toEqual(['opening', 'Opening']);
    expect(shownState(valveOf('open'), holding(deviceKeys.state('valve.x'), 'closed'))).toBe('closing');
    expect(shownState(closed, holding(deviceKeys.state(closed.id), 'jammed'))).toBe('closed');
    expect(shownState(closed, none)).toBe('closed');
    expect(shownPosition(closed, holding(deviceKeys.position(closed.id), 80))).toBe(80);
    expect(shownPosition(valveOf('closed'), holding(deviceKeys.position('valve.x'), 80))).toBeNull();
    expect(stateWord('closing', en)).toBe('Closing');
  });
});

describe('what asks', () => {
  test('a slide that opens a closed valve asks; one on an open valve, or to 0, does not', () => {
    const closed = valveOf('closed', {position: 0});
    expect(asksPosition(closed, none, 40)).toBe(true);
    expect(asksPosition(closed, none, 0)).toBe(false);
    expect(asksPosition(valveOf('open', {position: 60}), none, 30)).toBe(false);
    expect(asksPosition(valveOf('open', {position: 0}), none, 30)).toBe(true);
    expect(asksPosition(valveOf('open', {position: 0}), holding(deviceKeys.position('valve.x'), 30), 50)).toBe(false);
  });

  test('opening asks and closing does not (spec 31, “A sensitive action asks”)', () => {
    expect([asks('open'), asks('close')]).toEqual([true, false]);
  });

  test('the question names the valve and has the action as its button, in both languages', () => {
    expect(valveQuestion(valveOf('closed', {name: 'Garden valve'}), en)).toEqual({
      heading: 'Open Garden valve?',
      line: 'It stays open until you close it.',
      confirm: 'Open',
      cancel: 'Cancel',
    });
    expect(valveQuestion(valveOf('closed', {name: 'Vanne du jardin'}), fr)).toEqual({
      heading: 'Ouvrir Vanne du jardin ?',
      line: 'Elle reste ouverte jusqu’à ce que vous la fermiez.',
      confirm: 'Ouvrir',
      cancel: 'Annuler',
    });
  });
});

describe('the sheet', () => {
  const enabled = (state: string) =>
    valveSheet(valveOf(state), none, en).actions.map(a => [a.action, a.enabled] as [string, boolean]);

  test('Open and Close, each enabled when it would do something', () => {
    expect(valveSheet(valveOf('closed'), none, fr).actions.map(a => a.label)).toEqual(['Ouvrir', 'Fermer']);
    expect(enabled('closed')).toEqual([
      ['open', true],
      ['close', false],
    ]);
    expect(enabled('open')).toEqual([
      ['open', false],
      ['close', true],
    ]);
    expect(enabled('opening')).toEqual([
      ['open', false],
      ['close', false],
    ]);
  });

  test('the position slider when the valve sets one, from its report, else from its state', () => {
    const can = {open: true, close: true, position: true};
    expect(valveSheet(valveOf('open', {can, position: 60}), none, en).position).toEqual({
      label: 'Position',
      value: 60,
      text: '60%',
      enabled: true,
    });
    expect(valveSheet(valveOf('open', {can}), none, en).position?.value).toBe(100);
    expect(valveSheet(valveOf('closed', {can}), none, en).position?.value).toBe(0);
    expect(
      valveSheet(valveOf('open', {can, position: 60}), holding(deviceKeys.position('valve.x'), 25.4), en).position
        ?.value,
    ).toBe(25);
    expect(valveSheet(valveOf('open', {can, position: 60}), none, fr).position?.text).toBe('60 %');
    expect(valveSheet(valveOf('open'), none, en).position).toBeNull();
  });

  test('only what it supports; unavailable says so and offers nothing', () => {
    const only = valveSheet(valveOf('closed', {can: {open: true, close: false, position: false}}), none, en);
    expect(only.actions.map(a => a.action)).toEqual(['open']);
    const gone = valveSheet(valveOf('unavailable', {can: {open: true, close: true, position: true}}), none, en);
    expect([gone.state, gone.actions.every(a => !a.enabled), gone.position?.enabled]).toEqual([
      'Unavailable',
      true,
      false,
    ]);
    expect(valveSheet(valveOf('open'), none, en).state).toBe('Open');
    expect(valveSheet(valveOf('open'), none, en).heading).toBe('X');
  });
});
