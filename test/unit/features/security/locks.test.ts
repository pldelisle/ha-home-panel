// The locks' rules (spec 31, B4): which locks are read, what each tile says and does, what asks first, and the sheet, in English and French.
import {describe, expect, test} from 'vitest';
import {
  asks,
  lockIds,
  lockQuestion,
  lockSheet,
  lockTile,
  locksInArea,
  readLocks,
  shownState,
  stateWord,
  type LockInputs,
} from '../../../../src/features/security/locks.ts';
import {deviceKeys} from '../../../../src/providers/device-commands.ts';
import type {Overlay} from '../../../../src/ui/overlay-store.ts';
import {FULL_CFG} from '../../../e2e/houses.ts';
import {depsOf, fullHouse, storeOf} from '../media/support.ts';

const none: Overlay = (_key, current) => current;
const holding =
  (id: string, value: string): Overlay =>
  (key, current) =>
    key === deviceKeys.state(id) ? (value as typeof current) : current;

const lockOf = (state: string, more: Partial<LockInputs> = {}): LockInputs => ({
  id: 'lock.door',
  name: 'Door',
  areaId: 'hall',
  state,
  available: state !== 'unavailable',
  latch: false,
  needsCode: false,
  battery: null,
  batteryId: null,
  ...more,
});

const {t: en} = depsOf(fullHouse, 'en');
const {t: fr} = depsOf(fullHouse, 'fr');

describe('the test house', () => {
  test('the locks the providers leave, named, placed, with their latch and their battery', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    const locks = readLocks(fullHouse, store.config, store.names);
    expect(locks.map(l => [l.id, l.name, l.areaId, l.state, l.latch, l.battery, l.batteryId])).toEqual([
      ['lock.front_door', 'Front door lock', 'living_room', 'locked', true, 85, 'sensor.front_door_lock_battery'],
      ['lock.back_door', 'Back door lock', 'kitchen', 'jammed', false, 64, 'sensor.back_door_lock_battery'],
    ]);
    expect(lockIds(locks)).toEqual([
      'lock.front_door',
      'sensor.front_door_lock_battery',
      'lock.back_door',
      'sensor.back_door_lock_battery',
    ]);
    expect(locksInArea(locks, 'kitchen').map(l => l.id)).toEqual(['lock.back_door']);
  });

  test('the charger’s lock is the charger’s while one is configured', () => {
    const store = storeOf(fullHouse, FULL_CFG);
    expect(readLocks(fullHouse, store.config, store.names).map(l => l.id)).not.toContain('lock.charger_lock');
  });
});

describe('a tile', () => {
  // state, the English word, the French word, the icon, active, attention, the tap
  const TABLE: [string, string, string, string, boolean, boolean, string | null][] = [
    ['locked', 'Locked', 'Verrouillée', 'lock', false, false, 'unlock'],
    ['unlocked', 'Unlocked', 'Déverrouillée', 'unlock', true, false, 'lock'],
    ['locking', 'Locking', 'Verrouillage', 'lock', false, false, null],
    ['unlocking', 'Unlocking', 'Déverrouillage', 'unlock', true, false, null],
    ['jammed', 'Jammed', 'Bloquée', 'unlock', false, true, 'lock'],
    ['open', 'Open', 'Ouverte', 'unlock', true, false, 'lock'],
  ];
  test.each(TABLE)('%s: %s / %s', (state, english, french, icon, active, attention, tap) => {
    const tile = lockTile(lockOf(state), none, en);
    expect(tile.model.state).toBe(english);
    expect(lockTile(lockOf(state), none, fr).model.state).toBe(french);
    expect([tile.model.icon, tile.model.active, tile.model.attention, tile.tap]).toEqual([
      icon,
      active,
      attention,
      tap,
    ]);
    expect(tile.model.acts).toBe(tap !== null);
  });

  test('unavailable: no tap, the tile says so', () => {
    const tile = lockTile(lockOf('unavailable'), none, en);
    expect(tile.tap).toBeNull();
    expect(tile.model.unavailable).toBe(true);
  });

  test('a held command shows Home Assistant’s word for the way there until the lock agrees', () => {
    const lock = lockOf('unlocked');
    expect(shownState(lock, holding(lock.id, 'locked'))).toBe('locking');
    expect(lockTile(lock, holding(lock.id, 'locked'), en).model.state).toBe('Locking');
    expect(shownState(lockOf('locked'), holding(lock.id, 'locked'))).toBe('locked');
  });

  test('a state the catalog does not know is Home Assistant’s, sentence-cased', () => {
    expect(stateWord('half_open', en)).toBe('Half open');
  });
});

describe('what asks', () => {
  test('unlocking and the latch always; locking only when the lock wants a code', () => {
    expect([asks(lockOf('x'), 'lock'), asks(lockOf('x'), 'unlock'), asks(lockOf('x'), 'open')]).toEqual([
      false,
      true,
      true,
    ]);
    expect(asks(lockOf('x', {needsCode: true}), 'lock')).toBe(true);
  });

  test('the question names the device and the action is the button; a code adds its field', () => {
    const q = lockQuestion(lockOf('locked'), 'unlock', en);
    expect(q.heading).toContain('Door');
    expect(q.confirm).toBe(en('devices.lock.action.unlock'));
    expect(q.codeLabel).toBeNull();
    expect(lockQuestion(lockOf('locked', {needsCode: true}), 'unlock', fr).codeLabel).toBe(fr('devices.lock.code'));
  });
});

describe('the sheet', () => {
  test('Lock and Unlock, the latch when there is one, each enabled when it would do something; the battery', () => {
    const sheet = lockSheet(lockOf('locked', {latch: true, battery: 84.6}), none, en);
    expect(sheet.actions.map(a => [a.action, a.enabled])).toEqual([
      ['lock', false],
      ['unlock', true],
      ['open', true],
    ]);
    expect(sheet.battery).toBe('Battery 85%');
    expect(lockSheet(lockOf('locked', {battery: 84.6}), none, fr).battery).toBe('Pile 85 %');
  });

  test('while it moves or is unavailable, nothing is offered', () => {
    for (const lock of [lockOf('locking', {latch: true}), lockOf('unavailable', {latch: true})])
      expect(lockSheet(lock, none, en).actions.every(a => !a.enabled)).toBe(true);
    expect(lockSheet(lockOf('unavailable'), none, en).state).toBe(en('ui.tile.unavailable'));
  });
});
