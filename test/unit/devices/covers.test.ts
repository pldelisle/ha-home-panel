// The covers' rules (spec 31, B5): which covers are read, what each tile says and does per device class, what asks first, and the sheet, in English and French.
import {describe, expect, test} from 'vitest';
import {
  asks,
  asksPosition,
  coverIds,
  coverQuestion,
  coverSheet,
  coverTile,
  coversInArea,
  familyOf,
  gatedCovers,
  readCovers,
  shownState,
  stateWord,
  type CoverInputs,
} from '../../../src/devices/covers.ts';
import {deviceKeys} from '../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../e2e/houses.ts';
import {depsOf, fullHouse, storeOf} from '../features/media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (key: string, value: unknown): Overlay =>
  (k, current) =>
    k === key ? (value as typeof current) : current;

const ALL = {open: true, close: true, stop: true, position: true, tilt: false};
const coverOf = (deviceClass: string | null, state: string, more: Partial<CoverInputs> = {}): CoverInputs => ({
  id: 'cover.x',
  name: 'X',
  areaId: 'hall',
  deviceClass,
  state,
  available: state !== 'unavailable',
  position: null,
  tilt: null,
  can: ALL,
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the garage door, the two blinds, with their class, position, tilt and services', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const covers = readCovers(fullHouse, store.config, store.names);
    expect(covers.map(c => [c.id, c.deviceClass, c.areaId, c.state, c.position, c.tilt])).toEqual([
      ['cover.garage_door', 'garage', 'garage', 'closed', null, null],
      ['cover.living_room_blind', 'blind', 'living_room', 'open', 40, null],
      ['cover.bedroom_blind', 'blind', 'bedroom', 'closed', 0, 50],
    ]);
    expect(covers[0].can).toEqual({open: true, close: true, stop: true, position: false, tilt: false});
    expect(covers[2].can).toEqual({open: true, close: true, stop: true, position: true, tilt: true});
    expect(gatedCovers(covers).map(c => c.id)).toEqual(['cover.garage_door']);
    expect(coversInArea(covers, 'bedroom').map(c => c.id)).toEqual(['cover.bedroom_blind']);
    expect(coverIds(covers)).toHaveLength(3);
  });
});

describe('the device class', () => {
  test.each([
    ['garage', 'gated'],
    ['gate', 'gated'],
    ['blind', 'sliding'],
    ['shade', 'sliding'],
    ['curtain', 'sliding'],
    ['shutter', 'sliding'],
    ['awning', 'sliding'],
    ['door', 'plain'],
    ['window', 'plain'],
    [null, 'plain'],
  ])('%s is %s', (deviceClass, family) => {
    expect(familyOf(deviceClass)).toBe(family);
  });
});

describe('a tile', () => {
  // class, state, position, English, French, tap, active, slide, object
  const TABLE: [string | null, string, number | null, string, string, string | null, boolean, boolean, string][] = [
    ['garage', 'closed', null, 'Closed', 'Fermée', 'open', false, false, 'garage'],
    ['garage', 'open', null, 'Open', 'Ouverte', 'close', true, false, 'garage'],
    ['garage', 'opening', null, 'Opening', 'Ouverture', 'stop', true, false, 'garage'],
    ['garage', 'closing', null, 'Closing', 'Fermeture', 'stop', false, false, 'garage'],
    ['blind', 'open', 40, '40% open', 'Ouvert à 40 %', 'close', true, true, 'blind'],
    ['blind', 'open', 100, 'Open', 'Ouvert', 'close', true, true, 'blind'],
    ['blind', 'closed', 0, 'Closed', 'Fermé', 'open', false, true, 'blind'],
    ['door', 'open', 30, '30% open', 'Ouverte à 30 %', 'close', true, false, 'door'],
    [null, 'stuck_halfway', null, 'Stuck halfway', 'Stuck halfway', null, false, false, 'blind'],
  ];
  test.each(TABLE)('%s %s %s: %s / %s', (cls, state, position, english, french, tap, active, slide, object) => {
    const cover = coverOf(cls, state, {position});
    const tile = coverTile(cover, none, en);
    expect(tile.model.state).toBe(english);
    expect(coverTile(cover, none, fr).model.state).toBe(french);
    expect([tile.tap, tile.model.active, tile.model.slide, tile.model.object]).toEqual([tap, active, slide, object]);
    expect(tile.model.level).toBe(position === null ? undefined : position / 100);
  });

  test('a garage door is in the security tone; a gate, a door and a window say their own kind', () => {
    expect(coverTile(coverOf('garage', 'closed'), none, en).model.tone).toBe('security');
    expect(coverTile(coverOf('blind', 'closed'), none, en).model.tone).toBe('neutral');
    expect(coverTile(coverOf('gate', 'closed'), none, fr).model.kind).toBe('Barrière');
    expect(coverTile(coverOf('window', 'closed'), none, en).model.kind).toBe('Window');
    expect(coverTile(coverOf('blind', 'closed'), none, en).model.kind).toBeUndefined();
  });

  test('no service, no tap; a moving cover with no stop does nothing; unavailable does nothing and does not slide', () => {
    const cant = {open: false, close: false, stop: false, position: false, tilt: false};
    expect(coverTile(coverOf('blind', 'closed', {can: cant}), none, en).tap).toBeNull();
    expect(coverTile(coverOf('blind', 'open', {can: cant}), none, en).tap).toBeNull();
    expect(coverTile(coverOf('blind', 'opening', {can: cant}), none, en).tap).toBeNull();
    const gone = coverTile(coverOf('blind', 'unavailable', {position: 40}), none, en);
    expect([gone.tap, gone.model.slide, gone.model.unavailable]).toEqual([null, false, true]);
  });

  test('a held open shows Opening; a held position shows at once', () => {
    const cover = coverOf('garage', 'closed');
    expect(shownState(cover, holding(deviceKeys.state(cover.id), 'open'))).toBe('opening');
    expect(shownState(cover, holding(deviceKeys.state(cover.id), 'closed'))).toBe('closed');
    const blind = coverOf('blind', 'open', {position: 40});
    expect(coverTile(blind, holding(deviceKeys.position(blind.id), 70), en).model.state).toBe('70% open');
  });

  test('a state word with no position', () => {
    expect(stateWord(coverOf('blind', 'open'), 'open', null, en)).toBe('Open');
  });
});

describe('what asks', () => {
  test('opening a garage door or a gate; never closing or stopping, never a blind', () => {
    expect(asks(coverOf('garage', 'closed'), 'open')).toBe(true);
    expect(asks(coverOf('gate', 'closed'), 'open')).toBe(true);
    expect(asks(coverOf('garage', 'open'), 'close')).toBe(false);
    expect(asks(coverOf('garage', 'opening'), 'stop')).toBe(false);
    expect(asks(coverOf('blind', 'closed'), 'open')).toBe(false);
  });

  test('a slide that opens a closed garage door or gate asks; a blind’s never does', () => {
    expect(asksPosition(coverOf('garage', 'closed'), none, 50)).toBe(true);
    expect(asksPosition(coverOf('gate', 'open', {position: 0}), none, 50)).toBe(true);
    expect(asksPosition(coverOf('garage', 'closed'), none, 0)).toBe(false);
    expect(asksPosition(coverOf('garage', 'open', {position: 80}), none, 30)).toBe(false);
    expect(asksPosition(coverOf('blind', 'closed'), none, 50)).toBe(false);
  });

  test('the question names the device, and the action is the button', () => {
    const q = coverQuestion(coverOf('garage', 'closed', {name: 'Garage door'}), fr);
    expect(q.heading).toBe('Ouvrir Garage door ?');
    expect(q.confirm).toBe('Ouvrir');
    expect(q.cancel).toBe(fr('devices.cancel'));
  });
});

describe('the sheet', () => {
  test('Open, Stop and Close as supported, each enabled when it would do something; the sliders as supported', () => {
    const blind = coverOf('blind', 'closed', {position: 0, tilt: 50, can: {...ALL, tilt: true}});
    const sheet = coverSheet(blind, none, en);
    expect(sheet.actions.map(a => [a.action, a.enabled])).toEqual([
      ['open', true],
      ['stop', false],
      ['close', false],
    ]);
    expect(sheet.position).toEqual({label: 'Position', value: 0, enabled: true});
    expect(sheet.tilt).toEqual({label: 'Tilt', value: 50, enabled: true});
    expect(coverSheet(coverOf('blind', 'opening'), none, en).actions.map(a => [a.action, a.enabled])).toEqual([
      ['open', false],
      ['stop', true],
      ['close', false],
    ]);
  });

  test('a garage door with no position has no sliders; an open one with no position slides from 100', () => {
    const garage = coverOf('garage', 'open', {
      can: {open: true, close: true, stop: false, position: false, tilt: false},
    });
    const sheet = coverSheet(garage, none, en);
    expect(sheet.actions.map(a => a.action)).toEqual(['open', 'close']);
    expect([sheet.position, sheet.tilt]).toEqual([null, null]);
    expect(coverSheet(coverOf('blind', 'open'), none, en).position?.value).toBe(100);
  });

  test('unavailable: nothing offered, the sheet says so', () => {
    const sheet = coverSheet(coverOf('blind', 'unavailable', {position: 40}), none, en);
    expect(sheet.actions.every(a => !a.enabled)).toBe(true);
    expect(sheet.position?.enabled).toBe(false);
    expect(sheet.state).toBe('Unavailable');
  });
});
